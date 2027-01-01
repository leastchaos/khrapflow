/* ==========================================================================
   KhrapFlow — Khrap Connect (window.KhrapFlowConnect)
   Shower-proof, 1-thumb, wet-finger-friendly Thai puzzle arcade.
   - Mode 1  Khrap Connect : Thai <-> English glowing-thread link + cascade
   - Mode 2  Order Rush    : layered Bangkok street-order block builder (4-slot dock)
   - Mode 3  Tone Pop      : 5-tone ear-reflex paddles on native minimal-pair clips
   100% offline: zero typing, zero microphone, zero network APIs. Audio only
   from local native Bangkok Thai MP3s (./audio/...). Male speech register only.
   ========================================================================== */

'use strict';

(() => {
  const STORAGE_KEY = 'khrapflow_connect_v1';
  const CSS_HREF = './khrap-connect.css';
  const OVERLAY_ID = 'khrap-connect-overlay';
  const ROOT_ID = 'khrap-connect-root';

  // Guards (built from escapes so this source stays free of the guarded strings)
  const FEMALE_RE = new RegExp([
    '\u0E19\u0E30\u0E04\u0E30',
    '\u0E04\u0E48\u0E30',
    '\u0E04\u0E30',
    '\u0E14\u0E34\u0E09\u0E31\u0E19',
    '\u0E2B\u0E19\u0E39',
  ].join('|'));
  const ASCII_RE = /[A-Za-z0-9]/;
  const THAI_RE = /[\u0E00-\u0E7F]/;
  const IPA_RE = /[\u0250-\u02AF\u02B0-\u02FF]/;

  const MODES = [
    { id: 'connect', icon: '🧶', label: 'Connect', short: 'Connect' },
    { id: 'rush', icon: '🍜', label: 'Order Rush', short: 'Rush' },
    { id: 'tone', icon: '🎯', label: 'Tone Pop', short: 'Tone Pop' },
  ];
  const POOLS = [
    { id: 'revision', icon: '🎯', label: 'My Revision', name: 'My Revision' },
    { id: 'lesson', icon: '📘', label: 'Active Lesson', name: 'Active Lesson' },
    { id: 'mix', icon: '🌏', label: 'Bangkok Mix', name: 'Bangkok Mix' },
  ];
  const POOL_IDS = POOLS.map((p) => p.id);

  const HINT_COST = 15;
  const SHUFFLE_COST = 10;
  const RUSH_UNDO_COST = 10;
  const RUSH_SHUFFLE_COST = 15;
  const DOCK_CAP = 4;
  const RUSH_GOAL = 5;
  const TONE_GOAL = 12;
  const FEVER_MS = 10000;

  const TONE_ORDER = ['mid', 'low', 'falling', 'high', 'rising'];
  const TONE_META = {
    mid: { label: 'Mid', arrow: '—', path: 'M4 12 L36 12' },
    low: { label: 'Low', arrow: '↘', path: 'M4 8 Q20 10 36 19' },
    falling: { label: 'Falling', arrow: '⌒', path: 'M4 13 Q13 1 36 20' },
    high: { label: 'High', arrow: '↗', path: 'M4 14 Q24 14 36 3' },
    rising: { label: 'Rising', arrow: '⌣', path: 'M4 9 Q15 23 36 3' },
  };

  // Native minimal-pair clips (./audio/tones/tg_XX.mp3)
  const TONE_CLIPS = [
    ['tg_01', 'khaa', 'คา', 'khaa', 'mid', 'Stuck'],
    ['tg_02', 'khaa', 'ข่า', 'khàa', 'low', 'Galangal'],
    ['tg_03', 'khaa', 'ค่า', 'khâa', 'falling', 'Price / fee'],
    ['tg_04', 'khaa', 'ค้า', 'kháa', 'high', 'Trade / sell'],
    ['tg_05', 'khaa', 'ขา', 'khǎa', 'rising', 'Leg'],
    ['tg_06', 'mai', 'ใหม่', 'mài', 'low', 'New'],
    ['tg_07', 'mai', 'ไม่', 'mâi', 'falling', 'Not'],
    ['tg_08', 'mai', 'ไม้', 'mái', 'high', 'Wood'],
    ['tg_09', 'mai', 'ไหม', 'mǎi', 'rising', 'Silk'],
    ['tg_10', 'maa', 'มา', 'maa', 'mid', 'Come'],
    ['tg_11', 'maa', 'ม้า', 'máa', 'high', 'Horse'],
    ['tg_12', 'maa', 'หมา', 'mǎa', 'rising', 'Dog'],
    ['tg_13', 'klai', 'ไกล', 'klai', 'mid', 'Far'],
    ['tg_14', 'klai', 'ใกล้', 'klâi', 'falling', 'Near'],
    ['tg_15', 'anchor', 'ครับ', 'khráp', 'high', 'Polite (male)'],
    ['tg_16', 'anchor', 'ใช่', 'châi', 'falling', 'Yes / right'],
    ['tg_17', 'anchor', 'ได้', 'dâi', 'falling', 'Can / sure'],
    ['tg_18', 'anchor', 'ขอ', 'khǎw', 'rising', 'May I have'],
  ].map(([id, setId, thai, rom, tone, en]) => ({ id, setId, thai, rom, tone, en, audio: `./audio/tones/${id}.mp3` }));

  // Day-0 core fallback (m01 + m04 + m12) — used before curriculum loads or on an empty deck
  const CORE_FALLBACK = [
    ['m01_p01', 'สวัสดีครับ', 'sà-wàt-dii khráp', 'Hello', 'low', 'm01'],
    ['m01_p02', 'ขอบคุณมากครับ', 'khàwp-khun mâak khráp', 'Thank you very much', 'low', 'm01'],
    ['m01_p03', 'ไม่เป็นไรครับ', 'mâi pen rai khráp', "It's okay, no problem", 'falling', 'm01'],
    ['m01_p04', 'ขอโทษครับ', 'khǎw-thôot khráp', "Excuse me, or I'm sorry", 'rising', 'm01'],
    ['m01_p05', 'ได้ครับ', 'dâi khráp', 'Yes, sure', 'falling', 'm01'],
    ['m01_p06', 'ไม่ได้ครับ', 'mâi dâi khráp', "No, I can't", 'falling', 'm01'],
    ['m01_p07', 'ใช่ครับ', 'châi khráp', "Yes, that's right", 'falling', 'm01'],
    ['m01_p10', 'ผมไม่เข้าใจครับ', 'phǒm mâi khâo-jai khráp', "I don't understand", 'rising', 'm01'],
    ['m04_p03', 'เอาแบบไม่เผ็ดครับ', 'ao bàep mâi phèt khráp', 'Make it not spicy, please', 'mid', 'm04'],
    ['m04_p09', 'เอาหวานน้อยครับ', 'ao wǎan nói khráp', 'Less sweet, please', 'mid', 'm04'],
    ['m04_p12', 'กินที่นี่ครับ', 'kin thîi-nîi khráp', 'Eating here', 'mid', 'm04'],
    ['m04_p14', 'อร่อยมากครับ', 'à-ròi mâak khráp', "It's delicious", 'low', 'm04'],
    ['m04_p15', 'เก็บเงินด้วยครับ', 'kèp ngoen dûai khráp', 'Check, please', 'low', 'm04'],
    ['m12_p02', 'ได้เลยครับ', 'dâi loei khráp', 'Sure, go right ahead', 'falling', 'm12'],
    ['m12_p03', 'จริงเหรอครับ', 'jing rǒe khráp', 'Really?', 'mid', 'm12'],
    ['m12_p08', 'ไม่แน่ใจครับ', 'mâi nâe-jai khráp', "I'm not sure", 'falling', 'm12'],
    ['m12_p15', 'ไปกันเลยครับ', 'pai kan loei khráp', "Let's go!", 'mid', 'm12'],
  ].map(([id, thai, rom, en, tone, module]) => ({
    key: `p:${id}`, id, kind: 'phrase', thai, rom, en, tone, module, audio: `./audio/${id}_nat.mp3`,
  }));

  // Curated Bangkok street orders — blocks concatenate exactly to the native clip's Thai
  const B = (thai, rom, en, tone) => ({ thai, rom, en, tone });
  const K = B('ครับ', 'khráp', 'polite', 'high');
  const CURATED_ORDERS = [
    { id: 'm01_p06', emoji: '🙅', who: 'Street Vendor', say: "No, I can't.", blocks: [B('ไม่', 'mâi', 'not', 'falling'), B('ได้', 'dâi', 'can', 'falling'), K] },
    { id: 'm01_p08', emoji: '🤔', who: 'Grab Driver', say: "No, that's not right.", blocks: [B('ไม่', 'mâi', 'not', 'falling'), B('ใช่', 'châi', 'correct', 'falling'), K] },
    { id: 'm04_p14', emoji: '😋', who: 'Som Tam Stall', say: "It's delicious!", blocks: [B('อร่อย', 'à-ròi', 'delicious', 'low'), B('มาก', 'mâak', 'very', 'falling'), K] },
    { id: 'm04_p12', emoji: '🍛', who: 'Khao Man Gai Stall', say: 'Eating here.', blocks: [B('กิน', 'kin', 'eat', 'mid'), B('ที่นี่', 'thîi-nîi', 'here', 'falling'), K] },
    { id: 'm03_p14', emoji: '🚕', who: 'Taxi on Sukhumvit', say: 'To the airport, please!', blocks: [B('ไป', 'pai', 'go', 'mid'), B('สนามบิน', 'sà-nǎam-bin', 'airport', 'low'), K] },
    { id: 'm01_p02', emoji: '🙏', who: 'Hotel Concierge', say: 'Thank you very much!', blocks: [B('ขอบคุณ', 'khàwp-khun', 'thank', 'low'), B('มาก', 'mâak', 'very', 'falling'), K] },
    { id: 'm12_p02', emoji: '👍', who: 'Office Buddy', say: 'Sure, go right ahead!', blocks: [B('ได้', 'dâi', 'can', 'falling'), B('เลย', 'loei', 'right away', 'mid'), K] },
    { id: 'm12_p08', emoji: '🤷', who: 'Market Friend', say: "I'm not sure.", blocks: [B('ไม่', 'mâi', 'not', 'falling'), B('แน่ใจ', 'nâe-jai', 'sure', 'falling'), K] },
    { id: 'm03_p02', emoji: '🚕', who: 'Taxi Driver', say: 'Please turn on the meter!', blocks: [B('เปิด', 'pòet', 'turn on', 'low'), B('มิเตอร์', 'mí-tôe', 'meter', 'high'), B('ด้วย', 'dûai', 'please', 'falling'), K] },
    { id: 'm04_p09', emoji: '☕', who: 'Cha Yen Cart', say: 'Less sweet, please!', blocks: [B('เอา', 'ao', 'take', 'mid'), B('หวาน', 'wǎan', 'sweet', 'rising'), B('น้อย', 'nói', 'little', 'high'), K] },
    { id: 'm04_p04', emoji: '🌶️', who: 'Pad Kra Pao Wok', say: 'Just a little spicy, please!', blocks: [B('ขอ', 'khǎw', 'may I have', 'rising'), B('เผ็ด', 'phèt', 'spicy', 'low'), B('น้อย', 'nói', 'little', 'high'), K] },
    { id: 'm04_p07', emoji: '🧊', who: 'Iced Coffee Stall', say: 'Ice as well, please!', blocks: [B('ขอ', 'khǎw', 'may I have', 'rising'), B('น้ำแข็ง', 'náam-khǎeng', 'ice', 'high'), B('ด้วย', 'dûai', 'also', 'falling'), K] },
    { id: 'm04_p01', emoji: '📋', who: 'Riverside Restaurant', say: 'The menu, please!', blocks: [B('ขอ', 'khǎw', 'may I have', 'rising'), B('เมนู', 'mee-nuu', 'menu', 'mid'), B('หน่อย', 'nòi', 'a bit', 'low'), K] },
    { id: 'm04_p02', emoji: '👉', who: 'Night Market Grill', say: "I'll take this one.", blocks: [B('เอา', 'ao', 'take', 'mid'), B('อัน', 'an', 'thing', 'mid'), B('นี้', 'níi', 'this', 'high'), K] },
    { id: 'm04_p15', emoji: '💸', who: 'Seafood Restaurant', say: 'Check, please!', blocks: [B('เก็บ', 'kèp', 'collect', 'low'), B('เงิน', 'ngoen', 'money', 'mid'), B('ด้วย', 'dûai', 'please', 'falling'), K] },
    { id: 'm05_p01', emoji: '🛍️', who: 'Chatuchak Stall', say: 'How much is this?', blocks: [B('อัน', 'an', 'thing', 'mid'), B('นี้', 'níi', 'this', 'high'), B('เท่าไหร่', 'thâo-rài', 'how much', 'falling'), K] },
    { id: 'm05_p04', emoji: '💰', who: 'Pratunam Seller', say: "That's a bit too expensive.", blocks: [B('แพง', 'phaeng', 'expensive', 'mid'), B('ไป', 'pai', 'too', 'mid'), B('หน่อย', 'nòi', 'a bit', 'low'), K] },
    { id: 'm05_p14', emoji: '🏍️', who: 'Motorbike Taxi', say: 'Keep the change.', blocks: [B('ไม่', 'mâi', 'not', 'falling'), B('ต้อง', 'tâwng', 'must', 'falling'), B('ทอน', 'thawn', 'give change', 'mid'), K] },
    { id: 'm03_p03', emoji: '🚻', who: 'Mall Guard', say: 'Where is the restroom?', blocks: [B('ห้องน้ำ', 'hâwng-náam', 'restroom', 'falling'), B('อยู่', 'yùu', 'located', 'low'), B('ไหน', 'nǎi', 'where', 'rising'), K] },
    { id: 'm01_p03', emoji: '😌', who: 'Bumped Stranger', say: "It's okay, no problem.", blocks: [B('ไม่', 'mâi', 'not', 'falling'), B('เป็น', 'pen', 'be', 'mid'), B('ไร', 'rai', 'anything', 'mid'), K] },
    { id: 'm12_p15', emoji: '🛺', who: 'Tuk-Tuk Crew', say: "Let's go!", blocks: [B('ไป', 'pai', 'go', 'mid'), B('กัน', 'kan', 'together', 'mid'), B('เลย', 'loei', 'right away', 'mid'), K] },
    { id: 'm04_p08', emoji: '🥵', who: 'Isan Grill', say: 'Is this spicy?', blocks: [B('อัน', 'an', 'thing', 'mid'), B('นี้', 'níi', 'this', 'high'), B('เผ็ด', 'phèt', 'spicy', 'low'), B('ไหม', 'mái', '[question]', 'high'), K] },
    { id: 'm04_p03', emoji: '🍜', who: 'Auntie Noodle Cart', say: 'Make it not spicy, please!', blocks: [B('เอา', 'ao', 'take', 'mid'), B('แบบ', 'bàep', 'style', 'low'), B('ไม่', 'mâi', 'not', 'falling'), B('เผ็ด', 'phèt', 'spicy', 'low'), K] },
    { id: 'm05_p15', emoji: '🏪', who: '7-Eleven Cashier', say: 'No bag needed.', blocks: [B('ไม่', 'mâi', 'not', 'falling'), B('ต้อง', 'tâwng', 'must', 'falling'), B('ใส่', 'sài', 'put in', 'low'), B('ถุง', 'thǔng', 'bag', 'rising'), K] },
  ];

  const MODULE_CAST = {
    m01: ['🙏', 'Friendly Local'], m02: ['🏨', 'Hotel Front Desk'], m03: ['🚕', 'Taxi Driver'],
    m04: ['🍜', 'Street Food Stall'], m05: ['🛍️', 'Market Seller'], m06: ['💼', 'Business Partner'],
    m07: ['🍽️', 'Client Dinner'], m08: ['🍻', 'New Thai Friend'], m09: ['💊', 'Pharmacist'],
    m10: ['🌙', 'Roommate'], m11: ['💸', 'Cashier'], m12: ['💬', 'Office Buddy'],
  };

  // ------------------------------------------------------------------------
  // Utilities
  // ------------------------------------------------------------------------
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function normTone(t) {
    const s = String(t || '').toLowerCase().trim();
    if (s.startsWith('fall')) return 'falling';
    if (s.startsWith('ris')) return 'rising';
    if (s.startsWith('hi')) return 'high';
    if (s.startsWith('lo')) return 'low';
    return 'mid';
  }
  function isSafeThai(t) {
    const s = String(t || '');
    return Boolean(s) && THAI_RE.test(s) && !ASCII_RE.test(s) && !FEMALE_RE.test(s);
  }
  function isSafeRom(r) {
    const s = String(r || '').trim();
    return Boolean(s) && !IPA_RE.test(s);
  }
  function cleanEn(s) {
    return String(s || '').trim().replace(/\s+/g, ' ').replace(/\.$/, '');
  }
  function primaryTone(syllables) {
    return Array.isArray(syllables) && syllables[0] ? normTone(syllables[0].tone) : 'mid';
  }
  function uniqueMerge(a, b) {
    const seenKey = new Set();
    const seenEn = new Set();
    const seenTh = new Set();
    const out = [];
    for (const it of [...a, ...b]) {
      if (!it) continue;
      const en = it.en.toLowerCase();
      if (seenKey.has(it.key) || seenEn.has(en) || seenTh.has(it.thai)) continue;
      seenKey.add(it.key); seenEn.add(en); seenTh.add(it.thai);
      out.push(it);
    }
    return out;
  }
  const fitsTile = (it) => it && it.thai.length <= 22 && it.en.length <= 46;

  const timers = new Set();
  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
    return id;
  }
  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers.clear();
  }
  // Deferred continuation that survives close/reopen (re-run on repair)
  function deferOn(stateObj, fn, ms) {
    stateObj.pending = fn;
    later(() => {
      if (stateObj.pending === fn) {
        stateObj.pending = null;
        fn();
      }
    }, ms);
  }
  function flushPending(stateObj) {
    if (stateObj && typeof stateObj.pending === 'function') {
      const fn = stateObj.pending;
      stateObj.pending = null;
      fn();
    }
  }

  // ------------------------------------------------------------------------
  // Persistence
  // ------------------------------------------------------------------------
  const DEFAULT_STATE = {
    level: 1, orderLevel: 1, toneLevel: 1, baht: 50, bestChain: 0, totalCleared: 0,
    poolMode: 'revision', audioOn: true, updatedAt: 0,
  };
  function sanitizeState(s) {
    const src = s && typeof s === 'object' ? s : {};
    const int = (v, min, d) => {
      const n = Math.floor(Number(v));
      return Number.isFinite(n) && n >= min ? n : d;
    };
    return {
      level: int(src.level, 1, 1),
      orderLevel: int(src.orderLevel, 1, 1),
      toneLevel: int(src.toneLevel, 1, 1),
      baht: int(src.baht, 0, DEFAULT_STATE.baht),
      bestChain: int(src.bestChain, 0, 0),
      totalCleared: int(src.totalCleared, 0, 0),
      poolMode: POOL_IDS.includes(src.poolMode) ? src.poolMode : 'revision',
      audioOn: src.audioOn !== false,
      updatedAt: Number(src.updatedAt) || 0,
    };
  }
  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return sanitizeState({ ...DEFAULT_STATE, ...JSON.parse(raw) });
    } catch {
      // Ignore corrupted / restricted storage
    }
    return { ...DEFAULT_STATE };
  }
  const persisted = loadPersisted();
  let syncEventTimer = null;

  function writeStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // Ignore quota / private-mode errors
    }
  }
  function save() {
    persisted.updatedAt = Date.now();
    writeStorage();
    if (syncEventTimer) clearTimeout(syncEventTimer);
    syncEventTimer = setTimeout(() => {
      syncEventTimer = null;
      try {
        window.dispatchEvent(new CustomEvent('khrapflow:connect-state', { detail: exportState() }));
      } catch {
        // CustomEvent unsupported — optional hook only
      }
    }, 1500);
  }
  function exportState() {
    return { ...persisted };
  }
  function mergeRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return false;
    const r = sanitizeState({ ...DEFAULT_STATE, ...remote });
    const remoteNewer = r.updatedAt > persisted.updatedAt;
    Object.assign(persisted, {
      level: Math.max(persisted.level, r.level),
      orderLevel: Math.max(persisted.orderLevel, r.orderLevel),
      toneLevel: Math.max(persisted.toneLevel, r.toneLevel),
      bestChain: Math.max(persisted.bestChain, r.bestChain),
      totalCleared: Math.max(persisted.totalCleared, r.totalCleared),
      baht: remoteNewer ? r.baht : persisted.baht,
      poolMode: remoteNewer ? r.poolMode : persisted.poolMode,
      audioOn: remoteNewer ? r.audioOn : persisted.audioOn,
      updatedAt: Math.max(persisted.updatedAt, r.updatedAt),
    });
    writeStorage();
    if (ui.open) updateHud();
    return true;
  }

  // ------------------------------------------------------------------------
  // Audio: native Thai voice (shared element) + SFX + tone glides
  // ------------------------------------------------------------------------
  const player = typeof Audio !== 'undefined' ? new Audio() : null;
  if (player) player.preload = 'auto';
  const warmCache = new Map();

  function warm(url) {
    if (!url || typeof Audio === 'undefined' || warmCache.has(url)) return;
    try {
      const el = new Audio();
      el.preload = 'auto';
      el.src = url;
      warmCache.set(url, el);
      if (warmCache.size > 40) {
        const oldest = warmCache.keys().next().value;
        const old = warmCache.get(oldest);
        warmCache.delete(oldest);
        try { old.removeAttribute('src'); old.load(); } catch { /* ignore */ }
      }
    } catch {
      // Ignore preload failures
    }
  }
  function playVoice(url, opts = {}) {
    if (!url || !player) return;
    if (!opts.force && !persisted.audioOn) return;
    try {
      player.pause();
      if (player.getAttribute('src') !== url) player.src = url;
      player.currentTime = 0;
      player.playbackRate = 1;
      const p = player.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore playback errors (missing clip / autoplay policy)
    }
  }
  function stopVoice() {
    if (!player) return;
    try { player.pause(); } catch { /* ignore */ }
  }
  function sfx(name, arg) {
    try {
      const S = window.KhrapFlowSFX;
      if (S && typeof S[name] === 'function') S[name](arg);
    } catch {
      // SFX optional
    }
  }
  function glide(tone) {
    try {
      const P = window.KhrapFlowPedagogy;
      if (P && typeof P.playToneGlide === 'function') P.playToneGlide(normTone(tone), 0.24);
    } catch {
      // Pedagogy optional
    }
  }

  // ------------------------------------------------------------------------
  // Data: curriculum + songs + progress
  // ------------------------------------------------------------------------
  let curriculumCache = null;
  let curriculumPromise = null;
  let songItems = null;
  let songsPromise = null;

  function getBridge() {
    return window.__khrapflowBridge || null;
  }
  function getCurriculumSync() {
    try {
      const br = getBridge();
      const c = br && typeof br.getCurriculum === 'function' ? br.getCurriculum() : null;
      if (c && Array.isArray(c.phrases) && c.phrases.length) return c;
    } catch {
      // fall through
    }
    return curriculumCache;
  }
  function ensureCurriculum() {
    const c = getCurriculumSync();
    if (c) return Promise.resolve(c);
    if (!curriculumPromise) {
      curriculumPromise = fetch('./data/curriculum.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          curriculumCache = j && Array.isArray(j.phrases) ? j : null;
          return curriculumCache;
        })
        .catch(() => null);
    }
    return curriculumPromise;
  }
  function parseSongs(json) {
    const out = [];
    const songs = json && Array.isArray(json.songs) ? json.songs : [];
    for (const s of songs) {
      for (const l of (s && Array.isArray(s.lines) ? s.lines : [])) {
        if (!l || !l.id) continue;
        const syl = Array.isArray(l.syllables) ? l.syllables : [];
        if (syl.length < 1 || syl.length > 3) continue;
        const thai = String(l.thai || '').trim();
        const rom = String(l.rom || '').trim();
        const en = cleanEn(l.en);
        if (!isSafeThai(thai) || !isSafeRom(rom) || !en) continue;
        out.push({
          key: `s:${l.id}`, id: l.id, kind: 'song', thai, rom, en,
          tone: primaryTone(syl), module: 'song', audio: `./audio/songs/${l.id}_call.mp3`,
        });
      }
    }
    return out;
  }
  function ensureSongs() {
    if (songItems) return Promise.resolve(songItems);
    if (!songsPromise) {
      songsPromise = fetch('./data/songs.json')
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          songItems = parseSongs(j);
          return songItems;
        })
        .catch(() => {
          songItems = [];
          return songItems;
        });
    }
    return songsPromise;
  }
  function getCards() {
    try {
      const br = getBridge();
      const p = br && typeof br.getProgress === 'function' ? br.getProgress() : null;
      return (p && p.cards) || {};
    } catch {
      return {};
    }
  }
  const isWeak = (pr) => Boolean(pr && pr.covered && (pr.last_rating === 'again' || pr.last_rating === 'hard' || (Number(pr.lapses) || 0) > 0));
  function isDue(pr) {
    if (!pr || !pr.covered) return false;
    if (!pr.due_at) return true;
    const ms = new Date(pr.due_at).getTime();
    return Number.isNaN(ms) || ms <= Date.now();
  }
  function phraseToItem(p) {
    if (!p || p.is_custom || !p.id) return null;
    const thai = String(p.thai || '').trim();
    const rom = String(p.romanization || '').trim();
    const en = cleanEn(p.english);
    if (!isSafeThai(thai) || !isSafeRom(rom) || !en) return null;
    return {
      key: `p:${p.id}`, id: p.id, kind: 'phrase', thai, rom, en,
      tone: primaryTone(p.syllables), module: p.module_id, audio: `./audio/${p.id}_nat.mp3`,
    };
  }
  function activeLessonModule(cur, cards) {
    const mods = [...((cur && cur.modules) || [])].filter((m) => m && !m.is_custom)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
    for (const m of mods) {
      const ps = cur.phrases.filter((p) => p.module_id === m.id && !p.is_custom);
      const cov = ps.filter((p) => cards[p.id] && cards[p.id].covered).length;
      if (ps.length && cov < ps.length) return m;
    }
    return mods[0] || null;
  }
  function coreItems(all) {
    const fromCur = (all || []).filter((i) => ['m01', 'm04', 'm12'].includes(i.module));
    return fromCur.length >= 8 ? fromCur : uniqueMerge(fromCur, CORE_FALLBACK);
  }
  function pickSongs(n) {
    return shuffle((songItems || []).slice()).slice(0, n);
  }
  function buildPool(mode) {
    const cur = getCurriculumSync();
    const phrases = (cur && cur.phrases) || [];
    const cards = getCards();
    const all = phrases.map(phraseToItem).filter(Boolean);
    const byId = new Map(all.map((i) => [i.id, i]));
    let list = [];
    let caption = '';

    if (mode === 'lesson') {
      const mod = activeLessonModule(cur, cards);
      if (mod) {
        list = shuffle(all.filter((i) => i.module === mod.id));
        caption = `${mod.icon || '📘'} ${mod.title || mod.id}`;
      }
      if (list.length < 12) list = uniqueMerge(list, shuffle(coreItems(all).slice()));
      list = uniqueMerge(list, pickSongs(2));
    } else if (mode === 'mix') {
      list = uniqueMerge(shuffle(all.slice()), []);
      const songs = pickSongs(14);
      // Interleave a song banger every 3rd slot
      const mixed = [];
      let si = 0;
      list.forEach((it, idx) => {
        mixed.push(it);
        if (idx % 3 === 2 && si < songs.length) mixed.push(songs[si++]);
      });
      list = uniqueMerge(mixed, coreItems(all));
      caption = '🌏 Whole-city shuffle + song bangers';
    } else {
      const scored = [];
      for (const p of phrases) {
        const pr = cards[p.id];
        if (!pr || !pr.covered) continue;
        const it = byId.get(p.id);
        if (!it) continue;
        let s = 0;
        try {
          const P = window.KhrapFlowPedagogy;
          if (P && typeof P.computeTroublemakerScore === 'function') s = Number(P.computeTroublemakerScore(p, pr)) || 0;
        } catch {
          s = 0;
        }
        if (isWeak(pr)) s += 60;
        if (isDue(pr)) s += 40;
        s += Math.random() * 14;
        scored.push({ it, s });
      }
      scored.sort((a, b) => b.s - a.s);
      list = scored.map((x) => x.it);
      caption = list.length ? `🎯 ${list.length} covered · due & weak first` : '🎯 Day-0 core starter set';
      if (list.length < 12) list = uniqueMerge(list, shuffle(coreItems(all).slice()));
      list = uniqueMerge(list, pickSongs(3));
    }
    list = list.filter(fitsTile);
    if (list.length < 10) list = uniqueMerge(list, CORE_FALLBACK);
    return { list, caption };
  }

  // ------------------------------------------------------------------------
  // UI shell
  // ------------------------------------------------------------------------
  const ui = {
    open: false, mode: 'connect', overlay: null, root: null, stage: null,
    fx: null, threads: null, toastTimer: null, keyBound: false, prevOverflow: '',
  };
  let conn = null;
  let rush = null;
  let tone = null;
  let uidSeq = 1;

  function ensureStyles() {
    try {
      if (document.querySelector('link[href*="khrap-connect.css"]')) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS_HREF;
      document.head.appendChild(link);
    } catch {
      // Ignore
    }
  }
  function getOverlay() {
    let el = document.getElementById(OVERLAY_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = OVERLAY_ID;
      el.className = 'kc-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Khrap Connect');
      document.body.appendChild(el);
    }
    if (!el.classList.contains('kc-overlay')) el.classList.add('kc-overlay');
    let root = document.getElementById(ROOT_ID);
    if (!root) {
      root = document.createElement('div');
      root.id = ROOT_ID;
      root.className = 'kc-root';
      el.appendChild(root);
    }
    ui.overlay = el;
    ui.root = root;
    return el;
  }

  function renderShell() {
    const root = ui.root;
    root.innerHTML = `
      <div class="kc-shell" data-kc-shell>
        <header class="kc-topbar">
          <nav class="kc-modes" role="tablist" aria-label="Khrap Connect game mode">
            ${MODES.map((m) => `<button type="button" role="tab" class="kc-mode-btn" data-kc-mode="${m.id}" aria-label="${esc(m.label)}" aria-selected="false"><span class="kc-mode-icon" aria-hidden="true">${m.icon}</span><span class="kc-mode-label"><span class="kc-label-full">${esc(m.label)}</span><span class="kc-label-short">${esc(m.short)}</span></span></button>`).join('')}
          </nav>
          <button type="button" class="kc-close" data-kc-action="close" aria-label="Close Khrap Connect">✕</button>
        </header>
        <main class="kc-stage" data-kc-stage></main>
        <svg class="kc-thread-layer" data-kc-threads aria-hidden="true"></svg>
        <div class="kc-fx-layer" data-kc-fx aria-hidden="true"></div>
        <div class="kc-toast" data-kc-toast role="status" aria-live="polite"></div>
        <div class="kc-banner-layer" data-kc-banner></div>
      </div>`;
    ui.stage = root.querySelector('[data-kc-stage]');
    ui.fx = root.querySelector('[data-kc-fx]');
    ui.threads = root.querySelector('[data-kc-threads]');
    ui.shell = root.querySelector('[data-kc-shell]');
  }

  function syncModeTabs() {
    if (!ui.root) return;
    ui.root.querySelectorAll('[data-kc-mode]').forEach((b) => {
      const on = b.dataset.kcMode === ui.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function renderMode() {
    if (!ui.stage) return;
    syncModeTabs();
    hideBanner();
    if (ui.overlay) ui.overlay.classList.toggle('kc-fever-on', ui.mode === 'connect' && Boolean(conn && feverActive()));
    if (ui.mode === 'rush') renderRush();
    else if (ui.mode === 'tone') renderTone();
    else renderConnect();
  }

  function toast(msg, ms = 1700) {
    const el = ui.root && ui.root.querySelector('[data-kc-toast]');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-shown');
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => el.classList.remove('is-shown'), ms);
  }

  function shellRect() {
    return ui.shell ? ui.shell.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
  }
  function centerOf(el) {
    const s = shellRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, r, s };
  }

  function burst(el, toneKey, count = 12) {
    if (!el || !ui.fx) return;
    const { x, y } = centerOf(el);
    const color = toneKey === 'gold' ? '#FFD166' : `var(--tone-${normTone(toneKey)}, #F2B84B)`;
    for (let i = 0; i < count; i += 1) {
      const sp = document.createElement('span');
      sp.className = i % 3 === 0 ? 'kc-spark kc-spark-star' : 'kc-spark';
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 30 + Math.random() * 40;
      sp.style.left = `${x}px`;
      sp.style.top = `${y}px`;
      sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      sp.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
      sp.style.setProperty('--kc-spark', i % 4 === 0 ? '#FFFFFF' : color);
      ui.fx.appendChild(sp);
      setTimeout(() => sp.remove(), 760);
    }
  }

  function floatText(el, text, cls = '') {
    if (!ui.fx) return;
    const pos = el ? centerOf(el) : { x: shellRect().width / 2, y: shellRect().height / 2 };
    const t = document.createElement('div');
    t.className = `kc-float ${cls}`;
    t.textContent = text;
    t.style.left = `${pos.x}px`;
    t.style.top = `${pos.y}px`;
    ui.fx.appendChild(t);
    setTimeout(() => t.remove(), 1000);
  }

  function drawThread(a, b, toneKey, gold) {
    const svg = ui.threads;
    if (!svg || !a || !b) return;
    const s = shellRect();
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    const [L, R] = ra.left <= rb.left ? [ra, rb] : [rb, ra];
    const x1 = L.right - s.left - 8;
    const y1 = L.top - s.top + L.height / 2;
    const x2 = R.left - s.left + 8;
    const y2 = R.top - s.top + R.height / 2;
    const dx = Math.abs(x2 - x1);
    const ctrl = Math.max(72, dx * 0.6);
    const sag = 22 + Math.abs(y2 - y1) * 0.12;
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1 + ctrl).toFixed(1)} ${(y1 + sag).toFixed(1)}, ${(x2 - ctrl).toFixed(1)} ${(y2 + sag).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    svg.setAttribute('viewBox', `0 0 ${Math.round(s.width)} ${Math.round(s.height)}`);
    const NS = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', `kc-thread${gold ? ' is-gold' : ''}`);
    g.style.setProperty('--kc-thread', gold ? '#FFD166' : `var(--tone-${normTone(toneKey)}, #F2B84B)`);
    const paths = ['kc-thread-glow', 'kc-thread-core', 'kc-thread-twist'].map((cls) => {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', cls);
      g.appendChild(p);
      return p;
    });
    [[x1, y1], [x2, y2]].forEach(([cx, cy]) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', cx.toFixed(1));
      c.setAttribute('cy', cy.toFixed(1));
      c.setAttribute('r', '5');
      c.setAttribute('class', 'kc-thread-knot');
      g.appendChild(c);
    });
    svg.appendChild(g);
    let len = 420;
    try { len = Math.ceil(paths[0].getTotalLength()) + 4; } catch { /* ignore */ }
    paths.forEach((p) => {
      p.style.strokeDasharray = `${len}`;
      p.style.strokeDashoffset = `${len}`;
    });
    requestAnimationFrame(() => requestAnimationFrame(() => {
      paths.forEach((p) => { p.style.strokeDashoffset = '0'; });
    }));
    setTimeout(() => g.classList.add('is-fading'), 520);
    setTimeout(() => g.remove(), 1000);
  }

  function wobble(el) {
    if (!el) return;
    el.classList.remove('kc-wobble');
    void el.offsetWidth;
    el.classList.add('kc-wobble');
    setTimeout(() => el.classList.remove('kc-wobble'), 450);
  }

  function award(xp) {
    try {
      const G = window.KhrapFlowGamify;
      if (G && typeof G.awardBonusXp === 'function') G.awardBonusXp(xp, 'Khrap Connect');
    } catch {
      // Gamify optional
    }
    try {
      const br = getBridge();
      if (br && typeof br.creditCallActivity === 'function') br.creditCallActivity(3);
    } catch {
      // Bridge optional
    }
  }

  // ---- Level Clear Banner ----
  function showBanner(info) {
    const layer = ui.root && ui.root.querySelector('[data-kc-banner]');
    if (!layer || !info) return;
    const confetti = range(26).map((i) => {
      const colors = ['var(--tone-mid)', 'var(--tone-low)', 'var(--tone-falling)', 'var(--tone-high)', 'var(--tone-rising)', '#FFD166'];
      return `<span class="kc-confetti" style="--x:${Math.round(Math.random() * 100)}%;--d:${(Math.random() * 0.6).toFixed(2)}s;--r:${Math.round(Math.random() * 360)}deg;--c:${colors[i % colors.length]}"></span>`;
    }).join('');
    layer.innerHTML = `
      <div class="kc-banner-backdrop">
        <div class="kc-confetti-wrap" aria-hidden="true">${confetti}</div>
        <div class="kc-banner" role="dialog" aria-label="${esc(info.title)}">
          <div class="kc-banner-emoji" aria-hidden="true">${info.emoji || '🎉'}</div>
          <h2 class="kc-banner-title">${esc(info.title)}</h2>
          ${info.sub ? `<p class="kc-banner-sub">${esc(info.sub)}</p>` : ''}
          <div class="kc-banner-stats">
            <div class="kc-stat"><b>+฿${info.baht}</b><small>Baht</small></div>
            <div class="kc-stat"><b>+${info.xp}</b><small>XP</small></div>
            <div class="kc-stat"><b>🔥 ${info.best}x</b><small>${esc(info.bestLabel || 'Best Chain')}</small></div>
          </div>
          ${info.unlock ? `<p class="kc-banner-unlock">${esc(info.unlock)}</p>` : ''}
          <button type="button" class="kc-next-btn" data-kc-action="next-level">▶ Next Level</button>
        </div>
      </div>`;
    layer.classList.add('is-shown');
  }
  function hideBanner() {
    const layer = ui.root && ui.root.querySelector('[data-kc-banner]');
    if (!layer) return;
    layer.classList.remove('is-shown');
    layer.innerHTML = '';
  }

  // ---- HUD ----
  function hudModel() {
    if (ui.mode === 'rush' && rush) {
      return {
        lvLabel: 'Shift', lv: rush.level, combo: rush.combo, goalLabel: 'Served',
        goal: `${rush.served}/${rush.goal}`, pct: (rush.served / rush.goal) * 100,
        progressText: `🍜 ${rush.goal - rush.served} order${rush.goal - rush.served === 1 ? '' : 's'} to close the shift`,
      };
    }
    if (ui.mode === 'tone' && tone) {
      return {
        lvLabel: 'Round', lv: tone.level, combo: tone.streak, comboLabel: 'Streak', goalLabel: 'Popped',
        goal: `${tone.correct}/${tone.goal}`, pct: (tone.correct / tone.goal) * 100,
        progressText: `🎯 ${tone.goal - tone.correct} tone${tone.goal - tone.correct === 1 ? '' : 's'} to clear the round`,
      };
    }
    if (!conn) return null;
    const left = conn.target - conn.cleared;
    return {
      lvLabel: 'Level', lv: conn.level, combo: conn.combo, fever: true,
      pct: (conn.cleared / conn.target) * 100,
      progressText: `🧶 ${left} pair${left === 1 ? '' : 's'} left`,
    };
  }
  function hudHtml() {
    const m = hudModel();
    if (!m) return '';
    const fourth = m.fever
      ? `<div class="kc-hud-chip kc-hud-fever" data-kc-hud="feverchip"><small data-kc-hud="feverlabel">⚡ Fever</small><span class="kc-fever-track"><span class="kc-fever-fill" data-kc-hud="fever"></span></span></div>`
      : `<div class="kc-hud-chip"><small>${esc(m.goalLabel)}</small><b data-kc-hud="goal">${esc(m.goal)}</b></div>`;
    return `
      <div class="kc-hud">
        <div class="kc-hud-chip kc-hud-level"><small>${esc(m.lvLabel)}</small><b data-kc-hud="level">${m.lv}</b></div>
        <div class="kc-hud-chip kc-hud-baht"><small>Wallet</small><b data-kc-hud="baht">฿${persisted.baht}</b></div>
        <div class="kc-hud-chip kc-hud-combo"><small>${esc(m.comboLabel || 'Combo')}</small><b data-kc-hud="combo">🔥 ${m.combo}x</b></div>
        ${fourth}
      </div>
      <div class="kc-progress" aria-hidden="true"><span class="kc-progress-fill" data-kc-hud="progress" style="width:${clamp(m.pct, 0, 100).toFixed(1)}%"></span><span class="kc-progress-text" data-kc-hud="progresstext">${esc(m.progressText)}</span></div>`;
  }
  function updateHud() {
    if (!ui.stage) return;
    const m = hudModel();
    if (!m) return;
    const set = (k, v) => {
      const el = ui.stage.querySelector(`[data-kc-hud="${k}"]`);
      if (el) el.textContent = v;
    };
    set('level', String(m.lv));
    set('baht', `฿${persisted.baht}`);
    set('combo', `🔥 ${m.combo}x`);
    set('progresstext', m.progressText);
    if (m.goal) set('goal', m.goal);
    const bar = ui.stage.querySelector('[data-kc-hud="progress"]');
    if (bar) bar.style.width = `${clamp(m.pct, 0, 100).toFixed(1)}%`;
    const bahtEl = ui.stage.querySelector('[data-kc-hud="baht"]');
    if (bahtEl) {
      bahtEl.classList.remove('kc-bump');
      void bahtEl.offsetWidth;
      bahtEl.classList.add('kc-bump');
    }
    if (m.fever) updateFeverHud();
  }

  // ------------------------------------------------------------------------
  // MODE 1 — Khrap Connect
  // ------------------------------------------------------------------------
  function connectConfig(level) {
    return {
      rows: level >= 4 ? 6 : 5,
      target: Math.min(16, 9 + level),
      mysteryRate: level < 3 ? 0 : level === 3 ? 0.25 : level === 4 ? 0.32 : level === 5 ? 0.4 : 0.34,
      iceRate: level < 6 ? 0 : Math.min(0.36, 0.22 + (level - 6) * 0.03),
      iceHp: level >= 9 ? 2 : 1,
      fever: level >= 6,
    };
  }
  function unlockText(nextLevel, mode) {
    if (mode === 'rush') {
      if (nextLevel === 2) return '🧱 4-block orders incoming!';
      if (nextLevel === 3) return '🙈 Word hints fade — trust your ear & word order!';
      if (nextLevel === 6) return '🏗️ Deeper stacks + 5-block orders!';
      return '';
    }
    if (mode === 'tone') {
      if (nextLevel === 3) return '⚔️ Minimal-pair streaks: same-family words back to back!';
      return '';
    }
    if (nextLevel === 3) return '🎧 Mystery Audio Tiles unlocked — match by ear!';
    if (nextLevel === 4) return '🧶 Bigger board: 6 rows of pairs!';
    if (nextLevel === 6) return '🧊 Ice Tiles + ⚡ Fever Mode unlocked!';
    if (nextLevel === 9) return '🧊🧊 Double-thick ice!';
    return '';
  }

  function boardPairs() {
    return conn ? conn.left.filter(Boolean) : [];
  }
  function pairsToSpawn() {
    return conn.target - conn.cleared - boardPairs().length;
  }
  function nextConnectItem() {
    const onBoard = boardPairs();
    const keys = new Set(onBoard.map((p) => p.item.key));
    const ens = new Set(onBoard.map((p) => p.item.en.toLowerCase()));
    const ths = new Set(onBoard.map((p) => p.item.thai));
    const q = conn.queue;
    for (let tries = 0; tries < q.length * 2 + 2; tries += 1) {
      if (conn.cursor >= q.length) {
        conn.cursor = 0;
        if (conn.poolMode !== 'revision') shuffle(q);
      }
      const it = q[conn.cursor];
      conn.cursor += 1;
      if (it && !keys.has(it.key) && !ens.has(it.en.toLowerCase()) && !ths.has(it.thai)) return it;
    }
    return null;
  }
  function freePairCount(exclude) {
    return boardPairs().filter((p) => p !== exclude && p.iceTh === 0 && p.iceEn === 0).length;
  }
  function maybeIce(pair, initial = false) {
    const cfg = conn.cfg;
    if (!cfg.iceRate || !pair) return;
    const iced = boardPairs().filter((p) => p.iceTh > 0 || p.iceEn > 0).length;
    const cap = Math.floor(conn.rows / 2);
    if (iced >= cap) return;
    if (Math.random() >= cfg.iceRate * (initial ? 1.2 : 1)) return;
    if (freePairCount(pair) < 2) return;
    if (Math.random() < 0.5) pair.iceTh = cfg.iceHp;
    else pair.iceEn = cfg.iceHp;
  }
  function spawnPair() {
    const item = nextConnectItem();
    if (!item) return null;
    warm(item.audio);
    return {
      uid: uidSeq++,
      item,
      mystery: persisted.audioOn && Math.random() < conn.cfg.mysteryRate,
      iceTh: 0,
      iceEn: 0,
    };
  }
  function newConnectLevel() {
    const level = persisted.level;
    const cfg = connectConfig(level);
    const { list, caption } = buildPool(persisted.poolMode);
    const queue = persisted.poolMode === 'revision' ? list.slice() : shuffle(list.slice());
    conn = {
      level, cfg, rows: cfg.rows, target: cfg.target, cleared: 0,
      poolMode: persisted.poolMode, caption, queue, cursor: 0,
      left: Array(cfg.rows).fill(null), right: Array(cfg.rows).fill(null),
      sel: null, combo: 0, bestChain: 0, charge: 0, feverUntil: 0,
      bahtEarned: 0, clearInfo: null, pending: null, lock: new Set(),
    };
    for (let i = 0; i < cfg.rows && pairsToSpawn() > 0; i += 1) {
      conn.left[i] = spawnPair();
    }
    const order = shuffle(range(cfg.rows));
    conn.left.forEach((p, i) => { if (p) conn.right[order[i]] = p; });
    conn.left.forEach((p) => maybeIce(p, true));
  }
  function repairConnect() {
    if (!conn || (conn.level !== persisted.level && !conn.clearInfo)) newConnectLevel();
    flushPending(conn);
    if (ui.overlay) ui.overlay.classList.toggle('kc-fever-on', feverActive());
  }

  function thaiTileHtml(pair, slot, anim = '') {
    if (!pair) return '<div class="kc-tile kc-tile-empty" aria-hidden="true"><span>✓</span></div>';
    const it = pair.item;
    const sel = conn.sel && conn.sel.side === 'th' && conn.sel.slot === slot;
    const cls = [
      'kc-tile', 'kc-tile-th', `kc-tone-${it.tone}`,
      it.thai.length > 13 ? 'is-long' : '',
      pair.mystery ? 'is-mystery' : '',
      pair.iceTh ? `is-iced ice-${pair.iceTh}` : '',
      sel ? 'is-selected' : '', anim,
    ].filter(Boolean).join(' ');
    const label = pair.mystery ? 'Mystery audio tile. Tap to hear.' : `${it.thai}, ${it.rom}`;
    const body = pair.mystery
      ? '<span class="kc-myst-orb" aria-hidden="true">🔊</span><span class="kc-myst-label">Tap to Hear</span>'
      : `<span class="kc-th-text" lang="th">${esc(it.thai)}</span><span class="kc-rom-text">${esc(it.rom)}</span>`;
    const ice = pair.iceTh ? `<span class="kc-ice" aria-hidden="true"><span>🧊${pair.iceTh > 1 ? `×${pair.iceTh}` : ''}</span></span>` : '';
    const badge = it.kind === 'song' ? '<span class="kc-badge" aria-hidden="true">🎵</span>' : '';
    return `<button type="button" class="${cls}" data-kc-tile="th" data-kc-idx="${slot}" aria-label="${esc(label)}">${body}${badge}${ice}</button>`;
  }
  function enTileHtml(pair, slot, anim = '') {
    if (!pair) return '<div class="kc-tile kc-tile-empty" aria-hidden="true"><span>✓</span></div>';
    const it = pair.item;
    const sel = conn.sel && conn.sel.side === 'en' && conn.sel.slot === slot;
    const cls = [
      'kc-tile', 'kc-tile-en',
      it.en.length > 30 ? 'is-long' : '',
      pair.iceEn ? `is-iced ice-${pair.iceEn}` : '',
      sel ? 'is-selected' : '', anim,
    ].filter(Boolean).join(' ');
    const ice = pair.iceEn ? `<span class="kc-ice" aria-hidden="true"><span>🧊${pair.iceEn > 1 ? `×${pair.iceEn}` : ''}</span></span>` : '';
    return `<button type="button" class="${cls}" data-kc-tile="en" data-kc-idx="${slot}" aria-label="${esc(it.en)}"><span class="kc-en-text">${esc(it.en)}</span>${ice}</button>`;
  }
  function setSlot(side, slot, anim = '') {
    if (ui.mode !== 'connect' || !ui.stage) return;
    const wrap = ui.stage.querySelector(`[data-kc-slot="${side}-${slot}"]`);
    if (!wrap) return;
    const pair = side === 'th' ? conn.left[slot] : conn.right[slot];
    wrap.innerHTML = side === 'th' ? thaiTileHtml(pair, slot, anim) : enTileHtml(pair, slot, anim);
  }
  function tileEl(side, slot) {
    return ui.stage ? ui.stage.querySelector(`[data-kc-tile="${side}"][data-kc-idx="${slot}"]`) : null;
  }

  function renderConnect() {
    repairConnect();
    const c = conn;
    const slots = [];
    for (let i = 0; i < c.rows; i += 1) {
      slots.push(`<div class="kc-slot kc-slot-th" data-kc-slot="th-${i}">${thaiTileHtml(c.left[i], i)}</div>`);
      slots.push(`<div class="kc-slot kc-slot-en" data-kc-slot="en-${i}">${enTileHtml(c.right[i], i)}</div>`);
    }
    ui.stage.innerHTML = `
      <div class="kc-view kc-view-connect">
        ${hudHtml()}
        <div class="kc-pools" role="group" aria-label="Phrase pool">
          ${POOLS.map((p) => {
            const on = persisted.poolMode === p.id;
            return `<button type="button" class="kc-pool-btn${on ? ' is-active' : ''}" data-kc-pool="${p.id}" aria-pressed="${on}"${on && c.caption ? ` title="${esc(c.caption)}"` : ''}><span aria-hidden="true">${p.icon}</span><span class="kc-pool-label">${esc(p.label)}</span></button>`;
          }).join('')}
        </div>
        <div class="kc-pool-caption">${esc(c.caption || '')}</div>
        <div class="kc-board-wrap">
          <div class="kc-board-heads" aria-hidden="true"><span>🇹🇭 Thai — tap to hear</span><span>English</span></div>
          <div class="kc-board" style="--kc-rows:${c.rows}">${slots.join('')}</div>
        </div>
        <div class="kc-powerbar">
          <button type="button" class="kc-power-btn" data-kc-action="hint"><span class="kc-power-icon" aria-hidden="true">💡</span><span class="kc-power-label">Hint</span><small>฿${HINT_COST}</small></button>
          <button type="button" class="kc-power-btn" data-kc-action="shuffle"><span class="kc-power-icon" aria-hidden="true">🔀</span><span class="kc-power-label">Shuffle</span><small>฿${SHUFFLE_COST}</small></button>
          ${audioBtnHtml()}
        </div>
      </div>`;
    updateFeverHud();
    if (c.clearInfo) showBanner(c.clearInfo);
  }
  function audioBtnHtml() {
    const on = persisted.audioOn;
    return `<button type="button" class="kc-power-btn${on ? '' : ' is-off'}" data-kc-action="audio" aria-pressed="${on}"><span class="kc-power-icon" aria-hidden="true">${on ? '🔊' : '🔇'}</span><span class="kc-power-label">Audio</span><small>${on ? 'ON' : 'OFF'}</small></button>`;
  }
  function refreshAudioBtn() {
    if (!ui.stage) return;
    const b = ui.stage.querySelector('[data-kc-action="audio"]');
    if (b) b.outerHTML = audioBtnHtml();
  }

  function feverActive() {
    return Boolean(conn && conn.feverUntil > Date.now());
  }
  function updateFeverHud() {
    if (ui.mode !== 'connect' || !ui.stage || !conn) return;
    const chip = ui.stage.querySelector('[data-kc-hud="feverchip"]');
    const fill = ui.stage.querySelector('[data-kc-hud="fever"]');
    const label = ui.stage.querySelector('[data-kc-hud="feverlabel"]');
    if (!chip || !fill || !label) return;
    if (!conn.cfg.fever) {
      chip.classList.add('is-locked');
      label.textContent = '⚡ Lv 6';
      fill.style.width = '0%';
      return;
    }
    chip.classList.remove('is-locked');
    if (feverActive()) {
      const remain = conn.feverUntil - Date.now();
      chip.classList.add('is-active');
      label.textContent = '⚡ FEVER 2×';
      fill.style.transition = 'none';
      fill.style.width = `${clamp((remain / FEVER_MS) * 100, 0, 100)}%`;
      void fill.offsetWidth;
      fill.style.transition = `width ${Math.max(0, remain)}ms linear`;
      fill.style.width = '0%';
    } else {
      chip.classList.remove('is-active');
      label.textContent = '⚡ Fever';
      fill.style.transition = 'width 0.3s ease';
      fill.style.width = `${clamp((conn.charge / 4) * 100, 0, 100)}%`;
    }
  }
  function startFever() {
    conn.feverUntil = Date.now() + FEVER_MS;
    conn.charge = 0;
    if (ui.overlay) ui.overlay.classList.add('kc-fever-on');
    sfx('playMilestone');
    toast('⚡ FEVER MODE! 2× ฿ Baht');
    updateFeverHud();
    const myUntil = conn.feverUntil;
    const c = conn;
    later(() => {
      if (conn === c && conn.feverUntil === myUntil) {
        conn.feverUntil = 0;
        if (ui.overlay) ui.overlay.classList.remove('kc-fever-on');
        updateFeverHud();
      }
    }, FEVER_MS + 30);
  }

  function selectTile(side, slot) {
    conn.sel = { side, slot };
    ui.stage.querySelectorAll('.kc-tile.is-selected').forEach((e) => e.classList.remove('is-selected'));
    const el = tileEl(side, slot);
    if (el) el.classList.add('is-selected');
  }
  function clearSelection() {
    conn.sel = null;
    if (ui.stage) ui.stage.querySelectorAll('.kc-tile.is-selected').forEach((e) => e.classList.remove('is-selected'));
  }

  function onConnectTap(side, slot, btn) {
    const c = conn;
    if (!c || c.clearInfo) return;
    if (c.lock.has(`${side}-${slot}`)) return;
    const pair = side === 'th' ? c.left[slot] : c.right[slot];
    if (!pair) return;
    const iced = side === 'th' ? pair.iceTh > 0 : pair.iceEn > 0;
    if (side === 'th') playVoice(pair.item.audio);
    if (iced) {
      sfx('playTap');
      wobble(btn);
      toast('🧊 Frozen! Clear any other pair to crack the ice.');
      return;
    }
    if (!c.sel) {
      sfx('playTap');
      selectTile(side, slot);
      return;
    }
    if (c.sel.side === side) {
      sfx('playTap');
      if (c.sel.slot === slot) clearSelection();
      else selectTile(side, slot);
      return;
    }
    const thSlot = side === 'th' ? slot : c.sel.slot;
    const enSlot = side === 'en' ? slot : c.sel.slot;
    const thPair = c.left[thSlot];
    const enPair = c.right[enSlot];
    if (thPair && enPair && thPair.uid === enPair.uid) {
      connectMatch(thSlot, enSlot, side === 'en');
    } else {
      connectMiss(thSlot, enSlot);
    }
  }

  function connectMatch(thSlot, enSlot, replayVoice) {
    const c = conn;
    const pair = c.left[thSlot];
    const thBtn = tileEl('th', thSlot);
    const enBtn = tileEl('en', enSlot);
    c.combo += 1;
    c.bestChain = Math.max(c.bestChain, c.combo);
    persisted.bestChain = Math.max(persisted.bestChain, c.combo);
    const fever = feverActive();
    let earned = 5 + Math.min(5, c.combo - 1);
    if (fever) earned *= 2;
    persisted.baht += earned;
    c.bahtEarned += earned;
    c.cleared += 1;
    persisted.totalCleared += 1;
    if (replayVoice) playVoice(pair.item.audio);
    sfx('playPass', c.combo);

    // Reveal mystery text as it pops
    if (thBtn && pair.mystery) {
      thBtn.classList.remove('is-mystery');
      thBtn.innerHTML = `<span class="kc-th-text" lang="th">${esc(pair.item.thai)}</span><span class="kc-rom-text">${esc(pair.item.rom)}</span>`;
    }
    drawThread(thBtn, enBtn, pair.item.tone, fever);
    burst(thBtn, fever ? 'gold' : pair.item.tone, 12);
    burst(enBtn, fever ? 'gold' : pair.item.tone, 10);
    floatText(enBtn, `+฿${earned}`, fever ? 'is-gold' : '');
    if (c.combo >= 2) floatText(null, `🔥 ${c.combo}x CHAIN!`, c.combo >= 4 ? 'kc-float-big is-gold' : 'kc-float-big');
    [thBtn, enBtn].forEach((b) => { if (b) b.classList.add('kc-pop'); });
    c.lock.add(`th-${thSlot}`);
    c.lock.add(`en-${enSlot}`);
    c.sel = null;

    // Fever charge
    if (c.cfg.fever && !fever) {
      c.charge += 1;
      if (c.charge >= 4) startFever();
    }

    // Crack ice on every other frozen tile
    const cracked = [];
    c.left.forEach((p, i) => {
      if (p && p !== pair && p.iceTh > 0) { p.iceTh -= 1; cracked.push(['th', i]); }
    });
    c.right.forEach((p, i) => {
      if (p && p !== pair && p.iceEn > 0) { p.iceEn -= 1; cracked.push(['en', i]); }
    });
    cracked.forEach(([s, i]) => setSlot(s, i, 'kc-crack'));
    if (cracked.length) floatText(null, '🧊 Crack!', 'kc-float-ice');

    c.left[thSlot] = null;
    c.right[enSlot] = null;
    save();
    updateHud();

    deferOn(c, () => connectCascade(c, thSlot, enSlot), 380);
  }

  function connectCascade(c, thSlot, enSlot) {
    if (conn !== c) return;
    c.lock.delete(`th-${thSlot}`);
    c.lock.delete(`en-${enSlot}`);
    if (c.cleared >= c.target) {
      setSlot('th', thSlot);
      setSlot('en', enSlot);
      connectLevelClear();
      return;
    }
    const changed = [['th', thSlot], ['en', enSlot]];
    if (pairsToSpawn() > 0) {
      const np = spawnPair();
      if (np) {
        c.left[thSlot] = np;
        // Drop the English into a random slot so positions never give the answer away
        const filled = range(c.rows).filter((i) => c.right[i] && !c.lock.has(`en-${i}`));
        const swapWith = filled.length && Math.random() < 0.75 ? filled[Math.floor(Math.random() * filled.length)] : null;
        if (swapWith !== null && swapWith !== enSlot) {
          c.right[enSlot] = c.right[swapWith];
          c.right[swapWith] = np;
          if (c.sel && c.sel.side === 'en' && c.sel.slot === swapWith) c.sel = { side: 'en', slot: enSlot };
          changed.push(['en', swapWith]);
        } else {
          c.right[enSlot] = np;
        }
        maybeIce(np);
      }
    }
    // Safety: never allow a fully frozen board
    if (boardPairs().length && freePairCount(null) === 0) {
      boardPairs().forEach((p) => { p.iceTh = 0; p.iceEn = 0; });
      for (let i = 0; i < c.rows; i += 1) { changed.push(['th', i]); changed.push(['en', i]); }
    }
    const seen = new Set();
    changed.forEach(([s, i]) => {
      const k = `${s}-${i}`;
      if (seen.has(k)) return;
      seen.add(k);
      setSlot(s, i, 'kc-in');
    });
  }

  function connectMiss(thSlot, enSlot) {
    const c = conn;
    c.combo = 0;
    c.charge = 0;
    sfx('playMiss');
    wobble(tileEl('th', thSlot));
    wobble(tileEl('en', enSlot));
    clearSelection();
    updateHud();
  }

  function connectLevelClear() {
    const c = conn;
    const bonus = 20 + 5 * c.level;
    const xp = 20 + 4 * c.level;
    persisted.baht += bonus;
    c.bahtEarned += bonus;
    persisted.level = c.level + 1;
    save();
    award(xp);
    sfx('playSprintWin');
    c.clearInfo = {
      emoji: '🧶', title: `Level ${c.level} Clear!`, sub: `${c.target} Thai pairs linked`,
      baht: c.bahtEarned, xp, best: c.bestChain, bestLabel: 'Best Chain',
      unlock: unlockText(c.level + 1, 'connect'),
    };
    updateHud();
    if (ui.mode === 'connect') showBanner(c.clearInfo);
  }

  function connectHint() {
    const c = conn;
    if (!c || c.clearInfo) return;
    if (persisted.baht < HINT_COST) {
      sfx('playMiss');
      toast(`💡 Need ฿${HINT_COST} — link a few pairs to earn more!`);
      return;
    }
    let pair = null;
    if (c.sel) {
      const p = c.sel.side === 'th' ? c.left[c.sel.slot] : c.right[c.sel.slot];
      if (p && p.iceTh === 0 && p.iceEn === 0) pair = p;
    }
    if (!pair) {
      const free = boardPairs().filter((p) => p.iceTh === 0 && p.iceEn === 0);
      pair = free.length ? free[Math.floor(Math.random() * free.length)] : null;
    }
    if (!pair) return;
    persisted.baht -= HINT_COST;
    save();
    updateHud();
    const th = c.left.indexOf(pair);
    const en = c.right.indexOf(pair);
    playVoice(pair.item.audio, { force: true });
    sfx('playToneChime');
    [tileEl('th', th), tileEl('en', en)].forEach((el) => {
      if (!el) return;
      el.classList.add('kc-hint');
      setTimeout(() => el.classList.remove('kc-hint'), 2400);
    });
  }

  function connectShuffle() {
    const c = conn;
    if (!c || c.clearInfo) return;
    if (c.lock.size) return;
    if (persisted.baht < SHUFFLE_COST) {
      sfx('playMiss');
      toast(`🔀 Need ฿${SHUFFLE_COST} to shuffle.`);
      return;
    }
    persisted.baht -= SHUFFLE_COST;
    save();
    sfx('playTap');
    const lp = shuffle(c.left.slice());
    const rp = shuffle(c.right.slice());
    c.left = lp;
    c.right = rp;
    c.sel = null;
    for (let i = 0; i < c.rows; i += 1) {
      setSlot('th', i, 'kc-in');
      setSlot('en', i, 'kc-in');
    }
    updateHud();
  }

  function toggleAudio() {
    persisted.audioOn = !persisted.audioOn;
    save();
    sfx('playTap');
    if (!persisted.audioOn) {
      stopVoice();
      if (conn) {
        let changed = false;
        boardPairs().forEach((p) => { if (p.mystery) { p.mystery = false; changed = true; } });
        if (changed && ui.mode === 'connect') for (let i = 0; i < conn.rows; i += 1) setSlot('th', i);
      }
      toast('🔇 Thai voice off — mystery orbs revealed.');
    } else {
      toast('🔊 Native Bangkok Thai voice on.');
    }
    refreshAudioBtn();
  }

  function switchPool(id) {
    if (!POOL_IDS.includes(id) || !conn || conn.clearInfo) return;
    if (persisted.poolMode === id && conn.poolMode === id) return;
    persisted.poolMode = id;
    save();
    sfx('playTap');
    newConnectLevel();
    renderConnect();
    const p = POOLS.find((x) => x.id === id);
    toast(`${p.icon} ${conn.caption || p.name}`);
  }

  // ------------------------------------------------------------------------
  // MODE 2 — Order Rush
  // ------------------------------------------------------------------------
  let orderBankCache = null;
  function orderBank() {
    const cur = getCurriculumSync();
    if (orderBankCache && orderBankCache.cur === cur) return orderBankCache.list;
    const list = CURATED_ORDERS.map((o) => ({ ...o, src: 'curated' }));
    const have = new Set(list.map((o) => o.id));
    const P = window.KhrapFlowPedagogy;
    if (cur && P && typeof P.parsePhraseBlocks === 'function') {
      for (const p of cur.phrases) {
        if (!p || p.is_custom || have.has(p.id)) continue;
        const item = phraseToItem(p);
        if (!item || item.en.length > 44) continue;
        let blocks = [];
        try { blocks = P.parsePhraseBlocks(p) || []; } catch { blocks = []; }
        if (blocks.length < 3 || blocks.length > 5) continue;
        if (!blocks.every((b) => b && isSafeThai(b.thai) && isSafeRom(b.rom))) continue;
        if (blocks.map((b) => b.thai).join('') !== item.thai.replace(/\s+/g, '')) continue;
        const cast = MODULE_CAST[p.module_id] || ['💬', 'Bangkok Local'];
        list.push({
          id: p.id, emoji: cast[0], who: cast[1], say: String(p.english || '').trim(), src: 'curriculum',
          blocks: blocks.map((b) => B(b.thai, b.rom, String(b.gloss || '').replace(/^\[|\]$/g, '').replace(/-m$/, '') || 'word', normTone(b.primaryTone))),
        });
        have.add(p.id);
      }
    }
    orderBankCache = { cur, list };
    return list;
  }
  function rushRange(level) {
    if (level <= 1) return [3, 3];
    if (level === 2) return [3, 4];
    if (level <= 5) return [3, 5];
    return [4, 5];
  }
  function pickOrder(r) {
    const bank = orderBank();
    const [lo, hi] = rushRange(r.level);
    let cands = bank.filter((o) => o.blocks.length >= lo && o.blocks.length <= hi && !r.usedIds.has(o.id));
    if (!cands.length) cands = bank.filter((o) => o.blocks.length >= lo && o.blocks.length <= hi);
    if (!cands.length) cands = bank.slice();
    const cards = getCards();
    const weighted = [];
    cands.forEach((o) => {
      const pr = cards[o.id];
      let w = o.src === 'curated' ? 3 : 1;
      if (pr && pr.covered) w += 2;
      if (isWeak(pr) || isDue(pr)) w += 2;
      if (r.level >= 3 && o.blocks.length >= 4) w += 1;
      for (let i = 0; i < w; i += 1) weighted.push(o);
    });
    const o = weighted[Math.floor(Math.random() * weighted.length)];
    r.usedIds.add(o.id);
    return o;
  }
  function decoyBlocks(order, count) {
    const need = new Set(order.blocks.map((b) => b.thai));
    const pool = [];
    const seen = new Set();
    for (const o of orderBank()) {
      for (const b of o.blocks) {
        if (need.has(b.thai) || seen.has(b.thai)) continue;
        seen.add(b.thai);
        pool.push(b);
      }
    }
    return shuffle(pool).slice(0, count);
  }

  // DFS solver: can the order be completed from this position with the dock cap?
  function rushSolvable(stacks, needThai, filled, dock, cap) {
    const memo = new Set();
    const heights = stacks.map((s) => s.length);
    const dockArr = dock.map((t) => t.thai);
    const n = needThai.length;
    function autoPull(f, d) {
      let ff = f;
      let dd = d;
      let moved = true;
      while (moved && ff < n) {
        moved = false;
        const i = dd.indexOf(needThai[ff]);
        if (i >= 0) {
          dd = dd.slice(0, i).concat(dd.slice(i + 1));
          ff += 1;
          moved = true;
        }
      }
      return [ff, dd];
    }
    let steps = 0;
    function dfs(h, f, d) {
      if (f >= n) return true;
      if (steps++ > 6000) return false;
      const key = `${h.join(',')}|${f}|${d.slice().sort().join(',')}`;
      if (memo.has(key)) return false;
      memo.add(key);
      for (let s = 0; s < h.length; s += 1) {
        if (!h[s]) continue;
        const t = stacks[s][h[s] - 1].thai;
        const nh = h.slice();
        nh[s] -= 1;
        if (t === needThai[f]) {
          const [nf, nd] = autoPull(f + 1, d);
          if (dfs(nh, nf, nd)) return true;
        } else if (d.length < cap) {
          if (dfs(nh, f, d.concat([t]))) return true;
        }
      }
      return false;
    }
    return dfs(heights, filled, dockArr);
  }

  function layoutStacks(tiles, nStacks, maxDepth) {
    const stacks = range(nStacks).map(() => []);
    const order = shuffle(tiles.slice());
    order.forEach((t) => {
      const open = stacks.filter((s) => s.length < maxDepth);
      // Bias toward shorter stacks for a balanced, readable board
      open.sort((a, b) => a.length - b.length + (Math.random() - 0.5) * 1.6);
      open[0].push(t);
    });
    return stacks;
  }
  function makeRushTile(b, isNeeded) {
    return { uid: uidSeq++, thai: b.thai, rom: b.rom, en: b.en, tone: normTone(b.tone), needed: isNeeded };
  }
  function genRushBoard(order, level, extraTiles = null) {
    const nStacks = 4;
    const maxDepth = level >= 6 ? 4 : 3;
    const needThai = order.blocks.map((b) => b.thai);
    let tiles;
    if (extraTiles) {
      tiles = extraTiles;
    } else {
      const decoyCount = clamp(2 + Math.ceil(level / 2), 3, Math.min(8, nStacks * maxDepth - order.blocks.length));
      tiles = order.blocks.map((b) => makeRushTile(b, true))
        .concat(decoyBlocks(order, decoyCount).map((b) => makeRushTile(b, false)));
    }
    const genCap = level >= 4 ? DOCK_CAP - 1 : DOCK_CAP - 2;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const stacks = layoutStacks(tiles, nStacks, maxDepth);
      if (rushSolvable(stacks, needThai, 0, [], genCap)) return stacks;
    }
    // Fallback: needed blocks on top, in order, spread across stacks
    const needed = tiles.filter((t) => t.needed);
    const rest = tiles.filter((t) => !t.needed);
    const stacks = layoutStacks(rest, nStacks, maxDepth - 1);
    needed.forEach((t, i) => stacks[i % nStacks].push(t));
    return stacks;
  }

  function newRushShift() {
    rush = {
      level: persisted.orderLevel, goal: RUSH_GOAL, served: 0, combo: 0, bestCombo: 0,
      bahtEarned: 0, freeUndo: 1, usedIds: new Set(), order: null, stacks: [], dock: [],
      filled: 0, history: [], busy: false, servedFlash: false, stuck: false,
      lastFill: [], lastDock: -1, clearInfo: null, pending: null,
    };
    nextRushOrder();
  }
  function nextRushOrder() {
    const r = rush;
    r.order = pickOrder(r);
    r.stacks = genRushBoard(r.order, r.level);
    r.dock = [];
    r.filled = 0;
    r.history = [];
    r.stuck = false;
    r.lastFill = [];
    r.lastDock = -1;
    r.servedFlash = false;
    warm(`./audio/${r.order.id}_nat.mp3`);
  }
  function repairRush() {
    if (!rush || (rush.level !== persisted.orderLevel && !rush.clearInfo)) newRushShift();
    flushPending(rush);
  }

  function rushCheckStuck() {
    const r = rush;
    const needThai = r.order.blocks.map((b) => b.thai);
    r.stuck = r.filled < needThai.length && !rushSolvable(r.stacks, needThai, r.filled, r.dock, DOCK_CAP);
  }
  function rushSnapshot() {
    const r = rush;
    r.history.push({ stacks: r.stacks.map((s) => s.slice()), dock: r.dock.slice(), filled: r.filled });
    if (r.history.length > 30) r.history.shift();
  }
  function rushAutoPull() {
    const r = rush;
    const n = r.order.blocks.length;
    let moved = true;
    while (moved && r.filled < n) {
      moved = false;
      const need = r.order.blocks[r.filled].thai;
      const di = r.dock.findIndex((d) => d.thai === need);
      if (di >= 0) {
        r.dock.splice(di, 1);
        r.lastFill.push(r.filled);
        r.filled += 1;
        moved = true;
      }
    }
  }

  function onRushBlock(si, btn) {
    const r = rush;
    if (!r || r.busy || r.clearInfo) return;
    const st = r.stacks[si];
    if (!st || !st.length) return;
    const t = st[st.length - 1];
    glide(t.tone);
    const need = r.order.blocks[r.filled];
    r.lastFill = [];
    r.lastDock = -1;
    if (need && t.thai === need.thai) {
      rushSnapshot();
      st.pop();
      r.lastFill.push(r.filled);
      r.filled += 1;
      sfx('playTap');
      rushAutoPull();
    } else if (r.dock.length < DOCK_CAP) {
      rushSnapshot();
      st.pop();
      r.dock.push(t);
      r.lastDock = r.dock.length - 1;
      sfx('playTap');
    } else {
      r.combo = 0;
      sfx('playMiss');
      wobble(btn);
      toast('🧶 Dock is full! ↩ Undo or 🔀 Shuffle.');
      rushCheckStuck();
      renderRush();
      return;
    }
    if (r.filled >= r.order.blocks.length) {
      rushServe();
    } else {
      rushCheckStuck();
      renderRush();
      if (r.stuck) sfx('playMiss');
    }
  }

  function rushServe() {
    const r = rush;
    r.busy = true;
    r.combo += 1;
    r.bestCombo = Math.max(r.bestCombo, r.combo);
    persisted.bestChain = Math.max(persisted.bestChain, r.combo);
    const bonus = Math.min(20, (r.combo - 1) * 5);
    const earned = 35 + bonus;
    persisted.baht += earned;
    r.bahtEarned += earned;
    r.served += 1;
    persisted.totalCleared += 1;
    r.servedFlash = true;
    save();
    renderRush();
    playVoice(`./audio/${r.order.id}_nat.mp3`);
    sfx('playPass', Math.min(6, r.combo + 2));
    const tray = ui.stage && ui.stage.querySelector('[data-kc-tray]');
    if (tray) {
      burst(tray, 'gold', 18);
      floatText(tray, `💥 SERVED! +฿${earned}`, 'kc-float-big is-gold');
    }
    const shiftRef = r;
    deferOn(r, () => {
      if (rush !== shiftRef) return;
      r.busy = false;
      r.servedFlash = false;
      if (r.served >= r.goal) {
        rushLevelClear();
      } else {
        nextRushOrder();
      }
      if (ui.mode === 'rush' && ui.open) renderRush();
    }, 1700);
  }

  function rushLevelClear() {
    const r = rush;
    const bonus = 30 + 5 * r.level;
    const xp = 25 + 4 * r.level;
    persisted.baht += bonus;
    r.bahtEarned += bonus;
    persisted.orderLevel = r.level + 1;
    save();
    award(xp);
    sfx('playSprintWin');
    r.clearInfo = {
      emoji: '🍜', title: `Shift ${r.level} Complete!`, sub: `${r.goal} Bangkok orders served`,
      baht: r.bahtEarned, xp, best: r.bestCombo, bestLabel: 'Best Combo',
      unlock: unlockText(r.level + 1, 'rush'),
    };
  }

  function rushUndo() {
    const r = rush;
    if (!r || r.busy || r.clearInfo) return;
    if (!r.history.length) {
      sfx('playMiss');
      toast('↩ Nothing to undo yet.');
      return;
    }
    if (r.freeUndo <= 0) {
      if (persisted.baht < RUSH_UNDO_COST) {
        sfx('playMiss');
        toast(`↩ Need ฿${RUSH_UNDO_COST} — try 🔀 Shuffle or the free rescue.`);
        return;
      }
      persisted.baht -= RUSH_UNDO_COST;
    } else {
      r.freeUndo -= 1;
    }
    const snap = r.history.pop();
    r.stacks = snap.stacks;
    r.dock = snap.dock;
    r.filled = snap.filled;
    r.lastFill = [];
    r.lastDock = -1;
    sfx('playTap');
    save();
    rushCheckStuck();
    renderRush();
  }

  function rushShuffle(free = false) {
    const r = rush;
    if (!r || r.busy || r.clearInfo) return;
    if (!free) {
      if (persisted.baht < RUSH_SHUFFLE_COST) {
        sfx('playMiss');
        toast(`🔀 Need ฿${RUSH_SHUFFLE_COST} to shuffle.`);
        return;
      }
      persisted.baht -= RUSH_SHUFFLE_COST;
    }
    const remaining = r.stacks.flat().concat(r.dock);
    const partialOrder = { ...r.order, blocks: r.order.blocks.slice(r.filled) };
    const stacks = genRushBoard(partialOrder, r.level, remaining);
    r.stacks = stacks;
    r.dock = [];
    r.history = [];
    r.lastFill = [];
    r.lastDock = -1;
    sfx('playTap');
    save();
    rushCheckStuck();
    renderRush();
    toast(free ? '🆘 Free rescue shuffle — go!' : '🔀 Board reshuffled!');
  }

  function renderRush() {
    repairRush();
    const r = rush;
    const o = r.order;
    const n = o.blocks.length;
    const nextBlock = o.blocks[r.filled];
    const showGloss = r.level <= 2;
    const showToneHint = r.level <= 5;

    const trayHtml = o.blocks.map((b, i) => {
      if (i < r.filled) {
        return `<div class="kc-tray-slot is-filled kc-tone-${normTone(b.tone)}${r.lastFill.includes(i) ? ' kc-snap' : ''}"><span class="kc-th-text" lang="th">${esc(b.thai)}</span><span class="kc-rom-text">${esc(b.rom)}</span></div>`;
      }
      const isNext = i === r.filled && !r.servedFlash;
      const hint = showGloss ? `<span class="kc-tray-hint">${esc(b.en)}</span>` : '';
      return `<div class="kc-tray-slot${isNext ? ' is-next' : ''}${isNext && showToneHint ? ` kc-tone-${normTone(b.tone)} has-tone-hint` : ''}"><span class="kc-tray-q">?</span>${hint}</div>`;
    }).join('');

    const dockHtml = range(DOCK_CAP).map((i) => {
      const t = r.dock[i];
      if (!t) return '<div class="kc-dock-slot is-empty" aria-hidden="true"></div>';
      return `<div class="kc-dock-slot"><button type="button" class="kc-dock-tile kc-tone-${t.tone}${r.lastDock === i ? ' kc-snap' : ''}" data-kc-dock="${i}" aria-label="${esc(t.thai)}, ${esc(t.rom)}"><span class="kc-th-text" lang="th">${esc(t.thai)}</span><span class="kc-rom-text">${esc(t.rom)}</span></button></div>`;
    }).join('');

    const stacksHtml = r.stacks.map((st, si) => {
      if (!st.length) return '<div class="kc-stack is-empty"><div class="kc-block is-gone" aria-hidden="true">✓</div></div>';
      const tiles = st.map((t, ti) => {
        const top = ti === st.length - 1;
        if (!top) {
          return `<div class="kc-block is-covered kc-tone-${t.tone}" aria-hidden="true"><span class="kc-block-lock">🔒</span><span class="kc-th-text" lang="th">${esc(t.thai)}</span></div>`;
        }
        const gloss = showGloss ? `<span class="kc-block-gloss">${esc(t.en)}</span>` : '';
        return `<button type="button" class="kc-block is-top kc-tone-${t.tone}" data-kc-block="${si}" aria-label="${esc(t.thai)}, ${esc(t.rom)}"><span class="kc-th-text" lang="th">${esc(t.thai)}</span><span class="kc-rom-text">${esc(t.rom)}</span>${gloss}</button>`;
      }).join('');
      return `<div class="kc-stack" data-depth="${st.length}">${tiles}</div>`;
    }).join('');

    const undoLabel = r.freeUndo > 0 ? 'Free' : `฿${RUSH_UNDO_COST}`;
    const broke = r.freeUndo <= 0 && persisted.baht < Math.min(RUSH_UNDO_COST, RUSH_SHUFFLE_COST);
    const stuckBar = r.stuck && !r.servedFlash
      ? `<div class="kc-stuck-bar" role="alert"><span>🧶 Tangled! No way out from here.</span>${broke ? '<button type="button" class="kc-rescue-btn" data-kc-action="rush-rescue">🆘 Free Rescue</button>' : '<span class="kc-stuck-tip">↩ Undo or 🔀 Shuffle</span>'}</div>`
      : '';

    ui.stage.innerHTML = `
      <div class="kc-view kc-view-rush">
        ${hudHtml()}
        <section class="kc-customer">
          <div class="kc-cust-emoji" aria-hidden="true">${o.emoji}</div>
          <div class="kc-cust-body">
            <div class="kc-cust-who">${esc(o.who)} · Order ${Math.min(r.served + 1, r.goal)}/${r.goal}</div>
            <div class="kc-cust-say">“${esc(o.say)}”</div>
          </div>
          <button type="button" class="kc-cust-hear" data-kc-action="rush-hear" aria-label="Hear the full order in Thai">🔊</button>
        </section>
        <div class="kc-tray-wrap${r.servedFlash ? ' is-served' : ''}">
          <div class="kc-tray-label">${r.servedFlash ? '💥 SERVED!' : `Build it in Thai word order${nextBlock && !showGloss && showToneHint ? ` · next: ${TONE_META[normTone(nextBlock.tone)].label.toLowerCase()} tone` : ''}`}</div>
          <div class="kc-tray" data-kc-tray style="--kc-slots:${n}">${trayHtml}</div>
        </div>
        <div class="kc-dock-wrap">
          <div class="kc-dock-label">Holding Dock <b>${r.dock.length}/${DOCK_CAP}</b></div>
          <div class="kc-dock">${dockHtml}</div>
        </div>
        ${stuckBar}
        <div class="kc-stacks">${stacksHtml}</div>
        <div class="kc-powerbar">
          <button type="button" class="kc-power-btn${r.stuck ? ' is-urgent' : ''}" data-kc-action="rush-undo"><span class="kc-power-icon" aria-hidden="true">↩</span><span class="kc-power-label">Undo</span><small>${undoLabel}</small></button>
          <button type="button" class="kc-power-btn${r.stuck ? ' is-urgent' : ''}" data-kc-action="rush-shuffle"><span class="kc-power-icon" aria-hidden="true">🔀</span><span class="kc-power-label">Shuffle</span><small>฿${RUSH_SHUFFLE_COST}</small></button>
          ${audioBtnHtml()}
        </div>
      </div>`;
    if (r.clearInfo) showBanner(r.clearInfo);
  }

  // ------------------------------------------------------------------------
  // MODE 3 — Tone Pop
  // ------------------------------------------------------------------------
  function buildToneQueue() {
    let weak = [];
    try {
      const P = window.KhrapFlowPedagogy;
      if (P && typeof P.getWeakestTones === 'function') {
        weak = (P.getWeakestTones() || []).filter((x) => x && x.total >= 2).slice(0, 2).map((x) => x.tone);
      }
    } catch {
      weak = [];
    }
    const base = [];
    TONE_CLIPS.forEach((c) => {
      base.push(c);
      if (weak.includes(c.tone)) base.push(c);
    });
    const q = shuffle(base);
    for (let i = 1; i < q.length; i += 1) {
      if (q[i].id === q[i - 1].id) {
        const j = (i + 2) % q.length;
        [q[i], q[j]] = [q[j], q[i]];
      }
    }
    return q;
  }
  function newToneRound() {
    tone = {
      level: persisted.toneLevel, goal: TONE_GOAL, correct: 0, streak: 0, bestStreak: 0,
      bahtEarned: 0, queue: buildToneQueue(), current: null, answered: null,
      clearInfo: null, pending: null,
    };
    nextToneItem(false);
  }
  function nextToneItem(autoplay = true) {
    const t = tone;
    if (!t.queue.length) t.queue = buildToneQueue();
    let idx = 0;
    const prev = t.current;
    if (prev && t.level >= 3 && Math.random() < 0.5) {
      const j = t.queue.findIndex((c) => c.setId === prev.setId && c.id !== prev.id);
      if (j >= 0) idx = j;
    }
    if (prev && t.queue[idx] && t.queue[idx].id === prev.id && t.queue.length > 1) idx = 1;
    t.current = t.queue.splice(idx, 1)[0];
    t.answered = null;
    warm(t.current.audio);
    if (t.queue[0]) warm(t.queue[0].audio);
    if (autoplay) later(() => { if (tone === t && !t.answered) playVoice(t.current.audio, { force: true }); }, 320);
  }
  function repairTone() {
    if (!tone || (tone.level !== persisted.toneLevel && !tone.clearInfo)) newToneRound();
    flushPending(tone);
  }

  function renderTone() {
    repairTone();
    const t = tone;
    const cur = t.current;
    const a = t.answered;
    const orbTone = a ? cur.tone : 'none';
    const orbState = a ? (a.correct ? 'is-pop-correct' : 'is-pop-wrong') : 'is-idle';
    const reveal = a
      ? `<span class="kc-th-text" lang="th">${esc(cur.thai)}</span><span class="kc-dot">·</span><span class="kc-reveal-rom">${esc(cur.rom)}</span><span class="kc-dot">·</span><span class="kc-reveal-en">${esc(cur.en)}</span>`
      : '<span class="kc-reveal-prompt">Which tone did you hear?</span>';
    const verdict = a
      ? (a.correct ? `<span class="kc-verdict is-good">✓ ${TONE_META[cur.tone].label} tone · +฿${a.earned}</span>` : `<span class="kc-verdict is-bad">That was ${TONE_META[cur.tone].label} ${TONE_META[cur.tone].arrow} — listen again</span>`)
      : '<span class="kc-verdict">Tap the orb anytime to replay</span>';
    const paddles = TONE_ORDER.map((k) => {
      const meta = TONE_META[k];
      let cls = '';
      if (a) {
        if (k === cur.tone) cls = ' is-answer';
        else if (k === a.picked && !a.correct) cls = ' is-wrong';
        else cls = ' is-dim';
      }
      return `<button type="button" class="kc-paddle kc-tone-${k}${cls}" data-kc-paddle="${k}" aria-label="${meta.label} tone"><svg class="kc-paddle-svg" viewBox="0 0 40 24" aria-hidden="true"><path d="${meta.path}"/></svg><span class="kc-paddle-label">${meta.label}</span><span class="kc-paddle-arrow" aria-hidden="true">${meta.arrow}</span></button>`;
    }).join('');

    ui.stage.innerHTML = `
      <div class="kc-view kc-view-tone">
        ${hudHtml()}
        <div class="kc-tone-arena">
          <button type="button" class="kc-orb kc-tone-${orbTone} ${orbState}" data-kc-action="tone-replay" aria-label="Play word again">
            <span class="kc-orb-ring" aria-hidden="true"></span>
            <span class="kc-orb-icon" aria-hidden="true">${a ? (a.correct ? '💥' : '🔁') : '🔊'}</span>
            <span class="kc-orb-label">${a ? esc(cur.thai) : 'Play Word'}</span>
          </button>
          <div class="kc-tone-reveal${a ? ' is-shown' : ''}">${reveal}</div>
          <div class="kc-tone-verdict">${verdict}</div>
        </div>
        <div class="kc-paddles" role="group" aria-label="Pick the tone">${paddles}</div>
      </div>`;
    if (t.clearInfo) showBanner(t.clearInfo);
  }

  function onPaddle(k, btn) {
    const t = tone;
    if (!t || t.answered || t.clearInfo || !t.current) return;
    const cur = t.current;
    const correct = k === cur.tone;
    try {
      const P = window.KhrapFlowPedagogy;
      if (P && typeof P.recordToneOutcome === 'function') {
        P.recordToneOutcome({ expectedTone: cur.tone, heardTone: k, correct, phraseId: null, note: 'Khrap Connect Tone Pop' });
      }
    } catch {
      // Pedagogy optional
    }
    if (correct) {
      t.streak += 1;
      t.bestStreak = Math.max(t.bestStreak, t.streak);
      persisted.bestChain = Math.max(persisted.bestChain, t.streak);
      const earned = 10 + (t.streak >= 5 ? 2 * Math.floor(t.streak / 5) : 0);
      persisted.baht += earned;
      t.bahtEarned += earned;
      t.correct += 1;
      persisted.totalCleared += 1;
      t.answered = { picked: k, correct: true, earned };
      sfx('playPass', t.streak);
      if (t.streak > 0 && t.streak % 5 === 0) later(() => sfx('playMilestone'), 180);
    } else {
      t.streak = 0;
      t.answered = { picked: k, correct: false, earned: 0 };
      t.queue.splice(Math.min(t.queue.length, 3), 0, cur);
      sfx('playMiss');
      wobble(btn);
    }
    save();
    renderTone();
    const orb = ui.stage.querySelector('.kc-orb');
    if (correct && orb) {
      burst(orb, cur.tone, 16);
      if (t.streak >= 2) floatText(orb, `🔥 ${t.streak}x`, 'kc-float-big');
    }
    if (!correct) later(() => { if (tone === t) playVoice(cur.audio, { force: true }); }, 260);
    updateHud();
    deferOn(t, () => {
      if (tone !== t) return;
      if (t.correct >= t.goal) {
        toneLevelClear();
      } else {
        nextToneItem(ui.open && ui.mode === 'tone');
      }
      if (ui.open && ui.mode === 'tone') renderTone();
    }, correct ? 1050 : 1900);
  }

  function toneLevelClear() {
    const t = tone;
    const bonus = 30 + 5 * t.level;
    const xp = 20 + 3 * t.level;
    persisted.baht += bonus;
    t.bahtEarned += bonus;
    persisted.toneLevel = t.level + 1;
    save();
    award(xp);
    sfx('playSprintWin');
    t.clearInfo = {
      emoji: '🎯', title: `Round ${t.level} Clear!`, sub: `${t.goal} native tones popped`,
      baht: t.bahtEarned, xp, best: t.bestStreak, bestLabel: 'Best Streak',
      unlock: unlockText(t.level + 1, 'tone'),
    };
  }

  // ------------------------------------------------------------------------
  // Events
  // ------------------------------------------------------------------------
  function onRootClick(e) {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const modeBtn = target.closest('[data-kc-mode]');
    if (modeBtn) {
      const m = modeBtn.dataset.kcMode;
      if (m !== ui.mode) {
        sfx('playTap');
        stopVoice();
        ui.mode = m;
        renderMode();
        if (m === 'tone' && tone && !tone.answered && !tone.clearInfo) playVoice(tone.current.audio, { force: true });
      }
      return;
    }

    const tile = target.closest('[data-kc-tile]');
    if (tile && ui.mode === 'connect') {
      onConnectTap(tile.dataset.kcTile, Number(tile.dataset.kcIdx), tile);
      return;
    }
    const block = target.closest('[data-kc-block]');
    if (block && ui.mode === 'rush') {
      onRushBlock(Number(block.dataset.kcBlock), block);
      return;
    }
    const dockTile = target.closest('[data-kc-dock]');
    if (dockTile && rush) {
      const t = rush.dock[Number(dockTile.dataset.kcDock)];
      if (t) {
        glide(t.tone);
        sfx('playTap');
        wobble(dockTile);
        toast('🧶 Parked — it flies in when its slot is next.');
      }
      return;
    }
    const paddle = target.closest('[data-kc-paddle]');
    if (paddle && ui.mode === 'tone') {
      onPaddle(paddle.dataset.kcPaddle, paddle);
      return;
    }
    const pool = target.closest('[data-kc-pool]');
    if (pool) {
      switchPool(pool.dataset.kcPool);
      return;
    }

    const actionEl = target.closest('[data-kc-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.kcAction;
    switch (action) {
      case 'close': close(); break;
      case 'hint': connectHint(); break;
      case 'shuffle': connectShuffle(); break;
      case 'audio': toggleAudio(); break;
      case 'rush-undo': rushUndo(); break;
      case 'rush-shuffle': rushShuffle(false); break;
      case 'rush-rescue': rushShuffle(true); break;
      case 'rush-hear':
        if (rush && rush.order) {
          sfx('playTap');
          playVoice(`./audio/${rush.order.id}_nat.mp3`, { force: true });
        }
        break;
      case 'tone-replay':
        if (tone && tone.current) {
          sfx('playTap');
          playVoice(tone.current.audio, { force: true });
          actionEl.classList.remove('kc-orb-pulse');
          void actionEl.offsetWidth;
          actionEl.classList.add('kc-orb-pulse');
        }
        break;
      case 'next-level': goNextLevel(); break;
      default: break;
    }
  }

  function goNextLevel() {
    sfx('playTap');
    hideBanner();
    if (ui.mode === 'rush') {
      newRushShift();
      renderRush();
    } else if (ui.mode === 'tone') {
      newToneRound();
      renderTone();
      playVoice(tone.current.audio, { force: true });
    } else {
      newConnectLevel();
      renderConnect();
      if (conn.cfg.mysteryRate && conn.level === 3) toast('🎧 Mystery orbs: tap to hear, then find the meaning!', 2600);
      if (conn.cfg.fever && conn.level === 6) toast('🧊 Ice cracks when you clear other pairs · 4× chain = ⚡ FEVER!', 2800);
    }
  }

  function onKey(e) {
    if (!ui.open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  // ------------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------------
  function open(modeOrOpts) {
    let mode = ui.mode;
    if (typeof modeOrOpts === 'string') mode = modeOrOpts;
    else if (modeOrOpts && typeof modeOrOpts === 'object' && modeOrOpts.mode) mode = modeOrOpts.mode;
    if (!MODES.some((m) => m.id === mode)) mode = 'connect';
    if (modeOrOpts && typeof modeOrOpts === 'object' && POOL_IDS.includes(modeOrOpts.pool)) {
      if (persisted.poolMode !== modeOrOpts.pool) {
        persisted.poolMode = modeOrOpts.pool;
        conn = null;
        save();
      }
    }
    ensureStyles();
    getOverlay();
    const firstOpen = !ui.open;
    ui.mode = mode;
    if (firstOpen) {
      renderShell();
      ui.root.onclick = onRootClick;
      if (!ui.keyBound) {
        document.addEventListener('keydown', onKey);
        ui.keyBound = true;
      }
      ui.prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      try {
        const br = getBridge();
        if (br && typeof br.stopAudio === 'function') br.stopAudio();
      } catch {
        // ignore
      }
    }
    ui.overlay.classList.remove('hidden');
    ui.open = true;

    // Data warm-up: songs + curriculum (local static files, SW-cached, zero APIs)
    const needCur = !getCurriculumSync();
    const needSongs = !songItems;
    if (needSongs) ensureSongs().then(() => { orderBankCache = null; });
    if (needCur && !conn) {
      ui.stage.innerHTML = '<div class="kc-loading"><span class="kc-loading-orb">🧶</span><span>Spinning up Bangkok threads…</span></div>';
      const started = ui.mode;
      Promise.race([
        Promise.all([ensureCurriculum(), needSongs ? ensureSongs() : Promise.resolve()]),
        new Promise((res) => setTimeout(res, 1200)),
      ]).then(() => {
        orderBankCache = null;
        if (ui.open && ui.mode === started) renderMode();
      });
      syncModeTabs();
      return;
    }
    renderMode();
    if (ui.mode === 'tone' && tone && !tone.answered && !tone.clearInfo) {
      playVoice(tone.current.audio, { force: true });
    }
  }

  function close() {
    if (!ui.open) return;
    ui.open = false;
    clearTimers();
    stopVoice();
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    if (ui.overlay) {
      ui.overlay.classList.add('hidden');
      ui.overlay.classList.remove('kc-fever-on');
    }
    if (ui.threads) ui.threads.innerHTML = '';
    if (ui.fx) ui.fx.innerHTML = '';
    if (conn) {
      conn.lock = new Set();
      flushPending(conn);
    }
    document.body.style.overflow = ui.prevOverflow || '';
    ui.root && (ui.root.onclick = null);
    ui.stage = null;
    try {
      window.dispatchEvent(new CustomEvent('khrapflow:connect-closed', { detail: getStats() }));
    } catch {
      // optional hook
    }
  }

  function isOpen() {
    return ui.open;
  }

  function getStats() {
    return {
      open: ui.open,
      mode: ui.mode,
      level: persisted.level,
      orderLevel: persisted.orderLevel,
      toneLevel: persisted.toneLevel,
      baht: persisted.baht,
      bestChain: persisted.bestChain,
      totalCleared: persisted.totalCleared,
      poolMode: persisted.poolMode,
      audioOn: persisted.audioOn,
      connectProgress: conn ? { cleared: conn.cleared, target: conn.target, combo: conn.combo, fever: feverActive() } : null,
      rushProgress: rush ? { served: rush.served, goal: rush.goal, combo: rush.combo } : null,
      toneProgress: tone ? { correct: tone.correct, goal: tone.goal, streak: tone.streak } : null,
    };
  }

  window.KhrapFlowConnect = {
    open,
    close,
    isOpen,
    getStats,
    exportState,
    mergeRemoteState,
    STORAGE_KEY,
  };
})();
