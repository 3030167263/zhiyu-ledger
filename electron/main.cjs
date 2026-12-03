const { app, BrowserWindow } = require('electron');
const path = require('path');

const devUrlArg = process.argv.find((value) => value.startsWith('--devUrl='));
const devUrl = devUrlArg ? devUrlArg.slice('--devUrl='.length) : '';
if(devUrl && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(devUrl))throw Error('开发地址必须是本机服务');
const iconPath = devUrl
  ? path.join(__dirname, '..', 'public', 'app-icon.png')
  : path.join(__dirname, '..', 'dist', 'app-icon.png');
let mainWindow;
const hasSingleInstanceLock = app.requestSingleInstanceLock();

function createWindow() {
  mainWindow = new BrowserWindow({
    title: '知余',
    icon: iconPath,
    width: 1400,
    height: 920,
    minWidth: 1180,
    minHeight: 760,
    backgroundColor: '#f4f2ff',
    autoHideMenuBar: true,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // The offline ledger never needs to open a remote page in its own window.
  mainWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  const {pathToFileURL}=require('url');
  const entry=new URL(devUrl || pathToFileURL(path.join(__dirname,'..','dist','index.html')).href);
  mainWindow.webContents.on('will-navigate',(event,target)=>{
    const next=new URL(target);
    if(next.origin!==entry.origin || next.pathname!==entry.pathname)event.preventDefault();
  });
  if (devUrl) {
    mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
    return;
  }

  mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    // Retain the existing internal name and Chromium data directory.
    // The visible window and web UI use 知余; do not move local ledger data.
    app.setName('小账本');
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
