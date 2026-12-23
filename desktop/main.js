// Protop para computadora (Windows, Mac y Linux)
const { app, BrowserWindow, protocol, net, ipcMain, dialog, shell, Menu, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { pathToFileURL } = require('url');

const ICON = path.join(__dirname, '..', 'build', 'icon.png');
const BUILTIN = path.join(__dirname, '..', 'app');
const DATA = app.getPath('userData');
const BUNDLES = path.join(DATA, 'bundles');
const STATE = path.join(DATA, 'bundle.json');

protocol.registerSchemesAsPrivileged([{ scheme: 'protop', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

if (!app.requestSingleInstanceLock()) { app.quit(); }

const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
function readState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return null; } }
function writeState(s) { try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(s)); } catch (e) {} }

// ¿Qué versión de la app se abre? La descargada si es más nueva que la que vino con el instalador
function appRoot() {
  const s = readState();
  if (s && s.dir && fs.existsSync(path.join(s.dir, 'index.html')) && cmp(s.version, app.getVersion()) > 0) {
    if (s.pending) { s.tries = (s.tries || 0) + 1; if (s.tries > 2) { writeState(null); return BUILTIN; } writeState(s); }
    return s.dir;
  }
  return BUILTIN;
}
let ROOT = BUILTIN;

let splash = null, win = null, pendingFile = null;

function createSplash() {
  splash = new BrowserWindow({ width: 640, height: 400, frame: false, transparent: true, resizable: false, movable: true, alwaysOnTop: true, skipTaskbar: false, show: false, center: true, icon: ICON, backgroundColor: '#00000000',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true } });
  splash.loadURL('protop://app/splash.html');
  splash.once('ready-to-show', () => splash.show());
}
function createMain() {
  const wa = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({ width: Math.min(1500, wa.width), height: Math.min(940, wa.height), minWidth: 900, minHeight: 600, show: false, icon: ICON, backgroundColor: '#161616', title: 'Protop', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, spellcheck: false, backgroundThrottling: false } });
  win.loadURL('protop://app/index.html');
  const t0 = Date.now();
  win.once('ready-to-show', () => {
    const wait = Math.max(0, 3200 - (Date.now() - t0));
    setTimeout(() => {
      win.maximize(); win.show(); win.focus();
      if (splash && !splash.isDestroyed()) { splash.setAlwaysOnTop(false); setTimeout(() => splash && !splash.isDestroyed() && splash.close(), 150); }
      if (pendingFile) sendFile(pendingFile);
    }, wait);
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('protop://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.on('close', () => { if (splash && !splash.isDestroyed()) splash.close(); });
}
function protopFileIn(argv) { return argv.find((a) => /\.protop$/i.test(a) && fs.existsSync(a)); }
function sendFile(p) { try { const buf = fs.readFileSync(p); win.webContents.send('protop:open-file', { name: path.basename(p), data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) }); pendingFile = null; } catch (e) {} }

app.on('second-instance', (e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); const f = protopFileIn(argv); if (f) sendFile(f); } });
app.on('open-file', (e, p) => { e.preventDefault(); if (win && win.isVisible()) sendFile(p); else pendingFile = p; });

app.whenReady().then(() => {
  ROOT = appRoot();
  protocol.handle('protop', (req) => {
    const u = new URL(req.url); let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: 'Protop', submenu: [{ role: 'about', label: 'Acerca de Protop' }, { type: 'separator' }, { role: 'hide', label: 'Ocultar' }, { role: 'quit', label: 'Salir de Protop' }] },
      { label: 'Edición', submenu: [{ role: 'cut', label: 'Cortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Pegar' }, { role: 'selectAll', label: 'Seleccionar todo' }] },
      { label: 'Ventana', submenu: [{ role: 'minimize', label: 'Minimizar' }, { role: 'togglefullscreen', label: 'Pantalla completa' }] },
    ]));
  } else Menu.setApplicationMenu(null);
  pendingFile = protopFileIn(process.argv) || pendingFile;
  createSplash(); createMain(); setupInstallerUpdates();
});
app.on('window-all-closed', () => app.quit());

/* ---------- puente con la app ---------- */
ipcMain.handle('protop:version', () => app.getVersion());
ipcMain.handle('protop:save', async (e, { name, data }) => {
  const ext = path.extname(name).slice(1);
  const r = await dialog.showSaveDialog(win, { title: 'Guardar', defaultPath: path.join(app.getPath('downloads'), name), filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return r.filePath;
});
ipcMain.on('protop:open-external', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on('protop:app-ready', () => { const s = readState(); if (s && s.pending && path.resolve(s.dir) === path.resolve(ROOT)) { s.pending = false; s.tries = 0; writeState(s); } });
ipcMain.on('protop:restart', () => { app.relaunch(); app.exit(0); });

// Descarga el paquete nuevo de la app (el mismo que usa la tablet) y lo deja listo para el próximo inicio
function get(url, onData, depth = 0) {
  return new Promise((res, rej) => {
    https.get(url, { headers: { 'User-Agent': 'Protop' } }, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && depth < 6) { r.resume(); return res(get(new URL(r.headers.location, url).toString(), onData, depth + 1)); }
      if (r.statusCode !== 200) { r.resume(); return rej(new Error('HTTP ' + r.statusCode)); }
      const total = +r.headers['content-length'] || 0; const chunks = []; let got = 0;
      r.on('data', (c) => { chunks.push(c); got += c.length; if (total) onData(Math.round(got * 100 / total)); });
      r.on('end', () => res(Buffer.concat(chunks))); r.on('error', rej);
    }).on('error', rej);
  });
}
ipcMain.handle('protop:download-bundle', async (e, { url, version }) => {
  const buf = await get(url, (p) => e.sender.send('protop:bundle-progress', p));
  const dir = path.join(BUNDLES, version);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const AdmZip = require('adm-zip'); new AdmZip(buf).extractAllTo(dir, true);
  if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error('El paquete no trae la app');
  writeState({ version, dir, pending: true, tries: 0 });
  // borra paquetes viejos
  try { for (const d of fs.readdirSync(BUNDLES)) if (d !== version) fs.rmSync(path.join(BUNDLES, d), { recursive: true, force: true }); } catch (x) {}
  return true;
});

/* ---------- instaladores nuevos (cuando cambia el programa de base) ---------- */
function setupInstallerUpdates() {
  if (!app.isPackaged || process.platform === 'darwin') return;
  try {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.on('update-downloaded', (i) => {
      dialog.showMessageBox(win, { type: 'info', buttons: ['Reiniciar ahora', 'Después'], defaultId: 0, title: 'Protop', message: `Protop ${i.version} está listo`, detail: 'Se instalará al cerrar Protop, o reinicia ahora.' })
        .then((r) => { if (r.response === 0) autoUpdater.quitAndInstall(false, true); });
    });
    autoUpdater.on('error', () => {});
    autoUpdater.checkForUpdates().catch(() => {});
    setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 2 * 60 * 60 * 1000);
  } catch (e) {}
}
