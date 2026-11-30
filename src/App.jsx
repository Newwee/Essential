import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Attachment01Icon, Globe02Icon } from '@hugeicons/core-free-icons';
import GradientWaves from './components/GradientWaves';
import NeonLogo from './components/NeonLogo';
import PromptBar from './components/PromptBar';
import ThoughtLine from './components/ThoughtLine';
import StatusMark from './components/StatusMark';
import { MODEL_CATEGORIES, PREVIEW_MODEL_IDS, getModelInfo, getTopModelsPerProvider } from './modelsData';
import { parseAgentActions, stripAgentToolBlocks, formatStreamingDisplay } from './agentParser';

const baseUrl = '/api/v1';
const envKey = typeof __ENV_API_KEY__ !== 'undefined' ? __ENV_API_KEY__ : '';
const MODAL_SPRING = { type: 'spring', stiffness: 360, damping: 30, mass: 0.85 };

const DEFAULT_SETTINGS = {
  enableWaves: true,
  waveSpeed: 0.32,
  waveQuality: 'low',
  neonInteractive: true,
  showThoughtLine: true,
  chatFontSize: 14.5,
  temperature: 0.7,
  maxTokens: 8192,
  allowExternalRead: true,
  autoScroll: true,
  enableToasts: true
};

const AGENT_MODES = [
  {
    id: 'general',
    label: '🤖 General Agent',
    desc: 'ผู้ช่วยอัจฉริยะรอบด้าน',
    prompt: 'คุณคือ Essential AI Agent ผู้ช่วยอัจฉริยะที่คิดวิเคราะห์เป็นระบบ ตอบภาษาไทยอย่างชัดเจน กระชับ และลงมือแก้ปัญหาให้ครบถ้วน'
  },
  {
    id: 'coder',
    label: '💻 Coding Agent',
    desc: 'เขียนโค้ด & แก้บั๊ก',
    prompt: 'คุณคือ Senior Software Engineer AI Agent เชี่ยวชาญการเขียนโค้ดระดับ Production, Refactor, Debug และออกแบบสถาปัตยกรรมระบบ อธิบายเป็นภาษาไทยชัดเจนพร้อมโค้ดที่ใช้งานได้จริง'
  },
  {
    id: 'analyst',
    label: '🔬 Deep Analyst',
    desc: 'วิเคราะห์เชิงลึก',
    prompt: 'คุณคือ Deep Research & Analysis AI Agent ที่วิเคราะห์ปัญหาเป็นขั้นเป็นตอน เปรียบเทียบทางเลือก ข้อดี-ข้อเสีย และสรุปประเด็นสำคัญอย่างเป็นระบบเป็นภาษาไทย'
  },
  {
    id: 'direct',
    label: '⚡ Direct Mode',
    desc: 'สั้น กระชับ ตรงจุด',
    prompt: 'คุณคือ AI Agent ที่ตอบตรงประเด็น กระชับ รวดเร็ว ไม่อ้อมค้อม และให้คำตอบที่นำไปใช้ได้ทันที'
  }
];

const PERMISSION_MODES = [
  { id: 'ask', label: '🛡️ ถามก่อนทุกครั้ง', desc: 'ขออนุญาตผู้ใช้ก่อนอ่าน/สร้าง/แก้ไขไฟล์และ MCP ทุกครั้ง' },
  { id: 'auto-read', label: '📖 อ่านอัตโนมัติ / เขียนขออนุญาต', desc: 'อ่านและดูรายชื่อไฟล์อัตโนมัติ แต่สร้าง/แก้ไข/ลบไฟล์ต้องกดอนุญาต' },
  { id: 'auto-workspace', label: '⚡ อัตโนมัติใน Workspace', desc: 'อนุญาตให้สร้างและแก้ไขไฟล์ในขอบเขต Workspace อัตโนมัติ' }
];

const DEFAULT_MCP_SERVERS = [
  {
    id: 'roblox-studio',
    name: 'Roblox Studio MCP',
    description: 'เชื่อมต่อกับ Roblox Studio เพื่อค้นหา Game Tree, อ่าน/แก้ไข Script Luau, รันโค้ด และดู Console',
    endpoint: 'http://localhost:3002/mcp',
    enabled: true,
    tools: ['search_game_tree', 'inspect_instance', 'script_read', 'multi_edit', 'execute_luau', 'get_console_output']
  }
];

function getTimeString() {
  return new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function maskKey(key) {
  if (!key || key.length <= 10) return '••••••••';
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}

function isQuotaOrAuthError(msg = '') {
  return /401|402|429|quota|insufficient|rate.?limit|credit|token|exceeded|unauthorized|invalid.?api.?key|billing|expired/i.test(String(msg));
}

function makeNewSession(workspacePath = '') {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'แชทใหม่',
    workspacePath,
    updatedAt: Date.now(),
    messages: []
  };
}

function buildAgentToolsPrompt(workspaceRoot, mcpServers, allowExternalRead) {
  const enabledMcps = mcpServers.filter(s => s.enabled);
  const mcpDesc = enabledMcps.length
    ? enabledMcps
        .map(
          s =>
            `- MCP Server "${s.id}" (${s.name}): tools = [${s.tools.join(', ')}]\n  วิธีเรียก: <agent_call tool="mcp_call" server="${s.id}" mcpTool="ชื่อ_tool">{"key":"value"}</agent_call>`
        )
        .join('\n')
    : '(ไม่มี MCP Server ที่เปิดใช้งาน)';

  const readScopeNote = allowExternalRead
    ? 'สำหรับการอ่าน/เช็กไฟล์ (list_files, read_file) สามารถระบุ Path เต็มเพื่อเช็กไฟล์ภายนอก Workspace ได้ แต่ห้ามสร้าง/แก้ไข/ลบไฟล์นอกโฟลเดอร์ Workspace โดยเด็ดขาด'
    : 'ห้ามเข้าถึงหรืออ่านไฟล์นอกโฟลเดอร์ Workspace โดยเด็ดขาด';

  return `คุณมีเครื่องมือ AI Agent สำหรับทำงานในโฟลเดอร์ Workspace ปัจจุบัน: "${workspaceRoot}"
วิธีเรียกใช้เครื่องมือให้ใช้ Tag รูปแบบนี้ (แนะนำให้เขียนไฟล์ด้วย <agent_write> เพราะไม่ต้อง escape โค้ด):
1. สร้าง/เขียนไฟล์ (ใน Workspace เท่านั้น):
<agent_write path="ชื่อไฟล์.py">
ใส่โค้ดจริงทั้งหมดตรงนี้ได้เลย
</agent_write>
2. ดูรายชื่อไฟล์: <agent_call tool="list_files" path="." />
3. สร้างโฟลเดอร์: <agent_call tool="create_folder" path="ชื่อโฟลเดอร์" />
4. อ่านไฟล์: <agent_call tool="read_file" path="ชื่อไฟล์หรือ Path เต็ม" />
5. ลบไฟล์: <agent_call tool="delete_file" path="ชื่อไฟล์" />
6. รันคำสั่งใน Workspace (เช่น npm install, pip install, python): <agent_call tool="run_command" command="คำสั่ง" />
7. แก้ไขไฟล์เดิม: \`\`\`agent-tool
{"tool": "edit_file", "args": {"path": "ชื่อไฟล์", "target": "ข้อความเดิม", "replacement": "ข้อความใหม่"}}
\`\`\`

MCP Servers ที่เชื่อมต่ออยู่:
${mcpDesc}

กฎสำคัญในการทำงานแบบ Agent:
- ${readScopeNote} และผู้ใช้จะเป็นผู้กดอนุญาตก่อนดำเนินการเสมอ
- สามารถเรียก <agent_write> หลายไฟล์พร้อมกันในข้อความเดียวได้เลย
- เมื่อระบบส่ง [ผลลัพธ์จากการทำงานของเครื่องมือ] กลับมา ให้วิเคราะห์ผลแล้วลงมือทำขั้นตอนถัดไปทันทีจนกว่างานจะเสร็จสมบูรณ์`;
}

const MarkdownContent = memo(function MarkdownContent({ content }) {
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !window.marked) return;

    window.marked.setOptions({
      highlight(code, lang) {
        if (window.hljs) {
          if (lang && window.hljs.getLanguage(lang)) {
            return window.hljs.highlight(code, { language: lang }).value;
          }
          return window.hljs.highlightAuto(code).value;
        }
        return code;
      },
      breaks: true
    });

    el.innerHTML = window.marked.parse(content || '');
    if (!el.innerText.trim() && (content || '').trim()) {
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = content;
      pre.appendChild(code);
      el.innerHTML = '';
      el.appendChild(pre);
    }
    el.querySelectorAll('pre').forEach(pre => {
      const codeEl = pre.querySelector('code');
      const langClass = Array.from(codeEl?.classList || []).find(c => c.startsWith('language-'));
      const lang = langClass ? langClass.replace('language-', '') : 'code';

      const header = document.createElement('div');
      header.className = 'code-header';
      header.innerHTML = `<span>${lang}</span><button class="copy-btn" type="button">คัดลอก</button>`;
      header.querySelector('.copy-btn').addEventListener('click', e => {
        navigator.clipboard.writeText(codeEl?.innerText || '');
        e.target.textContent = 'คัดลอกแล้ว!';
        setTimeout(() => {
          e.target.textContent = 'คัดลอก';
        }, 1500);
      });
      pre.insertBefore(header, codeEl);
    });
  }, [content]);

  return <div ref={containerRef} className="md-body" />;
});

function ToggleSwitch({ checked, onChange }) {
  return (
    <button type="button" className={`toggle-switch${checked ? ' on' : ''}`} onClick={() => onChange(!checked)} aria-pressed={checked}>
      <span className="toggle-knob" />
    </button>
  );
}

export default function App() {
  // Core States
  const [apiKey, setApiKey] = useState(() => envKey || localStorage.getItem('saved_ai_key') || '');
  const [apiKeyDraft, setApiKeyDraft] = useState(() => envKey || localStorage.getItem('saved_ai_key') || '');
  const [showKey, setShowKey] = useState(false);

  const [selectedModel, setSelectedModel] = useState(() => localStorage.getItem('saved_ai_model') || '');
  const [agentMode, setAgentMode] = useState(() => localStorage.getItem('saved_agent_mode') || 'general');
  const [permissionMode, setPermissionMode] = useState(() => localStorage.getItem('saved_permission_mode') || 'ask');
  const [workspaceRoot, setWorkspaceRoot] = useState('');
  const [workspaceDraft, setWorkspaceDraft] = useState('');
  const [newFolderName, setNewFolderName] = useState('');

  const [settings, setSettings] = useState(() => {
    try {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('essential_app_settings') || '{}') };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const [robloxStatus, setRobloxStatus] = useState({
    checking: false,
    studioRunning: false,
    studioPid: null,
    mcpConnected: false,
    message: 'กดปุ่มเพื่อตรวจสอบและเชื่อมต่อ Roblox Studio'
  });

  const [systemPrompt, setSystemPrompt] = useState(() => localStorage.getItem('saved_system_prompt') || '');
  const [systemPromptDraft, setSystemPromptDraft] = useState(() => localStorage.getItem('saved_system_prompt') || '');

  const [mcpServers, setMcpServers] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('essential_mcp_servers') || 'null');
      return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_MCP_SERVERS;
    } catch {
      return DEFAULT_MCP_SERVERS;
    }
  });
  const [newMcpName, setNewMcpName] = useState('');
  const [newMcpEndpoint, setNewMcpEndpoint] = useState('');

  const [savedKeysVault, setSavedKeysVault] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('saved_ai_keys_vault') || '[]');
    } catch {
      return [];
    }
  });
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyCategory, setNewKeyCategory] = useState('หลัก');
  const [newKeyValue, setNewKeyValue] = useState('');

  // Multi-Chat Sessions State
  const [sessions, setSessions] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('essential_chat_sessions') || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        return saved.map(s => ({
          ...s,
          messages: (s.messages || []).map(m => ({ ...m, streaming: false }))
        }));
      }
    } catch {}
    return [makeNewSession()];
  });
  const [activeSessionId, setActiveSessionId] = useState(() => localStorage.getItem('essential_active_session_id') || '');

  // Models Modal & Catalog State
  const [availableModels, setAvailableModels] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedModelId, setInspectedModelId] = useState(null);
  const [fetchStatus, setFetchStatus] = useState('pending');

  // Floating Windows & Sidebar State (null | 'models' | 'keys' | 'mcp' | 'settings')
  const [activeModal, setActiveModal] = useState(null);
  const [keysTab, setKeysTab] = useState('active-key');
  const [settingsTab, setSettingsTab] = useState('appearance'); // appearance | ai | data | updates
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem('essential_sidebar_collapsed') === 'true');

  // Streaming & Status
  const [isStreaming, setIsStreaming] = useState(false);
  const [appStatus, setAppStatus] = useState({ status: 'done', label: 'พร้อมใช้งาน' });
  const [toasts, setToasts] = useState([]);
  const [updateInfo, setUpdateInfo] = useState({
    currentVersion: '2.3.1',
    latestVersion: '2.3.1',
    hasUpdate: false,
    checking: false,
    installing: false,
    checkedOnce: false,
    downloadUrl: '',
    htmlUrl: 'https://github.com/Newwee/Essential/releases',
    releaseNotes: ''
  });

  const chatEndRef = useRef(null);
  const fetchAbortRef = useRef(null);
  const chatAbortRef = useRef(null);
  const fileInputRef = useRef(null);
  const fileResolveRef = useRef(null);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const storageLoadedRef = useRef(false);
  const [quickKeyName, setQuickKeyName] = useState('');

  const activeSession = useMemo(() => {
    return sessions.find(s => s.id === activeSessionId) || sessions[0];
  }, [sessions, activeSessionId]);

  const messages = activeSession?.messages || [];

  useEffect(() => {
    if (activeSession && activeSession.id !== activeSessionId) {
      setActiveSessionId(activeSession.id);
    }
  }, [activeSession, activeSessionId]);

  // Sync per-chat workspace folder with backend when switching sessions
  useEffect(() => {
    const sessPath = activeSession?.workspacePath;
    if (sessPath && sessPath !== workspaceRoot) {
      fetch('/local-agent/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceRoot: sessPath, createIfMissing: false })
      })
        .then(r => (r.ok ? r.json() : null))
        .then(data => {
          if (data?.workspaceRoot) {
            setWorkspaceRoot(data.workspaceRoot);
            setWorkspaceDraft(data.workspaceRoot);
          }
        })
        .catch(() => {});
    }
  }, [activeSession?.id]);

  // Save settings
  useEffect(() => {
    localStorage.setItem('essential_app_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('essential_sidebar_collapsed', String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  // Load persistent data from disk on startup (survives port changes & updates)
  useEffect(() => {
    fetch('/local-agent/storage')
      .then(r => (r.ok ? r.json() : null))
      .then(res => {
        const d = res?.data;
        if (d && typeof d === 'object') {
          if (Array.isArray(d.sessions) && d.sessions.length > 0) {
            setSessions(d.sessions.map(s => ({ ...s, messages: (s.messages || []).map(m => ({ ...m, streaming: false })) })));
          }
          if (d.activeSessionId) setActiveSessionId(d.activeSessionId);
          if (d.apiKey) {
            setApiKey(d.apiKey);
            setApiKeyDraft(d.apiKey);
          }
          if (Array.isArray(d.savedKeysVault)) setSavedKeysVault(d.savedKeysVault);
          if (d.selectedModel) setSelectedModel(d.selectedModel);
          if (d.agentMode) setAgentMode(d.agentMode);
          if (d.permissionMode) setPermissionMode(d.permissionMode);
          if (d.systemPrompt !== undefined) {
            setSystemPrompt(d.systemPrompt);
            setSystemPromptDraft(d.systemPrompt);
          }
          if (d.settings) setSettings(prev => ({ ...prev, ...d.settings }));
          if (Array.isArray(d.mcpServers) && d.mcpServers.length > 0) setMcpServers(d.mcpServers);
        }
      })
      .catch(() => {})
      .finally(() => {
        storageLoadedRef.current = true;
      });
  }, []);

  // Debounced persistence to both localStorage and disk file (essential-data.json)
  useEffect(() => {
    if (isStreaming) return undefined;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem('essential_chat_sessions', JSON.stringify(sessions));
        if (activeSession?.id) localStorage.setItem('essential_active_session_id', activeSession.id);
      } catch {}
      if (!storageLoadedRef.current) return;
      fetch('/local-agent/storage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessions,
          activeSessionId: activeSession?.id || '',
          apiKey,
          savedKeysVault,
          selectedModel,
          agentMode,
          permissionMode,
          systemPrompt,
          settings,
          mcpServers
        })
      }).catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [sessions, activeSession, isStreaming, apiKey, savedKeysVault, selectedModel, agentMode, permissionMode, systemPrompt, settings, mcpServers]);

  useEffect(() => {
    fetch('/local-agent/app-info')
      .then(r => (r.ok ? r.json() : null))
      .then(info => {
        if (info?.version) setUpdateInfo(prev => ({ ...prev, currentVersion: info.version }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    localStorage.setItem('essential_mcp_servers', JSON.stringify(mcpServers));
  }, [mcpServers]);

  useEffect(() => {
    fetch('/local-agent/workspace')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.workspaceRoot) {
          setWorkspaceRoot(data.workspaceRoot);
          setWorkspaceDraft(data.workspaceRoot);
        }
      })
      .catch(() => {});
  }, []);

  const showToast = useCallback(
    (message, type = 'info') => {
      if (!settings.enableToasts) return;
      const id = Date.now() + Math.random();
      setToasts(prev => [...prev, { id, message, type }]);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, 3200);
    },
    [settings.enableToasts]
  );

  useEffect(() => {
    if (settings.autoScroll) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeSession?.id, settings.autoScroll]);

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && activeModal) setActiveModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal]);

  const updateSetting = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const toggleSidebarDesktopOrMobile = () => {
    if (window.innerWidth <= 820) {
      setSidebarOpen(v => !v);
    } else {
      setSidebarCollapsed(v => !v);
    }
  };

  const updateSessionMessages = useCallback((sessionId, updater) => {
    setSessions(prev =>
      prev.map(s => {
        if (s.id !== sessionId) return s;
        const nextMessages = typeof updater === 'function' ? updater(s.messages) : updater;
        const firstUser = nextMessages.find(m => m.role === 'user');
        const nextTitle = firstUser
          ? firstUser.content.slice(0, 32) + (firstUser.content.length > 32 ? '…' : '')
          : 'แชทใหม่';
        return { ...s, title: nextTitle, updatedAt: Date.now(), messages: nextMessages };
      })
    );
  }, []);

  const setActiveWorkspacePath = (nextPath) => {
    setWorkspaceRoot(nextPath);
    setWorkspaceDraft(nextPath);
    if (activeSession) {
      setSessions(prev =>
        prev.map(s => (s.id === activeSession.id ? { ...s, workspacePath: nextPath } : s))
      );
    }
  };

  const createNewChat = () => {
    if (isStreaming) chatAbortRef.current?.abort();
    const fresh = makeNewSession(workspaceRoot);
    setSessions(prev => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setActiveModal(null);
    setSidebarOpen(false);
    showToast('สร้างห้องแชทใหม่แล้ว', 'success');
  };

  const selectSession = (id) => {
    if (isStreaming && id !== activeSession?.id) chatAbortRef.current?.abort();
    setActiveSessionId(id);
    setActiveModal(null);
    setSidebarOpen(false);
  };

  const deleteSession = (id, e) => {
    e.stopPropagation();
    if (isStreaming && id === activeSession?.id) chatAbortRef.current?.abort();
    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== id);
      if (remaining.length === 0) {
        const fresh = makeNewSession(workspaceRoot);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSession?.id) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
    showToast('ลบแชทเรียบร้อย', 'info');
  };

  const applyNewApiKey = (nextKey, announce = true) => {
    const trimmed = nextKey.trim();
    setApiKey(trimmed);
    setApiKeyDraft(trimmed);
    if (trimmed) localStorage.setItem('saved_ai_key', trimmed);
    else localStorage.removeItem('saved_ai_key');

    if (announce && trimmed && messages.length > 0 && activeSession) {
      updateSessionMessages(activeSession.id, prev => [
        ...prev,
        { id: Date.now(), role: 'system', content: 'เปลี่ยน API Key ใหม่แล้ว (ประวัติแชทยังอยู่ครบ)', time: getTimeString() }
      ]);
    }
  };

  const fetchModels = async (overrideKey) => {
    const keyToUse = (overrideKey ?? apiKey).trim();
    if (!keyToUse) {
      showToast('กรุณาใส่ API Key ก่อนดึงรายชื่อโมเดล', 'warning');
      setActiveModal('keys');
      setKeysTab('active-key');
      return;
    }

    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;
    setFetchStatus('running');
    setAppStatus({ status: 'running', label: 'กำลังดึงโมเดล...' });

    try {
      const res = await fetch(`${baseUrl}/models`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${keyToUse}` },
        signal: controller.signal
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);

      const models = (data.data || []).map(m => m.id).filter(Boolean);
      setAvailableModels(models);
      setFetchStatus('done');
      setAppStatus({ status: 'done', label: `พร้อมใช้งาน (${models.length})` });

      if (models.length > 0) {
        if (!selectedModel) {
          setSelectedModel(models[0]);
          localStorage.setItem('saved_ai_model', models[0]);
        }
        setInspectedModelId(selectedModel || models[0]);
      }
      showToast(`ดึงโมเดลสำเร็จ ${models.length} รายการ`, 'success');
    } catch (err) {
      if (err.name === 'AbortError') {
        setFetchStatus('cancelled');
        setAppStatus({ status: 'done', label: 'ยกเลิกการดึงโมเดล' });
        showToast('หยุดการดึงโมเดลแล้ว', 'info');
      } else {
        setFetchStatus('failed');
        setAppStatus({ status: 'failed', label: 'ดึงโมเดลล้มเหลว' });
        showToast(`ดึงโมเดลไม่สำเร็จ: ${err.message}`, 'error');
      }
    } finally {
      fetchAbortRef.current = null;
    }
  };

  const selectModelAndClose = (modelId) => {
    setSelectedModel(modelId);
    localStorage.setItem('saved_ai_model', modelId);
    showToast(`เลือกโมเดล: ${modelId}`, 'success');
    setActiveModal(null);
  };

  const categoryCounts = useMemo(() => {
    const counts = { all: availableModels.length, flagship: 0, fast: 0, uncen: 0, specialized: 0 };
    availableModels.forEach(id => {
      const info = getModelInfo(id);
      if (counts[info.category] !== undefined) counts[info.category]++;
    });
    return counts;
  }, [availableModels]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return availableModels
      .map(id => getModelInfo(id))
      .filter(info => {
        const matchCat = activeCategory === 'all' || info.category === activeCategory;
        const matchSearch =
          !q ||
          info.id.toLowerCase().includes(q) ||
          info.provider.toLowerCase().includes(q) ||
          info.summary.toLowerCase().includes(q);
        return matchCat && matchSearch;
      });
  }, [availableModels, activeCategory, searchQuery]);

  const inspectedInfo = useMemo(
    () => (inspectedModelId ? getModelInfo(inspectedModelId) : null),
    [inspectedModelId]
  );

  const promptBarModels = useMemo(() => {
    const topIds = getTopModelsPerProvider(availableModels, selectedModel);
    return topIds.map(id => {
      const info = getModelInfo(id);
      return { key: id, name: id, tag: MODEL_CATEGORIES[info.category]?.shortLabel || 'AI' };
    });
  }, [availableModels, selectedModel]);

  const handleAttach = () =>
    new Promise(resolve => {
      fileResolveRef.current = resolve;
      fileInputRef.current?.click();
    });

  const handleFileChange = e => {
    const files = Array.from(e.target.files || []).map(f => f.name);
    e.target.value = '';
    fileResolveRef.current?.(files.length ? files : null);
    fileResolveRef.current = null;
  };

  const expandSlashCommand = (rawText) => {
    const t = rawText.trim();
    if (t.startsWith('/summarize')) return `ช่วยสรุปใจความสำคัญของบทสนทนานี้ให้ชัดเจนเป็นข้อๆ:\n${t.slice(10).trim()}`;
    if (t.startsWith('/explain')) return `ช่วยอธิบายเรื่องนี้ทีละขั้นตอนแบบเข้าใจง่าย:\n${t.slice(8).trim()}`;
    if (t.startsWith('/compare')) return `ช่วยเปรียบเทียบข้อดี-ข้อเสียและความแตกต่างของ:\n${t.slice(8).trim()}`;
    if (t.startsWith('/draft')) return `ช่วยร่างโครงสร้างหรือโค้ดเริ่มต้นสำหรับ:\n${t.slice(6).trim()}`;
    if (t.startsWith('/tasks')) return `ช่วยแปลงหัวข้อนี้เป็นรายการ Action Plan / To-Do ที่ทำตามได้ทันที:\n${t.slice(6).trim()}`;
    return t;
  };

  const continueAgentAfterActions = async (sessionId, msgId, modelOverride = '') => {
    const sess = sessionsRef.current.find(s => s.id === sessionId);
    if (!sess) return;
    const msg = sess.messages.find(m => m.id === msgId);
    if (!msg || msg.continued || !msg.actions || msg.actions.length === 0) return;

    const stillWaiting = msg.actions.some(a => a.status === 'pending' || a.status === 'running');
    if (stillWaiting) return;

    const turnCount = msg.agentTurn || 1;
    if (turnCount >= 10) {
      showToast('Agent ทำงานครบ 10 รอบต่อเนื่องแล้ว (กดส่งข้อความต่อได้)', 'warning');
      return;
    }

    // Mark message as continued so it won't trigger twice
    updateSessionMessages(sessionId, prev =>
      prev.map(m => (m.id === msgId ? { ...m, continued: true } : m))
    );

    const resultsSummary = msg.actions
      .map(a => {
        const target = a.tool === 'mcp_call' ? `${a.server}:${a.mcpTool}` : a.args?.path || a.args?.command || '';
        const statusLabel = a.status === 'done' ? 'สำเร็จ' : a.status === 'cancelled' ? 'ผู้ใช้ปฏิเสธ' : 'ล้มเหลว';
        return `- ${a.tool}${target ? ` (${target})` : ''} [${statusLabel}]:\n${a.result || '(ไม่มีผลลัพธ์)'}`;
      })
      .join('\n\n');

    const feedbackPrompt = `[ผลลัพธ์จากการทำงานของเครื่องมือ]\n${resultsSummary}\n\nกรุณาดำเนินการขั้นตอนถัดไปทันที (เช่น สร้าง/แก้ไขไฟล์ด้วย write_file) จนกว่างานของผู้ใช้จะเสร็จสมบูรณ์ หากเสร็จสิ้นแล้วให้สรุปผลลัพธ์ให้ผู้ใช้ทราบ`;

    const historyForApi = sess.messages.filter(m => (m.role === 'user' || m.role === 'ai') && !m.isError);
    const toolFeedbackMsgId = Date.now();

    updateSessionMessages(sessionId, prev => [
      ...prev,
      {
        id: toolFeedbackMsgId,
        role: 'user',
        isToolResult: true,
        content: feedbackPrompt,
        time: getTimeString()
      }
    ]);

    await runAgentCompletion({
      targetSessionId: sessionId,
      historyMessages: historyForApi,
      userPromptText: feedbackPrompt,
      modelToUse: modelOverride || msg.model || selectedModel,
      effort: msg.effort || 'High',
      agentTurn: turnCount + 1
    });
  };

  const executeAgentAction = async (sessionId, msgId, action, { skipContinue = false } = {}) => {
    const updateAction = (patch) => {
      updateSessionMessages(sessionId, prev =>
        prev.map(m =>
          m.id === msgId
            ? { ...m, actions: (m.actions || []).map(a => (a.id === action.id ? { ...a, ...patch } : a)) }
            : m
        )
      );
    };

    updateAction({ status: 'running', result: 'กำลังดำเนินการ...' });

    try {
      if (action.tool === 'mcp_call') {
        const server = mcpServers.find(s => s.id === action.server);
        if (!server || !server.enabled) {
          throw new Error(`MCP Server "${action.server}" ไม่ได้เปิดใช้งาน`);
        }
        const res = await fetch('/local-agent/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: server.endpoint,
            method: 'tools/call',
            toolName: action.mcpTool,
            args: action.args
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'MCP call failed');
        updateAction({ status: 'done', result: JSON.stringify(data.data, null, 2) });
        showToast(`MCP (${action.mcpTool}) สำเร็จ`, 'success');
      } else {
        const res = await fetch('/local-agent/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tool: action.tool,
            args: action.args,
            allowExternalRead: settings.allowExternalRead
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Execution failed');
        const prefix = data.isExternal ? '[เช็กจากภายนอก Workspace]\n' : '';
        const listText = data.entries
          ? data.entries.length > 0
            ? data.entries.map(e => `${e.type === 'dir' ? '📁' : '📄'} ${e.path}`).join('\n')
            : data.message || '(โฟลเดอร์ว่างเปล่า — ยังไม่มีไฟล์ใดๆ)'
          : null;
        const resultText = prefix + (listText ?? data.message ?? data.content ?? 'สำเร็จ');
        updateAction({ status: 'done', result: resultText });
        showToast(data.message || `ทำงาน ${action.tool} สำเร็จ`, 'success');
      }
    } catch (err) {
      updateAction({ status: 'failed', result: err.message });
      showToast(`ล้มเหลว: ${err.message}`, 'error');
    }

    if (!skipContinue) {
      setTimeout(() => continueAgentAfterActions(sessionId, msgId), 80);
    }
  };

  const approveAllActions = async (sessionId, msgId, actions) => {
    const pending = actions.filter(a => a.status === 'pending');
    for (const act of pending) {
      await executeAgentAction(sessionId, msgId, act, { skipContinue: true });
    }
    setTimeout(() => continueAgentAfterActions(sessionId, msgId), 80);
  };

  const approveAllAndAutoInChat = async (sessionId, msgId, actions) => {
    setSessions(prev =>
      prev.map(s => (s.id === sessionId ? { ...s, autoApproveWorkspace: true } : s))
    );
    showToast('เปิดโหมดสร้าง/แก้ไขไฟล์อัตโนมัติในแชทนี้แล้ว', 'success');
    await approveAllActions(sessionId, msgId, actions);
  };

  const denyAgentAction = (sessionId, msgId, actionId) => {
    updateSessionMessages(sessionId, prev =>
      prev.map(m =>
        m.id === msgId
          ? {
              ...m,
              actions: (m.actions || []).map(a =>
                a.id === actionId ? { ...a, status: 'cancelled', result: 'ผู้ใช้ปฏิเสธการดำเนินการ' } : a
              )
            }
          : m
      )
    );
    showToast('ปฏิเสธคำสั่ง Agent แล้ว', 'info');
    setTimeout(() => continueAgentAfterActions(sessionId, msgId), 80);
  };

  const runAgentCompletion = async ({ targetSessionId, historyMessages, userPromptText, modelToUse, effort, agentTurn = 1 }) => {
    const aiMsgId = Date.now() + 1;
    const activeAgentObj = AGENT_MODES.find(a => a.id === agentMode) || AGENT_MODES[0];
    const toolsInstruction = buildAgentToolsPrompt(
      workspaceRoot || 'Current Workspace',
      mcpServers,
      settings.allowExternalRead
    );
    const combinedSystemPrompt = [activeAgentObj.prompt, systemPrompt, toolsInstruction].filter(Boolean).join('\n\n');

    const apiPayloadMessages = [
      { role: 'system', content: combinedSystemPrompt },
      ...historyMessages.map(m => ({ role: m.role === 'ai' ? 'assistant' : 'user', content: m.content })),
      { role: 'user', content: userPromptText }
    ];

    updateSessionMessages(targetSessionId, prev => [
      ...prev,
      {
        id: aiMsgId,
        role: 'ai',
        content: '',
        model: modelToUse,
        effort,
        time: getTimeString(),
        streaming: true,
        agentTurn,
        continued: false,
        actions: [],
        steps: [
          `วิเคราะห์คำสั่ง (${activeAgentObj.label})`,
          `โฟลเดอร์งาน: ${workspaceRoot || 'Workspace'}`,
          `เชื่อมต่อโมเดล ${modelToUse}`
        ]
      }
    ]);

    setIsStreaming(true);
    setAppStatus({ status: 'running', label: `Agent กำลังทำงาน (${modelToUse})` });
    const controller = new AbortController();
    chatAbortRef.current = controller;

    let fullReply = '';
    let sseBuffer = '';
    let receivedFirstToken = false;
    let rafPending = 0;
    let hitTokenLimit = false;

    const flushStreamingText = () => {
      rafPending = 0;
      const snapshot = fullReply;
      updateSessionMessages(targetSessionId, prev =>
        prev.map(m => (m.id === aiMsgId ? { ...m, content: snapshot } : m))
      );
    };

    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: modelToUse,
          messages: apiPayloadMessages,
          temperature: settings.temperature,
          max_tokens: settings.maxTokens,
          stream: true
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error?.message || `HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line.startsWith('data: ') && line !== 'data: [DONE]') {
            try {
              const parsed = JSON.parse(line.slice(6));
              if (parsed.choices?.[0]?.finish_reason === 'length') hitTokenLimit = true;
              const delta = parsed.choices?.[0]?.delta?.content || '';
              if (delta) {
                fullReply += delta;
                if (!receivedFirstToken) {
                  receivedFirstToken = true;
                  const snapshot = fullReply;
                  updateSessionMessages(targetSessionId, prev =>
                    prev.map(m =>
                      m.id === aiMsgId
                        ? {
                            ...m,
                            content: snapshot,
                            steps: [
                              `วิเคราะห์คำสั่ง (${activeAgentObj.label})`,
                              `โฟลเดอร์งาน: ${workspaceRoot || 'Workspace'}`,
                              `เชื่อมต่อโมเดล ${modelToUse}`,
                              'กำลังสังเคราะห์คำตอบ & คำสั่ง'
                            ]
                          }
                        : m
                    )
                  );
                } else if (!rafPending) {
                  rafPending = requestAnimationFrame(flushStreamingText);
                }
              }
            } catch {}
          }
        }
      }
      if (rafPending) cancelAnimationFrame(rafPending);

      if (hitTokenLimit) {
        fullReply += '\n\n⚠️ *(คำตอบถูกตัดเนื่องจากถึงขีดจำกัด Max Tokens — สามารถเพิ่มใน ตั้งค่า หรือพิมพ์ "ทำต่อ" ได้)*';
      }
      const parsedActions = parseAgentActions(fullReply);
      updateSessionMessages(targetSessionId, prev =>
        prev.map(m =>
          m.id === aiMsgId
            ? {
                ...m,
                content: fullReply || '(ไม่มีข้อความตอบกลับ)',
                streaming: false,
                actions: parsedActions,
                time: getTimeString()
              }
            : m
        )
      );
      setAppStatus({ status: 'done', label: 'พร้อมใช้งาน' });

      const currentSessionObj = sessionsRef.current.find(s => s.id === targetSessionId);
      const chatAutoWorkspace = Boolean(currentSessionObj?.autoApproveWorkspace);
      let ranAuto = false;
      for (const act of parsedActions) {
        const isReadTool = act.tool === 'list_files' || act.tool === 'read_file';
        const isWorkspaceTool = ['list_files', 'create_folder', 'read_file', 'write_file', 'edit_file', 'delete_file'].includes(act.tool);
        if (
          (chatAutoWorkspace && isWorkspaceTool) ||
          (permissionMode === 'auto-workspace' && isWorkspaceTool) ||
          (permissionMode === 'auto-read' && isReadTool)
        ) {
          ranAuto = true;
          await executeAgentAction(targetSessionId, aiMsgId, act, { skipContinue: true });
        }
      }
      if (ranAuto) {
        setTimeout(() => continueAgentAfterActions(targetSessionId, aiMsgId, modelToUse), 80);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        updateSessionMessages(targetSessionId, prev =>
          prev.map(m =>
            m.id === aiMsgId
              ? { ...m, content: fullReply || '(หยุดการสร้างคำตอบแล้ว)', streaming: false, time: getTimeString() }
              : m
          )
        );
        setAppStatus({ status: 'cancelled', label: 'หยุดสร้างคำตอบแล้ว' });
      } else {
        const quotaErr = isQuotaOrAuthError(err.message);
        updateSessionMessages(targetSessionId, prev =>
          prev.map(m =>
            m.id === aiMsgId
              ? {
                  ...m,
                  content: fullReply
                    ? `${fullReply}\n\n---\n⚠️ เกิดข้อผิดพลาด: ${err.message}`
                    : `เกิดข้อผิดพลาด: ${err.message}`,
                  isError: true,
                  isQuotaError: quotaErr,
                  streaming: false,
                  time: getTimeString()
                }
              : m
          )
        );
        setAppStatus({ status: 'failed', label: quotaErr ? 'API Key / Token หมด' : 'เกิดข้อผิดพลาด' });
        showToast(
          quotaErr
            ? 'API Key / Token หมดหรือใช้ไม่ได้ — ประวัติแชทยังอยู่ครบ สามารถเปลี่ยน Key แล้วกดทำงานต่อได้'
            : `เกิดข้อผิดพลาด: ${err.message}`,
          'error'
        );
      }
    } finally {
      setIsStreaming(false);
      chatAbortRef.current = null;
    }
  };

  const handleSend = async (rawText, { attachments = [], model, effort } = {}) => {
    const modelToUse = model?.key || selectedModel;
    const expanded = expandSlashCommand(rawText || '');
    const contentText = attachments.length
      ? `${expanded}\n\n[ไฟล์แนบ: ${attachments.join(', ')}]`
      : expanded;

    if (!contentText.trim()) return;
    if (!apiKey) {
      showToast('กรุณาใส่ API Key ก่อนเริ่มแชท', 'warning');
      setActiveModal('keys');
      setKeysTab('active-key');
      return;
    }
    if (!modelToUse) {
      showToast('กรุณาเลือกโมเดลก่อนส่งข้อความ', 'warning');
      setActiveModal('models');
      return;
    }

    const targetSessionId = activeSession.id;
    const historyForApi = messages.filter(m => (m.role === 'user' || m.role === 'ai') && !m.isError);
    const userMsgId = Date.now();

    updateSessionMessages(targetSessionId, prev => [
      ...prev,
      { id: userMsgId, role: 'user', content: contentText, time: getTimeString() }
    ]);

    await runAgentCompletion({
      targetSessionId,
      historyMessages: historyForApi,
      userPromptText: contentText,
      modelToUse,
      effort
    });
  };

  const handleRegenerate = async (aiMsgIndex) => {
    if (isStreaming || !activeSession) return;
    if (!apiKey || !selectedModel) return;

    const msgsBefore = messages.slice(0, aiMsgIndex);
    const lastUserIdx = [...msgsBefore].reverse().findIndex(m => m.role === 'user' && !m.isToolResult);
    if (lastUserIdx === -1) return;

    const actualUserIdx = msgsBefore.length - 1 - lastUserIdx;
    const userMsg = messages[actualUserIdx];
    const historyBeforeUser = messages.slice(0, actualUserIdx).filter(m => (m.role === 'user' || m.role === 'ai') && !m.isError);

    updateSessionMessages(activeSession.id, messages.slice(0, aiMsgIndex));

    await runAgentCompletion({
      targetSessionId: activeSession.id,
      historyMessages: historyBeforeUser,
      userPromptText: userMsg.content,
      modelToUse: selectedModel,
      effort: 'High'
    });
  };

  const checkAppUpdate = async () => {
    setUpdateInfo(prev => ({ ...prev, checking: true }));
    try {
      const res = await fetch('/local-agent/check-update');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เช็กอัปเดตไม่สำเร็จ');
      setUpdateInfo(prev => ({
        ...prev,
        checking: false,
        checkedOnce: true,
        currentVersion: data.currentVersion || prev.currentVersion,
        latestVersion: data.latestVersion || prev.latestVersion,
        hasUpdate: Boolean(data.hasUpdate),
        downloadUrl: data.downloadUrl || '',
        htmlUrl: data.htmlUrl || prev.htmlUrl,
        releaseNotes: data.releaseNotes || ''
      }));
      if (data.hasUpdate) {
        showToast(`พบอัปเดตใหม่ v${data.latestVersion} บน GitHub!`, 'success');
      } else {
        showToast(`คุณใช้งานเวอร์ชันล่าสุดแล้ว (v${data.currentVersion})`, 'info');
      }
    } catch (err) {
      setUpdateInfo(prev => ({ ...prev, checking: false }));
      showToast(`เช็กอัปเดตไม่สำเร็จ: ${err.message}`, 'error');
    }
  };

  const installAppUpdate = async () => {
    setUpdateInfo(prev => ({ ...prev, installing: true }));
    try {
      const res = await fetch('/local-agent/install-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ downloadUrl: updateInfo.downloadUrl, htmlUrl: updateInfo.htmlUrl })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'อัปเดตไม่สำเร็จ');
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setUpdateInfo(prev => ({ ...prev, installing: false }));
    }
  };

  const cyclePermissionMode = () => {
    const idx = PERMISSION_MODES.findIndex(p => p.id === permissionMode);
    const next = PERMISSION_MODES[(idx + 1) % PERMISSION_MODES.length];
    setPermissionMode(next.id);
    localStorage.setItem('saved_permission_mode', next.id);
    showToast(`โหมดสิทธิ์ Agent: ${next.label}`, 'info');
  };

  const currentPermObj = PERMISSION_MODES.find(p => p.id === permissionMode) || PERMISSION_MODES[0];
  const enabledMcpCount = mcpServers.filter(s => s.enabled).length;

  const autoConnectRobloxStudio = async () => {
    const robloxSrv = mcpServers.find(s => s.id === 'roblox-studio');
    setRobloxStatus(prev => ({ ...prev, checking: true, message: 'กำลังตรวจสอบ Roblox Studio...' }));
    try {
      const res = await fetch('/local-agent/roblox-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: robloxSrv?.endpoint })
      });
      const data = await res.json();
      setRobloxStatus({
        checking: false,
        studioRunning: Boolean(data.studioRunning),
        studioPid: data.studioPid || null,
        mcpConnected: Boolean(data.mcpConnected),
        message: data.message || 'ตรวจสอบเสร็จสิ้น'
      });
      if (data.mcpConnected && data.activeEndpoint) {
        setMcpServers(prev =>
          prev.map(s => (s.id === 'roblox-studio' ? { ...s, enabled: true, endpoint: data.activeEndpoint } : s))
        );
        showToast(data.message, 'success');
      } else if (data.studioRunning) {
        showToast(data.message, 'warning');
      } else {
        showToast(data.message, 'error');
      }
    } catch (err) {
      setRobloxStatus({
        checking: false,
        studioRunning: false,
        studioPid: null,
        mcpConnected: false,
        message: `ตรวจสอบไม่สำเร็จ: ${err.message}`
      });
      showToast(err.message, 'error');
    }
  };

  const pickWorkspaceFolder = async () => {
    try {
      const res = await fetch('/local-agent/pick-folder', { method: 'POST' });
      const data = await res.json();
      if (!data.cancelled && data.workspaceRoot) {
        setActiveWorkspacePath(data.workspaceRoot);
        showToast(`เปลี่ยนโฟลเดอร์ทำงานเป็น ${data.workspaceRoot}`, 'success');
      }
    } catch (err) {
      showToast(`เลือกโฟลเดอร์ไม่สำเร็จ: ${err.message}`, 'error');
    }
  };

  const createFolderInWorkspace = async () => {
    const name = newFolderName.trim();
    if (!name) return showToast('กรุณากรอกชื่อโฟลเดอร์ที่ต้องการสร้าง', 'warning');
    try {
      const res = await fetch('/local-agent/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'create_folder', args: { path: name } })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'สร้างโฟลเดอร์ไม่สำเร็จ');
      setNewFolderName('');
      showToast(data.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const exportCurrentChat = (format = 'md') => {
    if (!activeSession || messages.length === 0) return showToast('ยังไม่มีข้อความในแชทนี้', 'warning');
    const content =
      format === 'json'
        ? JSON.stringify(activeSession, null, 2)
        : `# ${activeSession.title}\n\n` +
          messages.map(m => `### ${m.role.toUpperCase()} (${m.time})\n${m.content}`).join('\n\n---\n\n');
    const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeSession.title.replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_')}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`ส่งออกแชทเป็น .${format} แล้ว`, 'success');
  };

  return (
    <>
      <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleFileChange} />

      {settings.enableWaves && (
        <div className="bg-waves-layer">
          <GradientWaves
            horizonColor="#5227FF"
            waveColor="#FF9FFC"
            crestColor="#FFFFFF"
            speed={settings.waveSpeed}
            amplitude={2.0}
            relief={1}
            lightAngle={120}
            mouseInteraction
            swellOnClick
            quality={settings.waveQuality}
            dpr={1.5}
          />
        </div>
      )}
      <div className="bg-scrim" />

      <div className="toast-container">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 24, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className={`toast ${t.type}`}
            >
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="app-shell">
        {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

        <aside className={`sidebar${sidebarOpen ? ' open' : ''}${sidebarCollapsed ? ' collapsed' : ''}`}>
          <div className="sidebar-header">
            <div className="sidebar-neon-wrap" onClick={() => setActiveModal(null)} title="Essential AI Agent">
              <NeonLogo
                text="Essential"
                colors={['#ffc9f4', '#ea6fe0', '#d351b6', '#a6f3fa', '#6fd6f7', '#5aaef0', '#2b4bb8', '#121646']}
                baseColor="#a855f7"
                heat={0.5}
                radius={1.5}
                softness={0.25}
                swell={0.1}
                idle={settings.neonInteractive ? 'drift' : 'none'}
                interactive={settings.neonInteractive}
                speed={2}
                scale={0.82}
                fontWeight={700}
                igniteOnClick={settings.neonInteractive}
              />
            </div>
            <button
              className="icon-btn"
              onClick={() => (window.innerWidth <= 820 ? setSidebarOpen(false) : setSidebarCollapsed(true))}
              title="ซ่อนแถบเมนูด้านข้าง"
            >
              ◀
            </button>
          </div>

          <nav className="sidebar-nav">
            <button className="new-chat-btn" onClick={createNewChat}>
              <span>✨</span>
              <span>+ สร้างแชทใหม่</span>
            </button>

            <div className="nav-section-label">เมนูหลัก</div>
            <button
              className={`nav-item${activeModal === 'models' ? ' active' : ''}`}
              onClick={() => {
                setActiveModal('models');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon">🧠</span>
              <span className="nav-label">เลือกโมเดล</span>
              <span className="nav-badge">{availableModels.length}</span>
            </button>
            <button
              className={`nav-item${activeModal === 'mcp' ? ' active' : ''}`}
              onClick={() => {
                setActiveModal('mcp');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon">🔌</span>
              <span className="nav-label">MCP & ขอบเขตงาน</span>
              <span className="nav-badge">{enabledMcpCount}</span>
            </button>
            <button
              className={`nav-item${activeModal === 'keys' ? ' active' : ''}`}
              onClick={() => {
                setActiveModal('keys');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon">🔑</span>
              <span className="nav-label">จัดการ API Key</span>
              <StatusMark status={apiKey ? 'done' : 'failed'} size={15} strike={false} />
            </button>
            <button
              className={`nav-item${activeModal === 'settings' ? ' active' : ''}`}
              onClick={() => {
                setActiveModal('settings');
                setSidebarOpen(false);
              }}
            >
              <span className="nav-icon">⚙️</span>
              <span className="nav-label">ตั้งค่าทั้งหมด</span>
            </button>
          </nav>

          <div className="sidebar-sessions">
            <div className="nav-section-label">ประวัติแชท ({sessions.length})</div>
            <AnimatePresence initial={false}>
              {sessions.map(sess => (
                <motion.div
                  key={sess.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.16 }}
                  className={`session-item${sess.id === activeSession?.id && activeModal === null ? ' active' : ''}`}
                  onClick={() => selectSession(sess.id)}
                >
                  <span>💬</span>
                  <span className="session-title">{sess.title}</span>
                  <button className="session-del" title="ลบแชทนี้" onClick={e => deleteSession(sess.id, e)}>✕</button>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <div className="sidebar-footer">
            <div className="active-model-card" onClick={() => setActiveModal('models')} title="คลิกเพื่อเปิดหน้าต่างเลือกโมเดล">
              <div className="amc-label">โมเดลที่ใช้งานอยู่</div>
              <div className="amc-name">{selectedModel || 'ยังไม่ได้เลือกโมเดล'}</div>
              <div className="amc-hint">คลิกเพื่อเปลี่ยนหรือดูรายละเอียด →</div>
            </div>

            <div className="status-box">
              <StatusMark status={appStatus.status} label={appStatus.label} size={16} fontSize={12.5} strike={false} />
              <button
                className="msg-action-btn"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => {
                  setActiveModal('settings');
                  setSettingsTab('updates');
                  checkAppUpdate();
                }}
                title="เช็กอัปเดตจาก GitHub (Newwee/Essential)"
              >
                {updateInfo.hasUpdate ? `⬆️ v${updateInfo.latestVersion}` : `v${updateInfo.currentVersion} 🔄`}
              </button>
            </div>
          </div>
        </aside>

        <div className="main-wrapper">
          <header className="view-topbar">
            <div className="topbar-left">
              <button
                className="icon-btn"
                onClick={toggleSidebarDesktopOrMobile}
                title={sidebarCollapsed ? 'แสดงแถบเมนูด้านข้าง' : 'ซ่อนแถบเมนูด้านข้าง'}
              >
                {sidebarCollapsed ? '☰' : '◧'}
              </button>
              <h2>{activeSession?.title || 'Essential AI Agent'}</h2>
            </div>
            <div className="topbar-actions">
              <button className="perm-badge-btn" onClick={cyclePermissionMode} title={currentPermObj.desc}>
                {currentPermObj.label}
              </button>
              <button className="btn btn-secondary" onClick={() => setActiveModal('mcp')} title="ตั้งค่า MCP & Workspace">
                🔌 MCP ({enabledMcpCount})
              </button>
              <button className="pill-btn" onClick={() => setActiveModal('models')} title="เปิดหน้าต่างเลือกโมเดล">
                <span className="pill-dot" />
                <span>{selectedModel || 'เลือกโมเดล'}</span>
                <span className="pill-chevron">▾</span>
              </button>
              <button className="icon-btn" onClick={() => setActiveModal('settings')} title="ตั้งค่าทั้งหมด">
                ⚙️
              </button>
              <button className="btn btn-ghost" onClick={createNewChat} title="สร้างห้องแชทใหม่">
                ✨ แชทใหม่
              </button>
            </div>
          </header>

          {/* Direct Folder Path Selector Strip inside Chat */}
          <div className="workspace-strip">
            <div className="ws-left">
              <span className="ws-label">📁 โฟลเดอร์ทำงานแชทนี้:</span>
              <span className="ws-path" title={workspaceRoot || 'กำลังโหลด...'}>
                {workspaceRoot || 'กำลังโหลด Path...'}
              </span>
            </div>
            <div className="ws-actions">
              <button
                className="ws-btn"
                onClick={() => {
                  if (!activeSession) return;
                  const nextVal = !activeSession.autoApproveWorkspace;
                  setSessions(prev =>
                    prev.map(s => (s.id === activeSession.id ? { ...s, autoApproveWorkspace: nextVal } : s))
                  );
                  showToast(nextVal ? 'เปิดสร้างไฟล์อัตโนมัติในแชทนี้แล้ว' : 'กลับเป็นโหมดถามก่อนสร้างไฟล์', 'info');
                }}
                title="ให้ Agent สร้าง/แก้ไขไฟล์ในโฟลเดอร์นี้ได้อัตโนมัติโดยไม่ต้องกดอนุญาตซ้ำ"
              >
                {activeSession?.autoApproveWorkspace ? '⚡ อัตโนมัติในแชทนี้: เปิด' : '🛡️ ถามก่อนสร้างไฟล์'}
              </button>
              <button className="ws-btn" onClick={pickWorkspaceFolder} title="เลือก Folder Path ที่จะให้ Agent ทำงาน">
                📂 เลือก Folder Path...
              </button>
              <button
                className="ws-btn"
                onClick={() => updateSetting('allowExternalRead', !settings.allowExternalRead)}
                title="อนุญาตให้อ่าน/เช็กไฟล์นอกโฟลเดอร์ได้ (แต่ห้ามแก้ไข/สร้างนอกโฟลเดอร์)"
              >
                {settings.allowExternalRead ? '📖 เช็กนอก Path: เปิด' : '🔒 เฉพาะใน Path'}
              </button>
            </div>
          </div>

          <main className="chat-container" style={{ fontSize: `${settings.chatFontSize}px` }}>
            {messages.length === 0 ? (
              <motion.div
                key={activeSession?.id}
                className="welcome-card"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3 }}
              >
                <div className="welcome-neon-wrap">
                  <NeonLogo
                    text="Essential"
                    colors={['#ffc9f4', '#ea6fe0', '#d351b6', '#a6f3fa', '#6fd6f7', '#5aaef0', '#2b4bb8', '#121646']}
                    baseColor="#a855f7"
                    heat={0.5}
                    radius={1.5}
                    softness={0.25}
                    swell={0.1}
                    idle={settings.neonInteractive ? 'drift' : 'none'}
                    interactive={settings.neonInteractive}
                    speed={2}
                    scale={0.78}
                    fontWeight={700}
                    igniteOnClick={settings.neonInteractive}
                  />
                </div>
                <p>
                  AI Agent Workspace ที่เลือก <strong>Folder Path</strong> ทำงานเฉพาะจุดได้ (สร้าง/แก้ไขเฉพาะใน Path ที่เลือก แต่เช็กข้อมูลที่อื่นได้) พร้อม <strong>Roblox Studio MCP</strong>
                </p>

                <div className="agent-modes-row">
                  {AGENT_MODES.map(mode => (
                    <button
                      key={mode.id}
                      className={`agent-mode-pill${agentMode === mode.id ? ' active' : ''}`}
                      onClick={() => {
                        setAgentMode(mode.id);
                        localStorage.setItem('saved_agent_mode', mode.id);
                        showToast(`เปลี่ยนโหมดเป็น ${mode.label}`, 'info');
                      }}
                      title={mode.desc}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                <div className="welcome-steps">
                  <div className="w-step" onClick={pickWorkspaceFolder}>
                    <span className="w-num">1</span>
                    <div>
                      <strong>เลือก Folder Path</strong>
                      <small>กำหนดโฟลเดอร์ที่ให้ Agent ทำงาน</small>
                    </div>
                  </div>
                  <div className="w-step" onClick={() => setActiveModal('models')}>
                    <span className="w-num">2</span>
                    <div>
                      <strong>เลือกโมเดล</strong>
                      <small>หน้าต่างลอยพร้อมคำอธิบายไทย</small>
                    </div>
                  </div>
                  <div className="w-step" onClick={() => setActiveModal('settings')}>
                    <span className="w-num">3</span>
                    <div>
                      <strong>ตั้งค่าครบชุด</strong>
                      <small>ปรับกราฟิก, AI, ส่งออกแชท, อัปเดต</small>
                    </div>
                  </div>
                </div>

                <div className="quick-prompts">
                  <span className="qp-label">ลองสั่ง Agent ด่วน:</span>
                  <button className="qp-chip" onClick={() => handleSend('ช่วยดูรายชื่อไฟล์ในโฟลเดอร์ Workspace นี้ให้หน่อย')}>
                    📁 ดูไฟล์ในโฟลเดอร์นี้
                  </button>
                  <button className="qp-chip" onClick={() => handleSend('ช่วยสร้างไฟล์ hello_agent.txt ใน Workspace พร้อมเขียนข้อความทักทายภาษาไทย')}>
                    📝 สร้างไฟล์ทดสอบ
                  </button>
                  <button className="qp-chip" onClick={() => handleSend('ช่วยใช้ Roblox Studio MCP ค้นหา Script ใน ServerScriptService ให้หน่อย')}>
                    🎮 สั่งงาน Roblox Studio MCP
                  </button>
                </div>
              </motion.div>
            ) : (
              messages.map((msg, idx) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`message ${msg.isToolResult ? 'system' : msg.role}`}
                >
                  {msg.isToolResult ? (
                    <div className="bubble">⚙️ ส่งผลลัพธ์เครื่องมือให้ Agent ดำเนินการต่อแล้ว • {msg.time}</div>
                  ) : msg.role === 'system' ? (
                    <div className="bubble">{msg.content} • {msg.time}</div>
                  ) : msg.role === 'user' ? (
                    <>
                      <div className="msg-header">YOU • {msg.time}</div>
                      <div className="bubble" style={{ fontSize: `${settings.chatFontSize}px` }}>{msg.content}</div>
                    </>
                  ) : (
                    <>
                      <div className="msg-header">
                        <span>ESSENTIAL AGENT ({msg.model})</span>
                        <span>• {msg.time}</span>
                      </div>
                      <div className="bubble" style={{ fontSize: `${settings.chatFontSize}px` }}>
                        {settings.showThoughtLine && (
                          <div className="ai-thought-wrap">
                            <ThoughtLine
                              working={msg.streaming}
                              steps={msg.steps}
                              label="Agent กำลังคิดและดำเนินการ…"
                              doneLabel="ดำเนินการเสร็จใน"
                              glyph="sparkle"
                              fontSize={14}
                              color="#e2e8f0"
                              glyphColor="#c084fc"
                              collapsible
                              collapseOnSettle
                              showTimer
                            />
                          </div>
                        )}
                        {msg.content ? (
                          msg.streaming ? (
                            <div style={{ whiteSpace: 'pre-wrap' }}>{formatStreamingDisplay(msg.content) || 'กำลังเตรียมคำตอบ...'} ▍</div>
                          ) : (
                            (() => {
                              const visibleText = stripAgentToolBlocks(msg.content, Boolean(msg.actions && msg.actions.length > 0));
                              return visibleText ? <MarkdownContent content={visibleText} /> : null;
                            })()
                          )
                        ) : null}

                        {!msg.streaming && msg.actions && msg.actions.length > 0 && (
                          <div className="agent-actions-stack">
                            {msg.actions.filter(a => a.status === 'pending').length >= 1 && (
                              <div className="aac-buttons" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                <button
                                  className="btn btn-primary"
                                  disabled={isStreaming}
                                  onClick={() => approveAllAndAutoInChat(activeSession.id, msg.id, msg.actions)}
                                  title="อนุญาตและให้สร้าง/แก้ไขไฟล์ในแชทนี้ต่ออัตโนมัติโดยไม่ต้องกดซ้ำ"
                                >
                                  ⚡ อนุญาต & ทำอัตโนมัติในแชทนี้
                                </button>
                                {msg.actions.filter(a => a.status === 'pending').length >= 2 && (
                                  <button
                                    className="btn btn-secondary"
                                    disabled={isStreaming}
                                    onClick={() => approveAllActions(activeSession.id, msg.id, msg.actions)}
                                  >
                                    ✅ อนุญาตทั้งหมด ({msg.actions.filter(a => a.status === 'pending').length})
                                  </button>
                                )}
                              </div>
                            )}
                            {msg.actions.map(act => (
                              <div key={act.id} className={`agent-action-card ${act.status}`}>
                                <div className="aac-head">
                                  <div className="aac-title">
                                    <StatusMark status={act.status} size={16} strike={false} />
                                    <span>
                                      {act.tool === 'mcp_call'
                                        ? `🔌 เรียก MCP: ${act.server} → ${act.mcpTool}`
                                        : act.tool === 'run_command'
                                          ? '💻 รันคำสั่งใน Workspace'
                                          : `🛠️ คำสั่งไฟล์: ${act.tool}`}
                                    </span>
                                  </div>
                                  <span className={`aac-tag${act.tool === 'mcp_call' ? ' mcp' : ''}`}>
                                    {act.tool === 'mcp_call' ? 'MCP' : 'Workspace'}
                                  </span>
                                </div>

                                {act.args?.path && <div className="aac-path">📄 {act.args.path}</div>}
                                {act.args?.command && <div className="aac-path">❯ {act.args.command}</div>}
                                {act.args?.content && (
                                  <div className="aac-preview">{String(act.args.content).slice(0, 400)}</div>
                                )}
                                {act.tool === 'mcp_call' && (
                                  <div className="aac-preview">{JSON.stringify(act.args, null, 2)}</div>
                                )}

                                {act.status === 'pending' && (
                                  <div className="aac-buttons">
                                    <button
                                      className="btn btn-primary"
                                      onClick={() => executeAgentAction(activeSession.id, msg.id, act)}
                                    >
                                      ✅ อนุญาตให้ดำเนินการ
                                    </button>
                                    <button
                                      className="btn btn-ghost-danger"
                                      onClick={() => denyAgentAction(activeSession.id, msg.id, act.id)}
                                    >
                                      ❌ ปฏิเสธ
                                    </button>
                                  </div>
                                )}

                                {act.result && <div className="aac-result">{act.result}</div>}
                              </div>
                            ))}
                          </div>
                        )}

                        {!msg.streaming && msg.isError && (
                          <div className="danger-zone" style={{ marginTop: 12 }}>
                            <h4>{msg.isQuotaError ? '⚠️ API Key / Token หมดหรือใช้งานไม่ได้ชั่วคราว' : '⚠️ การทำงานถูกขัดจังหวะ'}</h4>
                            <p>ประวัติแชทและไฟล์ที่ทำไปแล้วถูกบันทึกไว้ครบถ้วน สามารถเปลี่ยน API Key หรือรอ Token กลับมาใช้ได้ แล้วกดทำงานต่อได้ทันที</p>
                            <div className="btn-row">
                              <button className="btn btn-secondary" onClick={() => { setActiveModal('keys'); setKeysTab('active-key'); }}>
                                🔑 เปลี่ยน API Key
                              </button>
                              <button className="btn btn-primary" disabled={isStreaming} onClick={() => handleRegenerate(idx)}>
                                ▶️ ทำงานต่อ (Resume)
                              </button>
                            </div>
                          </div>
                        )}

                        {!msg.streaming && msg.content && (
                          <div className="ai-msg-actions">
                            <button
                              className="msg-action-btn"
                              onClick={() => {
                                navigator.clipboard.writeText(msg.content);
                                showToast('คัดลอกคำตอบทั้งหมดแล้ว', 'success');
                              }}
                            >
                              📋 คัดลอกคำตอบ
                            </button>
                            <button
                              className="msg-action-btn"
                              disabled={isStreaming}
                              onClick={() => handleRegenerate(idx)}
                            >
                              🔄 สร้างคำตอบใหม่
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </motion.div>
              ))
            )}
            <div ref={chatEndRef} />
          </main>

          <footer className="prompt-footer">
            <PromptBar
              placeholder="สั่งงาน Essential Agent... (พิมพ์ / เพื่อใช้คำสั่งลัด, @ เพื่อแนบไฟล์)"
              sources={[
                { key: 'files', name: 'ไฟล์ & รูปภาพ', description: 'อัปโหลดจากเครื่องนี้', icon: Attachment01Icon, attach: true },
                { key: 'web', name: 'ค้นหาเว็บ', description: 'อ้างอิงข้อมูลออนไลน์', icon: Globe02Icon }
              ]}
              models={promptBarModels}
              selectedModelKey={selectedModel}
              onModelChange={key => {
                setSelectedModel(key);
                localStorage.setItem('saved_ai_model', key);
              }}
              efforts={['Low', 'Medium', 'High', 'Extra', 'Max']}
              busy={isStreaming}
              onSend={handleSend}
              onStop={() => chatAbortRef.current?.abort()}
              onAttach={handleAttach}
              background="rgba(20, 26, 42, 0.88)"
              color="#f5f5f5"
              menuBackground="#1b2336"
              sparkColor="#c084fc"
              sparkBoost={1}
              width="min(820px, 100%)"
              radius={16}
              maxRows={5}
            />
          </footer>
        </div>
      </div>

      {/* ================= FLOATING MODAL 1: MODELS HUB ================= */}
      <AnimatePresence>
        {activeModal === 'models' && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => setActiveModal(null)}>
            <motion.div className="floating-window" initial={{ opacity: 0, scale: 0.94, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94, y: 18 }} transition={MODAL_SPRING} onClick={e => e.stopPropagation()}>
              <div className="fw-header">
                <div className="fw-title-group">
                  <StatusMark status={fetchStatus} size={20} strike={false} />
                  <div>
                    <h3>🧠 เลือกโมเดล AI (แบ่งหมวดหมู่ & คำอธิบายภาษาไทย)</h3>
                    <p>คลิกที่การ์ดเพื่อดูจุดเด่น-จุดด้อย และเลือกใช้งานได้ทันที</p>
                  </div>
                </div>
                <button className="icon-btn" onClick={() => setActiveModal(null)} title="ปิดหน้าต่าง">✕</button>
              </div>

              <div className="models-toolbar">
                <div className="models-toolbar-top">
                  <div className="search-box">
                    <span className="search-icon">🔍</span>
                    <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="ค้นหาชื่อโมเดล เช่น chatgpt, deepseek, claude, uncen..." />
                  </div>
                  <div className="fetch-actions">
                    <button className="btn btn-primary" disabled={fetchStatus === 'running'} onClick={() => fetchModels()}>🔄 ดึงรายชื่อโมเดล</button>
                    <button className="btn btn-danger" disabled={fetchStatus !== 'running'} onClick={() => fetchAbortRef.current?.abort()}>⏹ หยุด</button>
                  </div>
                </div>

                <div className="category-tabs">
                  <button className={`cat-tab${activeCategory === 'all' ? ' active' : ''}`} onClick={() => setActiveCategory('all')}>
                    ทั้งหมด <span className="cat-count">{categoryCounts.all}</span>
                  </button>
                  {Object.values(MODEL_CATEGORIES).map(cat => (
                    <button key={cat.id} className={`cat-tab${activeCategory === cat.id ? ' active' : ''}`} onClick={() => setActiveCategory(cat.id)}>
                      {cat.label} <span className="cat-count">{categoryCounts[cat.id] || 0}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="models-workspace">
                <div className="models-list-pane">
                  {availableModels.length === 0 ? (
                    <div className="empty-state">
                      <div className="empty-icon">🧠</div>
                      <h4>ยังไม่มีรายชื่อโมเดล</h4>
                      <p>ใส่ API Key แล้วกดปุ่ม <strong>"ดึงรายชื่อโมเดล"</strong> ด้านบน หรือดูตัวอย่างรายการโมเดลทั้งหมดก่อนได้</p>
                      <button className="btn btn-secondary" onClick={() => { setAvailableModels([...PREVIEW_MODEL_IDS]); setInspectedModelId(PREVIEW_MODEL_IDS[0]); setFetchStatus('done'); showToast('โหลดรายการโมเดลตัวอย่างแล้ว', 'info'); }}>
                        👁️ ดูตัวอย่างรายการโมเดลทั้งหมด
                      </button>
                    </div>
                  ) : filteredModels.length === 0 ? (
                    <div className="empty-state"><h4>ไม่พบโมเดลที่ตรงกับคำค้นหา</h4><p>ลองเปลี่ยนคำค้นหา หรือเลือกหมวดหมู่ "ทั้งหมด"</p></div>
                  ) : (
                    ['flagship', 'fast', 'uncen', 'specialized'].map(catKey => {
                      const items = filteredModels.filter(m => m.category === catKey);
                      if (items.length === 0) return null;
                      const catMeta = MODEL_CATEGORIES[catKey];
                      return (
                        <div key={catKey} className="category-group">
                          <div className="category-group-header"><h3>{catMeta.label} ({items.length})</h3><span>{catMeta.desc}</span></div>
                          <div className="models-grid">
                            {items.map(info => (
                              <div key={info.id} className={`model-card${info.id === inspectedModelId ? ' inspected' : ''}${info.id === selectedModel ? ' selected' : ''}`} onClick={() => setInspectedModelId(info.id)}>
                                <div className="mc-top">
                                  <span className="mc-provider">{info.provider}</span>
                                  <span className={`mc-badge ${info.category}`}>{info.badge}</span>
                                </div>
                                <div className="mc-title">{info.id}</div>
                                <div className="mc-desc">{info.summary}</div>
                                <div className="mc-footer">
                                  {info.id === selectedModel ? <span className="mc-active-tag">✓ กำลังใช้งาน</span> : <span style={{ color: 'var(--text-muted)' }}>คลิกดูรายละเอียด</span>}
                                  <button className="mc-use-btn" onClick={e => { e.stopPropagation(); selectModelAndClose(info.id); }}>ใช้โมเดลนี้</button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <aside className="model-inspector">
                  {!inspectedInfo ? (
                    <div className="inspector-placeholder"><div className="empty-icon">📋</div><h4>รายละเอียดโมเดล</h4><p>คลิกที่การ์ดโมเดลด้านซ้าย เพื่อดูความสามารถ จุดเด่น จุดด้อย และคำแนะนำการใช้งานเป็นภาษาไทย</p></div>
                  ) : (
                    <div className="inspector-content">
                      <div className="insp-header">
                        <span className={`insp-badge mc-badge ${inspectedInfo.category}`}>{MODEL_CATEGORIES[inspectedInfo.category]?.shortLabel}</span>
                        <span className="insp-provider">{inspectedInfo.provider}</span>
                      </div>
                      <h3 className="insp-title">{inspectedInfo.id}</h3>
                      <p className="insp-summary">{inspectedInfo.summary}</p>
                      <div className="insp-section"><h5>🛠️ ทำอะไรได้บ้าง</h5><ul>{inspectedInfo.capabilities.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
                      <div className="insp-section pros"><h5>✅ จุดเด่น</h5><ul>{inspectedInfo.pros.map((p, i) => <li key={i}>{p}</li>)}</ul></div>
                      <div className="insp-section cons"><h5>⚠️ จุดด้อย / ข้อควรระวัง</h5><ul>{inspectedInfo.cons.map((c, i) => <li key={i}>{c}</li>)}</ul></div>
                      <div className="insp-footer"><button className="btn btn-primary btn-full" onClick={() => selectModelAndClose(inspectedInfo.id)}>✓ เลือกใช้โมเดลนี้และกลับไปแชท</button></div>
                    </div>
                  )}
                </aside>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= FLOATING MODAL 2: MCP & WORKSPACE ================= */}
      <AnimatePresence>
        {activeModal === 'mcp' && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => setActiveModal(null)}>
            <motion.div className="floating-window keys-window" initial={{ opacity: 0, scale: 0.94, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94, y: 18 }} transition={MODAL_SPRING} onClick={e => e.stopPropagation()}>
              <div className="fw-header">
                <div className="fw-title-group">
                  <StatusMark status={enabledMcpCount > 0 ? 'done' : 'pending'} size={20} strike={false} />
                  <div>
                    <h3>🔌 ระบบ MCP & ขอบเขตการทำงาน (Workspace Sandbox)</h3>
                    <p>กำหนดโฟลเดอร์ที่ Agent แก้ไขไฟล์ได้ โหมดการขออนุญาต และเชื่อมต่อ Roblox Studio MCP</p>
                  </div>
                </div>
                <button className="icon-btn" onClick={() => setActiveModal(null)} title="ปิดหน้าต่าง">✕</button>
              </div>

              <div className="keys-content" style={{ padding: '22px 26px' }}>
                <div className="mcp-grid">
                  <div className="card">
                    <div className="card-header">
                      <div>
                        <h3>📁 ขอบเขต Workspace (Safe Sandbox)</h3>
                        <p>สร้าง/แก้ไข/ลบไฟล์ได้เฉพาะใน Path นี้เท่านั้น (ส่วนการอ่าน/เช็กไฟล์นอก Path ปรับเปิด-ปิดได้)</p>
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Path โฟลเดอร์ทำงานปัจจุบัน</label>
                      <div className="input-with-action">
                        <input type="text" value={workspaceDraft} onChange={e => setWorkspaceDraft(e.target.value)} placeholder="C:\Users\..." />
                        <button className="btn btn-secondary" onClick={pickWorkspaceFolder}>📂 เลือกโฟลเดอร์...</button>
                        <button
                          className="btn btn-primary"
                          onClick={async () => {
                            try {
                              const res = await fetch('/local-agent/workspace', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ workspaceRoot: workspaceDraft.trim(), createIfMissing: true })
                              });
                              const data = await res.json();
                              if (!res.ok) throw new Error(data.error);
                              setActiveWorkspacePath(data.workspaceRoot);
                              showToast('อัปเดตขอบเขต Workspace แล้ว', 'success');
                            } catch (err) {
                              showToast(err.message, 'error');
                            }
                          }}
                        >
                          บันทึก Path
                        </button>
                      </div>
                    </div>

                    <div className="form-group">
                      <label>สร้างโฟลเดอร์ใหม่ภายใน Workspace ปัจจุบัน</label>
                      <div className="input-with-action">
                        <input type="text" value={newFolderName} onChange={e => setNewFolderName(e.target.value)} placeholder="เช่น scripts/roblox หรือ my-project" />
                        <button className="btn btn-secondary" onClick={createFolderInWorkspace}>📁+ สร้างโฟลเดอร์</button>
                      </div>
                    </div>

                    <div className="setting-row" style={{ marginBottom: 14 }}>
                      <div className="setting-info">
                        <strong>📖 อนุญาตให้อ่าน/เช็กไฟล์ภายนอก Workspace</strong>
                        <small>AI สามารถเช็กไฟล์ในโฟลเดอร์อื่นได้ แต่ห้ามแก้ไขหรือสร้างไฟล์นอก Workspace</small>
                      </div>
                      <ToggleSwitch checked={settings.allowExternalRead} onChange={v => updateSetting('allowExternalRead', v)} />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label>โหมดการอนุญาตของ Agent</label>
                      <div className="agent-modes-row" style={{ justifyContent: 'flex-start', marginTop: 4 }}>
                        {PERMISSION_MODES.map(pm => (
                          <button
                            key={pm.id}
                            className={`agent-mode-pill${permissionMode === pm.id ? ' active' : ''}`}
                            onClick={() => {
                              setPermissionMode(pm.id);
                              localStorage.setItem('saved_permission_mode', pm.id);
                              showToast(`เปลี่ยนโหมดสิทธิ์เป็น ${pm.label}`, 'info');
                            }}
                            title={pm.desc}
                          >
                            {pm.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {mcpServers.map(srv => (
                    <div key={srv.id} className={`mcp-server-card${srv.enabled ? ' enabled' : ''}`}>
                      <div className="mcp-top">
                        <div>
                          <h3 style={{ fontSize: 15.5, marginBottom: 3 }}>🎮 {srv.name}</h3>
                          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{srv.description}</p>
                        </div>
                        <button
                          className={`btn ${srv.enabled ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={() => setMcpServers(prev => prev.map(s => (s.id === srv.id ? { ...s, enabled: !s.enabled } : s)))}
                        >
                          {srv.enabled ? '✓ เปิดใช้งานอยู่' : 'ปิดอยู่ (คลิกเพื่อเปิด)'}
                        </button>
                      </div>

                      {srv.id === 'roblox-studio' && (
                        <div className="kv-row" style={{ gap: 10, flexWrap: 'wrap' }}>
                          <StatusMark
                            status={robloxStatus.checking ? 'running' : (robloxStatus.mcpConnected || robloxStatus.studioRunning) ? 'done' : 'failed'}
                            label={robloxStatus.message}
                            size={16}
                            fontSize={12.5}
                            strike={false}
                          />
                          <button className="btn btn-primary" disabled={robloxStatus.checking} onClick={autoConnectRobloxStudio}>
                            {robloxStatus.checking ? 'กำลังเช็ก...' : '🔌 เช็ก & เชื่อมต่อ Roblox Studio อัตโนมัติ'}
                          </button>
                        </div>
                      )}

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>MCP Bridge Endpoint (HTTP JSON-RPC)</label>
                        <input
                          type="text"
                          value={srv.endpoint}
                          onChange={e => setMcpServers(prev => prev.map(s => (s.id === srv.id ? { ...s, endpoint: e.target.value } : s)))}
                        />
                      </div>

                      <div className="mcp-tools-list">
                        {srv.tools.map(t => <span key={t} className="mcp-tool-chip">{t}</span>)}
                      </div>
                    </div>
                  ))}

                  <div className="card">
                    <div className="card-header"><div><h3>➕ เพิ่ม MCP Server อื่นๆ</h3><p>รองรับการเพิ่ม MCP Endpoint เพิ่มเติมในอนาคต</p></div></div>
                    <div className="add-key-grid">
                      <div className="form-group"><label>ชื่อ MCP Server</label><input type="text" value={newMcpName} onChange={e => setNewMcpName(e.target.value)} placeholder="เช่น Filesystem / GitHub MCP" /></div>
                      <div className="form-group"><label>Endpoint URL</label><input type="text" value={newMcpEndpoint} onChange={e => setNewMcpEndpoint(e.target.value)} placeholder="http://localhost:3005/mcp" /></div>
                    </div>
                    <button
                      className="btn btn-secondary"
                      onClick={() => {
                        if (!newMcpName.trim() || !newMcpEndpoint.trim()) return showToast('กรุณากรอกชื่อและ Endpoint ของ MCP', 'warning');
                        setMcpServers(prev => [
                          ...prev,
                          {
                            id: newMcpName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                            name: newMcpName.trim(),
                            description: 'Custom MCP Server',
                            endpoint: newMcpEndpoint.trim(),
                            enabled: true,
                            tools: ['custom_tool']
                          }
                        ]);
                        setNewMcpName('');
                        setNewMcpEndpoint('');
                        showToast('เพิ่ม MCP Server แล้ว', 'success');
                      }}
                    >
                      ➕ เพิ่ม MCP Server
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= FLOATING MODAL 3: API KEYS ================= */}
      <AnimatePresence>
        {activeModal === 'keys' && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => setActiveModal(null)}>
            <motion.div className="floating-window keys-window" initial={{ opacity: 0, scale: 0.94, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94, y: 18 }} transition={MODAL_SPRING} onClick={e => e.stopPropagation()}>
              <div className="fw-header">
                <div className="fw-title-group">
                  <StatusMark status={apiKey ? 'done' : 'failed'} size={20} strike={false} />
                  <div>
                    <h3>🔑 จัดการ API Key</h3>
                    <p>รองรับ Key ของ Gemini, ChatGPT, Claude และ Proxy อัตโนมัติ</p>
                  </div>
                </div>
                <button className="icon-btn" onClick={() => setActiveModal(null)} title="ปิดหน้าต่าง">✕</button>
              </div>

              <div className="keys-layout">
                <div className="keys-submenu">
                  <div className="keys-submenu-title">หมวดหมู่เมนู</div>
                  <button className={`kmenu-btn${keysTab === 'active-key' ? ' active' : ''}`} onClick={() => setKeysTab('active-key')}><span>🔑</span> Key ที่ใช้งานอยู่</button>
                  <button className={`kmenu-btn${keysTab === 'saved-keys' ? ' active' : ''}`} onClick={() => setKeysTab('saved-keys')}><span>🗂️</span> คลัง Key ที่บันทึกไว้ <span className="kmenu-count">{savedKeysVault.length}</span></button>
                  <button className={`kmenu-btn${keysTab === 'system-prompt' ? ' active' : ''}`} onClick={() => setKeysTab('system-prompt')}><span>🎭</span> บทบาท AI</button>
                </div>

                <div className="keys-content">
                  <AnimatePresence mode="wait">
                    {keysTab === 'active-key' && (
                      <motion.div key="active-key" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }} className="card">
                        <div className="card-header">
                          <div>
                            <h3>🔑 API Key ที่ใช้งานอยู่ปัจจุบัน</h3>
                            <p>วาง Key ของค่ายไหนก็ได้ (Gemini / Claude / ChatGPT) ระบบหลังบ้านตรวจจับค่ายให้เอง</p>
                          </div>
                          <StatusMark status={apiKey ? 'done' : 'failed'} label={apiKey ? 'เชื่อมต่อแล้ว' : 'ยังไม่ตั้งค่า'} size={16} fontSize={12.5} strike={false} />
                        </div>
                        <div className="form-group">
                          <label>API Key (Bearer Token)</label>
                          <div className="input-with-action">
                            <input type={showKey ? 'text' : 'password'} value={apiKeyDraft} onChange={e => setApiKeyDraft(e.target.value)} placeholder="sk-... หรือ AIza..." />
                            <button type="button" className="btn btn-secondary" onClick={() => setShowKey(v => !v)}>{showKey ? '🙈' : '👁️'}</button>
                          </div>
                        </div>
                        <div className="form-group">
                          <label>ตั้งชื่อ Key (ถ้าต้องการบันทึกเก็บไว้ในคลังถาวร)</label>
                          <input type="text" value={quickKeyName} onChange={e => setQuickKeyName(e.target.value)} placeholder="เช่น Gemini หลัก / ChatGPT โปรเจกต์ (ไม่บังคับ)" />
                        </div>
                        <div className="btn-row">
                          <button
                            className="btn btn-primary"
                            onClick={() => {
                              if (!apiKeyDraft.trim()) return showToast('กรุณาใส่ API Key', 'warning');
                              const trimmed = apiKeyDraft.trim();
                              applyNewApiKey(trimmed);
                              if (quickKeyName.trim()) {
                                const next = [...savedKeysVault.filter(k => k.key !== trimmed), { label: quickKeyName.trim(), category: 'หลัก', key: trimmed }];
                                setSavedKeysVault(next);
                                localStorage.setItem('saved_ai_keys_vault', JSON.stringify(next));
                                setQuickKeyName('');
                                showToast(`บันทึก Key "${quickKeyName.trim()}" ลงคลังถาวรแล้ว`, 'success');
                              } else {
                                showToast('อัปเดตและบันทึก API Key เรียบร้อย', 'success');
                              }
                            }}
                          >
                            💾 บันทึก & ใช้งาน Key
                          </button>
                          <button className="btn btn-secondary" onClick={async () => { if (!apiKeyDraft.trim()) return showToast('กรุณาใส่ API Key', 'warning'); applyNewApiKey(apiKeyDraft); setActiveModal('models'); await fetchModels(apiKeyDraft); }}>⚡ อัปเดตและดึงโมเดลทันที</button>
                          <button className="btn btn-ghost-danger" onClick={() => { applyNewApiKey('', false); showToast('ล้าง API Key แล้ว', 'info'); }}>ล้าง Key</button>
                        </div>
                      </motion.div>
                    )}

                    {keysTab === 'saved-keys' && (
                      <motion.div key="saved-keys" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }}>
                        <div className="card">
                          <div className="card-header"><div><h3>🗂️ เพิ่ม Key ลงคลังแยกตามหมวดหมู่</h3><p>เก็บหลาย Key ไว้สลับใช้งานได้ในคลิกเดียว</p></div></div>
                          <div className="add-key-grid">
                            <div className="form-group"><label>ชื่อเรียก Key</label><input type="text" value={newKeyLabel} onChange={e => setNewKeyLabel(e.target.value)} placeholder="เช่น Gemini หลัก / Claude โปรเจกต์" /></div>
                            <div className="form-group"><label>หมวดหมู่</label><select value={newKeyCategory} onChange={e => setNewKeyCategory(e.target.value)}><option value="หลัก">🟢 ใช้งานหลัก (Primary)</option><option value="สำรอง">🟡 สำรอง (Backup)</option><option value="ทำงาน">🔵 งาน / โปรเจกต์ (Work)</option><option value="ทดสอบ">🟣 ทดสอบ (Testing)</option></select></div>
                            <div className="form-group full-col"><label>ค่า API Key</label><input type="password" value={newKeyValue} onChange={e => setNewKeyValue(e.target.value)} placeholder="sk-... หรือ AIza..." /></div>
                          </div>
                          <button className="btn btn-primary" onClick={() => { if (!newKeyLabel.trim() || !newKeyValue.trim()) return showToast('กรุณากรอกชื่อเรียกและค่า Key ให้ครบ', 'warning'); const next = [...savedKeysVault, { label: newKeyLabel.trim(), category: newKeyCategory, key: newKeyValue.trim() }]; setSavedKeysVault(next); localStorage.setItem('saved_ai_keys_vault', JSON.stringify(next)); setNewKeyLabel(''); setNewKeyValue(''); showToast('บันทึก Key ลงคลังแล้ว', 'success'); }}>➕ เพิ่มลงคลัง Key</button>
                        </div>
                        <div className="card" style={{ marginTop: 14 }}>
                          <div className="card-header"><h3>รายการ Key ในคลัง</h3></div>
                          <div className="saved-keys-list">
                            {savedKeysVault.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 14 }}>ยังไม่มี Key ที่บันทึกไว้ในคลัง</div> : savedKeysVault.map((item, idx) => (
                              <div key={idx} className="saved-key-item">
                                <div className="sk-info"><div className="sk-title-row"><strong>{item.label}</strong><span className="sk-cat">{item.category}</span>{item.key === apiKey && <span className="mc-active-tag">● ใช้งานอยู่</span>}</div><div className="sk-masked">{maskKey(item.key)}</div></div>
                                <div className="sk-actions">
                                  <button className="btn btn-secondary" onClick={() => { applyNewApiKey(item.key); showToast(`สลับมาใช้ Key: ${item.label}`, 'success'); }}>ใช้งาน</button>
                                  <button className="btn btn-ghost-danger" onClick={() => { const next = savedKeysVault.filter((_, i) => i !== idx); setSavedKeysVault(next); localStorage.setItem('saved_ai_keys_vault', JSON.stringify(next)); showToast('ลบ Key ออกจากคลังแล้ว', 'info'); }}>ลบ</button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {keysTab === 'system-prompt' && (
                      <motion.div key="system-prompt" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }} className="card">
                        <div className="card-header"><div><h3>🎭 กำหนดบทบาท AI (System Prompt เพิ่มเติม)</h3><p>สั่งให้ AI ตอบในสไตล์หรือบทบาทเพิ่มเติมจากโหมด Agent ปัจจุบัน</p></div></div>
                        <div className="preset-chips">
                          <button className="preset-chip" onClick={() => setSystemPromptDraft('')}>ค่าเริ่มต้น (ไม่กำหนดเพิ่ม)</button>
                          <button className="preset-chip" onClick={() => setSystemPromptDraft('ตอบเป็นภาษาไทยที่กระชับ อธิบายโค้ดทีละบรรทัดเฉพาะจุดสำคัญ และยกตัวอย่างการใช้งานเสมอ')}>💻 เน้นอธิบายโค้ดละเอียด</button>
                          <button className="preset-chip" onClick={() => setSystemPromptDraft('วิเคราะห์ความเสี่ยง ช่องโหว่ และแนวทางป้องกันอย่างเป็นระบบ')}>🛡️ Cyber Security</button>
                        </div>
                        <div className="form-group" style={{ marginTop: 14 }}><label>ข้อความ System Prompt</label><textarea className="std-input" rows={4} value={systemPromptDraft} onChange={e => setSystemPromptDraft(e.target.value)} placeholder="พิมพ์คำสั่งกำหนดบทบาท AI เพิ่มเติมที่นี่..." /></div>
                        <button className="btn btn-primary" onClick={() => { const val = systemPromptDraft.trim(); setSystemPrompt(val); localStorage.setItem('saved_system_prompt', val); showToast('บันทึก System Prompt แล้ว', 'success'); }}>💾 บันทึก System Prompt</button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= FLOATING MODAL 4: COMPREHENSIVE SETTINGS ================= */}
      <AnimatePresence>
        {activeModal === 'settings' && (
          <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => setActiveModal(null)}>
            <motion.div className="floating-window keys-window" initial={{ opacity: 0, scale: 0.94, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.94, y: 18 }} transition={MODAL_SPRING} onClick={e => e.stopPropagation()}>
              <div className="fw-header">
                <div className="fw-title-group">
                  <span style={{ fontSize: 20 }}>⚙️</span>
                  <div>
                    <h3>ตั้งค่าระบบทั้งหมด (Essential Preferences)</h3>
                    <p>ปรับแต่งกราฟิก พารามิเตอร์ AI ขอบเขตการทำงาน ส่งออกแชท และอัปเดตเวอร์ชัน</p>
                  </div>
                </div>
                <button className="icon-btn" onClick={() => setActiveModal(null)} title="ปิดหน้าต่าง">✕</button>
              </div>

              <div className="keys-layout">
                <div className="keys-submenu">
                  <div className="keys-submenu-title">หมวดหมู่ตั้งค่า</div>
                  <button className={`kmenu-btn${settingsTab === 'appearance' ? ' active' : ''}`} onClick={() => setSettingsTab('appearance')}><span>🎨</span> หน้าตา & เอฟเฟกต์</button>
                  <button className={`kmenu-btn${settingsTab === 'ai' ? ' active' : ''}`} onClick={() => setSettingsTab('ai')}><span>🤖</span> พารามิเตอร์ AI & สิทธิ์</button>
                  <button className={`kmenu-btn${settingsTab === 'data' ? ' active' : ''}`} onClick={() => setSettingsTab('data')}><span>💬</span> ประวัติแชท & ส่งออก</button>
                  <button className={`kmenu-btn${settingsTab === 'updates' ? ' active' : ''}`} onClick={() => setSettingsTab('updates')}><span>🔄</span> อัปเดต & ระบบ</button>
                </div>

                <div className="keys-content">
                  <AnimatePresence mode="wait">
                    {settingsTab === 'appearance' && (
                      <motion.div key="appearance" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }} className="card">
                        <div className="card-header"><div><h3>🎨 หน้าตาและเอฟเฟกต์ (Appearance & Performance)</h3><p>ปรับแต่งพื้นหลังคลื่น โลโก้เรืองแสง และขนาดตัวอักษรในแชท</p></div></div>
                        <div className="setting-list">
                          <div className="setting-row">
                            <div className="setting-info"><strong>🌊 พื้นหลัง Gradient Waves</strong><small>เปิด/ปิดภาพคลื่น Shader ด้านหลัง (ปิดเพื่อประหยัด GPU สูงสุด)</small></div>
                            <ToggleSwitch checked={settings.enableWaves} onChange={v => updateSetting('enableWaves', v)} />
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>⚡ ความเร็วของคลื่นพื้นหลัง</strong><small>ปรับระดับความเร็วการเคลื่อนไหวของคลื่น</small></div>
                            <div className="range-wrap">
                              <input type="range" min="0.1" max="1.2" step="0.05" value={settings.waveSpeed} onChange={e => updateSetting('waveSpeed', parseFloat(e.target.value))} />
                              <span className="range-val">{settings.waveSpeed.toFixed(2)}x</span>
                            </div>
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>🎞️ คุณภาพ Shader พื้นหลัง</strong><small>Low ลื่นที่สุดสำหรับใช้งานทั่วไป / High คมชัดสูงสุด</small></div>
                            <select value={settings.waveQuality} onChange={e => updateSetting('waveQuality', e.target.value)}>
                              <option value="low">Low (ลื่นสุด)</option>
                              <option value="medium">Medium (สมดุล)</option>
                              <option value="high">High (คมชัดสูง)</option>
                            </select>
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>✨ โลโก้ Neon Interactive</strong><small>ให้โลโก้ Essential ขยับแสงและตอบสนองเวลาเอาเมาส์ชี้หรือคลิก</small></div>
                            <ToggleSwitch checked={settings.neonInteractive} onChange={v => updateSetting('neonInteractive', v)} />
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>💭 แสดง ThoughtLine ในคำตอบ AI</strong><small>แสดงขั้นตอนการคิดและตัวจับเวลาของ AI Agent</small></div>
                            <ToggleSwitch checked={settings.showThoughtLine} onChange={v => updateSetting('showThoughtLine', v)} />
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>🔤 ขนาดตัวอักษรในห้องแชท</strong><small>ปรับขนาดฟอนต์ข้อความสนทนาให้อ่านสบายตา</small></div>
                            <select value={settings.chatFontSize} onChange={e => updateSetting('chatFontSize', parseFloat(e.target.value))}>
                              <option value="13">เล็ก (13px)</option>
                              <option value="14.5">มาตรฐาน (14.5px)</option>
                              <option value="16">ใหญ่ (16px)</option>
                            </select>
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>📜 เลื่อนแชทตามอัตโนมัติ (Auto-scroll)</strong><small>เลื่อนหน้าจอลงด้านล่างอัตโนมัติเมื่อมีข้อความใหม่</small></div>
                            <ToggleSwitch checked={settings.autoScroll} onChange={v => updateSetting('autoScroll', v)} />
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>🔔 แสดงแจ้งเตือน Toast</strong><small>ป๊อปอัปแจ้งเตือนสถานะเล็กๆ มุมขวาบน</small></div>
                            <ToggleSwitch checked={settings.enableToasts} onChange={v => updateSetting('enableToasts', v)} />
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {settingsTab === 'ai' && (
                      <motion.div key="ai" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }} className="card">
                        <div className="card-header"><div><h3>🤖 พารามิเตอร์ AI & ขอบเขตการทำงาน</h3><p>ควบคุมความสร้างสรรค์ ความยาวคำตอบ และสิทธิ์การเข้าถึงไฟล์</p></div></div>
                        <div className="setting-list">
                          <div className="setting-row">
                            <div className="setting-info"><strong>🌡️ Temperature (ความสร้างสรรค์)</strong><small>ค่าต่ำ (0.2) แม่นยำตรงเป๊ะ / ค่าสูง (1.0+) สร้างสรรค์หลากหลาย</small></div>
                            <div className="range-wrap">
                              <input type="range" min="0" max="1.5" step="0.1" value={settings.temperature} onChange={e => updateSetting('temperature', parseFloat(e.target.value))} />
                              <span className="range-val">{settings.temperature.toFixed(1)}</span>
                            </div>
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>📏 Max Tokens (ความยาวคำตอบสูงสุด)</strong><small>จำกัดความยาวสูงสุดต่อหนึ่งคำตอบ</small></div>
                            <select value={settings.maxTokens} onChange={e => updateSetting('maxTokens', parseInt(e.target.value, 10))}>
                              <option value="2048">2,048 Tokens</option>
                              <option value="4096">4,096 Tokens (แนะนำ)</option>
                              <option value="8192">8,192 Tokens</option>
                              <option value="16384">16,384 Tokens</option>
                            </select>
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>📖 อนุญาตให้เช็กไฟล์นอก Workspace</strong><small>อ่าน/ตรวจสอบไฟล์ที่อื่นบนเครื่องได้ แต่ห้ามสร้างหรือแก้ไขนอกโฟลเดอร์ทำงาน</small></div>
                            <ToggleSwitch checked={settings.allowExternalRead} onChange={v => updateSetting('allowExternalRead', v)} />
                          </div>
                          <div className="setting-row">
                            <div className="setting-info"><strong>🛡️ โหมดขออนุญาตการทำงานไฟล์</strong><small>กำหนดว่าต้องกดอนุญาตก่อนทำคำสั่งอะไรบ้าง</small></div>
                            <select
                              value={permissionMode}
                              onChange={e => {
                                setPermissionMode(e.target.value);
                                localStorage.setItem('saved_permission_mode', e.target.value);
                              }}
                            >
                              {PERMISSION_MODES.map(pm => <option key={pm.id} value={pm.id}>{pm.label}</option>)}
                            </select>
                          </div>
                        </div>
                      </motion.div>
                    )}

                    {settingsTab === 'data' && (
                      <motion.div key="data" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }} className="card">
                        <div className="card-header"><div><h3>💬 จัดการประวัติแชท & ส่งออกข้อมูล</h3><p>ดาวน์โหลดบทสนทนาเก็บไว้ หรือล้างข้อมูลทั้งหมด</p></div></div>
                        <div className="btn-row" style={{ marginBottom: 16 }}>
                          <button className="btn btn-secondary" onClick={() => exportCurrentChat('md')}>📄 ส่งออกแชทนี้เป็น Markdown (.md)</button>
                          <button className="btn btn-secondary" onClick={() => exportCurrentChat('json')}>📦 ส่งออกแชทนี้เป็น JSON (.json)</button>
                          <button className="btn btn-secondary" onClick={() => { setSettings(DEFAULT_SETTINGS); showToast('คืนค่าการตั้งค่าเริ่มต้นแล้ว', 'info'); }}>↩️ คืนค่าตั้งค่าเริ่มต้น</button>
                        </div>
                        <div className="danger-zone" style={{ marginTop: 0 }}>
                          <h4>โซนอันตราย</h4>
                          <p>ล้างประวัติแชททั้งหมด, API Key และตั้งค่าทั้งหมดที่บันทึกไว้ในเบราว์เซอร์</p>
                          <button className="btn btn-danger" onClick={() => { if (!confirm('ต้องการล้างประวัติแชท, API Key และตั้งค่าทั้งหมดใช่หรือไม่?')) return; localStorage.clear(); setApiKey(''); setApiKeyDraft(''); setSelectedModel(''); setSystemPrompt(''); setSystemPromptDraft(''); setSavedKeysVault([]); setSettings(DEFAULT_SETTINGS); const fresh = makeNewSession(workspaceRoot); setSessions([fresh]); setActiveSessionId(fresh.id); showToast('รีเซ็ตข้อมูลทั้งหมดเรียบร้อย', 'info'); }}>⚠️ รีเซ็ตข้อมูลทั้งหมด</button>
                        </div>
                      </motion.div>
                    )}

                    {settingsTab === 'updates' && (
                      <motion.div key="updates" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.16 }} className="card">
                        <div className="card-header">
                          <div>
                            <h3>🔄 อัปเดตระบบ & ข้อมูลแอป Essential</h3>
                            <p>ตรวจสอบเวอร์ชันใหม่และอัปเดตจาก GitHub: Newwee/Essential</p>
                          </div>
                          <StatusMark
                            status={updateInfo.checking || updateInfo.installing ? 'running' : updateInfo.hasUpdate ? 'pending' : 'done'}
                            label={updateInfo.checking ? 'กำลังเช็ก...' : updateInfo.hasUpdate ? `มีอัปเดต v${updateInfo.latestVersion}` : `v${updateInfo.currentVersion}`}
                            size={16}
                            fontSize={12.5}
                            strike={false}
                          />
                        </div>
                        <div className="btn-row" style={{ marginBottom: 16 }}>
                          <button className="btn btn-secondary" disabled={updateInfo.checking} onClick={checkAppUpdate}>
                            {updateInfo.checking ? 'กำลังตรวจสอบ...' : '🔄 เช็กอัปเดตจาก GitHub'}
                          </button>
                          {updateInfo.hasUpdate ? (
                            <button className="btn btn-primary" disabled={updateInfo.installing} onClick={installAppUpdate}>
                              {updateInfo.installing ? 'กำลังดาวน์โหลด...' : `⬇️ ดาวน์โหลด & อัปเดตเป็น v${updateInfo.latestVersion}`}
                            </button>
                          ) : (
                            <button className="btn btn-ghost" onClick={installAppUpdate}>🌐 เปิดหน้า GitHub Releases</button>
                          )}
                        </div>
                        <div className="info-kv">
                          <div className="kv-row"><span>เวอร์ชันปัจจุบัน</span><code>v{updateInfo.currentVersion}</code></div>
                          <div className="kv-row"><span>GitHub Repository</span><code>github.com/Newwee/Essential</code></div>
                          <div className="kv-row"><span>Multi-Provider Router</span><code>Auto-detect (Gemini / Claude / ChatGPT / Kyber)</code></div>
                          <div className="kv-row"><span>Workspace Sandbox</span><code>{workspaceRoot || 'Current Directory'}</code></div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
