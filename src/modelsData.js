export const MODEL_CATEGORIES = {
  flagship: {
    id: 'flagship',
    label: '🌟 วิเคราะห์ขั้นสูง (Flagship)',
    shortLabel: 'Flagship',
    desc: 'โมเดลตัวท็อป ฉลาดสูง เหมาะกับงานซับซ้อน เขียนโค้ดระดับลึก และวิเคราะห์เหตุผล'
  },
  fast: {
    id: 'fast',
    label: '⚡ เร็ว & คุ้มค่า (Fast / Flash)',
    shortLabel: 'Fast',
    desc: 'ตอบไว Latency ต่ำ เหมาะกับงานทั่วไป แชทโต้ตอบเร็ว และงานที่ต้องการความคล่องตัว'
  },
  uncen: {
    id: 'uncen',
    label: '🔓 ไร้ข้อจำกัด (Uncensored)',
    shortLabel: 'Uncensored',
    desc: 'โมเดลที่ปลดล็อกข้อจำกัดการกรองคำตอบ (Uncensored / Abliterated) ตอบตรงไปตรงมา'
  },
  specialized: {
    id: 'specialized',
    label: '🎯 เฉพาะทาง (Specialized)',
    shortLabel: 'เฉพาะทาง',
    desc: 'โมเดลที่ปรับแต่งมาเฉพาะด้าน เช่น กฎหมาย การเงิน หรือรุ่นทดลองเฉพาะทาง'
  }
};

export const PREVIEW_MODEL_IDS = [
  'chatgpt-6.2-sol',
  'chatgpt-6.2-sol-fast-mode',
  'chatgpt-6.1-sol',
  'chatgpt-6.1-sol-fast-mode',
  'chatgpt-6.2-astra',
  'chatgpt-6.2-astra-fast-mode',
  'claude-opus-5.5-pure',
  'claude-sonnet-5.5-pure',
  'gemini-4-hydrogen',
  'gemini-4-argon',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-3.8-flash',
  'deepseek-4-pro',
  'deepseek-4.1-flash-1017',
  'qwen-4-max',
  'glm-5.4',
  'ashborn-1-money',
  'ashborn-1-law',
  'chatgpt-2.6-sunburst',
  'deepseek-4.1-flash-uncen',
  'deepseek-4.1-flash-uncen-ultra',
  'deepseek-4.1-uncen-lite',
  'deepseek-4.1-uncen-abliterated',
  'deepseek-4.1-uncen-fast',
  'chatgpt-6.2-sol-uncen',
  'chatgpt-6.1-sol-uncen',
  'chatgpt-6.2-astra-uncen',
  'chatgpt-6-astra-uncen'
];

const EXACT_MODEL_PROFILES = {
  'chatgpt-6.2-sol': {
    category: 'flagship',
    provider: 'ChatGPT / Sol Series',
    badge: 'เรือธงล่าสุด',
    summary: 'โมเดลเรือธงรุ่น 6.2 สาย Sol ที่เน้นความสมดุลระหว่างความฉลาดในการคิดวิเคราะห์และการเขียนโค้ด',
    capabilities: [
      'เขียนและดีบักโค้ดซับซ้อนได้หลายภาษาอย่างแม่นยำ',
      'วางแผนสถาปัตยกรรมระบบ วิเคราะห์ตรรกะ และสรุปเอกสารยาวได้ดี',
      'สื่อสารภาษาไทยและภาษาอังกฤษเป็นธรรมชาติ'
    ],
    pros: ['ความแม่นยำสูงมากในงานวิเคราะห์', 'เข้าใจบริบทการสนทนายาวๆ ได้ดีเยี่ยม', 'ตอบเป็นโครงสร้างอ่านง่าย'],
    cons: ['ความเร็วในการเริ่มตอบช้ากว่ารุ่น fast-mode เล็กน้อย', 'ใช้ทรัพยากร/โควตาสูงกว่ารุ่นเล็ก']
  },
  'chatgpt-6.2-astra': {
    category: 'flagship',
    provider: 'ChatGPT / Astra Series',
    badge: 'เหตุผลขั้นสูง',
    summary: 'โมเดลตระกูล Astra รุ่น 6.2 ที่เน้นการคิดเป็นขั้นตอน (Reasoning) และงานเชิงลึก',
    capabilities: [
      'แก้โจทย์คณิตศาสตร์ ตรรกะ และอัลกอริทึมที่ซับซ้อน',
      'วิเคราะห์โค้ดเชิงลึกและหาช่องโหว่/บั๊กที่ซ่อนอยู่',
      'ช่วยออกแบบและเขียนงานเชิงวิชาการหรือเทคนิค'
    ],
    pros: ['คิดวิเคราะห์เป็นระบบ รอบคอบ', 'ผิดพลาดน้อยในโจทย์ที่ต้องใช้หลายขั้นตอน'],
    cons: ['อาจใช้เวลาคิดนานกว่าปกติในคำถามง่ายๆ', 'บางครั้งคำตอบอาจยาวเกินจำเป็น']
  },
  'claude-opus-5.5-pure': {
    category: 'flagship',
    provider: 'Claude / Opus',
    badge: 'ตัวท็อปสายเขียน & โค้ด',
    summary: 'โมเดลระดับสูงสุดของตระกูล Claude โดดเด่นเรื่องความละเอียดอ่อนของภาษาและการเขียนโค้ดระดับ Production',
    capabilities: [
      'เขียนโค้ดขนาดใหญ่ Refactor โปรเจกต์ และอธิบายโค้ดได้เข้าใจง่าย',
      'เขียนบทความ งานสร้างสรรค์ และแปลภาษาได้สละสลวย',
      'ปฏิบัติตามคำสั่งซับซ้อน (System Prompt) ได้เคร่งครัด'
    ],
    pros: ['สำนวนภาษาเป็นธรรมชาติที่สุดรุ่นหนึ่ง', 'โค้ดสะอาดและคำนึงถึง Edge Cases ดีมาก'],
    cons: ['ความเร็วตอบช้ากว่ารุ่น Sonnet/Flash', 'มีแนวโน้มระมัดระวังเรื่องนโยบายความปลอดภัยสูง']
  },
  'claude-sonnet-5.5-pure': {
    category: 'flagship',
    provider: 'Claude / Sonnet',
    badge: 'สมดุลยอดนิยม',
    summary: 'โมเดลสายสมดุลของ Claude ที่เร็วกว่า Opus แต่ยังคงความฉลาดในการเขียนโค้ดและงานทั่วไปสูงมาก',
    capabilities: [
      'เขียนโค้ด Frontend/Backend, วิเคราะห์ข้อมูล และช่วยงานประจำวัน',
      'สรุปเนื้อหา ตอบคำถาม และปรับปรุงงานเขียนได้รวดเร็ว'
    ],
    pros: ['สมดุลระหว่างความเร็วและความฉลาดดีมาก', 'เหมาะเป็นโมเดลหลักในการทำงานทุกวัน'],
    cons: ['งานตรรกะสุดขั้วอาจเป็นรองรุ่น Opus เล็กน้อย']
  },
  'gemini-4-hydrogen': {
    category: 'flagship',
    provider: 'Google / Gemini 4',
    badge: 'สมดุล & Context กว้าง',
    summary: 'โมเดล Gemini 4 รุ่นมาตรฐานระดับสูง รองรับบริบทกว้างและการวิเคราะห์ที่หลากหลาย',
    capabilities: [
      'จัดการข้อมูลยาวๆ สรุปเอกสาร และวิเคราะห์โค้ดข้ามไฟล์',
      'ทำงานร่วมกับคำสั่งภาษาไทยได้ดีและเข้าใจบริบทไว'
    ],
    pros: ['ความเร็วดีเมื่อเทียบกับความฉลาด', 'รองรับบริบทขนาดใหญ่ได้เสถียร'],
    cons: ['งานเขียนสร้างสรรค์บางแนวอาจดูเป็นทางการกว่ารุ่น Claude']
  },
  'gemini-4-argon': {
    category: 'flagship',
    provider: 'Google / Gemini 4',
    badge: 'ประสิทธิภาพสูง',
    summary: 'โมเดล Gemini 4 สายประมวลผลลึก เหมาะกับงานวิเคราะห์เชิงเทคนิคและการแก้ปัญหา',
    capabilities: [
      'วิเคราะห์ปัญหาทางวิศวกรรม โค้ด และตรรกะซับซ้อน',
      'สรุปและสังเคราะห์ข้อมูลจากหลายมุมมอง'
    ],
    pros: ['ตอบตรงประเด็นและมีโครงสร้างชัดเจน', 'เสถียรกับงานเทคนิค'],
    cons: ['ความเร็วปานกลาง ไม่ไวเท่าตระกูล Flash/Neon']
  },
  'deepseek-4-pro': {
    category: 'flagship',
    provider: 'DeepSeek',
    badge: 'เทพโค้ด & คณิต',
    summary: 'โมเดลระดับ Pro จาก DeepSeek ที่ขึ้นชื่อเรื่องความแข็งแกร่งด้าน Coding, Math และ Reasoning',
    capabilities: [
      'เขียนโค้ดระดับระบบ อัลกอริทึม และแก้โจทย์คณิตศาสตร์ขั้นสูง',
      'วิเคราะห์ปัญหาทางเทคนิคอย่างเป็นขั้นเป็นตอน'
    ],
    pros: ['เก่งเรื่องโค้ดและตรรกะมากเป็นพิเศษ', 'อธิบายเหตุผลได้ละเอียด'],
    cons: ['ภาษาไทยเชิงวรรณศิลป์อาจสู้ Claude/ChatGPT ไม่ได้ในบางบริบท']
  },
  'qwen-4-max': {
    category: 'flagship',
    provider: 'Qwen (Alibaba)',
    badge: 'ทรงพลังรอบด้าน',
    summary: 'โมเดลรุ่นใหญ่สุดของตระกูล Qwen 4 รองรับหลายภาษาได้ดีมากรวมถึงไทย จีน อังกฤษ',
    capabilities: [
      'เขียนโค้ด วิเคราะห์ข้อมูล และแปลภาษาเอเชีย-อังกฤษได้แม่นยำ',
      'จัดการงานเอกสารและงานธุรกิจทั่วไปได้ดี'
    ],
    pros: ['เก่งทั้งโค้ดและภาษาเอเชีย', 'ตอบข้อมูลเป็นระบบ'],
    cons: ['บางคำตอบอาจมีรูปแบบซ้ำๆ หากไม่กำหนด Prompt ให้ชัด']
  },
  'glm-5.4': {
    category: 'flagship',
    provider: 'Zhipu / GLM',
    badge: 'เอนกประสงค์',
    summary: 'โมเดล GLM รุ่น 5.4 ที่มีความสามารถรอบด้าน ทั้งการสนทนา การสรุป และงานเขียนโค้ด',
    capabilities: [
      'ช่วยเขียนโค้ดทั่วไป สรุปบทความ และตอบคำถามความรู้รอบตัว',
      'รองรับการทำงานหลายภาษา'
    ],
    pros: ['ใช้งานได้หลากหลาย ตอบค่อนข้างไว'],
    cons: ['ภาษาไทยเฉพาะทางบางคำอาจไม่เป็นธรรมชาติเท่าโมเดลตะวันตกตัวท็อป']
  },
  'ashborn-1-money': {
    category: 'specialized',
    provider: 'Ashborn Specialized',
    badge: 'การเงิน & ธุรกิจ',
    summary: 'โมเดลเฉพาะทางที่ปรับแต่งมาสำหรับเรื่องการเงิน การลงทุน เศรษฐศาสตร์ และการวางแผนธุรกิจ',
    capabilities: [
      'วิเคราะห์งบการเงิน กลยุทธ์ธุรกิจ กระแสเงินสด และการบริหารความเสี่ยง',
      'อธิบายศัพท์การเงิน การเทรด และโมเดลธุรกิจ'
    ],
    pros: ['เข้าใจบริบทและคำศัพท์ทางการเงินลึกซึ้งกว่าโมเดลทั่วไป', 'ให้มุมมองเชิงธุรกิจได้ตรงจุด'],
    cons: ['ไม่เหมาะกับงานเขียนโค้ดซับซ้อนหรืองานทั่วไปนอกสายการเงิน', 'ข้อมูลตลาดจริงอาจไม่อัปเดตแบบเรียลไทม์']
  },
  'ashborn-1-law': {
    category: 'specialized',
    provider: 'Ashborn Specialized',
    badge: 'กฎหมาย & สัญญา',
    summary: 'โมเดลเฉพาะทางด้านกฎหมาย การร่าง/ตรวจทานสัญญา และข้อกำหนดทางกฎหมาย',
    capabilities: [
      'ช่วยร่างโครงสร้างสัญญา วิเคราะห์เงื่อนไข และสรุปประเด็นทางกฎหมาย',
      'อธิบายหลักกฎหมายเบื้องต้นและข้อควรระวังในเอกสาร'
    ],
    pros: ['ใช้สำนวนและกรอบคิดทางกฎหมายได้ดี', 'ช่วยจับจุดเสี่ยงในข้อความสัญญาได้ไว'],
    cons: ['ใช้เป็นข้อมูลอ้างอิงเบื้องต้นเท่านั้น ไม่สามารถแทนทนายความจริงได้', 'กฎหมายไทยเฉพาะมาตราอาจต้องตรวจสอบซ้ำ']
  },
  'chatgpt-2.6-sunburst': {
    category: 'specialized',
    provider: 'ChatGPT / Legacy-Experimental',
    badge: 'รุ่นเฉพาะทาง / ทดลอง',
    summary: 'โมเดลรุ่น Sunburst 2.6 ที่มีความเฉพาะตัวในสไตล์การตอบและพฤติกรรมเฉพาะทาง',
    capabilities: [
      'สนทนาทั่วไป ทดลองเปรียบเทียบสไตล์คำตอบกับรุ่นใหม่',
      'ใช้งานเบาๆ ที่ไม่ต้องการ Reasoning ยุคใหม่'
    ],
    pros: ['สไตล์การตอบเฉพาะตัว ไม่ซ้ำกับรุ่น 6.x'],
    cons: ['ความฉลาดและความแม่นยำในการเขียนโค้ดเป็นรองรุ่น 6.1/6.2 อย่างชัดเจน']
  }
};

export function getModelInfo(modelId) {
  const id = (modelId || '').trim();
  const lower = id.toLowerCase();

  if (EXACT_MODEL_PROFILES[id]) {
    return { id, ...EXACT_MODEL_PROFILES[id] };
  }

  if (lower.includes('uncen') || lower.includes('abliterated')) {
    const isUltra = lower.includes('ultra');
    const isLite = lower.includes('lite');
    const isFast = lower.includes('fast') || lower.includes('flash');
    const isAbliterated = lower.includes('abliterated');

    let provider = 'Uncensored Model';
    if (lower.includes('deepseek')) provider = 'DeepSeek (Uncensored)';
    else if (lower.includes('chatgpt')) provider = 'ChatGPT (Uncensored)';
    else if (lower.includes('claude')) provider = 'Claude (Uncensored)';

    let badge = 'Uncensored';
    if (isAbliterated) badge = 'Abliterated (ปลดล็อกลึก)';
    else if (isUltra) badge = 'Uncen Ultra';
    else if (isLite) badge = 'Uncen Lite';
    else if (isFast) badge = 'Uncen Fast';

    const pros = ['ไม่ปฏิเสธคำขอด้วยข้อจำกัดทั่วไป ตอบตรงไปตรงมา', 'เหมาะกับงานวิจัย Red Team, เขียนนิยายดาร์ก หรือทดสอบความปลอดภัย'];
    if (isFast || isLite) pros.push('ตอบสนองรวดเร็วมาก ใช้ทรัพยากรน้อย');
    if (isUltra) pros.push('ความละเอียดและความลึกของคำตอบสูงกว่ารุ่นปกติ');

    const cons = ['อาจให้คำตอบที่ไม่มีการคัดกรองความเสี่ยง ผู้ใช้ต้องตรวจสอบความถูกต้องเอง'];
    if (isLite || isFast) cons.push('ความซับซ้อนในการวิเคราะห์เชิงลึกน้อยกว่ารุ่นเรือธงปกติ');

    return {
      id,
      category: 'uncen',
      provider,
      badge,
      summary: `โมเดลสายไร้ข้อจำกัด (${badge}) ที่ปรับแต่งให้ลดการเซนเซอร์คำตอบ เหมาะสำหรับงานที่ต้องการความตรงไปตรงมาโดยไม่ติดตัวกรองมาตรฐาน`,
      capabilities: [
        'ตอบคำถามเชิงลึกหรือหัวข้อที่โมเดลทั่วไปมักปฏิเสธ',
        'ช่วยเขียนโค้ด ทดสอบแนวคิด หรือสร้างสรรค์เนื้อหาได้อิสระเต็มที่',
        isAbliterated ? 'ผ่านการปรับ Weight (Abliteration) เพื่อลดพฤติกรรมการปฏิเสธโดยเฉพาะ' : 'ปรับจูนคำตอบให้เปิดกว้างและยืดหยุ่น'
      ],
      pros,
      cons
    };
  }

  if (lower.includes('fast') || lower.includes('flash') || lower.includes('lite') || lower.includes('carbon') || lower.includes('neon')) {
    let provider = 'Fast Series';
    if (lower.includes('chatgpt')) provider = 'ChatGPT Fast';
    else if (lower.includes('gemini')) provider = 'Google / Gemini Fast';
    else if (lower.includes('deepseek')) provider = 'DeepSeek Flash';

    return {
      id,
      category: 'fast',
      provider,
      badge: 'ความเร็วสูง',
      summary: 'โมเดลที่ออกแบบมาเพื่อความรวดเร็วในการตอบสนอง (Low Latency) เหมาะกับงานประจำวันและคำถามที่ไม่ซับซ้อนมาก',
      capabilities: [
        'ตอบคำถามทั่วไป แปลภาษา สรุปข้อความสั้นๆ ได้ทันที',
        'ช่วยเขียนโค้ดพื้นฐานหรือสคริปต์ขนาดเล็กอย่างรวดเร็ว',
        'เหมาะกับการแชทโต้ตอบแบบต่อเนื่องที่ไม่ต้องรอนาน'
      ],
      pros: ['ตอบไวมาก แทบไม่ต้องรอ', 'ประหยัดโควตาและเหมาะกับงานปริมาณมาก'],
      cons: ['งานที่ต้องใช้การคิดวิเคราะห์หลายชั้นอาจแม่นยำสู้รุ่น Flagship ไม่ได้']
    };
  }

  let provider = 'AI Model';
  if (lower.includes('chatgpt')) provider = 'ChatGPT Series';
  else if (lower.includes('claude')) provider = 'Claude Series';
  else if (lower.includes('gemini')) provider = 'Gemini Series';
  else if (lower.includes('deepseek')) provider = 'DeepSeek Series';
  else if (lower.includes('qwen')) provider = 'Qwen Series';

  return {
    id,
    category: 'flagship',
    provider,
    badge: 'General / Flagship',
    summary: `โมเดล ${id} สำหรับงานสนทนาทั่วไป วิเคราะห์ข้อมูล และช่วยเขียนโค้ด`,
    capabilities: [
      'สนทนาถาม-ตอบและสรุปข้อมูลทั่วไป',
      'ช่วยเขียนและอธิบายโค้ดในภาษาโปรแกรมยอดนิยม'
    ],
    pros: ['ใช้งานได้หลากหลายครอบคลุมงานทั่วไป'],
    cons: ['ยังไม่มีข้อมูลวิเคราะห์เฉพาะรุ่นในฐานข้อมูล สามารถทดสอบคุยจริงได้ทันที']
  };
}

// คัดเลือกตัวท็อป 1-2 ตัวของแต่ละค่ายสำหรับเมนูลัดใน PromptBar
const TOP_PRIORITY_LIST = [
  'chatgpt-6.2-sol',
  'chatgpt-6.2-astra',
  'claude-opus-5.5-pure',
  'claude-sonnet-5.5-pure',
  'gemini-4-hydrogen',
  'gemini-4-argon',
  'deepseek-4-pro',
  'deepseek-4.1-flash-1017',
  'qwen-4-max',
  'glm-5.4',
  'deepseek-4.1-flash-uncen-ultra',
  'chatgpt-6.2-sol-uncen'
];

function getProviderFamily(id) {
  const lower = id.toLowerCase();
  if (lower.includes('uncen') || lower.includes('abliterated')) return 'uncen';
  if (lower.startsWith('chatgpt')) return 'chatgpt';
  if (lower.startsWith('claude')) return 'claude';
  if (lower.startsWith('gemini')) return 'gemini';
  if (lower.startsWith('deepseek')) return 'deepseek';
  if (lower.startsWith('qwen')) return 'qwen';
  if (lower.startsWith('glm')) return 'glm';
  if (lower.startsWith('ashborn')) return 'ashborn';
  return 'other';
}

export function getTopModelsPerProvider(modelIds, activeId = '') {
  if (!Array.isArray(modelIds) || modelIds.length === 0) {
    return activeId ? [activeId] : [];
  }

  // เรียงตามความสำคัญของตัวท็อปก่อน
  const sorted = [...modelIds].sort((a, b) => {
    const ia = TOP_PRIORITY_LIST.indexOf(a);
    const ib = TOP_PRIORITY_LIST.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const counts = {};
  const picked = [];
  for (const id of sorted) {
    const fam = getProviderFamily(id);
    const limit = fam === 'qwen' || fam === 'glm' || fam === 'ashborn' || fam === 'other' ? 1 : 2;
    counts[fam] = (counts[fam] || 0) + 1;
    if (counts[fam] <= limit) {
      picked.push(id);
    }
  }

  if (activeId && !picked.includes(activeId)) {
    picked.unshift(activeId);
  }
  return picked;
}
