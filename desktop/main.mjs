// The game as a desktop program: a window of its own, showing the built game (dist/, made by `vite build`) from the
// disk, with no server and no network. The game itself is the same as in a browser.
//   npm run desktop
import { app, BrowserWindow, net, protocol, shell } from 'electron';
import { join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const DIST = join(import.meta.dirname, '..', 'dist');
// (The game's files are served under a scheme of their own, app://game/…: a page opened from file:// may load
// neither its modules nor its data, and keeps no storage.)
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const path = decodeURIComponent(new URL(request.url).pathname);
    const file = normalize(join(DIST, path.endsWith('/') ? `${path}index.html` : path));
    // (Nothing outside the game's own folder.)
    if (file !== DIST && !file.startsWith(DIST + sep)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  const win = new BrowserWindow({ width: 1600, height: 900, minWidth: 1024, minHeight: 640, title: 'Human craft', backgroundColor: '#020203', autoHideMenuBar: true, show: false });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  // (A link out of the game opens in the player's browser, not in the game's window.)
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  void win.loadURL('app://game/');
});
app.on('window-all-closed', () => app.quit());
