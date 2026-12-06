'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('bdsHost', {
  desktop: true,
  info: call('app:info'), quit: call('app:quit'), log: call('app:log'), getLog: call('app:getLog'), zoom: call('app:zoom'),
  openExternal: call('app:openExternal'), showLogFolder: call('app:showLogFolder'),
  licence: { status: call('licence:status'), activate: call('licence:activate'), loadFile: call('licence:loadFile'), deactivate: call('licence:deactivate'), setDeactivateOnClose: call('licence:setDeactivateOnClose') },
  settings: { get: call('settings:get'), set: call('settings:set') },
  recent: { list: call('recent:list'), pin: call('recent:pin'), remove: call('recent:remove') },
  clipboard: { image: call('clip:image'), text: call('clip:text') },
  file: { read: call('file:read'), open: call('file:open'), save: call('file:save'), exportFile: call('file:export'), pdf: call('file:pdf') },
  recovery: { write: call('recovery:write'), read: call('recovery:read'), clear: call('recovery:clear') },
  onCloseRequest: (fn) => ipcRenderer.on('close-request', () => fn()),
  onOpenPath: (fn) => ipcRenderer.on('open-path', (e, p) => fn(p))
});
