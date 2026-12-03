# 知余 · 离线记账

用文字或前台长按录音生成账单，核对后才入账。可用账户、分类、预算、日历和统计管理收支。本机语音在 Android 上运行。没有微信或支付宝付款页监听、截图识别或后台录音。

## 使用与数据
网页和 Windows 桌面版使用 IndexedDB，Android 使用本机 SQLite。不要靠卸载重装来修复问题。卸载、清除浏览器数据或换设备前，请到「设置 → 换手机／备份账本」导出 JSON。Markdown 用于查看和逐笔导入，不是完整备份。恢复 JSON 会覆盖当前账本；确认前可预览，覆盖前会保存本机恢复点。

## 构建
- 从项目根目录执行。测试环境为 Node.js 24、npm 11、JDK 21。
- 安装依赖：`npm ci`。网页开发：`npm run dev`；正式构建：`npm run build`。
- Windows 桌面：`npx --no-install install-electron` 安装锁定版本的桌面运行时，然后 `npm run electron:dev`。制作便携目录：在 PowerShell 中设置 `$env:LEDGER_APP_DIR` 为一个**空目录**，执行 `npm run dist`。不设置该变量时，输出到桌面并创建快捷方式。不会迁移旧账本。
- Android：安装 Android SDK 36、Build Tools、NDK 28.2.13676358 和 CMake 3.22.1。Windows 需将 Git for Windows 的 `usr/bin`（含 sed）加入构建进程 PATH。设置 ANDROID_HOME。先 `npm run build`，再 `npx --no-install cap sync android`；进入 `android` 执行 `./gradlew :app:assembleDebug -PzhiyuDebugAbi=arm64-v8a,x86_64`（Windows 使用 gradlew.bat）。首次构建需联网下载公开依赖；构建结束后应用离线工作。自行构建的签名不能替代原作者的签名。
- 应用代码在 src/、electron/ 和 android/app/src/main/。native/ 的语音引擎代码固定到上游版本。模型文件和校验清单随源码提供；见 THIRD_PARTY_NOTICES.md。

## 验证
`npm test` 运行文字解析的 A/B 测试，每组包含 100 个分类案例和 100 个断句案例，分别要求至少 95%。这不代表对真实语音的准确率承诺。
浏览器交互用例在 scripts/qa/。安装 Python Playwright 和 Chrome，启动 `npm run dev -- --port 5198 --strictPort`，再执行其中的 Python 文件。脚本使用临时浏览器会话和合成账本。
Android 单元测试：`./gradlew :app:testDebugUnitTest`。语音仪器测试仅在隔离模拟器运行；不提供任何人的录音。可在安装了清单指定中文语音的 Windows 机器上，用 Windows PowerShell 5.1 执行 `scripts/prepare-speech-tests.ps1` 生成测试音频。
请勿在 issue 中上传账本、交易截图、完整设备日志或签名文件。报告问题时使用虚构金额或空白测试账本。

## 许可
本项目原创代码采用 MIT 许可证，见 LICENSE。第三方代码、模型及相应素材分别遵循其上游许可，见 THIRD_PARTY_NOTICES.md 和 NOTICE-GALAXY.md。
