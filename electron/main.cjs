const { app, BrowserWindow, dialog } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleLocalAgentRequest } = require('../server/localAgentHandler.cjs');
const { handleMultiProviderApi } = require('../server/multiProviderProxy.cjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml'
};

let mainWindow = null;
let localServer = null;

function startLocalServer() {
  const distDir = path.join(__dirname, '..', 'dist');

  return new Promise((resolve, reject) => {
    localServer = http.createServer(async (req, res) => {
      try {
        if ((req.url || '').startsWith('/api/')) {
          return await handleMultiProviderApi(req, res);
        }

        if ((req.url || '').startsWith('/local-agent/')) {
          req.url = req.url.replace(/^\/local-agent/, '');
          const handled = await handleLocalAgentRequest(req, res, async () => {
            const result = await dialog.showOpenDialog(mainWindow, {
              title: 'เลือกโฟลเดอร์ Workspace สำหรับ Essential AI Agent',
              properties: ['openDirectory', 'createDirectory']
            });
            return result.canceled ? '' : result.filePaths[0] || '';
          });
          if (handled !== false) return;
        }

        const reqPath = (req.url || '/').split('?')[0];
        let filePath = path.join(distDir, reqPath === '/' ? 'index.html' : reqPath);
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          filePath = path.join(distDir, 'index.html');
        }

        const ext = path.extname(filePath).toLowerCase();
        const fileData = fs.readFileSync(filePath);
        res.statusCode = 200;
        res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
        res.end(fileData);
      } catch (err) {
        res.statusCode = 500;
        res.end(err.message);
      }
    });

    const tryListen = (port) => {
      localServer.once('error', err => {
        if (err.code === 'EADDRINUSE' && port !== 0) {
          tryListen(0);
        } else {
          reject(err);
        }
      });
      localServer.listen(port, '127.0.0.1', () => {
        const addr = localServer.address();
        resolve(`http://127.0.0.1:${addr.port}`);
      });
    };
    tryListen(45921);
  });
}

async function createWindow() {
  const serverUrl = await startLocalServer();

  mainWindow = new BrowserWindow({
    title: 'Essential',
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#070a12',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL(serverUrl);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (localServer) localServer.close();
  if (process.platform !== 'darwin') app.quit();
});
