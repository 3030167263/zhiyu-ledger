import type { SpeechEvent, SpeechPort, SpeechSettings } from '../features/voiceEntry/platform/types';
/** DEV entry only: synthetic callbacks, no Web Speech, microphone, storage or ledger. */
export function createMockSpeechPort(): SpeechPort {
  let settings: SpeechSettings = { enabled: false, allowSystemRecognition: false, autoSaveEnabled: false };
  let granted = false;
  const listeners = new Set<(event: SpeechEvent) => void>();
  let active: { id: string; seq: number; timers: ReturnType<typeof setTimeout>[] } | null = null;
  const clear = () => { active?.timers.forEach(clearTimeout); active = null; };
  const emit = (kind: SpeechEvent['kind'], data: Partial<SpeechEvent> = {}) => {
    if (!active) return;
    const event: SpeechEvent = { sessionId: active.id, seq: ++active.seq, kind, at: Date.now(), ...data };
    listeners.forEach(listener => listener(event));
  };
  return {
    getSettings: async () => ({ ...settings }),
    configure: async input => {
      if(input.localEnabled!==undefined){settings={...settings,localEnabled:input.localEnabled};if(!input.localEnabled){emit('cancelled',{errorCode:'FEATURE_DISABLED'});clear();}return {...settings};}
      if (input.allowSystemRecognition && !input.confirmedSystemNetwork) throw Error('SYSTEM_CONSENT_REQUIRED');
      settings = { ...settings,enabled: input.enabled, allowSystemRecognition: input.allowSystemRecognition, autoSaveEnabled: false };
      if (!settings.enabled) { emit('cancelled', { errorCode: 'FEATURE_DISABLED' }); clear(); }
      return { ...settings };
    },
    getCapabilities: async () => ({ localModelBundled:true,localModelId:'隔离模拟，不是真实模型',supported: true, available: true, onDeviceServiceAvailable: true, systemServiceAvailable: true, chineseOnDeviceReady: true, chineseDownloadable: false, canCheckLanguageSupport: true, reason: 'SYNTHETIC_TEST_NOT_REAL_ASR' }),
    checkPermissions: async () => ({ microphone: granted ? 'granted' : 'prompt' }),
    requestPermissions: async () => { granted = true; return { microphone: 'granted' }; },
    start: async input => {
      if ((input.mode==='localSmall'?!settings.localEnabled:!settings.enabled) || !granted) throw Error('FEATURE_DISABLED');
      if (active) throw Error('BUSY');
      active = { id: input.sessionId, seq: 0, timers: [] };
      active.timers.push(setTimeout(() => emit('ready'), 450));
      active.timers.push(setTimeout(() => emit('partial', { text: '午饭十五…' }), 900));
      active.timers.push(setTimeout(() => emit('rms', { rmsDb: 3 }), 1200));
      return { accepted: true };
    },
    stop: async input => {
      if (active?.id !== input.sessionId) return;
      active.timers.forEach(clearTimeout); active.timers = []; emit('endSpeech');
      active.timers.push(setTimeout(() => { emit('final', { text: '午饭十五块五，微信支付', recognitionConfidence: null, alternatives: ['午饭十五块五，微信支付'], alternativeConfidences: [null], truncated: false }); clear(); }, 350));
    },
    cancel: async input => { if (active?.id === input.sessionId) clear(); },
    requestLanguageDownload: async () => { throw Error('DOWNLOAD_UNAVAILABLE'); },
    addListener: async (_, listener) => { listeners.add(listener); return { remove: async () => { listeners.delete(listener); if (!listeners.size) clear(); } }; },
  };
}
