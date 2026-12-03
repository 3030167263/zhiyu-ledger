# Third-party notices

The application license does not replace licenses for the following components.

- **sherpa-ncnn 2.1.15**, Apache-2.0. Source: https://github.com/k2-fsa/sherpa-ncnn/tree/c794e1439fce79932e989220aa1c2848ecbdcdcf . The Android integration and CMake hook are in android/app/src/main/cpp. The production source subset is under native/sherpa-ncnn-2.1.15 with its upstream LICENSE. Android build dependencies carry their own notices in android/app/src/main/assets/asr-licenses/.
- **Chinese streaming Zipformer 14M**, Apache-2.0. Upstream model and license declaration: https://huggingface.co/marcoyang/sherpa-ncnn-streaming-zipformer-zh-14M-2023-02-23/tree/caf018c3b4ab7fabb313cbf89066283d38324682 . android/app/src/main/assets/asr-zh-small/manifest.json records each weight, parameter file and vocabulary checksum. The model is bundled; the app never downloads a model while recording.
- **Uiverse Galaxy**: see NOTICE-GALAXY.md for the MIT notice and adapted UI elements.
- React, React Router, Dexie, ECharts, Lucide, Capacitor and the other packages listed in package-lock.json retain their respective upstream licenses. Electron distributions include the Electron and Chromium license notices. The project uses the Gradle Wrapper; Gradle is Apache-2.0. No private signing key or personal ledger is part of the source distribution.
