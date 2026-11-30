// ตัวแปลงคำสั่ง Agent ที่ทนทานต่อรูปแบบโค้ดหลายบรรทัดและอักขระพิเศษ

function tryParseTolerantJson(raw) {
  const cleaned = raw.trim();
  try {
    return JSON.parse(cleaned);
  } catch {}

  // ซ่อม literal newline / tab ที่อยู่ใน string ของ JSON
  let inString = false;
  let escaped = false;
  let repaired = '';
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escaped) {
      repaired += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      repaired += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      repaired += ch;
      continue;
    }
    if (inString && ch === '\n') {
      repaired += '\\n';
      continue;
    }
    if (inString && ch === '\r') {
      continue;
    }
    if (inString && ch === '\t') {
      repaired += '\\t';
      continue;
    }
    repaired += ch;
  }

  try {
    return JSON.parse(repaired);
  } catch {
    return null;
  }
}

function parseXmlAttributes(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrStr || '')) !== null) {
    attrs[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  return attrs;
}

export function parseAgentActions(text) {
  const src = text || '';
  const actions = [];
  let idx = 0;

  // 1. รองรับ <agent_write path="...">...</agent_write> (ไม่ต้อง escape โค้ดเลย!)
  const writeRe = /<agent_write\s+([^>]*?)>([\s\S]*?)<\/agent_write>/gi;
  let wm;
  while ((wm = writeRe.exec(src)) !== null) {
    const attrs = parseXmlAttributes(wm[1]);
    if (attrs.path) {
      actions.push({
        id: `act-${Date.now()}-${idx++}`,
        tool: 'write_file',
        args: { path: attrs.path, content: wm[2].replace(/^\r?\n/, '') },
        status: 'pending',
        result: null
      });
    }
  }

  // 2. รองรับ <agent_call tool="..." ... /> หรือ <agent_call ...>...</agent_call>
  const callRe = /<agent_call\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/agent_call>)/gi;
  let cm;
  while ((cm = callRe.exec(src)) !== null) {
    const attrs = parseXmlAttributes(cm[1]);
    const body = (cm[2] || '').trim();
    const tool = attrs.tool;
    if (!tool) continue;

    if (tool === 'mcp_call') {
      let args = {};
      if (body) args = tryParseTolerantJson(body) || {};
      else {
        const { tool: _t, server: _s, mcpTool: _m, ...rest } = attrs;
        args = rest;
      }
      actions.push({
        id: `act-${Date.now()}-${idx++}`,
        tool: 'mcp_call',
        server: attrs.server || 'roblox-studio',
        mcpTool: attrs.mcpTool || attrs.name,
        args,
        status: 'pending',
        result: null
      });
    } else {
      const { tool: _t, ...rest } = attrs;
      const parsedBody = body ? tryParseTolerantJson(body) : null;
      actions.push({
        id: `act-${Date.now()}-${idx++}`,
        tool,
        args: parsedBody || rest,
        status: 'pending',
        result: null
      });
    }
  }

  // 3. รองรับ ```agent-tool ... ``` JSON (พร้อมตัวซ่อม newline อัตโนมัติ)
  const jsonBlockRe = /```agent-tool\s*([\s\S]*?)```/g;
  let jm;
  while ((jm = jsonBlockRe.exec(src)) !== null) {
    const parsed = tryParseTolerantJson(jm[1]);
    if (parsed && parsed.tool) {
      actions.push({
        id: `act-${Date.now()}-${idx++}`,
        tool: parsed.tool,
        server: parsed.server,
        mcpTool: parsed.mcpTool,
        args: parsed.args || parsed,
        status: 'pending',
        result: null
      });
    }
  }

  return actions;
}

export function formatStreamingDisplay(text) {
  if (!text) return '';
  // แปลงบล็อกที่จบแล้วเป็นข้อความสั้นๆ และซ่อนโค้ดยาวๆ ที่กำลังสตรีมอยู่
  let out = text
    .replace(/<agent_write\s+[^>]*?path\s*=\s*["']([^"']+)["'][^>]*?>[\s\S]*?<\/agent_write>/gi, '\n✅ เตรียมไฟล์: $1\n')
    .replace(/<agent_call\s+[^>]*?tool\s*=\s*["']([^"']+)["'][^>]*?(?:\/>|>[\s\S]*?<\/agent_call>)/gi, '\n⚡ เตรียมคำสั่ง: $1\n')
    .replace(/```agent-tool\s*[\s\S]*?```/g, '\n⚡ เตรียมคำสั่ง...\n');

  // จัดการบล็อกที่กำลังพิมพ์ค้างอยู่ (ยังไม่ปิด)
  out = out.replace(/<agent_write\s+[^>]*?path\s*=\s*["']([^"']+)["'][^>]*?>[\s\S]*$/gi, '\n⚡ กำลังเขียนไฟล์: $1 ...\n');
  out = out.replace(/<agent_write[\s\S]*$/gi, '\n⚡ กำลังเขียนไฟล์...\n');
  out = out.replace(/<agent_call[\s\S]*$/gi, '\n⚡ กำลังเตรียมคำสั่ง...\n');
  out = out.replace(/```agent-tool[\s\S]*$/gi, '\n⚡ กำลังเตรียมคำสั่ง...\n');

  return out.trim();
}

export function stripAgentToolBlocks(text, hasActions = true) {
  if (!text) return '';
  const stripped = text
    .replace(/<agent_write\s+[^>]*?>[\s\S]*?<\/agent_write>/gi, '')
    .replace(/<agent_call\s+[^>]*?(?:\/>|>[\s\S]*?<\/agent_call>)/gi, '')
    .replace(/```agent-tool\s*[\s\S]*?```/g, '')
    .trim();

  // ป้องกันกรณี tag ไม่ปิดหรือ parse ไม่ผ่าน: ห่อด้วย code block เพื่อไม่ให้ marked/innerHTML กลืนแท็กหายไป
  if (!stripped && !hasActions) {
    return '```text\n' + text.trim() + '\n```';
  }
  if (/<agent_write|<agent_call/i.test(stripped)) {
    return stripped.replace(/(<agent_write[\s\S]*$)/i, '\n```text\n$1\n```\n⚠️ *(คำสั่งสร้างไฟล์ถูกตัดกลางคันเนื่องจากถึงขีดจำกัดความยาว — พิมพ์ "ทำต่อ" ได้)*');
  }
  return stripped;
}
