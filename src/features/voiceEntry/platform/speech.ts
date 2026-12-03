import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SpeechPort } from './types';
const unsupported = async (): Promise<never> => { throw new Error('UNSUPPORTED_PLATFORM'); };
export const fallbackSpeechPort: SpeechPort = {
  getSettings: async () => ({ enabled: false, allowSystemRecognition: false, autoSaveEnabled: false }),
  getCapabilities: async () => ({ supported: false, available: false, onDeviceServiceAvailable: false, systemServiceAvailable: false, chineseOnDeviceReady: null, chineseDownloadable: null, canCheckLanguageSupport: false, reason: 'unsupported_platform' }),
  checkPermissions: async () => ({ microphone: 'denied' }),
  configure: unsupported, requestPermissions: unsupported, start: unsupported, stop: unsupported, cancel: async () => undefined,
  requestLanguageDownload: unsupported, addListener: async () => ({ remove: async () => undefined }),
};
export const speechPort: SpeechPort = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  ? registerPlugin<SpeechPort>('ZhiyuSpeech') : fallbackSpeechPort;
