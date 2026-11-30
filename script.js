import './models-data.js';

const baseUrl = '/api/v1';

// State
const envKey = typeof __ENV_API_KEY__ !== 'undefined' ? __ENV_API_KEY__ : '';
let currentApiKey = envKey || localStorage.getItem('saved_ai_key') || '';
let selectedModel = localStorage.getItem('saved_ai_model') || '';
let systemPrompt = localStorage.getItem('saved_system_prompt') || '';
let savedKeysVault = JSON.parse(localStorage.getItem('saved_ai_keys_vault') || '[]');

let availableModels = []; // Array of model IDs
let activeCategory = 'all';
let searchQuery = '';
let inspectedModelId = null;

let fetchAbortController = null;
let chatAbortController = null;
let chatHistory = [];
let timerInterval = null;
let startTime = 0;

// DOM Elements
const sidebar = document.getElementById('sidebar');
const sidebarOverlay = document.getElementById('sidebarOverlay');
const openSidebarBtn = document.getElementById('openSidebarBtn');
const closeSidebarBtn = document.getElementById('closeSidebarBtn');
const navItems = document.querySelectorAll('.nav-item');
const viewPanels = document.querySelectorAll('.view-panel');
const topbarTitle = document.getElementById('topbarTitle');
const chatTopActions = document.getElementById('chatTopActions');

const navModelCount = document.getElementById('navModelCount');
const navKeyStatus = document.getElementById('navKeyStatus');
const sidebarModelCard = document.getElementById('sidebarModelCard');
const sidebarModelName = document.getElementById('sidebarModelName');
const topbarModelLabel = document.getElementById('topbarModelLabel');
const quickModelBtn = document.getElementById('quickModelBtn');
const clearChatBtn = document.getElementById('clearChatBtn');

const statusText = document.getElementById('statusText');
const timerText = document.getElementById('timerText');
const secondsCount = document.getElementById('secondsCount');

// Chat DOM
const chatBox = document.getElementById('chatBox');
const welcomeCard = document.getElementById('welcomeCard');
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const stopChatBtn = document.getElementById('stopChatBtn');

// Models DOM
const modelSearchInput = document.getElementById('modelSearchInput');
const fetchModelsBtn = document.getElementById('fetchModelsBtn');
const stopFetchBtn = document.getElementById('stopFetchBtn');
const categoryTabs = document.querySelectorAll('.cat-tab');
const modelsEmptyState = document.getElementById('modelsEmptyState');
const modelsGridContainer = document.getElementById('modelsGridContainer');
const loadPreviewModelsBtn = document.getElementById('loadPreviewModelsBtn');
const inspectorPlaceholder = document.getElementById('inspectorPlaceholder');
const inspectorContent = document.getElementById('inspectorContent');
const inspCategoryBadge = document.getElementById('inspCategoryBadge');
const inspProvider = document.getElementById('inspProvider');
const inspTitle = document.getElementById('inspTitle');
const inspSummary = document.getElementById('inspSummary');
const inspCapabilities = document.getElementById('inspCapabilities');
const inspPros = document.getElementById('inspPros');
const inspCons = document.getElementById('inspCons');
const selectInspectedModelBtn = document.getElementById('selectInspectedModelBtn');

// Keys & Settings DOM
const kmenuBtns = document.querySelectorAll('.kmenu-btn');
const kpanels = document.querySelectorAll('.kpanel');
const apiKeyInput = document.getElementById('apiKeyInput');
const toggleKeyVisibilityBtn = document.getElementById('toggleKeyVisibilityBtn');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const testAndFetchKeyBtn = document.getElementById('testAndFetchKeyBtn');
const clearKeyBtn = document.getElementById('clearKeyBtn');
const activeKeyBadge = document.getElementById('activeKeyBadge');

const newKeyLabel = document.getElementById('newKeyLabel');
const newKeyCategory = document.getElementById('newKeyCategory');
const newKeyValue = document.getElementById('newKeyValue');
const addSavedKeyBtn = document.getElementById('addSavedKeyBtn');
const savedKeysList = document.getElementById('savedKeysList');
const savedKeysCount = document.getElementById('savedKeysCount');

const systemPromptInput = document.getElementById('systemPromptInput');
const saveSystemPromptBtn = document.getElementById('saveSystemPromptBtn');
const resetAllDataBtn = document.getElementById('resetAllDataBtn');

// Toast Notification
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(16px)';
    toast.style.transition = '0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 3200);
}

// Navigation
const VIEW_TITLES = {
  chat: 'ห้องแชท AI',
  models: 'เลือกโมเดล & วิเคราะห์จุดเด่น',
  keys: 'จัดการ API Key และการตั้งค่า'
};

function switchView(viewName) {
  navItems.forEach(btn => btn.classList.toggle('active', btn.dataset.view === viewName));
  viewPanels.forEach(panel => panel.classList.toggle('active', panel.id === `view-${viewName}`));
  topbarTitle.textContent = VIEW_TITLES[viewName] || 'Codex AI Studio';
  chatTopActions.classList.toggle('hidden', viewName !== 'chat');
  closeMobileSidebar();
}

function openMobileSidebar() {
  sidebar.classList.add('open');
  sidebarOverlay.classList.remove('hidden');
}

function closeMobileSidebar() {
  sidebar.classList.remove('open');
  sidebarOverlay.classList.add('hidden');
}

navItems.forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));
openSidebarBtn.addEventListener('click', openMobileSidebar);
closeSidebarBtn.addEventListener('click', closeMobileSidebar);
sidebarOverlay.addEventListener('click', closeMobileSidebar);
sidebarModelCard.addEventListener('click', () => switchView('models'));
quickModelBtn.addEventListener('click', () => switchView('models'));

// Keys Sub-menu Tabs
kmenuBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.kpanel;
    kmenuBtns.forEach(b => b.classList.toggle('active', b.dataset.kpanel === target));
    kpanels.forEach(p => p.classList.toggle('active', p.id === `kpanel-${target}`));
  });
});

// Status & Timer
function setStatus(text, state = 'ready') {
  statusText.textContent = text;
  statusText.className = `status-dot ${state}`;
}

function getTimeString() {
  return new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function startTimer() {
  startTime = Date.now();
  secondsCount.textContent = '0.0';
  timerText.classList.remove('hidden');
  timerInterval = setInterval(() => {
    secondsCount.textContent = ((Date.now() - startTime) / 1000).toFixed(1);
  }, 100);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerText.classList.add('hidden');
  return ((Date.now() - startTime) / 1000).toFixed(2);
}

// Markdown & Code Highlight
marked.setOptions({
  highlight: function(code, lang) {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
    return hljs.highlightAuto(code).value;
  },
  breaks: true
});

function formatMarkdownWithCopy(text) {
  const rawHtml = marked.parse(text);
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = rawHtml;

  tempDiv.querySelectorAll('pre').forEach(pre => {
    const codeEl = pre.querySelector('code');
    const langClass = Array.from(codeEl?.classList || []).find(c => c.startsWith('language-'));
    const lang = langClass ? langClass.replace('language-', '') : 'code';

    const header = document.createElement('div');
    header.className = 'code-header';
    header.innerHTML = `<span>${lang}</span><button class="copy-btn">คัดลอก</button>`;

    header.querySelector('.copy-btn').addEventListener('click', (e) => {
      navigator.clipboard.writeText(codeEl.innerText);
      e.target.textContent = 'คัดลอกแล้ว!';
      setTimeout(() => e.target.textContent = 'คัดลอก', 1500);
    });

    pre.insertBefore(header, codeEl);
  });

  return tempDiv;
}

// Sync Key UI
function syncKeyUI() {
  apiKeyInput.value = currentApiKey;
  if (currentApiKey) {
    navKeyStatus.classList.add('connected');
    activeKeyBadge.textContent = 'เชื่อมต่อ Key แล้ว';
    activeKeyBadge.classList.add('ok');
  } else {
    navKeyStatus.classList.remove('connected');
    activeKeyBadge.textContent = 'ยังไม่ตั้งค่า';
    activeKeyBadge.classList.remove('ok');
  }
}

function syncModelUI() {
  if (selectedModel) {
    sidebarModelName.textContent = selectedModel;
    topbarModelLabel.textContent = selectedModel;
  } else {
    sidebarModelName.textContent = 'ยังไม่ได้เลือกโมเดล';
    topbarModelLabel.textContent = 'เลือกโมเดล';
  }
}

function applyNewApiKey(newKey, announceInChat = true) {
  currentApiKey = newKey.trim();
  if (currentApiKey) {
    localStorage.setItem('saved_ai_key', currentApiKey);
  } else {
    localStorage.removeItem('saved_ai_key');
  }
  syncKeyUI();

  if (announceInChat && currentApiKey && chatHistory.length > 0) {
    appendSystemMessage('เปลี่ยน API Key ใหม่แล้ว (ประวัติแชทยังอยู่ครบ)');
  }
}

// Key Events
toggleKeyVisibilityBtn.addEventListener('click', () => {
  apiKeyInput.type = apiKeyInput.type === 'password' ? 'text' : 'password';
});

saveKeyBtn.addEventListener('click', () => {
  const newKey = apiKeyInput.value.trim();
  if (!newKey) return showToast('กรุณาใส่ API Key ก่อนบันทึก', 'warning');
  applyNewApiKey(newKey);
  setStatus('อัปเดต Key สำเร็จ', 'ready');
  showToast('อัปเดต API Key เรียบร้อยแล้ว', 'success');
});

testAndFetchKeyBtn.addEventListener('click', async () => {
  const newKey = apiKeyInput.value.trim();
  if (!newKey) return showToast('กรุณาใส่ API Key ก่อนทดสอบ', 'warning');
  applyNewApiKey(newKey);
  switchView('models');
  await fetchModels();
});

clearKeyBtn.addEventListener('click', () => {
  applyNewApiKey('', false);
  showToast('ล้าง API Key ปัจจุบันแล้ว', 'info');
});

// Saved Keys Vault
function maskKey(key) {
  if (key.length <= 10) return '••••••••';
  return `${key.slice(0, 6)}••••••${key.slice(-4)}`;
}

function renderSavedKeys() {
  savedKeysCount.textContent = savedKeysVault.length;
  savedKeysList.innerHTML = '';

  if (savedKeysVault.length === 0) {
    savedKeysList.innerHTML = '<div style="color: var(--text-muted); font-size: 13px; text-align: center; padding: 16px;">ยังไม่มี Key ที่บันทึกไว้ในคลัง</div>';
    return;
  }

  savedKeysVault.forEach((item, idx) => {
    const row = document.createElement('div');
    row.className = 'saved-key-item';
    const isCurrent = item.key === currentApiKey;

    row.innerHTML = `
      <div class="sk-info">
        <div class="sk-title-row">
          <strong>${escapeHtml(item.label)}</strong>
          <span class="sk-cat">${escapeHtml(item.category)}</span>
          ${isCurrent ? '<span class="mc-active-tag">● ใช้งานอยู่</span>' : ''}
        </div>
        <div class="sk-masked">${maskKey(item.key)}</div>
      </div>
      <div class="sk-actions">
        <button class="btn btn-secondary btn-use-key">ใช้งาน</button>
        <button class="btn btn-ghost-danger btn-del-key">ลบ</button>
      </div>
    `;

    row.querySelector('.btn-use-key').addEventListener('click', () => {
      applyNewApiKey(item.key);
      renderSavedKeys();
      showToast(`สลับมาใช้ Key: ${item.label}`, 'success');
    });

    row.querySelector('.btn-del-key').addEventListener('click', () => {
      savedKeysVault.splice(idx, 1);
      localStorage.setItem('saved_ai_keys_vault', JSON.stringify(savedKeysVault));
      renderSavedKeys();
      showToast('ลบ Key ออกจากคลังแล้ว', 'info');
    });

    savedKeysList.appendChild(row);
  });
}

addSavedKeyBtn.addEventListener('click', () => {
  const label = newKeyLabel.value.trim();
  const category = newKeyCategory.value;
  const key = newKeyValue.value.trim();

  if (!label || !key) return showToast('กรุณากรอกชื่อเรียกและค่า API Key ให้ครบ', 'warning');

  savedKeysVault.push({ label, category, key });
  localStorage.setItem('saved_ai_keys_vault', JSON.stringify(savedKeysVault));

  newKeyLabel.value = '';
  newKeyValue.value = '';
  renderSavedKeys();
  showToast(`บันทึก "${label}" ลงคลังเรียบร้อย`, 'success');
});

// System Prompt
systemPromptInput.value = systemPrompt;
document.querySelectorAll('.preset-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    systemPromptInput.value = chip.dataset.sys;
  });
});

saveSystemPromptBtn.addEventListener('click', () => {
  systemPrompt = systemPromptInput.value.trim();
  localStorage.setItem('saved_system_prompt', systemPrompt);
  showToast('บันทึก System Prompt แล้ว', 'success');
});

resetAllDataBtn.addEventListener('click', () => {
  if (!confirm('ต้องการล้างประวัติแชท, API Key และตั้งค่าทั้งหมดใช่หรือไม่?')) return;
  localStorage.clear();
  currentApiKey = '';
  selectedModel = '';
  systemPrompt = '';
  savedKeysVault = [];
  chatHistory = [];
  systemPromptInput.value = '';
  syncKeyUI();
  syncModelUI();
  renderSavedKeys();
  clearChatUI();
  showToast('รีเซ็ตข้อมูลทั้งหมดเรียบร้อย', 'info');
});

// ================= MODELS HUB =================
function updateCategoryCounts(models) {
  const counts = { all: models.length, flagship: 0, fast: 0, uncen: 0, specialized: 0 };
  models.forEach(id => {
    const info = window.getModelInfo(id);
    if (counts[info.category] !== undefined) counts[info.category]++;
  });
  Object.keys(counts).forEach(k => {
    const el = document.getElementById(`count-${k}`);
    if (el) el.textContent = counts[k];
  });
  navModelCount.textContent = models.length;
}

function selectModel(modelId, goToChat = true) {
  selectedModel = modelId;
  localStorage.setItem('saved_ai_model', modelId);
  syncModelUI();
  renderModels();
  showToast(`เลือกโมเดล: ${modelId}`, 'success');
  if (goToChat) switchView('chat');
}

function inspectModel(modelId) {
  inspectedModelId = modelId;
  const info = window.getModelInfo(modelId);
  const catMeta = window.MODEL_CATEGORIES[info.category] || { shortLabel: info.category };

  inspectorPlaceholder.classList.add('hidden');
  inspectorContent.classList.remove('hidden');

  inspCategoryBadge.textContent = catMeta.shortLabel;
  inspCategoryBadge.className = `insp-badge mc-badge ${info.category}`;
  inspProvider.textContent = info.provider;
  inspTitle.textContent = info.id;
  inspSummary.textContent = info.summary;

  inspCapabilities.innerHTML = info.capabilities.map(c => `<li>${escapeHtml(c)}</li>`).join('');
  inspPros.innerHTML = info.pros.map(p => `<li>${escapeHtml(p)}</li>`).join('');
  inspCons.innerHTML = info.cons.map(c => `<li>${escapeHtml(c)}</li>`).join('');

  renderModels();
}

selectInspectedModelBtn.addEventListener('click', () => {
  if (inspectedModelId) selectModel(inspectedModelId, true);
});

function renderModels() {
  updateCategoryCounts(availableModels);

  if (availableModels.length === 0) {
    modelsEmptyState.classList.remove('hidden');
    modelsGridContainer.innerHTML = '';
    return;
  }

  modelsEmptyState.classList.add('hidden');
  modelsGridContainer.innerHTML = '';

  const q = searchQuery.toLowerCase();
  const filtered = availableModels
    .map(id => window.getModelInfo(id))
    .filter(info => {
      const matchCat = activeCategory === 'all' || info.category === activeCategory;
      const matchSearch = !q || info.id.toLowerCase().includes(q) || info.provider.toLowerCase().includes(q) || info.summary.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

  if (filtered.length === 0) {
    modelsGridContainer.innerHTML = '<div class="empty-state"><h4>ไม่พบโมเดลที่ตรงกับเงื่อนไข</h4><p>ลองเปลี่ยนคำค้นหาหรือเลือกหมวดหมู่ "ทั้งหมด"</p></div>';
    return;
  }

  const categoryOrder = ['flagship', 'fast', 'uncen', 'specialized'];
  categoryOrder.forEach(catKey => {
    const groupItems = filtered.filter(m => m.category === catKey);
    if (groupItems.length === 0) return;

    const catMeta = window.MODEL_CATEGORIES[catKey];
    const groupEl = document.createElement('div');
    groupEl.className = 'category-group';
    groupEl.innerHTML = `
      <div class="category-group-header">
        <h3>${catMeta.label} (${groupItems.length})</h3>
        <span>${catMeta.desc}</span>
      </div>
      <div class="models-grid"></div>
    `;

    const gridEl = groupEl.querySelector('.models-grid');
    groupItems.forEach(info => {
      const card = document.createElement('div');
      card.className = `model-card${info.id === inspectedModelId ? ' inspected' : ''}${info.id === selectedModel ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="mc-top">
          <span class="mc-provider">${escapeHtml(info.provider)}</span>
          <span class="mc-badge ${info.category}">${escapeHtml(info.badge)}</span>
        </div>
        <div class="mc-title">${escapeHtml(info.id)}</div>
        <div class="mc-desc">${escapeHtml(info.summary)}</div>
        <div class="mc-footer">
          ${info.id === selectedModel ? '<span class="mc-active-tag">✓ กำลังใช้งาน</span>' : '<span style="color:var(--text-muted)">คลิกดูรายละเอียด</span>'}
          <button class="mc-use-btn">ใช้โมเดลนี้</button>
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('mc-use-btn')) {
          e.stopPropagation();
          selectModel(info.id, true);
          return;
        }
        inspectModel(info.id);
      });

      gridEl.appendChild(card);
    });

    modelsGridContainer.appendChild(groupEl);
  });
}

categoryTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    activeCategory = tab.dataset.cat;
    categoryTabs.forEach(t => t.classList.toggle('active', t.dataset.cat === activeCategory));
    renderModels();
  });
});

modelSearchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderModels();
});

loadPreviewModelsBtn.addEventListener('click', () => {
  availableModels = [...window.PREVIEW_MODEL_IDS];
  renderModels();
  inspectModel(availableModels[0]);
  showToast('โหลดรายการโมเดลตัวอย่างแล้ว (ใส่ Key เพื่อดึงจาก API จริง)', 'info');
});

async function fetchModels() {
  if (!currentApiKey) {
    showToast('กรุณาใส่ API Key ก่อนดึงรายชื่อโมเดล', 'warning');
    switchView('keys');
    return;
  }

  fetchAbortController = new AbortController();
  fetchModelsBtn.disabled = true;
  stopFetchBtn.disabled = false;
  setStatus('กำลังดึงรายชื่อโมเดล...', 'busy');

  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${currentApiKey}` },
      signal: fetchAbortController.signal
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);

    const models = (data.data || []).map(m => m.id).filter(Boolean);
    availableModels = models;
    renderModels();

    if (models.length > 0 && !selectedModel) {
      selectedModel = models[0];
      localStorage.setItem('saved_ai_model', selectedModel);
      syncModelUI();
    }
    if (models.length > 0) inspectModel(selectedModel || models[0]);

    setStatus(`พร้อมใช้งาน (${models.length} โมเดล)`, 'ready');
    showToast(`ดึงโมเดลสำเร็จ ${models.length} รายการ`, 'success');
  } catch (err) {
    if (err.name === 'AbortError') {
      setStatus('หยุดการดึงโมเดลแล้ว', 'ready');
      showToast('ยกเลิกการดึงโมเดลแล้ว', 'info');
    } else {
      setStatus(`Error: ${err.message}`, 'error');
      showToast(`ดึงโมเดลไม่สำเร็จ: ${err.message}`, 'error');
    }
  } finally {
    fetchModelsBtn.disabled = false;
    stopFetchBtn.disabled = true;
    fetchAbortController = null;
  }
}

fetchModelsBtn.addEventListener('click', fetchModels);
stopFetchBtn.addEventListener('click', () => {
  if (fetchAbortController) fetchAbortController.abort();
});

// ================= CHAT WORKSPACE =================
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hideWelcomeCard() {
  if (welcomeCard) welcomeCard.classList.add('hidden');
}

function clearChatUI() {
  chatHistory = [];
  chatBox.innerHTML = '';
  if (welcomeCard) {
    welcomeCard.classList.remove('hidden');
    chatBox.appendChild(welcomeCard);
  }
}

clearChatBtn.addEventListener('click', () => {
  if (chatAbortController) chatAbortController.abort();
  clearChatUI();
  showToast('ล้างประวัติแชทเรียบร้อย', 'info');
});

function appendSystemMessage(text) {
  hideWelcomeCard();
  const wrapper = document.createElement('div');
  wrapper.className = 'message system';
  wrapper.innerHTML = `<div class="bubble">${escapeHtml(text)} • ${getTimeString()}</div>`;
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function appendUserMessage(text) {
  hideWelcomeCard();
  const wrapper = document.createElement('div');
  wrapper.className = 'message user';
  wrapper.innerHTML = `
    <div class="msg-header">YOU • ${getTimeString()}</div>
    <div class="bubble"></div>
  `;
  wrapper.querySelector('.bubble').textContent = text;
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;
}

function createAIMessageBubble(modelName) {
  hideWelcomeCard();
  const wrapper = document.createElement('div');
  wrapper.className = 'message ai';
  wrapper.innerHTML = `
    <div class="msg-header">
      <span>CODEX (${escapeHtml(modelName)})</span>
      <span class="ai-meta">• กำลังพิมพ์...</span>
    </div>
    <div class="bubble">▍</div>
  `;
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;
  return {
    bubble: wrapper.querySelector('.bubble'),
    meta: wrapper.querySelector('.ai-meta')
  };
}

async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text) return;

  if (!currentApiKey) {
    showToast('กรุณาใส่ API Key ก่อนเริ่มแชท', 'warning');
    switchView('keys');
    return;
  }
  if (!selectedModel) {
    showToast('กรุณาเลือกโมเดลก่อนส่งข้อความ', 'warning');
    switchView('models');
    return;
  }

  chatInput.value = '';
  chatInput.style.height = 'auto';
  appendUserMessage(text);
  chatHistory.push({ role: 'user', content: text });

  const messagesPayload = systemPrompt
    ? [{ role: 'system', content: systemPrompt }, ...chatHistory]
    : chatHistory;

  sendBtn.disabled = true;
  stopChatBtn.classList.remove('hidden');
  chatAbortController = new AbortController();
  setStatus(`กำลังประมวลผล (${selectedModel})...`, 'busy');
  startTimer();

  const aiUI = createAIMessageBubble(selectedModel);
  let fullReply = '';
  let sseBuffer = '';

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${currentApiKey}`
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: messagesPayload,
        stream: true
      }),
      signal: chatAbortController.signal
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
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              fullReply += delta;
              aiUI.bubble.textContent = fullReply + ' ▍';
              chatBox.scrollTop = chatBox.scrollHeight;
            }
          } catch (e) {
            // ข้ามบรรทัดที่ parse ไม่ได้
          }
        }
      }
    }

    const duration = stopTimer();
    const finishTime = getTimeString();
    aiUI.bubble.innerHTML = '';
    aiUI.bubble.appendChild(formatMarkdownWithCopy(fullReply || '(ไม่มีข้อความตอบกลับ)'));
    aiUI.meta.textContent = `• ตอบเสร็จเมื่อ ${finishTime} (ใช้เวลา ${duration}s)`;

    chatHistory.push({ role: 'assistant', content: fullReply });
    setStatus('พร้อมใช้งาน', 'ready');
  } catch (err) {
    const duration = stopTimer();
    if (err.name === 'AbortError') {
      aiUI.bubble.innerHTML = '';
      aiUI.bubble.appendChild(formatMarkdownWithCopy(fullReply || '(หยุดการสร้างคำตอบแล้ว)'));
      aiUI.meta.textContent = `• หยุดโดยผู้ใช้ (${duration}s)`;
      if (fullReply) chatHistory.push({ role: 'assistant', content: fullReply });
      else chatHistory.pop();
      setStatus('หยุดสร้างคำตอบแล้ว', 'ready');
    } else {
      aiUI.bubble.textContent = `เกิดข้อผิดพลาด: ${err.message}`;
      aiUI.meta.textContent = `• ล้มเหลวเมื่อ ${getTimeString()}`;
      setStatus('เกิดข้อผิดพลาด', 'error');
      chatHistory.pop();
      showToast(`เกิดข้อผิดพลาด: ${err.message}`, 'error');
    }
  } finally {
    sendBtn.disabled = false;
    stopChatBtn.classList.add('hidden');
    chatAbortController = null;
    chatInput.focus();
  }
}

stopChatBtn.addEventListener('click', () => {
  if (chatAbortController) chatAbortController.abort();
});

chatInput.addEventListener('input', function() {
  this.style.height = 'auto';
  this.style.height = this.scrollHeight + 'px';
});

sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

// Welcome Shortcuts
document.querySelectorAll('.w-step[data-goto]').forEach(step => {
  step.addEventListener('click', () => switchView(step.dataset.goto));
});
document.getElementById('focusChatStep')?.addEventListener('click', () => chatInput.focus());
document.querySelectorAll('.qp-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    chatInput.value = chip.dataset.prompt;
    chatInput.focus();
  });
});

// Init
syncKeyUI();
syncModelUI();
renderSavedKeys();
renderModels();
