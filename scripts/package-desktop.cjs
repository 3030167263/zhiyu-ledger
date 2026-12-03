const { execFileSync } = require('child_process');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');

const root = process.cwd();
const desktop = path.join(os.homedir(), 'Desktop');
const appName = process.env.LEDGER_APP_NAME || '知余';
const configuredAppDir = process.env.LEDGER_APP_DIR;
const appDir = configuredAppDir ? path.resolve(configuredAppDir) : path.join(desktop, `${appName}-桌面版`);
const appExe = path.join(appDir, `${appName}.exe`);
const shortcutPath = path.join(desktop, `${appName}.lnk`);
const iconPath = path.join(root, 'build', 'app-icon.ico');
const appIconPath = path.join(appDir, 'app-icon.ico');
// Use the exact runtime installed from package-lock, never an old unpacked build.
function runtimeDir() {
  if(process.platform!=='win32')throw Error('Windows 桌面包需要在 Windows 上构建');
  if(!appName.trim() || /[<>:"/\\|?*]/.test(appName)||appName==='.'||appName==='..')throw Error('应用名称无效');
  const exe=require('electron');
  if(typeof exe!=='string'||!fs.existsSync(exe))throw Error('当前锁定版本的 Electron 运行时未安装');
  const dir=path.dirname(exe);
  if(fs.readFileSync(path.join(dir,'version'),'utf8').trim().replace(/^v/,'')!==require('electron/package.json').version)throw Error('Electron 运行时版本不匹配');
  return dir;
}

function quotePowerShell(value) {
  return `'${value.replace(/'/g, "''")}'`;
}

async function main() {
  const runtime=runtimeDir();
  if(fs.existsSync(appDir) && (await fsp.readdir(appDir)).length)throw Error('输出目录非空。请通过 LEDGER_APP_DIR 选择空目录，不覆盖原安装。');
  await fsp.mkdir(appDir, { recursive: true });
  await fsp.cp(runtime, appDir, { recursive: true, force: true });

  const resourcesApp = path.join(appDir, 'resources', 'app');
  await fsp.mkdir(resourcesApp, { recursive: true });
  await fsp.writeFile(
    path.join(resourcesApp, 'package.json'),
    JSON.stringify(
      {
        name: 'shenzhen-intern-ledger',
        version: require(path.join(root,'package.json')).version,
        type: 'module',
        main: 'electron/main.cjs',
      },
      null,
      2,
    ),
  );
  await fsp.cp(path.join(root, 'electron'), path.join(resourcesApp, 'electron'), { recursive: true, force: true });
  await fsp.cp(path.join(root, 'dist'), path.join(resourcesApp, 'dist'), { recursive: true, force: true });
  for(const notice of ['LICENSE','NOTICE-GALAXY.md','THIRD_PARTY_NOTICES.md']){
    await fsp.copyFile(path.join(root,notice),path.join(resourcesApp,notice));
  }
  await fsp.copyFile(path.join(appDir, 'electron.exe'), appExe);
  if (fs.existsSync(iconPath)) {
    await fsp.copyFile(iconPath, appIconPath);
  }
  if(fs.existsSync(iconPath)){
    const {rcedit}=await import('rcedit');
    await rcedit(appExe,{icon:iconPath,'version-string':{FileDescription:appName,ProductName:appName}});
  }

  if (!configuredAppDir && process.env.LEDGER_SKIP_SHORTCUT !== '1') {
    const ps = [
    `$wsh = New-Object -ComObject WScript.Shell`,
    `$shortcut = $wsh.CreateShortcut(${quotePowerShell(shortcutPath)})`,
    `$shortcut.TargetPath = ${quotePowerShell(appExe)}`,
    `$shortcut.WorkingDirectory = ${quotePowerShell(appDir)}`,
    `$shortcut.IconLocation = ${quotePowerShell(fs.existsSync(appIconPath) ? appIconPath : appExe)}`,
    `$shortcut.Description = '本地离线记账工具'`,
    `$shortcut.Save()`,
  ].join('; ');
    execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
    console.log(`桌面快捷方式: ${shortcutPath}`);
  }
  console.log(`程序目录: ${appDir}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
