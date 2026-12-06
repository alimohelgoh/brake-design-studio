'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, clipboard, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { execSync } = require('child_process');

const PRODUCT = 'Brake Design Studio';
const PUBLIC_KEY_DER = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEPDVRj76gJJnGZKAMKJqbFHR+N87cvM61Ws2DN6w36tJkpWAHwRWP6+t7tpDeIPodh6ljex5eGYbSSPSWuNO2Qg==';
const SUPPORT_EMAIL = ''; // set to your support address to show it on the Bug Reporting page

const userDir = () => app.getPath('userData');
const file = (n) => path.join(userDir(), n);
const readJSON = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch (e) { return d; } };
const writeJSON = (n, v) => { fs.mkdirSync(userDir(), { recursive: true }); fs.writeFileSync(file(n), JSON.stringify(v, null, 2)); };
const logLines = [];
function log(msg) { const l = `${new Date().toISOString()} ${msg}`; logLines.push(l); if (logLines.length > 500) logLines.shift(); try { fs.appendFileSync(file('app.log'), l + '\n'); } catch (e) { } }

// ------------------------------------------------------------------ machine id
let machineIdCache = null;
function machineId() {
  if (machineIdCache) return machineIdCache;
  let raw = '';
  try {
    if (process.platform === 'win32') {
      const out = execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', { encoding: 'utf8', windowsHide: true });
      const m = out.match(/MachineGuid\s+REG_SZ\s+([\w-]+)/i); raw = m ? m[1] : '';
    } else if (process.platform === 'darwin') {
      const out = execSync('ioreg -rd1 -c IOPlatformExpertDevice', { encoding: 'utf8' });
      const m = out.match(/"IOPlatformUUID" = "([^"]+)"/); raw = m ? m[1] : '';
    } else {
      raw = fs.readFileSync('/etc/machine-id', 'utf8').trim();
    }
  } catch (e) { log('machine id fallback: ' + e.message); }
  if (!raw) raw = os.hostname() + '|' + (os.cpus()[0] || {}).model;
  const h = crypto.createHash('sha256').update('BDS-MID|' + raw.toLowerCase()).digest('hex').toUpperCase().slice(0, 16);
  machineIdCache = h.match(/.{4}/g).join('-');
  return machineIdCache;
}

// ------------------------------------------------------------------ licensing
const pub = crypto.createPublicKey({ key: Buffer.from(PUBLIC_KEY_DER, 'base64'), format: 'der', type: 'spki' });
const b64u = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
const EDITION_FEATURES = { student: ['core', 'report'], team: ['core', 'sweep', 'compare', 'report'], professional: ['core', 'sweep', 'compare', 'report', 'export'] };

function verifyKey(key) {
  key = String(key || '').replace(/\s+/g, '');
  const parts = key.split('.');
  if (parts.length !== 3 || parts[0] !== 'BDS1') return { valid: false, reason: 'This is not a Brake Design Studio licence key.' };
  let ok = false;
  try { ok = crypto.verify('sha256', Buffer.from(parts[1]), { key: pub, dsaEncoding: 'ieee-p1363' }, b64u(parts[2])); } catch (e) { ok = false; }
  if (!ok) return { valid: false, reason: 'The licence key signature is not valid. Check that the key was copied completely.' };
  let lic;
  try { lic = JSON.parse(b64u(parts[1]).toString('utf8')); } catch (e) { return { valid: false, reason: 'The licence key is damaged.' }; }
  const mid = machineId();
  if (lic.mid && lic.mid !== '*' && lic.mid !== mid) return { valid: false, reason: `This licence is locked to machine ${lic.mid}. This computer is ${mid}.`, license: lic };
  const today = new Date().toISOString().slice(0, 10);
  const st = readJSON('state.json', {});
  if (st.lastSeen && today < st.lastSeen.slice(0, 10)) {
    const back = (new Date(st.lastSeen) - new Date()) / 864e5;
    if (back > 2) return { valid: false, reason: 'The system clock is earlier than the last time the software ran. Correct the date and time.', license: lic };
  }
  if (lic.exp && today > lic.exp) return { valid: false, reason: `This licence expired on ${lic.exp}.`, license: lic, expired: true };
  lic.features = lic.f || EDITION_FEATURES[lic.ed] || ['core'];
  const daysLeft = lic.exp ? Math.ceil((new Date(lic.exp + 'T23:59:59') - new Date()) / 864e5) : null;
  return { valid: true, license: lic, daysLeft };
}
function licenseStatus() {
  const stored = readJSON('licence.json', null);
  const mid = machineId();
  if (!stored || !stored.key) return { valid: false, activated: false, reason: 'No licence is activated on this computer.', machineId: mid };
  const r = verifyKey(stored.key);
  if (r.valid) { const st = readJSON('state.json', {}); st.lastSeen = new Date().toISOString(); writeJSON('state.json', st); }
  return Object.assign({ activated: true, machineId: mid, deactivateOnClose: !!stored.deactivateOnClose, activatedOn: stored.activatedOn }, r);
}

// ------------------------------------------------------------------ recent files
function recentList() { return readJSON('recent.json', []).filter(r => { try { return fs.existsSync(r.path); } catch (e) { return false; } }); }
function addRecent(p) {
  let list = readJSON('recent.json', []);
  const old = list.find(r => r.path === p);
  list = list.filter(r => r.path !== p);
  list.unshift({ path: p, name: path.basename(p).replace(/\.bds$/i, ''), pinned: old ? old.pinned : false, opened: new Date().toISOString() });
  const pinned = list.filter(r => r.pinned), rest = list.filter(r => !r.pinned).slice(0, 12);
  writeJSON('recent.json', [...pinned, ...rest]);
}

// ------------------------------------------------------------------ window
let win = null, allowClose = false;
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700, show: false, backgroundColor: '#f3f3f3',
    title: PRODUCT, icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', (e) => { if (!allowClose) { e.preventDefault(); win.webContents.send('close-request'); } });
  win.on('closed', () => { win = null; });
}

const single = app.requestSingleInstanceLock();
if (!single) app.quit();
app.on('second-instance', (e, argv) => {
  if (win) { if (win.isMinimized()) win.restore(); win.focus(); const f = argv.find(a => /\.bds$/i.test(a)); if (f) win.webContents.send('open-path', f); }
});
app.whenReady().then(() => { log(`start ${PRODUCT} ${app.getVersion()} ${process.platform}`); createWindow(); });
app.on('window-all-closed', () => {
  const stored = readJSON('licence.json', null);
  if (stored && stored.deactivateOnClose) { try { fs.unlinkSync(file('licence.json')); log('licence deactivated on close'); } catch (e) { } }
  app.quit();
});

// ------------------------------------------------------------------ IPC
const H = (ch, fn) => ipcMain.handle(ch, async (e, ...a) => { try { return await fn(...a); } catch (err) { log(`ipc ${ch} error ${err.message}`); return { error: err.message }; } });

H('app:info', () => ({
  product: PRODUCT, version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome,
  os: `${os.type()} ${os.release()} ${os.arch()}`, cpu: (os.cpus()[0] || {}).model, memGB: Math.round(os.totalmem() / 1e9), locale: app.getLocale(),
  userData: userDir(), supportEmail: SUPPORT_EMAIL, argvFile: process.argv.find(a => /\.bds$/i.test(a)) || null
}));
H('app:quit', () => { allowClose = true; app.quit(); });
H('app:log', (m) => { log('ui ' + m); return true; });
H('app:getLog', () => logLines.slice(-200).join('\n'));
H('app:zoom', (f) => { if (win) win.webContents.setZoomFactor(Math.min(1.6, Math.max(0.7, f))); return true; });
H('app:openExternal', (u) => { if (/^(https?|mailto):/.test(u)) shell.openExternal(u); return true; });
H('app:showLogFolder', () => shell.openPath(userDir()));

H('licence:status', () => licenseStatus());
H('licence:activate', (key) => {
  const r = verifyKey(key);
  if (!r.valid) { log('activation refused: ' + r.reason); return Object.assign({ machineId: machineId() }, r); }
  writeJSON('licence.json', { key: String(key).replace(/\s+/g, ''), activatedOn: new Date().toISOString(), deactivateOnClose: false });
  log(`licence activated ${r.license.id} ${r.license.ed}`);
  return licenseStatus();
});
H('licence:loadFile', async () => {
  const res = await dialog.showOpenDialog(win, { title: 'Load licence file', filters: [{ name: 'Licence file', extensions: ['bdslic', 'txt'] }], properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return null;
  const txt = fs.readFileSync(res.filePaths[0], 'utf8');
  let key = txt.trim(); try { const j = JSON.parse(txt); key = j.key || key; } catch (e) { }
  return key;
});
H('licence:deactivate', () => { try { fs.unlinkSync(file('licence.json')); } catch (e) { } log('licence deactivated'); return licenseStatus(); });
H('licence:setDeactivateOnClose', (v) => { const s = readJSON('licence.json', null); if (s) { s.deactivateOnClose = !!v; writeJSON('licence.json', s); } return true; });

H('settings:get', () => readJSON('settings.json', {}));
H('settings:set', (v) => { writeJSON('settings.json', v); return true; });

H('recent:list', () => recentList());
H('recent:pin', (p, pinned) => { const l = readJSON('recent.json', []); const r = l.find(x => x.path === p); if (r) r.pinned = !!pinned; writeJSON('recent.json', l); return recentList(); });
H('recent:remove', (p) => { writeJSON('recent.json', readJSON('recent.json', []).filter(x => x.path !== p)); return recentList(); });

H('file:open', async (p) => {
  if (!p) {
    const res = await dialog.showOpenDialog(win, { title: 'Open project', filters: [{ name: 'Brake Design Studio project', extensions: ['bds', 'json'] }], properties: ['openFile'] });
    if (res.canceled || !res.filePaths[0]) return null; p = res.filePaths[0];
  }
  const text = fs.readFileSync(p, 'utf8'); addRecent(p); log('open ' + p);
  return { path: p, text };
});
H('file:save', async (p, text, suggested) => {
  if (!p) {
    const res = await dialog.showSaveDialog(win, { title: 'Save project as', defaultPath: (suggested || 'Project') + '.bds', filters: [{ name: 'Brake Design Studio project', extensions: ['bds'] }] });
    if (res.canceled || !res.filePath) return null; p = res.filePath;
  }
  const tmp = p + '.tmp'; fs.writeFileSync(tmp, text, 'utf8'); fs.renameSync(tmp, p);
  addRecent(p); log('save ' + p);
  return { path: p };
});
H('file:export', async (name, data, kind) => {
  const ext = path.extname(name).slice(1) || 'txt';
  const res = await dialog.showSaveDialog(win, { title: 'Export', defaultPath: name, filters: [{ name: (kind || ext.toUpperCase()) + ' file', extensions: [ext] }] });
  if (res.canceled || !res.filePath) return null;
  if (typeof data === 'string' && data.startsWith('data:')) fs.writeFileSync(res.filePath, Buffer.from(data.split(',')[1], 'base64'));
  else fs.writeFileSync(res.filePath, data);
  log('export ' + res.filePath); return { path: res.filePath };
});
H('file:pdf', async (name) => {
  const res = await dialog.showSaveDialog(win, { title: 'Export PDF report', defaultPath: name, filters: [{ name: 'PDF document', extensions: ['pdf'] }] });
  if (res.canceled || !res.filePath) return null;
  const pdf = await win.webContents.printToPDF({
    pageSize: 'A4', printBackground: true, displayHeaderFooter: true, margins: { top: 0.6, bottom: 0.6, left: 0.55, right: 0.55 },
    headerTemplate: '<div></div>',
    footerTemplate: `<div style="font:8px Segoe UI,Arial;color:#666;width:100%;padding:0 14mm;display:flex;justify-content:space-between"><span>${PRODUCT}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`
  });
  fs.writeFileSync(res.filePath, pdf); log('pdf ' + res.filePath);
  shell.openPath(res.filePath);
  return { path: res.filePath };
});
H('clip:image', (dataUrl) => { clipboard.writeImage(nativeImage.createFromDataURL(dataUrl)); return true; });
H('clip:text', (t) => { clipboard.writeText(String(t)); return true; });
H('file:read', async () => {
  const res = await dialog.showOpenDialog(win, { title: 'Open baseline project', filters: [{ name: 'Brake Design Studio project', extensions: ['bds', 'json'] }], properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return null;
  return { path: res.filePaths[0], text: fs.readFileSync(res.filePaths[0], 'utf8') };
});
H('recovery:write', (text) => { fs.mkdirSync(userDir(), { recursive: true }); fs.writeFileSync(file('recovery.bds'), text); return true; });
H('recovery:read', () => { try { const st = fs.statSync(file('recovery.bds')); return { text: fs.readFileSync(file('recovery.bds'), 'utf8'), time: st.mtime.toISOString() }; } catch (e) { return null; } });
H('recovery:clear', () => { try { fs.unlinkSync(file('recovery.bds')); } catch (e) { } return true; });
