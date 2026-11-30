const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, spawn } = require('child_process');

const GITHUB_REPO = 'Newwee/Essential';
const DATA_DIR = path.join(process.env.APPDATA || path.join(os.homedir(), '.essential-ai'), 'Essential');
const DATA_FILE = path.join(DATA_DIR, 'essential-data.json');

function readPersistentData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8') || '{}');
  } catch {
    return {};
  }
}

function writePersistentData(patch) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const current = readPersistentData();
  const merged = { ...current, ...patch, _updatedAt: Date.now() };
  fs.writeFileSync(DATA_FILE, JSON.stringify(merged, null, 2), 'utf-8');
  return merged;
}

function getAppVersion() {
  try {
    const pkgPath = path.join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    return pkg.version || '2.0.0';
  } catch {
    return '2.0.0';
  }
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

let currentWorkspaceRoot = path.resolve(process.cwd());

function getWorkspaceRoot() {
  return currentWorkspaceRoot;
}

function setWorkspaceRoot(nextPath, createIfMissing = false) {
  const resolved = path.resolve(nextPath || process.cwd());
  if (createIfMissing && !fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`ไม่พบโฟลเดอร์: ${resolved}`);
  }
  currentWorkspaceRoot = resolved;
  return currentWorkspaceRoot;
}

function resolveSafeWritePath(relPath = '.') {
  const target = path.resolve(currentWorkspaceRoot, relPath || '.');
  if (target !== currentWorkspaceRoot && !target.startsWith(currentWorkspaceRoot + path.sep)) {
    throw new Error(`ไม่อนุญาตให้แก้ไข/สร้างนอกขอบเขต Workspace: ${relPath}`);
  }
  return target;
}

function resolveReadPath(inputPath = '.', allowExternal = true) {
  const target = path.resolve(currentWorkspaceRoot, inputPath || '.');
  const inside = target === currentWorkspaceRoot || target.startsWith(currentWorkspaceRoot + path.sep);
  if (!inside && !allowExternal) {
    throw new Error(`ไม่อนุญาตให้อ่านไฟล์นอกขอบเขต Workspace: ${inputPath}`);
  }
  return { target, isExternal: !inside };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 10 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function checkRobloxStudioProcess() {
  return new Promise(resolve => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq RobloxStudioBeta.exe', '/FO', 'CSV', '/NH'], (err, stdout) => {
      if (err || !stdout) return resolve({ running: false, pid: null });
      const line = stdout.split(/\r?\n/).find(l => l.toLowerCase().includes('robloxstudiobeta.exe'));
      if (!line) return resolve({ running: false, pid: null });
      const parts = line.split(',').map(s => s.replace(/^"|"$/g, '').trim());
      resolve({ running: true, pid: parts[1] || null });
    });
  });
}

async function probeMcpEndpoint(endpoint) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      signal: controller.signal
    });
    clearTimeout(timer);
    return res.ok || res.status === 400 || res.status === 405;
  } catch {
    clearTimeout(timer);
    return false;
  }
}

function pickFolderWindows() {
  return new Promise((resolve, reject) => {
    const psScript = `
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = 'เลือกโฟลเดอร์ Workspace สำหรับ Essential AI Agent'
$dialog.ShowNewFolderButton = $true
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
  Write-Output $dialog.SelectedPath
}
`;
    execFile('powershell', ['-NoProfile', '-STA', '-Command', psScript], (err, stdout) => {
      if (err) return reject(err);
      resolve((stdout || '').trim());
    });
  });
}

async function handleLocalAgentRequest(req, res, customFolderPicker = null) {
  try {
    const urlPath = (req.url || '').split('?')[0];

    if (urlPath === '/app-info' && req.method === 'GET') {
      return sendJson(res, 200, { version: getAppVersion(), repo: GITHUB_REPO, dataFile: DATA_FILE });
    }

    if (urlPath === '/storage' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, data: readPersistentData() });
    }

    if (urlPath === '/storage' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const saved = writePersistentData(body || {});
      return sendJson(res, 200, { ok: true, updatedAt: saved._updatedAt });
    }

    if (urlPath === '/check-update' && req.method === 'GET') {
      const currentVersion = getAppVersion();
      const headers = { 'User-Agent': 'Essential-AI-Updater', 'Accept': 'application/vnd.github+json' };

      let latestVersion = currentVersion;
      let releaseNotes = '';
      let downloadUrl = '';
      let htmlUrl = `https://github.com/${GITHUB_REPO}/releases`;

      const relRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, { headers });
      if (relRes.ok) {
        const rel = await relRes.json();
        latestVersion = (rel.tag_name || rel.name || currentVersion).replace(/^v/i, '');
        releaseNotes = rel.body || '';
        htmlUrl = rel.html_url || htmlUrl;
        const exeAsset = (rel.assets || []).find(a => /\.exe$/i.test(a.name || ''));
        if (exeAsset) downloadUrl = exeAsset.browser_download_url;
      } else {
        // Fallback: เช็กจาก package.json บน main branch ของ repo
        const pkgRes = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/package.json`, { headers });
        if (pkgRes.ok) {
          const remotePkg = await pkgRes.json();
          if (remotePkg?.version) latestVersion = String(remotePkg.version).replace(/^v/i, '');
        }
      }

      const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
      return sendJson(res, 200, {
        ok: true,
        repo: GITHUB_REPO,
        currentVersion,
        latestVersion,
        hasUpdate,
        releaseNotes,
        downloadUrl,
        htmlUrl
      });
    }

    if (urlPath === '/install-update' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { downloadUrl, htmlUrl } = body;

      if (downloadUrl && /\.exe(\?|$)/i.test(downloadUrl)) {
        const dlRes = await fetch(downloadUrl, { headers: { 'User-Agent': 'Essential-AI-Updater' } });
        if (!dlRes.ok) return sendJson(res, 502, { error: `ดาวน์โหลดตัวอัปเดตไม่สำเร็จ (HTTP ${dlRes.status})` });
        const buf = Buffer.from(await dlRes.arrayBuffer());
        const dest = path.join(os.tmpdir(), `Essential-Setup-${Date.now()}.exe`);
        fs.writeFileSync(dest, buf);

        // รันสคริปต์ปิด Essential -> ติดตั้งแบบ Silent (/S) ไม่ต้องกด Next -> เปิด Essential ใหม่อัตโนมัติ
        const psUpdater = `
Start-Sleep -Milliseconds 800
Get-Process -Name "Essential" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 500
Start-Process -FilePath "${dest.replace(/"/g, '""')}" -ArgumentList "/S" -Wait
$installedExe = Join-Path $env:LOCALAPPDATA "Programs\\Essential\\Essential.exe"
if (Test-Path $installedExe) {
  Start-Process -FilePath $installedExe
}
`;
        const psFile = path.join(os.tmpdir(), `essential-updater-${Date.now()}.ps1`);
        fs.writeFileSync(psFile, psUpdater, 'utf-8');
        const child = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', psFile], {
          detached: true,
          stdio: 'ignore'
        });
        child.unref();
        return sendJson(res, 200, {
          ok: true,
          mode: 'silent-installer',
          message: 'ดาวน์โหลดเสร็จแล้ว กำลังปิดและอัปเดตอัตโนมัติ (ไม่ต้องกด Next)...',
          path: dest
        });
      }

      const targetUrl = htmlUrl || `https://github.com/${GITHUB_REPO}/releases`;
      spawn('cmd', ['/c', 'start', '', targetUrl], { detached: true, stdio: 'ignore' }).unref();
      return sendJson(res, 200, { ok: true, mode: 'browser', message: 'เปิดหน้า GitHub Releases ในเบราว์เซอร์แล้ว' });
    }

    if (urlPath === '/workspace' && req.method === 'GET') {
      return sendJson(res, 200, { workspaceRoot: currentWorkspaceRoot });
    }

    if (urlPath === '/workspace' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const nextRoot = setWorkspaceRoot(body.workspaceRoot, Boolean(body.createIfMissing));
      return sendJson(res, 200, { workspaceRoot: nextRoot });
    }

    if (urlPath === '/pick-folder' && req.method === 'POST') {
      const chosen = customFolderPicker ? await customFolderPicker() : await pickFolderWindows();
      if (!chosen) return sendJson(res, 200, { cancelled: true, workspaceRoot: currentWorkspaceRoot });
      const nextRoot = setWorkspaceRoot(chosen, false);
      return sendJson(res, 200, { cancelled: false, workspaceRoot: nextRoot });
    }

    if (urlPath === '/roblox-check' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const proc = await checkRobloxStudioProcess();
      const candidates = [
        body.endpoint,
        'http://localhost:3002/mcp',
        'http://127.0.0.1:3002/mcp',
        'http://localhost:3000/mcp',
        'http://localhost:44755/mcp',
        'http://localhost:5874/mcp',
        'http://localhost:64989/mcp'
      ].filter(Boolean);

      let activeEndpoint = null;
      if (proc.running) {
        for (const ep of candidates) {
          if (await probeMcpEndpoint(ep)) {
            activeEndpoint = ep;
            break;
          }
        }
      }

      return sendJson(res, 200, {
        studioRunning: proc.running,
        studioPid: proc.pid,
        mcpConnected: Boolean(proc.running && activeEndpoint),
        activeEndpoint,
        message: !proc.running
          ? 'ยังไม่ได้เปิดโปรแกรม Roblox Studio (ไม่พบ RobloxStudioBeta.exe)'
          : activeEndpoint
            ? `เชื่อมต่อ Roblox Studio (PID ${proc.pid}) + MCP Bridge สำเร็จที่ ${activeEndpoint}`
            : `ตรวจพบ Roblox Studio เปิดอยู่ (PID ${proc.pid}) พร้อมใช้งาน (หากยังไม่เปิด MCP Bridge พอร์ต 3002 สามารถสั่ง Agent เขียนสคริปต์ .luau ลง Workspace ได้เลย)`
      });
    }

    if (urlPath === '/execute' && req.method === 'POST') {
      const { tool, args = {}, allowExternalRead = true } = await readJsonBody(req);

      if (tool === 'list_files') {
        const { target: dir, isExternal } = resolveReadPath(args.path || '.', allowExternalRead);
        if (!fs.existsSync(dir)) return sendJson(res, 404, { error: `ไม่พบโฟลเดอร์: ${args.path}` });
        const entries = fs
          .readdirSync(dir, { withFileTypes: true })
          .filter(e => !['node_modules', '.git', 'dist', 'release'].includes(e.name))
          .map(e => ({
            name: e.name,
            type: e.isDirectory() ? 'dir' : 'file',
            path: isExternal
              ? path.join(dir, e.name)
              : path.relative(currentWorkspaceRoot, path.join(dir, e.name)).replace(/\\/g, '/')
          }));
        return sendJson(res, 200, {
          ok: true,
          workspaceRoot: currentWorkspaceRoot,
          isExternal,
          entries,
          message: entries.length === 0 ? '(โฟลเดอร์ว่างเปล่า — ยังไม่มีไฟล์ใดๆ)' : undefined
        });
      }

      if (tool === 'create_folder') {
        if (!args.path) return sendJson(res, 400, { error: 'ต้องระบุชื่อหรือ path ของโฟลเดอร์' });
        const dirPath = resolveSafeWritePath(args.path);
        fs.mkdirSync(dirPath, { recursive: true });
        return sendJson(res, 200, { ok: true, message: `สร้างโฟลเดอร์ ${args.path} สำเร็จ`, path: args.path });
      }

      if (tool === 'read_file') {
        const { target: filePath, isExternal } = resolveReadPath(args.path, allowExternalRead);
        if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: `ไม่พบไฟล์: ${args.path}` });
        const content = fs.readFileSync(filePath, 'utf-8');
        return sendJson(res, 200, { ok: true, path: args.path, isExternal, content: content.slice(0, 100000) });
      }

      if (tool === 'write_file') {
        if (!args.path) return sendJson(res, 400, { error: 'ต้องระบุ path ของไฟล์' });
        const filePath = resolveSafeWritePath(args.path);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, String(args.content ?? ''), 'utf-8');
        return sendJson(res, 200, { ok: true, message: `สร้าง/เขียนไฟล์ ${args.path} สำเร็จ`, path: args.path });
      }

      if (tool === 'edit_file') {
        if (!args.path) return sendJson(res, 400, { error: 'ต้องระบุ path ของไฟล์' });
        const filePath = resolveSafeWritePath(args.path);
        if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: `ไม่พบไฟล์: ${args.path}` });
        const existing = fs.readFileSync(filePath, 'utf-8');
        if (!existing.includes(args.target || '')) {
          return sendJson(res, 400, { error: `ไม่พบข้อความเป้าหมายในไฟล์ ${args.path}` });
        }
        const updated = existing.replace(args.target, args.replacement ?? '');
        fs.writeFileSync(filePath, updated, 'utf-8');
        return sendJson(res, 200, { ok: true, message: `แก้ไขไฟล์ ${args.path} สำเร็จ`, path: args.path });
      }

      if (tool === 'delete_file') {
        if (!args.path) return sendJson(res, 400, { error: 'ต้องระบุ path ของไฟล์' });
        const filePath = resolveSafeWritePath(args.path);
        if (!fs.existsSync(filePath)) return sendJson(res, 404, { error: `ไม่พบไฟล์: ${args.path}` });
        fs.unlinkSync(filePath);
        return sendJson(res, 200, { ok: true, message: `ลบไฟล์ ${args.path} สำเร็จ`, path: args.path });
      }

      if (tool === 'run_command') {
        const cmd = String(args.command || '').trim();
        if (!cmd) return sendJson(res, 400, { error: 'ต้องระบุ command ที่ต้องการรัน' });
        const result = await new Promise(resolve => {
          execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd], { cwd: currentWorkspaceRoot, timeout: 45000 }, (err, stdout, stderr) => {
            const output = [stdout, stderr].filter(Boolean).join('\n').trim();
            if (err) {
              resolve({ ok: false, error: output || err.message });
            } else {
              resolve({ ok: true, message: output || '(รันคำสั่งสำเร็จ ไม่มีข้อความแสดงผล)' });
            }
          });
        });
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      return sendJson(res, 400, { error: `ไม่รู้จักเครื่องมือ: ${tool}` });
    }

    if (urlPath === '/mcp' && req.method === 'POST') {
      const { endpoint, method = 'tools/call', toolName, args = {} } = await readJsonBody(req);
      if (!endpoint) return sendJson(res, 400, { error: 'ไม่ได้ระบุ MCP Endpoint' });

      const proc = await checkRobloxStudioProcess();
      if (endpoint.includes('3002') || endpoint.includes('44755') || endpoint.includes('roblox')) {
        if (!proc.running) {
          return sendJson(res, 400, {
            ok: false,
            error: 'ไม่สามารถเรียก Roblox Studio MCP ได้: กรุณาเปิดโปรแกรม Roblox Studio ก่อน'
          });
        }
      }

      const rpcBody = {
        jsonrpc: '2.0',
        id: Date.now(),
        method,
        params: method === 'tools/call' ? { name: toolName, arguments: args } : args
      };

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const mcpRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(rpcBody),
          signal: controller.signal
        });
        clearTimeout(timer);
        const text = await mcpRes.text();
        let parsed;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { raw: text };
        }
        return sendJson(res, mcpRes.ok ? 200 : mcpRes.status, { ok: mcpRes.ok, data: parsed });
      } catch (err) {
        clearTimeout(timer);
        return sendJson(res, 502, {
          ok: false,
          error: `ไม่สามารถเชื่อมต่อ MCP Server (${endpoint}) ได้: ${err.message}`
        });
      }
    }

    return false;
  } catch (err) {
    sendJson(res, 500, { error: err.message });
    return true;
  }
}

module.exports = {
  getWorkspaceRoot,
  setWorkspaceRoot,
  handleLocalAgentRequest
};
