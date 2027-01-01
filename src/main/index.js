import { app, BrowserWindow, ipcMain, shell, nativeTheme, dialog } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { Manager } from './manager.js';

// Bundled to CommonJS by esbuild, so __dirname points at dist/main at runtime.
const here = __dirname;
const env = (...names) => { for (const n of names) { const v = process.env[n]; if (v) return v; } return ''; };
const devUrl = env('NEAR_CLIENT_DEV_URL', 'NLAUNCHER_DEV_URL');
const isDev = !!devUrl;
const dataDirOverride = env('NEAR_CLIENT_DATA_DIR', 'NLAUNCHER_DATA_DIR');
const shotEnv = (suffix, fallback) => env('NEAR_CLIENT_SHOT_' + suffix, 'NLAUNCHER_SHOT_' + suffix) || fallback;

// Near Client живёт в собственном профиле %APPDATA%\\NearClient; данные старого NLauncher не трогаем.
try {
  app.setName('Near Client');
  if (!dataDirOverride) app.setPath('userData', path.join(app.getPath('appData'), 'NearClient'));
} catch {}
const argValue = (name) => {
  const hit = process.argv.find((a) => a.startsWith('--' + name + '='));
  if (hit != null) return hit.slice(name.length + 3);
  // В упакованном приложении Chromium забирает --switch=value из process.argv,
  // поэтому те же параметры читаем через app.commandLine.
  try {
    const v = app.commandLine.getSwitchValue(name);
    return v == null || v === '' ? null : v;
  } catch {
    return null;
  }
};
const shotOut = argValue('shot');
const routeArg = argValue('route');
const widthArg = argValue('width');
const heightArg = argValue('height');

let mainWindow = null;
let manager = null;

function sendEvent(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try { mainWindow.webContents.send('event', payload); } catch {}
}

async function initManager() {
  const dataDir = dataDirOverride || app.getPath('userData');
  const m = new Manager({
    dataDir,
    appVersion: app.getVersion ? app.getVersion() : '1.0.0',
    platform: process.platform,
    emit: (payload) => sendEvent(payload),
    shell: { openPath: (p) => shell.openPath(p) },
    hooks: {
      hideWindow: () => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
      },
      showWindow: () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
  await m.init();
  manager = m;
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      const value = await fn(event, ...args);
      return value === undefined ? null : value;
    } catch (e) {
      return { __nlauncherError: true, message: (e && e.message) || String(e) };
    }
  });
}

function registerIpc() {
  handle('state:get', () => manager.getState());
  handle('versions:list', (_e, force) => manager.listVersions(!!force));
  handle('loaders:list', (_e, mc) => manager.listLoaders(mc));

  handle('instances:list', () => manager.listInstances());
  handle('instances:create', (_e, opts) => manager.createInstance(opts || {}));
  handle('instances:remove', (_e, id) => manager.removeInstance(id));
  handle('instances:update', (_e, id, patch) => manager.updateInstance(id, patch || {}));
  handle('instances:open-folder', (_e, id) => manager.openFolder(id));
  handle('instances:open-mods-folder', (_e, id) => manager.openModsFolder(id));

  handle('game:launch', (_e, id) => manager.launch(id));
  handle('game:kill', () => manager.kill());

  handle('settings:get', () => manager.getSettings());
  handle('settings:update', (_e, patch) => manager.updateSettings(patch || {}));
  handle('settings:detect-java', () => manager.detectJava());
  handle('settings:pick-directory', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Выберите папку', properties: ['openDirectory', 'createDirectory'] });
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  });
  handle('settings:pick-file', async () => {
    const r = await dialog.showOpenDialog(mainWindow, {
      title: 'Выберите java.exe или javaw.exe',
      properties: ['openFile'],
      filters: [{ name: 'Java', extensions: ['exe'] }, { name: 'Все файлы', extensions: ['*'] }]
    });
    return r.canceled || !r.filePaths.length ? null : r.filePaths[0];
  });

  handle('accounts:list', () => manager.listAccounts());
  handle('accounts:add', (_e, name) => manager.addAccount(name));
  handle('accounts:remove', (_e, id) => manager.removeAccount(id));
  handle('accounts:select', (_e, id) => manager.selectAccount(id));

  handle('mods:search', (_e, opts) => manager.searchMods(opts || {}));
  handle('mods:install', (_e, instanceId, mod) => manager.installMod(instanceId, mod || {}));

  handle('tasks:list', () => manager.listTasks());
  handle('tasks:cancel', (_e, id) => manager.cancelTask(id));
  handle('logs:get', (_e, id) => manager.getLogs(id));

  handle('app:open-external', (_e, url) => {
    const s = String(url || '');
    if (/^(https?:\/\/|file:\/\/|mailto:)/i.test(s)) return shell.openExternal(s);
    throw new Error('Ссылка не поддерживается');
  });

  ipcMain.on('window:minimize', () => { if (mainWindow) mainWindow.minimize(); });
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => { if (mainWindow) mainWindow.close(); });
}

function createWindow() {
  const width = widthArg ? parseInt(widthArg, 10) || 1360 : 1360;
  const height = heightArg ? parseInt(heightArg, 10) || 860 : 860;
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon.ico')
    : path.join(here, '../../build/icon.ico');
  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1080,
    minHeight: 680,
    frame: false,
    show: false,
    backgroundColor: '#0b0a12',
    title: 'Near Client',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(here, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  mainWindow.once('ready-to-show', () => { if (mainWindow) mainWindow.show(); });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?:\/\/|mailto:)/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://') && !(isDev && url.startsWith(devUrl))) {
      event.preventDefault();
      if (/^(https?:\/\/|mailto:)/i.test(url)) shell.openExternal(url);
    }
  });

  const route = routeArg || '/';
  if (isDev) {
    mainWindow.loadURL(devUrl + '#' + route);
  } else {
    const index = path.join(here, '../renderer/index.html');
    mainWindow.loadFile(index, { hash: route.replace(/^\//, '') });
  }

  if (shotOut) {
    const out = shotOut;
    mainWindow.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          if (shotEnv('DEBUG', '')) {
            const info = await mainWindow.webContents.executeJavaScript("(function(){var m=document.querySelector('.modal');return JSON.stringify({hash:location.hash,title:document.title,modal:!!m,modalText:m?m.innerText.slice(0,120):null,iw:window.innerWidth,ih:window.innerHeight,boot:!!document.querySelector('.boot'),bodyText:document.body.innerText.slice(0,200)});})()");
            console.log('[shot-debug]', info);
          }
          const shotScroll = parseInt(shotEnv('SCROLL', '0'), 10) || 0;
          if (shotScroll > 0) await mainWindow.webContents.executeJavaScript("(function(){var m=document.querySelector('.main');if(m)m.scrollTop=" + shotScroll + ";})()");
          await mainWindow.webContents.executeJavaScript("(function(){var s=document.createElement('style');s.id='shot-noanim';s.textContent='*,*::before,*::after{animation:none!important;transition:none!important;pointer-events:none!important}';document.head.appendChild(s);})()");
          await new Promise((r) => setTimeout(r, 160));
          const img = await mainWindow.webContents.capturePage();
          fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
          fs.writeFileSync(path.resolve(out), img.toPNG());
          console.log('[shot] saved', out);
        } catch (e) {
          console.error('[shot] failed', e);
        }
        app.quit();
      }, Math.max(300, parseInt(shotEnv('DELAY', '1900'), 10) || 1900));
    });
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    nativeTheme.themeSource = 'dark';
    try { if (process.platform === 'win32') app.setAppUserModelId('com.nearclient.app'); } catch {}
    try {
      await initManager();
    } catch (e) {
      console.error('[main] manager init failed', e);
      dialog.showErrorBox('Near Client', 'Не удалось запустить лаунчер: ' + ((e && e.message) || e));
      app.quit();
      return;
    }
    registerIpc();
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', () => {
    try { if (manager) manager.dispose(); } catch {}
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
