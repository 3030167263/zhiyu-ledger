import type { SpeechEvent, SpeechMode, SpeechPort } from './platform/types';
export interface VoiceState {
  phase: 'idle' | 'requestingPermission' | 'preparing' | 'listening' | 'recognizing' | 'final' | 'cancelled' | 'error';
  text: string; message: string; rmsDb: number | null; sessionId: string | null;
}
export interface VoiceClock { now(): number; set(fn: () => void, delay: number): unknown; clear(handle: unknown): void }
const clock: VoiceClock = { now: () => performance.now(), set: (fn, delay) => setTimeout(fn, delay), clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>) };
interface Token { id: string; mode: SpeechMode; pointer: number; held: boolean; pressedAt: number; seq: number; started: boolean }
/** P1 controller only. Final text is NOT a committed ledger receipt. */
export class VoiceSession {
  private port: SpeechPort;
  private clock: VoiceClock;
  private uuid: () => string;
  private onFinal: (event: SpeechEvent) => void;
  private token: Token | null = null;
  private state: VoiceState = { phase: 'idle', text: '', message: '按住说话，松开识别', rmsDb: null, sessionId: null };
  private listeners = new Set<() => void>();
  private handle: Promise<{ remove(): Promise<void> }> | null = null;
  private timers: unknown[] = [];
  private disposed = false;
  constructor(input: { port: SpeechPort; onFinal: (event: SpeechEvent) => void; clock?: VoiceClock; uuid?: () => string }) {
    this.port = input.port; this.onFinal = input.onFinal; this.clock = input.clock ?? clock; this.uuid = input.uuid ?? (() => crypto.randomUUID());
  }
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(patch: Partial<VoiceState>) { this.state = { ...this.state, ...patch }; this.listeners.forEach(listener => listener()); }
  private valid(token: Token) { return !this.disposed && this.token === token; }
  private clearTimers() { this.timers.forEach(timer => this.clock.clear(timer)); this.timers = []; }
  private timeout(token: Token, delay: number, message: string) { this.timers.push(this.clock.set(() => { if (this.valid(token)) this.cancel(message, true); }, delay)); }
  async press(pointer: number, mode: SpeechMode = 'onDevice') {
    if (this.disposed || this.token) return;
    const token: Token = { id: this.uuid(), mode, pointer, held: true, pressedAt: this.clock.now(), seq: 0, started: false }; this.token = token;
    this.set({ phase: 'preparing', text: '', rmsDb: null, sessionId: token.id, message: mode==='localSmall'?'正在校验并加载本机小模型…':mode === 'system' ? '正在准备常规系统语音识别（可能联网）…' : '正在准备设备端语音识别…' });
    this.timeout(token, 10000, '服务准备超时，请重试');
    try {
      this.handle ??= this.port.addListener('speechEvent', event => this.event(event)).catch(error => { this.handle = null; throw error; });
      await this.handle;
      if (!this.valid(token) || !token.held) return;
      const settings = await this.port.getSettings();
      if (!this.valid(token) || !token.held) return;
      if (mode==='localSmall'?!settings.localEnabled:!settings.enabled) throw new Error('FEATURE_DISABLED');
      if (mode === 'system' && !settings.allowSystemRecognition) throw new Error('SYSTEM_CONSENT_REQUIRED');
      const capabilities = await this.port.getCapabilities(mode==='localSmall'?{mode}:undefined);
      if (!this.valid(token) || !token.held) return;
      if (!capabilities.supported) throw new Error('UNSUPPORTED_PLATFORM');
      if(mode==='localSmall'&&!capabilities.localModelBundled)throw new Error('MODEL_NOT_AVAILABLE');
      if (mode === 'onDevice' && (!capabilities.onDeviceServiceAvailable || capabilities.chineseOnDeviceReady === false)) throw new Error('LANGUAGE_NOT_READY');
      if (mode === 'system' && !capabilities.systemServiceAvailable) throw new Error('SERVICE_UNAVAILABLE');
      const permission = await this.port.checkPermissions();
      if (!this.valid(token) || !token.held) return;
      if (permission.microphone !== 'granted') {
        this.clearTimers(); this.set({ phase: 'requestingPermission', message: '请允许麦克风；授权后需要重新按住说话' });
        const result = await this.port.requestPermissions();
        if (!this.valid(token)) return;
        this.token = null;
        this.set({ phase: 'idle', sessionId: null, message: result.microphone === 'granted' ? '权限已开启，请重新按住说话' : '麦克风未授权，可去系统设置开启或使用文字记账' });
        return; // NEVER continue to start after a permission dialog.
      }
      if (!this.valid(token) || !token.held) return;
      token.started = true;
      const accepted = await this.port.start({ sessionId: token.id, mode, language: 'zh-CN' });
      if (!this.valid(token)) return;
      if (!accepted.accepted) throw new Error('START_FAILED');
    } catch (error) { if (this.valid(token)) this.cancel(errorMessage(error, token.mode), true); }
  }
  release(pointer: number) {
    const token = this.token;
    if (!token || token.pointer !== pointer || !token.held) return;
    token.held = false;
    if (this.state.phase !== 'listening' || this.clock.now() - token.pressedAt < 150) {
      this.cancel(this.state.phase === 'requestingPermission' ? '授权后请重新按住，本次不会录音' : '服务未就绪或按住太短，请重新按住说话'); return;
    }
    this.clearTimers(); this.set({ phase: 'recognizing', rmsDb: null, message: '正在识别…' }); this.timeout(token, 11000, '识别超时，请重试或文字记账');
    void this.port.stop({ sessionId: token.id }).catch(error => { if (this.valid(token)) this.cancel(errorMessage(error), true); });
  }
  cancelGesture(pointer: number) { if (this.token?.pointer === pointer && this.token.held) this.cancel('已取消，本次不会记账'); }
  background() { this.cancel('已离开录音界面，本次不会记账'); }
  cancel(message = '已取消，本次不会记账', error = false) {
    const token = this.token; this.token = null; this.clearTimers();
    if (token) void this.port.cancel({ sessionId: token.id }).catch(() => undefined);
    if (!this.disposed) this.set({ phase: error ? 'error' : 'cancelled', message, sessionId: null, rmsDb: null });
  }
  private event(event: SpeechEvent) {
    const token = this.token;
    if (!token || event.sessionId !== token.id || !Number.isSafeInteger(event.seq) || event.seq <= token.seq || !this.valid(token)) return;
    token.seq = event.seq;
    if (event.kind === 'ready' || event.kind === 'beginSpeech') {
      if (!token.held || !token.started) { this.cancel('已松手，本次不会录音'); return; }
      if (this.state.phase === 'preparing') { this.clearTimers(); this.timeout(token, 25000, '录音已超时，本次不会记账'); }
      if (this.state.phase !== 'recognizing') this.set({ phase: 'listening', message: '正在聆听，松开结束，上滑取消' });
    } else if (event.kind === 'partial') {
      if (this.state.phase === 'listening' || this.state.phase === 'recognizing') this.set({ text: event.text ?? '' });
    } else if (event.kind === 'rms') {
      if (this.state.phase === 'listening' && Number.isFinite(event.rmsDb)) this.set({ rmsDb: event.rmsDb! });
    } else if (event.kind === 'endSpeech') {
      if (this.state.phase === 'listening') { token.held = false; this.clearTimers(); this.set({ phase: 'recognizing', message: '正在识别…', rmsDb: null }); this.timeout(token, 11000, '识别超时，请重试'); }
    } else if (event.kind === 'final') {
      if (!event.text?.trim() || !['listening', 'recognizing'].includes(this.state.phase)) { this.cancel('没有可确认的最终文字，请重试', true); return; }
      this.token = null; this.clearTimers(); this.set({ phase: 'final', sessionId: null, text: event.text, rmsDb: null, message: '仅最终文字预览，尚未解析或入账' });
      try { this.onFinal(event); } catch { this.set({ message: '最终文字已保留，预览处理失败；尚未入账' }); }
    } else if (event.kind === 'error' || event.kind === 'cancelled') this.cancel(errorMessage(new Error(event.errorCode ?? 'RECOGNITION_FAILED'), token.mode), event.kind === 'error');
  }
  dispose() {
    if (this.disposed) return;
    this.cancel(); this.disposed = true; this.listeners.clear();
    void this.handle?.then(handle => handle.remove()).catch(() => undefined);
  }
}
export function errorMessage(error: unknown, mode?: SpeechMode) {
  const code = error instanceof Error ? error.message : String(error);
  if(code==='FEATURE_DISABLED'&&mode==='localSmall')return '本机小模型入口尚未开启';
  if(code==='MODEL_NOT_AVAILABLE')return '本机模型资源缺失，请使用完整安装包，或先手动输入';
  if(code==='MODEL_ABI_MISMATCH')return '语音引擎与设备不匹配。请使用包含本机架构的安装包，或使用文字记账';
  if(code==='MODEL_INIT_FAILED')return '本机模型加载失败，请检查剩余空间或使用输入法入口';
  const messages: Record<string, string> = { FEATURE_DISABLED: '系统语音入口尚未开启', SYSTEM_CONSENT_REQUIRED: '尚未允许可能联网的系统识别；不会自动切换', LANGUAGE_NOT_READY: '中文设备端语音尚未准备好，可安装系统资源或继续文字记账', ON_DEVICE_UNAVAILABLE: '设备端语音服务不可用，不会自动联网', UNSUPPORTED_PLATFORM: '网页和电脑保留文字记账，系统语音仅支持Android', MICROPHONE_REQUIRED: '麦克风未授权或已被撤销', NOT_FOREGROUND: '只能在知余前台主动使用麦克风', SERVICE_UNAVAILABLE: '手机没有可用的系统识别服务', NO_MATCH: '没听清，请重说或文字输入', AUDIO_ERROR: '收音失败，请检查系统麦克风开关', NETWORK_ERROR: '系统语音网络错误，未生成账单', APP_HIDDEN: '已退后台，本次不会记账', CANCELLED: '已取消，本次不会记账' };
  if (code === 'LANGUAGE_NOT_SUPPORTED') return mode === 'onDevice' ? '设备端识别器报告不支持当前中文语言' : '当前系统识别服务报告不支持所请求的中文语言';
  if (code === 'RECOGNIZER_PERMISSION_ERROR') return '识别服务返回权限不足；这不代表本应用的麦克风授权一定被关闭，请检查服务权限';
  if (code === 'LANGUAGE_UNAVAILABLE') return mode === 'onDevice' ? '设备端识别器支持中文，但资源尚未可用（可能未下载）' : '常规系统识别服务支持中文，但识别资源尚未可用（可能未下载）';
  if (code === 'LANGUAGE_NOT_READY' && mode === 'system') return '常规系统服务的中文识别尚未就绪，不是设备端模式';
  return messages[code] ?? '识别未完成，请重试或使用文字记账';
}
