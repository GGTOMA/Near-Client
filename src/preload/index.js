const { contextBridge, ipcRenderer } = require('electron');

const invoke = async (channel, ...args) => {
  const res = await ipcRenderer.invoke(channel, ...args);
  if (res && typeof res === 'object' && res.__nlauncherError === true) {
    throw new Error(res.message || 'Неизвестная ошибка');
  }
  return res;
};

contextBridge.exposeInMainWorld('nlauncher', {
  platform: process.platform,
  versions: {
    list: (force) => invoke('versions:list', !!force),
    loaders: (mcVersion) => invoke('loaders:list', mcVersion)
  },
  instances: {
    list: () => invoke('instances:list'),
    create: (opts) => invoke('instances:create', opts),
    remove: (id) => invoke('instances:remove', id),
    update: (id, patch) => invoke('instances:update', id, patch),
    openFolder: (id) => invoke('instances:open-folder', id),
    openModsFolder: (id) => invoke('instances:open-mods-folder', id)
  },
  launch: (instanceId) => invoke('game:launch', instanceId),
  kill: () => invoke('game:kill'),
  settings: {
    get: () => invoke('settings:get'),
    update: (patch) => invoke('settings:update', patch),
    detectJava: () => invoke('settings:detect-java'),
    pickDirectory: () => invoke('settings:pick-directory'),
    pickFile: () => invoke('settings:pick-file')
  },
  accounts: {
    list: () => invoke('accounts:list'),
    add: (name) => invoke('accounts:add', name),
    remove: (id) => invoke('accounts:remove', id),
    select: (id) => invoke('accounts:select', id)
  },
  mods: {
    search: (opts) => invoke('mods:search', opts || {}),
    install: (instanceId, mod) => invoke('mods:install', instanceId, mod || {})
  },
  tasks: {
    list: () => invoke('tasks:list'),
    cancel: (taskId) => invoke('tasks:cancel', taskId)
  },
  state: {
    get: () => invoke('state:get')
  },
  logs: {
    get: (instanceId) => invoke('logs:get', instanceId)
  },
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close')
  },
  openExternal: (url) => invoke('app:open-external', url),
  on: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('event', listener);
    return () => ipcRenderer.removeListener('event', listener);
  }
});
