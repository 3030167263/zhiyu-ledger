export type SpeechMode = 'onDevice' | 'system' | 'localSmall';
export type MicPermission = 'granted' | 'denied' | 'prompt' | 'prompt-with-rationale';
export interface SpeechSettings { enabled: boolean; localEnabled?:boolean; allowSystemRecognition: boolean; autoSaveEnabled: false }
export interface SpeechCapabilities {
  localModelBundled?:boolean; localModelId?:string; localEngineVersion?:string;
  supported: boolean; available: boolean; onDeviceServiceAvailable: boolean; systemServiceAvailable: boolean;
  chineseOnDeviceReady: boolean | null; chineseDownloadable: boolean | null;
  canCheckLanguageSupport: boolean; androidApiLevel?: number; systemService?: string | null; recognitionServiceDetected?: boolean; reason?: string;
  queriedMode?: SpeechMode; supportErrorCode?: number;
  chineseSystemInstalled?: boolean; chineseSystemOfflineDownloadable?: boolean; chineseSystemOnlineSupported?: boolean;
  systemInstalledLanguages?: string[]; systemDownloadableLanguages?: string[]; systemPendingLanguages?: string[]; systemOnlineLanguages?: string[];
  googleAppService?: { component: string; enabledState: number; effectiveEnabled: boolean; exported: boolean; permission?: string | null };
}
export interface SpeechEvent {
  sessionId: string; seq: number; kind: 'ready' | 'beginSpeech' | 'rms' | 'partial' | 'final' | 'endSpeech' | 'error' | 'cancelled';
  mode?: SpeechMode; text?: string; alternatives?: string[]; recognitionConfidence?: number | null;
  alternativeConfidences?: (number | null)[]; truncated?: boolean;
  rmsDb?: number; errorCode?: string; platformErrorCode?: number; at: number;
}
export interface SpeechPort {
  getSettings(): Promise<SpeechSettings>;
  configure(input: { enabled: boolean; localEnabled?:boolean; allowSystemRecognition: boolean; confirmedSystemNetwork?: boolean }): Promise<SpeechSettings>;
  getCapabilities(input?: { mode?: SpeechMode }): Promise<SpeechCapabilities>;
  checkPermissions(): Promise<{ microphone: MicPermission }>;
  requestPermissions(): Promise<{ microphone: MicPermission }>;
  start(input: { sessionId: string; mode: SpeechMode; language: 'zh-CN' }): Promise<{ accepted: boolean }>;
  stop(input: { sessionId: string }): Promise<void>;
  cancel(input: { sessionId: string }): Promise<void>;
  requestLanguageDownload(input: { confirmedDownload: boolean }): Promise<{ initiated: boolean; completed: boolean }>;
  addListener(name: 'speechEvent', listener: (event: SpeechEvent) => void): Promise<{ remove(): Promise<void> }>;
}
