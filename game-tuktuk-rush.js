/* 🛺 KhrapFlow — Bangkok Tuk-Tuk Rush
 * A 60fps, 1-thumb neon Bangkok highway ear-training arcade for the Shower Arcade.
 *
 *   window.KhrapFlowGameTukTuk.mount(canvasEl, callbacks) → { destroy, resize, setMuted, restart, setPaused, replayCallout, getState }
 *   callbacks = { onHudUpdate(hud), onGameOver(summary), playThaiAudio(url), playSfx(name, arg) }
 *
 * Every callout in DECK is mapped to a real MP3 that exists on disk:
 *   - curriculum phrases → ./audio/{id}_nat.mp3          (text copied verbatim from data/curriculum.json)
 *   - song call lines    → ./audio/songs/{id}_call.mp3   (text copied verbatim from data/songs.json)
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'khrapflow_tuktuk_best_v1';
  const MAX_HEARTS = 3;
  const K = 16;           // camera depth constant (world units)
  const D_SPAWN = 72;     // spawn distance for gates / coins / traffic
  const D_FAR = 104;      // scenery draw distance
  const AX = 0.34;        // lateral scale at the horizon (flattened perspective keeps gates readable)
  const UI_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const THAI_FONT = '"Noto Sans Thai", "Leelawadee UI", Thonburi, "Sukhumvit Set", Tahoma, sans-serif';
  const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  const GATE_COLORS = ['#22d3ee', '#f472b6', '#facc15', '#a78bfa', '#34d399', '#fb923c'];
  const LAMP_COLORS = ['#22d3ee', '#f472b6', '#facc15'];

  const TIERS = [
    { n: 1, name: 'Sukhumvit Cruise', speed: 24, gap: 0.85, at: 0, mult: 1, hue: '#22d3ee' },
    { n: 2, name: 'Asok Rush Hour', speed: 28.5, gap: 0.72, at: 6, mult: 1.25, hue: '#a78bfa' },
    { n: 3, name: 'Thonglor Drift', speed: 33, gap: 0.6, at: 14, mult: 1.5, hue: '#f472b6' },
    { n: 4, name: 'Midnight Overdrive', speed: 38, gap: 0.5, at: 25, mult: 2, hue: '#facc15' }
  ];

  // Verified Bangkok Callout Deck (generated from curriculum.json + songs.json; every audio file checked on disk).
  const DECK = /*DECK_START*/[
    {"id":"not_01","emoji":"🥗","label":"Not Spicy","group":"food","thai":"ไม่เผ็ด","rom":"mâi phèt","en":"Not spicy","audio":"./audio/songs/not_01_call.mp3"},
    {"id":"khaw_05","emoji":"🌶️","label":"Less Spicy","group":"food","thai":"ขอเผ็ดน้อยครับ","rom":"khǎw phèt nói khráp","en":"Less spicy","audio":"./audio/songs/khaw_05_call.mp3"},
    {"id":"m04_p08","emoji":"🔥","label":"Is It Spicy?","group":"food","thai":"อันนี้เผ็ดไหมครับ","rom":"an níi phèt mái khráp","en":"Is this spicy?","audio":"./audio/m04_p08_nat.mp3"},
    {"id":"khaw_06","emoji":"🍬","label":"Less Sweet","group":"food","thai":"ขอหวานน้อยครับ","rom":"khǎw wǎan nói khráp","en":"Less sweet","audio":"./audio/songs/khaw_06_call.mp3"},
    {"id":"not_02","emoji":"🍋","label":"Not Sweet","group":"food","thai":"ไม่หวาน","rom":"mâi wǎan","en":"Not sweet","audio":"./audio/songs/not_02_call.mp3"},
    {"id":"khaw_02","emoji":"💧","label":"Water","group":"food","thai":"ขอน้ำครับ","rom":"khǎw náam khráp","en":"Water please","audio":"./audio/songs/khaw_02_call.mp3"},
    {"id":"khaw_03","emoji":"🧊","label":"Ice","group":"food","thai":"ขอน้ำแข็งครับ","rom":"khǎw náam-khǎeng khráp","en":"Ice please","audio":"./audio/songs/khaw_03_call.mp3"},
    {"id":"khaw_01","emoji":"📋","label":"Menu","group":"food","thai":"ขอเมนูครับ","rom":"khǎw mee-nuu khráp","en":"Menu please","audio":"./audio/songs/khaw_01_call.mp3"},
    {"id":"khaw_04","emoji":"🧾","label":"The Bill","group":"food","thai":"ขอเช็คบิลครับ","rom":"khǎw chék-bin khráp","en":"Bill please","audio":"./audio/songs/khaw_04_call.mp3"},
    {"id":"vibe_01","emoji":"🍜","label":"Delicious","group":"food","thai":"อร่อยมาก","rom":"à-ròi mâak","en":"So delicious","audio":"./audio/songs/vibe_01_call.mp3"},
    {"id":"go_02","emoji":"☕","label":"Coffee Run","group":"food","thai":"ไปกินกาแฟ","rom":"pai kin kaa-fae","en":"Go for coffee","audio":"./audio/songs/go_02_call.mp3"},
    {"id":"m04_p11","emoji":"🍗","label":"Chicken or Pork?","group":"food","thai":"อันนี้ไก่หรือหมูครับ","rom":"an níi kài rǔe mǔu khráp","en":"Is this chicken or pork?","audio":"./audio/m04_p11_nat.mp3"},
    {"id":"khaw_10","emoji":"🛍️","label":"Takeaway","group":"food","thai":"ขอใส่ถุงครับ","rom":"khǎw sài thǔng khráp","en":"Takeaway","audio":"./audio/songs/khaw_10_call.mp3"},
    {"id":"m04_p12","emoji":"🍽️","label":"Eat Here","group":"food","thai":"กินที่นี่ครับ","rom":"kin thîi-nîi khráp","en":"Eating here.","audio":"./audio/m04_p12_nat.mp3"},
    {"id":"khaw_07","emoji":"☝️","label":"One More","group":"food","thai":"ขออีกอันครับ","rom":"khǎw ìik an khráp","en":"One more","audio":"./audio/songs/khaw_07_call.mp3"},
    {"id":"m07_p06","emoji":"🥂","label":"Cheers","group":"food","thai":"ชนแก้วครับ","rom":"chon kâew khráp","en":"Cheers!","audio":"./audio/m07_p06_nat.mp3"},
    {"id":"m05_p01","emoji":"💰","label":"How Much?","group":"money","thai":"อันนี้เท่าไหร่ครับ","rom":"an níi thâo-rài khráp","en":"How much is this?","audio":"./audio/m05_p01_nat.mp3"},
    {"id":"m05_p03","emoji":"🏷️","label":"Discount","group":"money","thai":"ลดหน่อยได้ไหมครับ","rom":"lót nòi dâi mái khráp","en":"Could you lower the price a little?","audio":"./audio/m05_p03_nat.mp3"},
    {"id":"not_05","emoji":"👌","label":"Not Pricey","group":"money","thai":"ไม่แพง","rom":"mâi phaeng","en":"Not expensive","audio":"./audio/songs/not_05_call.mp3"},
    {"id":"m05_p04","emoji":"💸","label":"Too Pricey","group":"money","thai":"แพงไปหน่อยครับ","rom":"phaeng pai nòi khráp","en":"That's a bit too expensive.","audio":"./audio/m05_p04_nat.mp3"},
    {"id":"vibe_04","emoji":"🤑","label":"So Cheap","group":"money","thai":"ถูกมาก","rom":"thùuk mâak","en":"So cheap","audio":"./audio/songs/vibe_04_call.mp3"},
    {"id":"m05_p14","emoji":"🪙","label":"Keep Change","group":"money","thai":"ไม่ต้องทอนครับ","rom":"mâi tâwng thawn khráp","en":"Keep the change.","audio":"./audio/m05_p14_nat.mp3"},
    {"id":"m05_p11","emoji":"📱","label":"QR Pay","group":"money","thai":"สแกนจ่ายได้ไหมครับ","rom":"sà-kaen jàai dâi mái khráp","en":"Can I pay by QR scan?","audio":"./audio/m05_p11_nat.mp3"},
    {"id":"m05_p12","emoji":"💳","label":"Card OK?","group":"money","thai":"รับบัตรเครดิตไหมครับ","rom":"ráp bàt khree-dìt mái khráp","en":"Do you accept credit cards?","audio":"./audio/m05_p12_nat.mp3"},
    {"id":"m11_p04","emoji":"💵","label":"20 Baht","group":"baht","thai":"ยี่สิบบาทครับ","rom":"yîi-sìp bàat khráp","en":"Twenty baht.","audio":"./audio/m11_p04_nat.mp3"},
    {"id":"m11_p05","emoji":"💵","label":"50 Baht","group":"baht","thai":"ห้าสิบบาทครับ","rom":"hâa-sìp bàat khráp","en":"Fifty baht.","audio":"./audio/m11_p05_nat.mp3"},
    {"id":"m11_p06","emoji":"💵","label":"100 Baht","group":"baht","thai":"หนึ่งร้อยบาทครับ","rom":"nùeng-rói bàat khráp","en":"One hundred baht.","audio":"./audio/m11_p06_nat.mp3"},
    {"id":"m03_p02","emoji":"🚕","label":"Meter On","group":"ride","thai":"เปิดมิเตอร์ด้วยครับ","rom":"pòet mí-tôe dûai khráp","en":"Please turn on the meter.","audio":"./audio/m03_p02_nat.mp3"},
    {"id":"go_09","emoji":"➡️","label":"Go Right","group":"ride","thai":"ไปทางขวา","rom":"pai thaang khwǎa","en":"Go right","audio":"./audio/songs/go_09_call.mp3"},
    {"id":"go_10","emoji":"⬅️","label":"Go Left","group":"ride","thai":"ไปทางซ้าย","rom":"pai thaang sáai","en":"Go left","audio":"./audio/songs/go_10_call.mp3"},
    {"id":"go_11","emoji":"⬆️","label":"Straight","group":"ride","thai":"ตรงไปเลย","rom":"trong pai loei","en":"Go straight","audio":"./audio/songs/go_11_call.mp3"},
    {"id":"m03_p09","emoji":"🛑","label":"Stop Here","group":"ride","thai":"จอดตรงนี้ได้เลยครับ","rom":"jàwt trong níi dâi loei khráp","en":"You can stop right here.","audio":"./audio/m03_p09_nat.mp3"},
    {"id":"go_08","emoji":"✈️","label":"Airport","group":"ride","thai":"ไปสนามบิน","rom":"pai sà-nǎam-bin","en":"Go to the airport","audio":"./audio/songs/go_08_call.mp3"},
    {"id":"m03_p10","emoji":"🏨","label":"Hotel","group":"ride","thai":"จอดหน้าโรงแรมได้เลยครับ","rom":"jàwt nâa roong-raem dâi loei khráp","en":"You can drop me off in front of the hotel.","audio":"./audio/m03_p10_nat.mp3"},
    {"id":"go_07","emoji":"🚝","label":"Skytrain","group":"ride","thai":"ไปรถไฟฟ้า","rom":"pai rót-fai-fáa","en":"Go by skytrain","audio":"./audio/songs/go_07_call.mp3"},
    {"id":"go_05","emoji":"🧺","label":"Market","group":"ride","thai":"ไปตลาด","rom":"pai tà-làat","en":"Go to the market","audio":"./audio/songs/go_05_call.mp3"},
    {"id":"go_04","emoji":"🏬","label":"Mall","group":"ride","thai":"ไปห้าง","rom":"pai hâang","en":"Go to the mall","audio":"./audio/songs/go_04_call.mp3"},
    {"id":"go_06","emoji":"🏖️","label":"Beach","group":"ride","thai":"ไปทะเล","rom":"pai thá-lee","en":"Go to the beach","audio":"./audio/songs/go_06_call.mp3"},
    {"id":"vibe_05","emoji":"📍","label":"So Close","group":"ride","thai":"ใกล้มาก","rom":"klâi mâak","en":"So close","audio":"./audio/songs/vibe_05_call.mp3"},
    {"id":"not_04","emoji":"🛣️","label":"Not Far","group":"ride","thai":"ไม่ไกล","rom":"mâi klai","en":"Not far","audio":"./audio/songs/not_04_call.mp3"},
    {"id":"m03_p13","emoji":"🚦","label":"Traffic Jam","group":"ride","thai":"รถติดมากเลยครับ","rom":"rót tìt mâak loei khráp","en":"The traffic is really heavy.","audio":"./audio/m03_p13_nat.mp3"},
    {"id":"vibe_12","emoji":"🏁","label":"Let's Go!","group":"ride","thai":"ไปกันเลย","rom":"pai kan loei","en":"Let's go!","audio":"./audio/songs/vibe_12_call.mp3"},
    {"id":"m01_p01","emoji":"🙏","label":"Hello","group":"social","thai":"สวัสดีครับ","rom":"sà-wàt-dii khráp","en":"Hello.","audio":"./audio/m01_p01_nat.mp3"},
    {"id":"m01_p02","emoji":"💛","label":"Thank You","group":"social","thai":"ขอบคุณมากครับ","rom":"khàwp-khun mâak khráp","en":"Thank you very much.","audio":"./audio/m01_p02_nat.mp3"},
    {"id":"vibe_07","emoji":"😌","label":"No Worries","group":"social","thai":"ไม่เป็นไร","rom":"mâi pen rai","en":"No worries","audio":"./audio/songs/vibe_07_call.mp3"},
    {"id":"khaw_08","emoji":"🙇","label":"Excuse Me","group":"social","thai":"ขอโทษครับ","rom":"khǎw-thôot khráp","en":"Excuse me","audio":"./audio/songs/khaw_08_call.mp3"},
    {"id":"vibe_02","emoji":"😲","label":"Really?","group":"social","thai":"จริงเหรอ","rom":"jing rǒe","en":"Really?","audio":"./audio/songs/vibe_02_call.mp3"},
    {"id":"vibe_06","emoji":"🏆","label":"Awesome","group":"social","thai":"สุดยอด","rom":"sùt yâwt","en":"Awesome","audio":"./audio/songs/vibe_06_call.mp3"},
    {"id":"m12_p01","emoji":"⏱️","label":"1 Second","group":"social","thai":"แป๊บหนึ่งครับ","rom":"páep nùeng khráp","en":"Just a second.","audio":"./audio/m12_p01_nat.mp3"},
    {"id":"vibe_11","emoji":"💡","label":"Got It","group":"social","thai":"เข้าใจแล้ว","rom":"khâo-jai láew","en":"Got it","audio":"./audio/songs/vibe_11_call.mp3"},
    {"id":"not_07","emoji":"🤷","label":"Don't Know","group":"social","thai":"ไม่รู้","rom":"mâi rúu","en":"Don't know","audio":"./audio/songs/not_07_call.mp3"},
    {"id":"vibe_03","emoji":"🎉","label":"Super Fun","group":"social","thai":"สนุกมาก","rom":"sà-nùk mâak","en":"Super fun","audio":"./audio/songs/vibe_03_call.mp3"},
    {"id":"khaw_11","emoji":"🐢","label":"Slower","group":"social","thai":"ขอช้าๆ หน่อยครับ","rom":"khǎw cháa-cháa nòi khráp","en":"Slower please","audio":"./audio/songs/khaw_11_call.mp3"},
    {"id":"m09_p13","emoji":"💊","label":"Pharmacy","group":"body","thai":"ร้านขายยาที่ใกล้ที่สุดอยู่ไหนครับ","rom":"ráan khǎai-yaa thîi klâi thîi-sùt yùu nǎi khráp","en":"Where is the nearest pharmacy?","audio":"./audio/m09_p13_nat.mp3"},
    {"id":"m09_p08","emoji":"🤕","label":"Headache","group":"body","thai":"ผมปวดหัวครับ","rom":"phǒm pùat hǔa khráp","en":"I have a headache.","audio":"./audio/m09_p08_nat.mp3"},
    {"id":"m09_p09","emoji":"🤢","label":"Tummy Ache","group":"body","thai":"ผมปวดท้องครับ","rom":"phǒm pùat tháwng khráp","en":"I have an upset stomach.","audio":"./audio/m09_p09_nat.mp3"},
    {"id":"m10_p02","emoji":"😴","label":"Sleepy","group":"body","thai":"ผมเริ่มง่วงแล้วครับ","rom":"phǒm rôem ngûang láew khráp","en":"I'm starting to feel sleepy.","audio":"./audio/m10_p02_nat.mp3"},
    {"id":"m08_p06","emoji":"🥵","label":"So Hot","group":"body","thai":"วันนี้ร้อนมากเลยครับ","rom":"wan níi ráwn mâak loei khráp","en":"Today is really hot.","audio":"./audio/m08_p06_nat.mp3"},
    {"id":"khaw_12","emoji":"🆘","label":"Help!","group":"body","thai":"ขอความช่วยเหลือครับ","rom":"khǎw khwaam-chûai-lǔea khráp","en":"Help please","audio":"./audio/songs/khaw_12_call.mp3"},
    {"id":"khaw_09","emoji":"📶","label":"Wi-Fi","group":"body","thai":"ขอไวไฟครับ","rom":"khǎw wai-fai khráp","en":"Wi-Fi please","audio":"./audio/songs/khaw_09_call.mp3"}
  ]/*DECK_END*/;

  // ---------------------------------------------------------------- helpers
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function hexA(hex, a) {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
    const n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function mulberry(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function loadBest() {
    try { const v = parseInt(window.localStorage.getItem(STORAGE_KEY) || '0', 10); return isFinite(v) && v > 0 ? v : 0; } catch (e) { return 0; }
  }
  function saveBest(v) {
    try { window.localStorage.setItem(STORAGE_KEY, String(Math.round(v))); } catch (e) { /* storage unavailable */ }
  }
  function txt(c, s, x, y, size, color, o) {
    o = o || {};
    c.font = (o.w || 800) + ' ' + size + 'px ' + (o.f || UI_FONT);
    c.textAlign = o.a || 'center';
    c.textBaseline = o.b || 'middle';
    if (o.stroke) {
      c.lineJoin = 'round';
      c.lineWidth = o.sw || Math.max(2, size * 0.18);
      c.strokeStyle = o.stroke;
      if (o.mw) c.strokeText(s, x, y, o.mw); else c.strokeText(s, x, y);
    }
    c.fillStyle = color;
    if (o.mw) c.fillText(s, x, y, o.mw); else c.fillText(s, x, y);
  }

  // ---------------------------------------------------------------- tiny WebAudio synth (coin clink, honk, whoosh, thud)
  function createSynth() {
    let ac = null, master = null, noiseBuf = null;
    function ensure() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ac = new AC();
          master = ac.createGain();
          master.gain.value = 0.5;
          master.connect(ac.destination);
        } catch (e) { ac = null; return null; }
      }
      if (ac.state === 'suspended') { try { ac.resume().catch(() => {}); } catch (e) { /* ignore */ } }
      return ac;
    }
    function tone(f0, f1, dur, type, vol, delay) {
      const a = ac; if (!a || a.state !== 'running') return;
      const t0 = a.currentTime + (delay || 0);
      const o = a.createOscillator(), gn = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      gn.gain.setValueAtTime(0.0001, t0);
      gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn); gn.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, fFrom, fTo, vol, delay) {
      const a = ac; if (!a || a.state !== 'running') return;
      if (!noiseBuf) {
        noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 0.8), a.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t0 = a.currentTime + (delay || 0);
      const src = a.createBufferSource(); src.buffer = noiseBuf;
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(fFrom, t0); bp.frequency.exponentialRampToValueAtTime(fTo, t0 + dur);
      const gn = a.createGain();
      gn.gain.setValueAtTime(0.0001, t0);
      gn.gain.exponentialRampToValueAtTime(vol, t0 + dur * 0.25);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp); bp.connect(gn); gn.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    }
    return {
      unlock: ensure,
      coin() { tone(1568, 1568, 0.07, 'square', 0.045); tone(2093, 2093, 0.16, 'square', 0.045, 0.06); },
      honk() { [0, 0.19].forEach((dl) => { tone(370, 352, 0.14, 'sawtooth', 0.06, dl); tone(466, 440, 0.14, 'sawtooth', 0.05, dl); }); },
      whoosh() { noise(0.55, 500, 3800, 0.14); tone(220, 880, 0.35, 'triangle', 0.045); },
      thud() { tone(160, 45, 0.3, 'sine', 0.32); noise(0.18, 900, 200, 0.1); },
      smash() { noise(0.25, 2600, 600, 0.12); tone(880, 220, 0.16, 'square', 0.035); },
      tick() { tone(660, 990, 0.05, 'triangle', 0.03); },
      close() { try { if (ac) ac.close(); } catch (e) { /* ignore */ } ac = null; }
    };
  }

  // ================================================================ mount
  function mount(canvas, callbacks) {
    if (!canvas || !canvas.getContext) throw new Error('KhrapFlowGameTukTuk.mount: a <canvas> element is required');
    const cb = callbacks || {};
    const ctx = canvas.getContext('2d', { alpha: false });
    const synth = createSynth();
    const showCanvasHud = cb.hideCanvasHud !== true;

    let W = 1, H = 1, dpr = 1;
    const L = { cx: 0, hy: 0, by: 0, laneW: 60, roadHalf: 100, sB: 1.4, dBottom: -4, landscape: false };
    let SP = {};
    const GL = {};
    const gateCache = new Map();
    let best = loadBest();
    let g = null;
    let frameMs = 0;
    let raf = 0, lastT = 0, destroyed = false, paused = false, muted = false, hidden = false;
    let fallbackAudio = null;
    let streaks = [];
    let pillRect = { x: 0, y: 0, w: 0, h: 0 };
    const pointer = { id: null, x0: 0, y0: 0, tapX: 0, tapY: 0, swiped: false };

    const prevTouchAction = canvas.style.touchAction;
    const prevUserSelect = canvas.style.userSelect;
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';

    // ------------------------------------------------ projection
    const sOf = (d) => K / (K + Math.max(d, -K + 0.5));
    const yOf = (s) => L.hy + (L.by - L.hy) * s;
    const xsOf = (s) => AX + (1 - AX) * s;
    const xOf = (wx, s) => L.cx + (wx - g.camX) * xsOf(s);
    const tukX = () => L.cx + ((g.laneF - 1) * L.laneW - g.camX);

    // ------------------------------------------------ state
    function newGame() {
      return {
        phase: 'countdown', t: 0, countdown: 1.5,
        score: 0, baht: 0, pendingBaht: 0, hearts: MAX_HEARTS, combo: 0, bestCombo: 0,
        gatesCleared: 0, gatesSeen: 0, gatesInTier: 0, tier: 0, tierBanner: 0,
        dist: 0, speed: TIERS[0].speed * 0.35,
        laneF: 1, laneV: 0, laneTarget: 1, camX: 0,
        nitro: 0, invuln: 0, hurtT: 0, shake: 0, flash: 0, goldFlash: 0,
        objects: [], particles: [], floaters: [], queue: [],
        gateTimer: 0.6, activeSet: null, callout: null,
        recent: [], missed: [],
        crashT: 0, overT: 0, newBest: false,
        bts: { x: -400, wait: rand(1.5, 4), dir: 1 },
        dirty: true
      };
    }

    // ------------------------------------------------ layout & sprites
    function layout() {
      L.landscape = W > H * 0.95;
      L.hy = Math.round(H * (L.landscape ? 0.36 : 0.3));
      L.by = Math.round(H * (L.landscape ? 0.86 : 0.8));
      L.laneW = Math.max(40, Math.min(W * 0.28, H * 0.2, 210));
      L.roadHalf = L.laneW * 1.6;
      L.cx = W / 2;
      L.sB = (H - L.hy) / Math.max(1, L.by - L.hy);
      L.dBottom = K / L.sB - K;
      L.roadGrad = ctx.createLinearGradient(0, L.hy, 0, H);
      L.roadGrad.addColorStop(0, '#3b1d5e');
      L.roadGrad.addColorStop(0.25, '#1a1030');
      L.roadGrad.addColorStop(1, '#0b0816');
      L.groundGrad = ctx.createLinearGradient(0, L.hy, 0, H);
      L.groundGrad.addColorStop(0, '#2a0b45');
      L.groundGrad.addColorStop(0.4, '#12061f');
      L.groundGrad.addColorStop(1, '#06020d');
      L.hazeGrad = ctx.createLinearGradient(0, L.hy - 70, 0, L.hy + 14);
      L.hazeGrad.addColorStop(0, 'rgba(255,61,139,0)');
      L.hazeGrad.addColorStop(0.75, 'rgba(255,61,139,0.28)');
      L.hazeGrad.addColorStop(1, 'rgba(255,120,190,0.05)');
    }

    function mk(wCss, hCss, scale) {
      const k = scale || dpr;
      const c = document.createElement('canvas');
      c.width = Math.max(2, Math.ceil(wCss * k));
      c.height = Math.max(2, Math.ceil(hCss * k));
      const x = c.getContext('2d');
      x.setTransform(k, 0, 0, k, 0, 0);
      return [c, x];
    }

    function buildGlow(color) {
      const [c, x] = mk(64, 64, 1);
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, hexA(color, 1));
      gr.addColorStop(0.35, hexA(color, 0.45));
      gr.addColorStop(1, hexA(color, 0));
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      return c;
    }

    function buildSky() {
      const h = L.hy + 40;
      const [c, x] = mk(W, h);
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#04010d');
      gr.addColorStop(0.45, '#150736');
      gr.addColorStop(0.8, '#43105f');
      gr.addColorStop(1, '#ff3d8b');
      x.fillStyle = gr;
      x.fillRect(0, 0, W, h);
      const rng = mulberry(7);
      const n = Math.round((W * L.hy) / 2600);
      for (let i = 0; i < n; i++) {
        x.fillStyle = 'rgba(255,255,255,' + (0.2 + rng() * 0.7).toFixed(2) + ')';
        const r = rng() < 0.08 ? 1.6 : 0.9;
        x.fillRect(rng() * W, rng() * L.hy * 0.72, r, r);
      }
      const mx = W * 0.8, my = L.hy * (L.landscape ? 0.3 : 0.55), mr = Math.max(12, Math.min(W, H) * 0.034);
      const halo = x.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 4.2);
      halo.addColorStop(0, 'rgba(255,200,235,0.38)');
      halo.addColorStop(1, 'rgba(255,200,235,0)');
      x.fillStyle = halo;
      x.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);
      x.fillStyle = '#ffeaf6';
      x.beginPath(); x.arc(mx, my, mr, 0, Math.PI * 2); x.fill();
      x.fillStyle = 'rgba(244,114,182,0.25)';
      x.beginPath(); x.arc(mx + mr * 0.3, my - mr * 0.25, mr * 0.26, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(mx - mr * 0.35, my + mr * 0.3, mr * 0.18, 0, Math.PI * 2); x.fill();
      return { c, w: W, h };
    }

    function building(x, X, base, bw, bh, near, seed) {
      const rng = mulberry(seed);
      x.fillStyle = near ? '#110619' : '#2a1252';
      x.fillRect(X, base - bh, bw, bh);
      if (rng() < 0.4) { x.fillRect(X + bw * 0.2, base - bh - bh * 0.06, bw * 0.6, bh * 0.06 + 1); }
      x.fillStyle = near ? 'rgba(244,114,182,0.55)' : 'rgba(167,139,250,0.4)';
      x.fillRect(X, base - bh, bw, 1.5);
      const ws = near ? 4 : 3, gap = near ? 4 : 3.5;
      const lit = near ? 0.33 : 0.2;
      const cols = near ? ['rgba(255,214,120,0.9)', 'rgba(120,230,255,0.85)', 'rgba(255,160,220,0.8)'] : ['rgba(255,214,150,0.55)', 'rgba(160,200,255,0.5)'];
      for (let wy = base - bh + 6; wy < base - 4; wy += ws + gap) {
        for (let wx = X + 4; wx < X + bw - 4; wx += ws + gap) {
          if (rng() < lit) { x.fillStyle = cols[Math.floor(rng() * cols.length)]; x.fillRect(wx, wy, ws, ws * 0.8); }
        }
      }
      if (rng() < 0.35) {
        x.fillStyle = '#ff2d55';
        x.fillRect(X + bw / 2 - 1, base - bh - 8, 2, 8);
        x.beginPath(); x.arc(X + bw / 2, base - bh - 9, 1.8, 0, Math.PI * 2); x.fill();
      }
    }

    function neonSign(x, X, Y, label, color) {
      x.save();
      x.font = '800 11px ' + THAI_FONT;
      const w = x.measureText(label).width + 10;
      x.fillStyle = 'rgba(10,4,24,0.9)';
      rr(x, X - w / 2, Y - 9, w, 18, 4); x.fill();
      x.shadowColor = color; x.shadowBlur = 8;
      x.strokeStyle = color; x.lineWidth = 1.5; x.stroke();
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(label, X, Y + 0.5);
      x.restore();
    }

    function buildSkyline(near) {
      const tw = Math.max(760, Math.round(W * 1.6));
      const th = Math.max(40, Math.round(L.hy * (near ? 0.42 : 0.66)));
      const [c, x] = mk(tw, th);
      const rng = mulberry(near ? 99 : 42);
      let bx = 0, i = 0;
      while (bx < tw) {
        const bw = near ? 30 + rng() * 42 : 24 + rng() * 36;
        const bh = near ? th * (0.22 + rng() * 0.5) : th * (0.28 + rng() * 0.55);
        const seed = (near ? 5000 : 1000) + i;
        building(x, bx, th, bw, bh, near, seed);
        if (bx + bw > tw) building(x, bx - tw, th, bw, bh, near, seed);
        bx += bw + (near ? 2 + rng() * 9 : -4 + rng() * 8);
        i++;
      }
      if (!near) {
        // King Power MahaNakhon — pixelated spiral tower
        const mx = tw * 0.3, mw = 26, mh = th * 0.97;
        x.fillStyle = '#34186a'; x.fillRect(mx, th - mh, mw, mh);
        for (let k = 0; k < 14; k++) {
          const yy = th - mh + k * (mh / 14);
          const side = (k % 4) < 2;
          x.fillStyle = k % 2 ? '#4c2a8f' : '#3d1f78';
          x.fillRect(side ? mx - 5 : mx + mw - 2, yy, 7, mh / 14 - 1);
        }
        x.fillStyle = 'rgba(103,232,249,0.55)';
        for (let yy = th - mh + 5; yy < th - 4; yy += 6) x.fillRect(mx + 3, yy, mw - 6, 1.2);
        // Baiyoke Tower II with spire
        const bxx = tw * 0.68, bw2 = 30, bh2 = th * 0.82;
        x.fillStyle = '#2f1660'; x.fillRect(bxx, th - bh2, bw2, bh2);
        x.fillRect(bxx + 6, th - bh2 - 10, bw2 - 12, 10);
        x.fillRect(bxx + bw2 / 2 - 1, th - th * 0.99, 2, th * 0.99 - bh2);
        const bands = ['rgba(244,114,182,0.5)', 'rgba(250,204,21,0.45)', 'rgba(34,211,238,0.45)', 'rgba(167,139,250,0.5)'];
        for (let k = 0; k < 4; k++) { x.fillStyle = bands[k]; x.fillRect(bxx, th - bh2 + 14 + k * (bh2 / 5), bw2, 2); }
        x.fillStyle = '#ff2d55'; x.beginPath(); x.arc(bxx + bw2 / 2, th - th * 0.99, 2.2, 0, Math.PI * 2); x.fill();
      } else {
        // Golden temple roof (chofa tiers) glowing in the city
        const tx = tw * 0.14, tb = th, tw2 = 96;
        x.save();
        x.shadowColor = '#facc15'; x.shadowBlur = 12;
        x.fillStyle = '#5b1020'; x.fillRect(tx - tw2 / 2, tb - 16, tw2, 16);
        for (let k = 0; k < 3; k++) {
          const ww = tw2 * (1 - k * 0.24), yb = tb - 16 - k * 13;
          x.fillStyle = k % 2 ? '#7f1d1d' : '#991b1b';
          x.beginPath(); x.moveTo(tx - ww / 2, yb); x.lineTo(tx, yb - 16); x.lineTo(tx + ww / 2, yb); x.closePath(); x.fill();
          x.strokeStyle = '#fbbf24'; x.lineWidth = 1.5; x.stroke();
          x.beginPath(); x.moveTo(tx - ww / 2, yb); x.quadraticCurveTo(tx - ww / 2 - 5, yb - 7, tx - ww / 2 - 2, yb - 11); x.stroke();
          x.beginPath(); x.moveTo(tx + ww / 2, yb); x.quadraticCurveTo(tx + ww / 2 + 5, yb - 7, tx + ww / 2 + 2, yb - 11); x.stroke();
        }
        x.fillStyle = '#fbbf24';
        x.beginPath(); x.moveTo(tx - 4, tb - 55); x.lineTo(tx, tb - 78); x.lineTo(tx + 4, tb - 55); x.closePath(); x.fill();
        x.restore();
        neonSign(x, tw * 0.38, th - th * 0.42, 'โรงแรม', '#22d3ee');
        neonSign(x, tw * 0.58, th - th * 0.3, 'ร้านยา', '#34d399');
        neonSign(x, tw * 0.82, th - th * 0.38, 'ตลาด', '#f472b6');
      }
      return { c, w: tw, h: th };
    }

    function buildLamp(color) {
      const u = L.laneW;
      const w = u * 0.78, h = u * 2.3, pad = 12;
      const [c, x] = mk(w + pad * 2, h + pad * 2);
      const bx = pad + 4, by = h + pad;
      const path = () => {
        x.beginPath(); x.moveTo(bx, by); x.lineTo(bx, by - h * 0.86);
        x.quadraticCurveTo(bx, by - h * 0.975, bx + w * 0.25, by - h * 0.975);
        x.lineTo(bx + w * 0.74, by - h * 0.955);
      };
      x.lineCap = 'round';
      x.strokeStyle = '#2b2142'; x.lineWidth = Math.max(2.5, u * 0.05); path(); x.stroke();
      x.strokeStyle = hexA(color, 0.6); x.lineWidth = 1; path(); x.stroke();
      x.fillStyle = '#1b1530'; rr(x, bx + w * 0.58, by - h * 0.985, w * 0.3, u * 0.075, 3); x.fill();
      x.shadowColor = color; x.shadowBlur = 18;
      x.fillStyle = '#ffffff'; rr(x, bx + w * 0.6, by - h * 0.945, w * 0.26, u * 0.04, 2); x.fill();
      x.fillStyle = color; rr(x, bx + w * 0.6, by - h * 0.945, w * 0.26, u * 0.04, 2); x.globalAlpha = 0.6; x.fill(); x.globalAlpha = 1;
      x.shadowBlur = 0;
      x.fillStyle = '#1e1533'; rr(x, bx - u * 0.05, by - u * 0.06, u * 0.1, u * 0.06, 2); x.fill();
      return { c, w: w + pad * 2, h: h + pad * 2, ox: bx, oy: by, headX: bx + w * 0.73, headY: by - h * 0.93 };
    }

    function buildPalm() {
      const u = L.laneW;
      const w = u * 1.3, h = u * 2.1;
      const [c, x] = mk(w, h);
      const bx = w * 0.5, by = h - 2;
      const topX = bx + u * 0.08, topY = by - h * 0.78;
      x.lineCap = 'round';
      x.strokeStyle = '#2a1a3a'; x.lineWidth = u * 0.075;
      x.beginPath(); x.moveTo(bx, by); x.quadraticCurveTo(bx - u * 0.14, by - h * 0.45, topX, topY); x.stroke();
      x.strokeStyle = 'rgba(244,114,182,0.45)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(bx + u * 0.03, by); x.quadraticCurveTo(bx - u * 0.1, by - h * 0.45, topX + u * 0.03, topY); x.stroke();
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.37;
        const len = u * (0.58 + (i % 2) * 0.12);
        const ex = topX + Math.cos(a) * len * 1.15;
        const ey = topY + Math.sin(a) * len * 0.55 + len * 0.42;
        const mx = topX + Math.cos(a) * len * 0.6;
        const my = topY + Math.sin(a) * len * 0.5 - u * 0.1;
        x.strokeStyle = '#0b2f33'; x.lineWidth = u * 0.085;
        x.beginPath(); x.moveTo(topX, topY); x.quadraticCurveTo(mx, my, ex, ey); x.stroke();
        x.strokeStyle = 'rgba(52,211,153,0.5)'; x.lineWidth = 1.2;
        x.beginPath(); x.moveTo(topX, topY - 1); x.quadraticCurveTo(mx, my - 2, ex, ey - 1); x.stroke();
      }
      x.fillStyle = '#5b3a1a';
      [[-0.04, 0.03], [0.04, 0.05], [0, 0.07]].forEach((p) => { x.beginPath(); x.arc(topX + u * p[0], topY + u * p[1], u * 0.035, 0, Math.PI * 2); x.fill(); });
      return { c, w, h, ox: bx, oy: by };
    }

    function buildTuk() {
      const u = L.laneW * 0.84, pad = 14;
      const w = u * 1.1 + pad * 2, h = u * 1.34 + pad * 2;
      const [c, x] = mk(w, h);
      x.translate(w / 2, h - pad);
      let gr;
      const wheel = (wx) => {
        x.fillStyle = '#07060c'; rr(x, wx, -u * 0.22, u * 0.15, u * 0.22, u * 0.05); x.fill();
        x.fillStyle = '#2b2b3a'; rr(x, wx + u * 0.02, -u * 0.2, u * 0.11, u * 0.05, u * 0.02); x.fill();
        x.fillStyle = '#facc15'; x.beginPath(); x.arc(wx + u * 0.075, -u * 0.1, u * 0.025, 0, Math.PI * 2); x.fill();
      };
      wheel(-u * 0.5); wheel(u * 0.35);
      // lower body
      gr = x.createLinearGradient(0, -u * 0.6, 0, -u * 0.16);
      gr.addColorStop(0, '#3b82f6'); gr.addColorStop(1, '#1e3a8a');
      x.fillStyle = gr; rr(x, -u * 0.45, -u * 0.6, u * 0.9, u * 0.44, u * 0.09); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.2)'; rr(x, -u * 0.41, -u * 0.585, u * 0.82, u * 0.05, u * 0.025); x.fill();
      x.fillStyle = '#facc15'; x.fillRect(-u * 0.45, -u * 0.43, u * 0.9, u * 0.032);
      x.fillStyle = '#fde68a'; x.fillRect(-u * 0.45, -u * 0.43, u * 0.9, u * 0.008);
      // taillights
      x.shadowColor = '#ff2d55'; x.shadowBlur = 12; x.fillStyle = '#ff2d55';
      rr(x, -u * 0.42, -u * 0.37, u * 0.13, u * 0.075, u * 0.025); x.fill();
      rr(x, u * 0.29, -u * 0.37, u * 0.13, u * 0.075, u * 0.025); x.fill();
      x.shadowBlur = 0;
      // plate
      x.fillStyle = '#fef3c7'; rr(x, -u * 0.14, -u * 0.335, u * 0.28, u * 0.11, u * 0.02); x.fill();
      x.strokeStyle = '#92400e'; x.lineWidth = 1; x.stroke();
      x.fillStyle = '#1e1b4b'; x.font = '800 ' + (u * 0.068) + 'px ' + THAI_FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('กทม 88', 0, -u * 0.278, u * 0.25);
      // bumper + exhaust
      gr = x.createLinearGradient(0, -u * 0.2, 0, -u * 0.14);
      gr.addColorStop(0, '#e2e8f0'); gr.addColorStop(1, '#64748b');
      x.fillStyle = gr; rr(x, -u * 0.47, -u * 0.2, u * 0.94, u * 0.055, u * 0.025); x.fill();
      x.fillStyle = '#475569'; rr(x, u * 0.2, -u * 0.165, u * 0.1, u * 0.05, u * 0.02); x.fill();
      x.fillStyle = '#0f172a'; x.beginPath(); x.ellipse(u * 0.29, -u * 0.14, u * 0.016, u * 0.02, 0, 0, Math.PI * 2); x.fill();
      // cabin + seat
      x.fillStyle = '#120a24'; rr(x, -u * 0.41, -u * 0.95, u * 0.82, u * 0.38, u * 0.05); x.fill();
      gr = x.createLinearGradient(0, -u * 0.83, 0, -u * 0.62);
      gr.addColorStop(0, '#ef4444'); gr.addColorStop(1, '#991b1b');
      x.fillStyle = gr; rr(x, -u * 0.34, -u * 0.82, u * 0.68, u * 0.2, u * 0.05); x.fill();
      x.strokeStyle = '#fbbf24'; x.lineWidth = 1.5; x.stroke();
      x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 1;
      for (let i = 1; i < 4; i++) { const sx = -u * 0.34 + i * (u * 0.68 / 4); x.beginPath(); x.moveTo(sx, -u * 0.8); x.lineTo(sx, -u * 0.64); x.stroke(); }
      // chrome poles
      x.strokeStyle = '#cbd5e1'; x.lineWidth = Math.max(1.5, u * 0.026);
      x.beginPath(); x.moveTo(-u * 0.42, -u * 0.58); x.lineTo(-u * 0.45, -u * 0.99); x.moveTo(u * 0.42, -u * 0.58); x.lineTo(u * 0.45, -u * 0.99); x.stroke();
      // side mirrors
      x.fillStyle = '#94a3b8';
      x.beginPath(); x.arc(-u * 0.53, -u * 0.72, u * 0.035, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.arc(u * 0.53, -u * 0.72, u * 0.035, 0, Math.PI * 2); x.fill();
      // canopy
      x.beginPath();
      x.moveTo(-u * 0.53, -u * 0.96);
      x.quadraticCurveTo(-u * 0.55, -u * 1.18, -u * 0.3, -u * 1.18);
      x.lineTo(u * 0.3, -u * 1.18);
      x.quadraticCurveTo(u * 0.55, -u * 1.18, u * 0.53, -u * 0.96);
      x.closePath();
      gr = x.createLinearGradient(0, -u * 1.18, 0, -u * 0.96);
      gr.addColorStop(0, '#60a5fa'); gr.addColorStop(1, '#1d4ed8');
      x.fillStyle = gr; x.fill();
      x.save(); x.clip();
      x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = u * 0.03;
      for (let i = -5; i <= 5; i++) { x.beginPath(); x.moveTo(i * u * 0.1, -u * 1.2); x.lineTo(i * u * 0.1 + u * 0.05, -u * 0.95); x.stroke(); }
      x.restore();
      x.shadowColor = '#22d3ee'; x.shadowBlur = 10; x.strokeStyle = '#67e8f9'; x.lineWidth = 2; x.stroke(); x.shadowBlur = 0;
      x.fillStyle = '#facc15'; x.fillRect(-u * 0.53, -u * 0.975, u * 1.06, u * 0.04);
      const nF = 11;
      for (let i = 0; i < nF; i++) {
        const fx = -u * 0.53 + (i + 0.5) * (u * 1.06 / nF);
        x.fillStyle = i % 2 ? '#fde68a' : '#f59e0b';
        x.beginPath(); x.arc(fx, -u * 0.935, u * 0.046, 0, Math.PI); x.fill();
      }
      // roof sign
      x.shadowColor = '#facc15'; x.shadowBlur = 10; x.fillStyle = '#fbbf24';
      rr(x, -u * 0.18, -u * 1.29, u * 0.36, u * 0.105, u * 0.03); x.fill(); x.shadowBlur = 0;
      x.fillStyle = '#1e1b4b'; x.font = '900 ' + (u * 0.066) + 'px ' + UI_FONT;
      x.fillText('TUK·TUK', 0, -u * 1.236, u * 0.33);
      return { c, w, h, ox: w / 2, oy: h - pad, u };
    }

    function buildTaxi(body, body2) {
      const u = L.laneW * 0.78, pad = 12;
      const w = u + pad * 2, h = u * 0.88 + pad * 2;
      const [c, x] = mk(w, h);
      x.translate(w / 2, h - pad);
      x.fillStyle = '#07060c';
      rr(x, -u * 0.47, -u * 0.17, u * 0.16, u * 0.17, u * 0.04); x.fill();
      rr(x, u * 0.31, -u * 0.17, u * 0.16, u * 0.17, u * 0.04); x.fill();
      let gr = x.createLinearGradient(0, -u * 0.52, 0, -u * 0.1);
      gr.addColorStop(0, body); gr.addColorStop(1, body2);
      x.fillStyle = gr; rr(x, -u * 0.5, -u * 0.52, u, u * 0.4, u * 0.08); x.fill();
      x.beginPath(); x.moveTo(-u * 0.41, -u * 0.5); x.lineTo(-u * 0.32, -u * 0.76); x.lineTo(u * 0.32, -u * 0.76); x.lineTo(u * 0.41, -u * 0.5); x.closePath();
      x.fillStyle = body; x.fill();
      x.beginPath(); x.moveTo(-u * 0.35, -u * 0.53); x.lineTo(-u * 0.28, -u * 0.72); x.lineTo(u * 0.28, -u * 0.72); x.lineTo(u * 0.35, -u * 0.53); x.closePath();
      gr = x.createLinearGradient(0, -u * 0.72, 0, -u * 0.53);
      gr.addColorStop(0, '#1e293b'); gr.addColorStop(1, '#080c18');
      x.fillStyle = gr; x.fill();
      x.fillStyle = 'rgba(255,255,255,0.12)';
      x.beginPath(); x.moveTo(-u * 0.1, -u * 0.72); x.lineTo(u * 0.02, -u * 0.72); x.lineTo(-u * 0.12, -u * 0.53); x.lineTo(-u * 0.24, -u * 0.53); x.closePath(); x.fill();
      x.fillStyle = '#f8fafc'; rr(x, -u * 0.17, -u * 0.87, u * 0.34, u * 0.1, u * 0.02); x.fill();
      x.fillStyle = '#0f172a'; x.font = '900 ' + (u * 0.06) + 'px ' + UI_FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('TAXI-METER', 0, -u * 0.82, u * 0.31);
      x.shadowColor = '#ff1744'; x.shadowBlur = 14; x.fillStyle = '#ff1744';
      rr(x, -u * 0.48, -u * 0.45, u * 0.16, u * 0.08, u * 0.02); x.fill();
      rr(x, u * 0.32, -u * 0.45, u * 0.16, u * 0.08, u * 0.02); x.fill();
      x.shadowBlur = 0;
      x.fillStyle = '#ffffff'; rr(x, -u * 0.13, -u * 0.34, u * 0.26, u * 0.095, u * 0.02); x.fill();
      x.fillStyle = '#111'; x.font = '800 ' + (u * 0.056) + 'px ' + THAI_FONT;
      x.fillText('ทข 2027', 0, -u * 0.29, u * 0.24);
      x.fillStyle = '#0f0f17'; rr(x, -u * 0.5, -u * 0.17, u, u * 0.06, u * 0.03); x.fill();
      return { c, w, h, ox: w / 2, oy: h - pad };
    }

    function buildCone() {
      const u = L.laneW * 0.3, pad = 6;
      const w = u + pad * 2, h = u * 1.32 + pad * 2;
      const [c, x] = mk(w, h);
      x.translate(w / 2, h - pad);
      x.fillStyle = '#1f1f2b'; rr(x, -u * 0.5, -u * 0.1, u, u * 0.1, u * 0.03); x.fill();
      x.beginPath(); x.moveTo(-u * 0.38, -u * 0.1); x.lineTo(-u * 0.08, -u * 1.26); x.lineTo(u * 0.08, -u * 1.26); x.lineTo(u * 0.38, -u * 0.1); x.closePath();
      const gr = x.createLinearGradient(-u * 0.4, 0, u * 0.4, 0);
      gr.addColorStop(0, '#ff7a3d'); gr.addColorStop(0.5, '#ff3b2f'); gr.addColorStop(1, '#b91c1c');
      x.fillStyle = gr; x.fill();
      x.save(); x.clip();
      x.fillStyle = '#f8fafc';
      x.fillRect(-u, -u * 0.5, u * 2, u * 0.14);
      x.fillRect(-u, -u * 0.88, u * 2, u * 0.12);
      x.restore();
      return { c, w, h, ox: w / 2, oy: h - pad };
    }

    function buildCoin() {
      const r = L.laneW * 0.16, pad = 3;
      const size = (r + pad) * 2;
      const [c, x] = mk(size, size);
      const cx = size / 2;
      const gr = x.createRadialGradient(cx - r * 0.35, cx - r * 0.35, r * 0.1, cx, cx, r);
      gr.addColorStop(0, '#fff7c2'); gr.addColorStop(0.5, '#facc15'); gr.addColorStop(1, '#b45309');
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cx, r, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#fde68a'; x.lineWidth = r * 0.12; x.stroke();
      x.strokeStyle = 'rgba(146,64,14,0.55)'; x.lineWidth = r * 0.07;
      x.beginPath(); x.arc(cx, cx, r * 0.74, 0, Math.PI * 2); x.stroke();
      x.fillStyle = '#92400e'; x.font = '900 ' + (r * 1.15) + 'px ' + UI_FONT; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('฿', cx, cx + r * 0.05);
      return { c, w: size, h: size };
    }

    function wrapLabel(x, label, maxW, fs) {
      x.font = '900 ' + fs + 'px ' + UI_FONT;
      if (x.measureText(label).width <= maxW || label.indexOf(' ') < 0) return [label];
      const words = label.split(' ');
      let bestSplit = [label], bestW = Infinity;
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
        const mw = Math.max(x.measureText(a).width, x.measureText(b).width);
        if (mw < bestW) { bestW = mw; bestSplit = [a, b]; }
      }
      return bestSplit;
    }

    function gateSprite(entry, color) {
      const key = entry.id + '|' + color;
      if (gateCache.has(key)) return gateCache.get(key);
      const u = L.laneW;
      const gw = u * 0.94, gh = u * 1.32, pad = 18;
      const [c, x] = mk(gw + pad * 2, gh + pad * 2);
      x.translate(pad, pad);
      const pw = gw * 0.09, archH = gh * 0.2;
      const px0 = pw * 0.85, px1 = gw - pw * 0.85, py0 = archH * 0.7, py1 = gh * 0.92;
      let gr = x.createLinearGradient(0, py0, 0, py1);
      gr.addColorStop(0, hexA(color, 0.5)); gr.addColorStop(0.32, 'rgba(14,6,34,0.88)'); gr.addColorStop(1, 'rgba(8,4,22,0.92)');
      x.fillStyle = gr; rr(x, px0, py0, px1 - px0, py1 - py0, u * 0.07); x.fill();
      const arch = () => {
        x.beginPath();
        x.moveTo(pw / 2, gh);
        x.lineTo(pw / 2, archH);
        x.ellipse(gw / 2, archH, gw / 2 - pw / 2, archH, 0, Math.PI, Math.PI * 2);
        x.lineTo(gw - pw / 2, gh);
      };
      x.lineCap = 'round'; x.lineJoin = 'round';
      x.shadowColor = color; x.shadowBlur = 20;
      x.strokeStyle = hexA(color, 0.95); x.lineWidth = pw; arch(); x.stroke();
      x.shadowBlur = 0;
      x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = Math.max(1.5, pw * 0.28); arch(); x.stroke();
      x.fillStyle = 'rgba(255,255,255,0.7)';
      for (let k = 0; k < 4; k++) {
        const yy = archH + 8 + k * ((gh - archH - 14) / 4);
        x.fillRect(pw / 2 - 1, yy, 2, 5); x.fillRect(gw - pw / 2 - 1, yy, 2, 5);
      }
      x.save();
      x.shadowColor = '#facc15'; x.shadowBlur = 12; x.fillStyle = '#fde68a';
      x.beginPath(); x.moveTo(gw / 2, -pad * 0.75); x.lineTo(gw / 2 + u * 0.055, -u * 0.01); x.lineTo(gw / 2, u * 0.05); x.lineTo(gw / 2 - u * 0.055, -u * 0.01); x.closePath(); x.fill();
      x.restore();
      const midX = gw / 2, innerW = px1 - px0 - 8;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = (u * 0.4) + 'px ' + EMOJI_FONT;
      x.fillStyle = '#ffffff';
      x.fillText(entry.emoji, midX, py0 + (py1 - py0) * 0.33);
      let fs = u * 0.17;
      let lines = wrapLabel(x, entry.label, innerW, fs);
      if (lines.length > 1) fs = u * 0.155;
      x.font = '900 ' + fs + 'px ' + UI_FONT;
      x.lineJoin = 'round'; x.lineWidth = fs * 0.24; x.strokeStyle = 'rgba(6,2,18,0.95)';
      const ys = lines.length > 1 ? [py0 + (py1 - py0) * 0.67, py0 + (py1 - py0) * 0.86] : [py0 + (py1 - py0) * 0.75];
      lines.forEach((ln, i) => {
        x.strokeText(ln, midX, ys[i], innerW);
        x.fillStyle = '#ffffff';
        x.fillText(ln, midX, ys[i], innerW);
      });
      x.fillStyle = hexA(color, 0.9);
      x.fillRect(px0 + 6, py1 - 4, px1 - px0 - 12, 2);
      const spr = { c, w: gw + pad * 2, h: gh + pad * 2, ox: pad + gw / 2, oy: pad + gh, gw, gh };
      if (gateCache.size > 60) gateCache.clear();
      gateCache.set(key, spr);
      return spr;
    }

    function buildSprites() {
      SP = {
        sky: buildSky(),
        far: buildSkyline(false),
        near: buildSkyline(true),
        lamps: LAMP_COLORS.map(buildLamp),
        palm: buildPalm(),
        tuk: buildTuk(),
        taxi: buildTaxi('#f472b6', '#be185d'),
        taxi2: buildTaxi('#a3e635', '#facc15'),
        cone: buildCone(),
        coin: buildCoin()
      };
      if (!GL.cyan) {
        GL.cyan = buildGlow('#22d3ee'); GL.magenta = buildGlow('#f472b6'); GL.gold = buildGlow('#facc15');
        GL.red = buildGlow('#ff2d55'); GL.green = buildGlow('#34d399'); GL.white = buildGlow('#fff3c4');
        GL.byColor = {};
        GATE_COLORS.concat(LAMP_COLORS).forEach((col) => { if (!GL.byColor[col]) GL.byColor[col] = buildGlow(col); });
      }
    }

    function resize() {
      if (destroyed) return;
      const r = canvas.getBoundingClientRect();
      const nw = Math.max(1, Math.round(r.width || canvas.clientWidth || 1));
      const nh = Math.max(1, Math.round(r.height || canvas.clientHeight || 1));
      const nd = Math.min(window.devicePixelRatio || 1, 2.5);
      if (nw === W && nh === H && nd === dpr && SP.tuk) return;
      W = nw; H = nh; dpr = nd;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      layout();
      gateCache.clear();
      buildSprites();
      if (g) g.objects.forEach((o) => { if (o.type === 'gate') o.sprite = gateSprite(o.entry, o.color); });
      if (g && !raf) render();
    }

    // ------------------------------------------------ audio / sfx / hud
    function playThai(url) {
      if (muted || !url) return;
      try {
        if (typeof cb.playThaiAudio === 'function') { cb.playThaiAudio(url); return; }
        if (!fallbackAudio) fallbackAudio = new Audio();
        fallbackAudio.src = url;
        const p = fallbackAudio.play();
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* audio unavailable */ }
    }
    function sfx(name, arg) {
      if (muted) return;
      try { if (typeof cb.playSfx === 'function') cb.playSfx(name, arg); } catch (e) { /* ignore */ }
    }
    function fx(name) { if (!muted) { try { synth[name](); } catch (e) { /* ignore */ } } }
    function vibrate(ms) { try { if (!muted && navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ } }
    function markDirty() { g.dirty = true; }
    function addBaht(n) { g.baht += n; g.pendingBaht += n; }

    function calloutPayload() {
      const c = g.callout;
      if (!c) return null;
      const hiddenAnswer = c.mystery && !c.result;
      const e = c.entry;
      return {
        id: e.id,
        mystery: !!c.mystery,
        text: hiddenAnswer ? '🔊 LISTEN!' : '🔊 ' + e.thai,
        thai: hiddenAnswer ? null : e.thai,
        rom: hiddenAnswer ? null : e.rom,
        label: c.result ? e.label : null,
        emoji: c.result ? e.emoji : null,
        audioUrl: e.audio,
        result: c.result || null
      };
    }
    function emitHud() {
      g.dirty = false;
      const payload = {
        score: g.score,
        highScore: Math.max(best, g.score),
        combo: g.combo,
        hearts: g.hearts,
        maxHearts: MAX_HEARTS,
        speedTier: TIERS[g.tier].n,
        speedTierName: TIERS[g.tier].name,
        bahtDelta: g.pendingBaht,
        bahtEarned: g.baht,
        gatesCleared: g.gatesCleared,
        phase: g.phase,
        activeCallout: calloutPayload()
      };
      g.pendingBaht = 0;
      if (typeof cb.onHudUpdate === 'function') { try { cb.onHudUpdate(payload); } catch (e) { /* ignore shell errors */ } }
    }

    function replayCallout() {
      if (!g || !g.callout) return;
      const now = g.t;
      if (g.callout.lastReplay && now - g.callout.lastReplay < 0.6) return;
      g.callout.lastReplay = now;
      g.callout.pulse = 1;
      playThai(g.callout.entry.audio);
    }

    // ------------------------------------------------ deck logic
    function pushRecent(id) { g.recent.push(id); if (g.recent.length > 14) g.recent.shift(); }
    function pickTarget() {
      const due = g.missed.find((m) => m.due <= g.gatesSeen);
      if (due && Math.random() < 0.65) {
        g.missed.splice(g.missed.indexOf(due), 1);
        const e = DECK.find((d) => d.id === due.id);
        if (e) { pushRecent(e.id); return e; }
      }
      let pool = DECK.filter((e) => g.recent.indexOf(e.id) === -1);
      if (!pool.length) pool = DECK;
      const e = pick(pool);
      pushRecent(e.id);
      return e;
    }
    function pickDistractors(target, tierIdx) {
      const nSame = tierIdx >= 2 ? 2 : tierIdx >= 1 ? 1 : 0;
      const used = new Set([target.id]);
      const labels = new Set([target.label]);
      const out = [];
      const add = (e) => {
        if (!e || used.has(e.id) || labels.has(e.label)) return;
        used.add(e.id); labels.add(e.label); out.push(e);
      };
      const same = shuffle(DECK.filter((e) => e.group === target.group));
      for (let i = 0; i < same.length && out.length < nSame; i++) add(same[i]);
      const rest = shuffle(DECK.filter((e) => e.group !== target.group));
      for (let i = 0; i < rest.length && out.length < 2; i++) add(rest[i]);
      const all = shuffle(DECK);
      for (let i = 0; i < all.length && out.length < 2; i++) add(all[i]);
      return out;
    }

    // ------------------------------------------------ spawning
    function queue(t, fn) { g.queue.push({ t, fn }); }

    function spawnGateSet() {
      const tierIdx = g.tier;
      const target = pickTarget();
      const options = shuffle([target].concat(pickDistractors(target, tierIdx)));
      let mysteryChance = 0;
      if (g.gatesSeen >= 3) {
        if (tierIdx >= 1) mysteryChance = 0.16 + 0.07 * (tierIdx - 1);
        if (g.combo >= 6) mysteryChance += 0.12;
      }
      const mystery = Math.random() < mysteryChance;
      const cols = shuffle(GATE_COLORS).slice(0, 3);
      const set = { target, options, mystery, resolved: false, gates: [] };
      for (let i = 0; i < 3; i++) {
        const o = {
          type: 'gate', lane: i, d: D_SPAWN, prevD: D_SPAWN, set, entry: options[i], color: cols[i],
          correct: options[i] === target, sprite: gateSprite(options[i], cols[i]), fade: 1, fading: false
        };
        set.gates.push(o);
        g.objects.push(o);
      }
      g.activeSet = set;
      g.gatesSeen++;
      g.callout = { entry: target, mystery, t: 0, pulse: 1, result: null, set, lastReplay: 0 };
      playThai(target.audio);
      planBetween();
      markDirty();
    }

    function planBetween() {
      const tier = TIERS[g.tier];
      const sp = tier.speed;
      const cycle = D_SPAWN / sp + tier.gap;
      const margin = 13 / sp;
      const a = margin, b = cycle - margin;
      if (b - a < 0.4) return;
      // coin trail (sometimes snaking across two lanes)
      const n = randi(4, 6);
      const lane = randi(0, 2);
      const lane2 = lane === 1 ? pick([0, 2]) : 1;
      const snake = Math.random() < 0.4;
      const t0 = rand(a, Math.max(a, b - n * 0.12));
      for (let i = 0; i < n; i++) {
        const li = snake && i >= n / 2 ? lane2 : lane;
        queue(t0 + i * 0.12, () => spawnCoin(li));
      }
      const pObs = [0.55, 0.75, 0.9, 1][g.tier];
      if (Math.random() < pObs) queue(rand(a, b), spawnObstacle);
      if (g.tier >= 2 && Math.random() < 0.45 + 0.2 * (g.tier - 2)) queue(rand(a, b), spawnObstacle);
    }

    function gateTooClose(minGap) {
      for (const o of g.objects) if (o.type === 'gate' && !o.fading && D_SPAWN - o.d < minGap) return true;
      if (!g.activeSet && g.gateTimer * g.speed < minGap) return true;
      return false;
    }

    function spawnCoin(lane) {
      if (g.phase !== 'run' || gateTooClose(5)) return;
      for (const o of g.objects) if ((o.type === 'cone' || o.type === 'taxi') && o.lane === lane && Math.abs(o.d - D_SPAWN) < 4) return;
      g.objects.push({ type: 'coin', lane, d: D_SPAWN, prevD: D_SPAWN, phase: rand(0, 6) });
    }

    function spawnObstacle() {
      if (g.phase !== 'run' || gateTooClose(12)) return;
      for (const o of g.objects) if ((o.type === 'cone' || o.type === 'taxi') && Math.abs(o.d - D_SPAWN) < 6) return;
      let lane = Math.random() < 0.5 ? g.laneTarget : randi(0, 2);
      let tries = 0;
      const blocked = (l) => g.objects.some((o) => o.type === 'coin' && o.lane === l && Math.abs(o.d - D_SPAWN) < 3.5);
      while (blocked(lane) && tries++ < 3) lane = (lane + 1) % 3;
      const taxi = Math.random() < 0.25 + 0.12 * g.tier;
      g.objects.push({ type: taxi ? 'taxi' : 'cone', lane, d: D_SPAWN, prevD: D_SPAWN, variant: Math.random() < 0.5 ? 1 : 0 });
    }

    // ------------------------------------------------ effects
    function addParticle(p) { if (g.particles.length < 450) g.particles.push(p); }
    function addFloater(text, x, y, color, size, life, glow) {
      g.floaters.push({ text, x: clamp(x, 70, W - 70), y, color, size, life, max: life, glow: glow || null, vy: -62 });
    }
    function shatter(x, y, color) {
      const u = L.laneW;
      for (let i = 0; i < 48; i++) {
        const a = rand(0, Math.PI * 2), v = rand(180, 640);
        addParticle({
          kind: 'shard', x: x + rand(-u * 0.42, u * 0.42), y: y + rand(-u * 0.55, u * 0.45),
          vx: Math.cos(a) * v, vy: Math.sin(a) * v - 170, g: 950, life: rand(0.5, 1.05), max: 1.05,
          size: rand(4, 11) * (u / 110), color: Math.random() < 0.3 ? '#ffffff' : color, rot: rand(0, 6), vr: rand(-12, 12)
        });
      }
      addParticle({ kind: 'ring', x, y: y + u * 0.3, r0: u * 0.3, r1: u * 1.6, life: 0.45, max: 0.45, color });
      addParticle({ kind: 'ring', x, y: y + u * 0.3, r0: u * 0.1, r1: u * 1.1, life: 0.35, max: 0.35, color: '#ffffff' });
    }
    function sparks(x, y, color, n) {
      for (let i = 0; i < (n || 26); i++) {
        const a = rand(0, Math.PI * 2), v = rand(200, 700);
        addParticle({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: 800, life: rand(0.25, 0.6), max: 0.6, size: rand(1.5, 3), color });
      }
    }

    // ------------------------------------------------ resolution
    function resolve(o) {
      o.done = true;
      if (o.type === 'coin') {
        const tol = g.nitro > 0 ? 1.6 : 0.5;
        if (Math.abs(g.laneF - o.lane) < tol) collectCoin(o);
        return;
      }
      if (o.type === 'cone' || o.type === 'taxi') {
        if (Math.abs(g.laneF - o.lane) < 0.52) hitObstacle(o);
        return;
      }
      if (o.type === 'gate') {
        const set = o.set;
        if (set.resolved) return;
        set.resolved = true;
        set.gates.forEach((gg) => { gg.done = true; });
        resolveGate(set);
      }
    }

    function collectCoin(o) {
      o.dead = true;
      g.score += 10;
      addBaht(5);
      fx('coin');
      const x = L.cx + ((o.lane - 1) * L.laneW - g.camX), y = L.by - L.laneW * 0.4;
      for (let i = 0; i < 10; i++) {
        const a = rand(0, Math.PI * 2), v = rand(60, 220);
        addParticle({ kind: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, g: 300, life: rand(0.25, 0.5), max: 0.5, size: rand(1.5, 3), color: '#fde68a' });
      }
      addFloater('+฿5', x, y - 24, '#facc15', 18, 0.7);
      markDirty();
    }

    function hitObstacle(o) {
      const x = L.cx + ((o.lane - 1) * L.laneW - g.camX), y = L.by - L.laneW * 0.35;
      if (g.invuln > 0) {
        if (g.nitro > 0) {
          o.dead = true;
          sparks(x, y, '#facc15', 30);
          sparks(x, y, '#22d3ee', 16);
          g.score += 25;
          g.shake = Math.max(g.shake, 6);
          addFloater('💥 SMASH +25', x, y - 40, '#fde68a', 20, 0.8);
          fx('smash');
          markDirty();
        }
        return;
      }
      o.dead = true;
      sparks(x, y, '#ffb020', 30);
      hurt('bonk');
    }

    function hurt(kind) {
      g.hearts = Math.max(0, g.hearts - 1);
      g.combo = 0;
      g.flash = 1;
      g.shake = 15;
      g.invuln = 1.3;
      g.hurtT = 1.3;
      g.nitro = 0;
      fx('honk'); fx('thud');
      sfx('miss');
      vibrate(45);
      addFloater(kind === 'gate' ? '💥 WRONG GATE!' : '💥 BONK!', tukX(), L.by - L.laneW * 1.45, '#ff4d6d', 26, 1.0);
      if (g.hearts <= 0) crash();
      markDirty();
    }

    function resolveGate(set) {
      const lane = clamp(Math.round(g.laneF), 0, 2);
      const hit = set.gates[lane];
      g.activeSet = null;
      g.gateTimer = TIERS[g.tier].gap;
      const tx = tukX(), gy = L.by - L.laneW * 0.65;
      set.gates.forEach((gg) => { gg.fading = true; });
      hit.dead = true;
      if (hit.correct) {
        g.combo++;
        g.bestCombo = Math.max(g.bestCombo, g.combo);
        g.gatesCleared++;
        g.gatesInTier++;
        const mult = TIERS[g.tier].mult * (set.mystery ? 2 : 1);
        const pts = Math.round((100 + 10 * g.combo) * mult);
        const bahtGain = set.mystery ? 30 : 15;
        g.score += pts;
        addBaht(bahtGain);
        g.nitro = 1.5;
        g.invuln = Math.max(g.invuln, 1.7);
        g.hurtT = 0;
        g.shake = 11;
        g.goldFlash = 1;
        shatter(tx, gy, hit.color);
        addFloater('⚡ +' + pts + ' · 🔥 ' + g.combo + 'x!', tx, gy - L.laneW * 0.55, '#ffffff', 26, 1.25, hit.color);
        addFloater('+฿' + bahtGain, tx + (tx < W / 2 ? 1 : -1) * L.laneW * 0.75, gy - L.laneW * 0.15, '#facc15', 24, 1.1, '#facc15');
        if (set.mystery) addFloater('🎧 EAR BONUS 2×', W / 2, H * 0.47, '#c4b5fd', 24, 1.3, '#a78bfa');
        sfx('pass', g.combo);
        fx('whoosh');
        vibrate(12);
        g.callout.result = 'good';
        g.missed = g.missed.filter((m) => m.id !== set.target.id);
        if (g.combo % 10 === 0 && g.hearts < MAX_HEARTS) {
          g.hearts++;
          addFloater('❤️ +1 HEART!', W / 2, H * 0.52, '#fb7185', 26, 1.4, '#fb7185');
          sfx('milestone', 'heart');
        }
        const next = TIERS[g.tier + 1];
        if (next && g.gatesCleared >= next.at) {
          g.tier++;
          g.gatesInTier = 0;
          g.tierBanner = 2.2;
          sfx('milestone', 'tier');
        }
      } else {
        sparks(tx, gy, '#ff3b5c', 34);
        sparks(tx, gy, hit.color, 18);
        set.gates.forEach((gg) => { if (gg.correct) gg.reveal = true; });
        g.callout.result = 'bad';
        if (!g.missed.some((m) => m.id === set.target.id)) g.missed.push({ id: set.target.id, due: g.gatesSeen + 3 });
        hurt('gate');
      }
      markDirty();
    }

    function crash() {
      g.phase = 'crash';
      g.crashT = 0;
      g.activeSet = null;
      g.queue = [];
      sparks(tukX(), L.by - L.laneW * 0.5, '#ffb020', 50);
      sparks(tukX(), L.by - L.laneW * 0.5, '#ff2d55', 30);
      g.shake = 20;
    }

    function finishGame() {
      g.phase = 'over';
      g.overT = 0;
      const isNew = g.score > best;
      if (isNew) { best = g.score; saveBest(best); }
      g.newBest = isNew && g.score > 0;
      if (g.newBest) sfx('win');
      emitHud();
      if (typeof cb.onGameOver === 'function') {
        try {
          cb.onGameOver({
            score: g.score, highScore: best, bahtEarned: g.baht, gatesCleared: g.gatesCleared,
            bestCombo: g.bestCombo, isNewBest: g.newBest, speedTier: TIERS[g.tier].n
          });
        } catch (e) { /* ignore shell errors */ }
      }
    }

    // ------------------------------------------------ controls
    function setLane(l) {
      if (!g || g.phase === 'crash' || g.phase === 'over') return;
      l = clamp(l, 0, 2);
      if (l === g.laneTarget) return;
      g.laneTarget = l;
      if (typeof cb.playSfx === 'function') sfx('tap', 'lane'); else fx('tick');
    }
    function steer(dir) { if (g) setLane(g.laneTarget + dir); }

    function handleTap(x, y) {
      if (paused || !g) return;
      if (g.phase === 'over') { if (g.overT > 0.7) restart(); return; }
      if (g.phase === 'crash') return;
      if (g.callout && x >= pillRect.x && x <= pillRect.x + pillRect.w && y >= pillRect.y && y <= pillRect.y + pillRect.h) { replayCallout(); return; }
      setLane(Math.floor(x / (W / 3)));
    }

    function localPt(e) {
      const r = canvas.getBoundingClientRect();
      const sx = r.width ? W / r.width : 1, sy = r.height ? H / r.height : 1;
      return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
    }
    function onDown(e) {
      if (destroyed) return;
      synth.unlock();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const p = localPt(e);
      pointer.id = e.pointerId;
      pointer.x0 = pointer.tapX = p.x;
      pointer.y0 = pointer.tapY = p.y;
      pointer.swiped = false;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (e.cancelable) e.preventDefault();
    }
    function onMove(e) {
      if (pointer.id !== e.pointerId || !g) return;
      const p = localPt(e);
      const dx = p.x - pointer.x0, dy = p.y - pointer.y0;
      // one lane per swipe; a long continued drag (2.5× threshold) may move one more lane
      const th = Math.max(24, Math.min(W, 520) * 0.075) * (pointer.swiped ? 2.5 : 1);
      if (Math.abs(dx) > th && Math.abs(dx) > Math.abs(dy) * 1.1) {
        if (g.phase !== 'over' && g.phase !== 'crash' && !paused) steer(dx > 0 ? 1 : -1);
        pointer.x0 = p.x; pointer.y0 = p.y; pointer.swiped = true;
      }
      if (e.cancelable) e.preventDefault();
    }
    function onUp(e) {
      if (pointer.id !== e.pointerId) return;
      pointer.id = null;
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (!pointer.swiped) handleTap(pointer.tapX, pointer.tapY);
    }
    function onCancel(e) { if (pointer.id === e.pointerId) pointer.id = null; }
    function canvasVisible() { return canvas.isConnected && canvas.getClientRects().length > 0; }
    function onKey(e) {
      if (destroyed || paused || !g || !canvasVisible()) return;
      const tg = e.target;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
      const k = e.key;
      let used = true;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') steer(-1);
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') steer(1);
      else if (k === '1' || k === '2' || k === '3') setLane(Number(k) - 1);
      else if (k === ' ' || k === 'Enter') {
        if (g.phase === 'over') { if (g.overT > 0.5) restart(); } else replayCallout();
      } else if (k === 'r' || k === 'R') replayCallout();
      else used = false;
      if (used) { synth.unlock(); if (e.cancelable) e.preventDefault(); }
    }
    function onVis() {
      hidden = !!document.hidden;
      if (hidden && raf) { cancelAnimationFrame(raf); raf = 0; }
      if (!hidden) kick();
    }
    function onContext(e) { e.preventDefault(); }

    // ------------------------------------------------ update
    function update(dt) {
      g.t += dt;
      const tier = TIERS[g.tier];
      g.shake = Math.max(0, g.shake - dt * 38);
      g.flash = Math.max(0, g.flash - dt * 2.2);
      g.goldFlash = Math.max(0, g.goldFlash - dt * 2);
      g.invuln = Math.max(0, g.invuln - dt);
      g.hurtT = Math.max(0, g.hurtT - dt);
      g.nitro = Math.max(0, g.nitro - dt);
      g.tierBanner = Math.max(0, g.tierBanner - dt);
      if (g.callout) { g.callout.t += dt; g.callout.pulse = Math.max(0, g.callout.pulse - dt * 1.5); }

      // spring-eased lane switching (sub-stepped for stability)
      if (g.phase === 'run' || g.phase === 'countdown') {
        let rem = dt;
        const kS = 340, cD = 2 * Math.sqrt(kS) * 0.9;
        while (rem > 1e-6) {
          const h = Math.min(rem, 1 / 120);
          g.laneV += ((g.laneTarget - g.laneF) * kS - g.laneV * cD) * h;
          g.laneF += g.laneV * h;
          rem -= h;
        }
      } else {
        g.laneV *= Math.max(0, 1 - dt * 6);
      }
      g.camX += ((g.laneF - 1) * L.laneW * 0.32 - g.camX) * Math.min(1, dt * 7);

      // speed
      let target = 0;
      if (g.phase === 'countdown') target = tier.speed * 0.55;
      else if (g.phase === 'run') {
        const nitroK = g.nitro > 0 ? 0.42 * Math.min(1, g.nitro / 0.4) : 0;
        target = tier.speed * (1 + 0.012 * Math.min(g.gatesInTier, 10)) * (1 + nitroK);
      }
      g.speed = lerp(g.speed, target, Math.min(1, dt * (g.phase === 'run' ? 3.2 : 1.8)));
      const mv = g.speed * dt;
      g.dist += mv;

      if (g.phase === 'countdown') {
        g.countdown -= dt;
        if (g.countdown <= 0) {
          g.phase = 'run';
          g.gateTimer = 0.45;
          addFloater('GO!', W / 2, H * 0.5, '#facc15', 64, 0.8, '#facc15');
          sfx('milestone', 'go');
          markDirty();
        }
      } else if (g.phase === 'run') {
        if (!g.activeSet) { g.gateTimer -= dt; if (g.gateTimer <= 0) spawnGateSet(); }
        for (let i = g.queue.length - 1; i >= 0; i--) {
          const q = g.queue[i];
          q.t -= dt;
          if (q.t <= 0) { g.queue.splice(i, 1); q.fn(); }
        }
      } else if (g.phase === 'crash') {
        g.crashT += dt;
        if (g.crashT > 1.15) finishGame();
      } else if (g.phase === 'over') {
        g.overT += dt;
      }

      for (const o of g.objects) {
        o.prevD = o.d;
        o.d -= mv;
        if (o.fading) o.fade = Math.max(0, o.fade - dt * (o.reveal ? 1.8 : 4.5));
      }
      if (g.phase === 'run') {
        for (const o of g.objects) if (!o.done && o.prevD > 0 && o.d <= 0) resolve(o);
      }
      g.objects = g.objects.filter((o) => !o.dead && o.d > L.dBottom - 1 && !(o.fading && o.fade <= 0));

      // nitro / combo flame trail from the exhaust
      if (g.phase === 'run' || g.phase === 'countdown') {
        const rate = g.nitro > 0 ? 120 : g.combo >= 3 ? 24 + Math.min(g.combo, 15) * 2 : 0;
        if (rate > 0) {
          let n = Math.floor(rate * dt + Math.random());
          const u = SP.tuk.u, k = L.laneW / 110;
          const ex = tukX() + u * 0.29, ey = L.by - u * 0.14;
          while (n-- > 0) {
            addParticle({
              kind: 'flame', x: ex + rand(-2, 2), y: ey, vx: rand(-40, 40) - g.laneV * 40, vy: rand(160, 320) * (g.nitro > 0 ? 1.4 : 1),
              g: 0, life: rand(0.16, 0.36), max: 0.36, size: rand(4, 9) * (g.nitro > 0 ? 1.5 : 1) * k,
              color: Math.random() < 0.5 ? '#60a5fa' : '#facc15'
            });
          }
        }
      }
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        p.life -= dt;
        if (p.life <= 0) { g.particles.splice(i, 1); continue; }
        p.vy += (p.g || 0) * dt;
        if (p.kind === 'shard') { p.vx *= 0.985; p.rot += p.vr * dt; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (let i = g.floaters.length - 1; i >= 0; i--) {
        const f = g.floaters[i];
        f.life -= dt;
        f.y += f.vy * dt;
        f.vy *= 0.97;
        if (f.life <= 0) g.floaters.splice(i, 1);
      }

      // speed streaks (nitro turbo + late tiers)
      const wantStreaks = g.phase === 'run' && (g.nitro > 0 || g.tier >= 3);
      if (wantStreaks) {
        let n = Math.floor((g.nitro > 0 ? 70 : 12) * dt + Math.random());
        while (n-- > 0) streaks.push({ a: rand(Math.PI * 0.06, Math.PI * 0.94), r: rand(30, 120), len: rand(30, 110), v: rand(700, 1400), life: 0.7 });
      }
      for (let i = streaks.length - 1; i >= 0; i--) {
        const s = streaks[i];
        s.r += s.v * dt;
        s.life -= dt;
        if (s.life <= 0 || s.r > Math.max(W, H) * 1.2) streaks.splice(i, 1);
      }

      // BTS skytrain cruising past the skyline
      const b = g.bts;
      if (b.wait > 0) b.wait -= dt;
      else {
        b.x += 120 * dt * b.dir;
        if ((b.dir > 0 && b.x > W + 260) || (b.dir < 0 && b.x < -260)) {
          b.wait = rand(5, 10);
          b.dir = Math.random() < 0.5 ? 1 : -1;
          b.x = b.dir > 0 ? -260 : W + 260;
        }
      }

      if (g.dirty) emitHud();
    }

    // ------------------------------------------------ render
    function drawSky(c) {
      c.drawImage(SP.sky.c, 0, 0, SP.sky.w, SP.sky.h);
    }

    function drawLayer(c, lay, offset) {
      const y = L.hy - lay.h + 2;
      let x0 = W / 2 - lay.w / 2 - offset;
      x0 = ((x0 % lay.w) + lay.w) % lay.w - lay.w;
      for (let x = x0; x < W; x += lay.w) c.drawImage(lay.c, x, y, lay.w, lay.h);
    }

    function drawSkyline(c) {
      drawLayer(c, SP.far, g.camX * 0.05);
      c.fillStyle = 'rgba(120,40,160,0.18)';
      c.fillRect(0, L.hy - SP.far.h, W, SP.far.h);
      drawLayer(c, SP.near, g.camX * 0.12);
      // BTS elevated track + train
      const ty = L.hy - Math.max(10, L.hy * 0.07);
      c.fillStyle = '#0c0618';
      c.fillRect(0, ty, W, 4);
      c.fillStyle = 'rgba(34,211,238,0.4)';
      c.fillRect(0, ty, W, 1);
      c.fillStyle = '#0c0618';
      const off = (g.camX * 0.12) % 70;
      for (let px = -off; px < W + 70; px += 70) c.fillRect(px, ty + 4, 4, L.hy - ty - 4);
      const b = g.bts;
      if (b.wait <= 0) {
        const tl = 190, th = 11;
        c.fillStyle = '#1e293b';
        rr(c, b.x - tl / 2, ty - th - 1, tl, th, 3); c.fill();
        c.fillStyle = '#22c55e';
        c.fillRect(b.x - tl / 2 + 2, ty - 4, tl - 4, 2);
        c.fillStyle = 'rgba(165,243,252,0.9)';
        for (let i = 0; i < 16; i++) c.fillRect(b.x - tl / 2 + 6 + i * 11.5, ty - th + 2, 7, 4);
        c.fillStyle = b.dir > 0 ? '#fff7c2' : '#ff2d55';
        c.fillRect(b.dir > 0 ? b.x + tl / 2 - 3 : b.x - tl / 2, ty - th + 3, 3, 4);
      }
      c.fillStyle = L.hazeGrad;
      c.fillRect(0, L.hy - 70, W, 84);
    }

    function quad(c, wx0, wx1, d0, d1) {
      const s0 = sOf(d0), s1 = sOf(d1);
      const y0 = yOf(s0), y1 = yOf(s1);
      c.moveTo(xOf(wx0, s0), y0);
      c.lineTo(xOf(wx1, s0), y0);
      c.lineTo(xOf(wx1, s1), y1);
      c.lineTo(xOf(wx0, s1), y1);
      c.closePath();
    }

    function drawGround(c) {
      c.fillStyle = L.groundGrad;
      c.fillRect(0, L.hy, W, H - L.hy);
      c.strokeStyle = 'rgba(244,114,182,0.22)';
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        const wx = L.roadHalf + L.laneW * (0.9 + i * 0.95);
        [-wx, wx].forEach((x) => { c.moveTo(xOf(x, 0), L.hy); c.lineTo(xOf(x, L.sB), H); });
      }
      const off = g.dist % 8;
      for (let d = -off; d < D_FAR; d += 8) {
        if (d < L.dBottom) continue;
        const y = yOf(sOf(d));
        c.moveTo(0, y); c.lineTo(W, y);
      }
      c.stroke();
    }

    function drawRoad(c) {
      const rh = L.roadHalf, dB = L.dBottom - 0.2;
      // curbs (Bangkok red/white)
      const cw = L.laneW * 0.16;
      c.fillStyle = '#231c33';
      c.beginPath(); quad(c, -rh - cw, -rh, dB, 400); quad(c, rh, rh + cw, dB, 400); c.fill();
      const off = g.dist % 5;
      c.fillStyle = '#e11d48';
      c.beginPath();
      for (let d = -off - 5; d < 70; d += 5) { if (d + 2.5 < dB) continue; quad(c, -rh - cw, -rh, Math.max(d, dB), d + 2.5); quad(c, rh, rh + cw, Math.max(d, dB), d + 2.5); }
      c.fill();
      c.fillStyle = '#e2e8f0';
      c.beginPath();
      for (let d = -off - 2.5; d < 70; d += 5) { if (d + 2.5 < dB) continue; quad(c, -rh - cw, -rh, Math.max(d, dB), d + 2.5); quad(c, rh, rh + cw, Math.max(d, dB), d + 2.5); }
      c.fill();
      // asphalt
      c.fillStyle = L.roadGrad;
      c.beginPath(); quad(c, -rh, rh, dB, 400); c.fill();
      // speed bands
      c.fillStyle = 'rgba(255,255,255,0.045)';
      c.beginPath();
      const offB = g.dist % 4;
      for (let d = -offB; d < 60; d += 4) { if (d + 1 < dB) continue; quad(c, -rh, rh, Math.max(d, dB), d + 1); }
      c.fill();
      // glowing lane dividers (cyan | magenta)
      const offD = g.dist % 7;
      [[-L.laneW / 2, '#22d3ee'], [L.laneW / 2, '#f472b6']].forEach((pair) => {
        const wx = pair[0], col = pair[1];
        c.fillStyle = hexA(col, 0.22);
        c.beginPath();
        for (let d = -offD - 7; d < 84; d += 7) { if (d + 3 < dB) continue; quad(c, wx - 7, wx + 7, Math.max(d, dB), d + 3); }
        c.fill();
        c.fillStyle = col;
        c.beginPath();
        for (let d = -offD - 7; d < 84; d += 7) { if (d + 3 < dB) continue; quad(c, wx - 2.4, wx + 2.4, Math.max(d, dB), d + 3); }
        c.fill();
      });
      // road edge neon
      const xl0 = xOf(-rh, 0), xr0 = xOf(rh, 0), xl1 = xOf(-rh, L.sB), xr1 = xOf(rh, L.sB);
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(244,114,182,0.28)'; c.lineWidth = 8;
      c.beginPath(); c.moveTo(xl0, L.hy); c.lineTo(xl1, H); c.moveTo(xr0, L.hy); c.lineTo(xr1, H); c.stroke();
      c.strokeStyle = '#f9a8d4'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(xl0, L.hy); c.lineTo(xl1, H); c.moveTo(xr0, L.hy); c.lineTo(xr1, H); c.stroke();
    }

    function drawScenery(c) {
      const k0 = Math.ceil((g.dist + L.dBottom + 1) / 10), k1 = Math.floor((g.dist + D_FAR) / 10);
      for (let k = k1; k >= k0; k--) {
        const d = k * 10 - g.dist;
        const s = sOf(d), xs = xsOf(s), y = yOf(s);
        for (let side = -1; side <= 1; side += 2) {
          const isLamp = ((k + (side > 0 ? 1 : 0)) % 2 + 2) % 2 === 0;
          if (isLamp) {
            const col = LAMP_COLORS[((k % 3) + 3) % 3];
            const sp = SP.lamps[((k % 3) + 3) % 3];
            const bx = xOf(side * (L.roadHalf + L.laneW * 0.3), s);
            // light pool on the asphalt
            const poolX = xOf(side * (L.roadHalf - L.laneW * 0.35), s);
            const pw = L.laneW * 1.7 * xs, ph = L.laneW * 0.5 * xs;
            c.save();
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = 0.28 * clamp(s * 2.2, 0, 1);
            c.drawImage(GL.byColor[col], poolX - pw / 2, y - ph / 2, pw, ph);
            c.restore();
            c.save();
            c.translate(bx, y);
            c.scale(side < 0 ? xs : -xs, xs);
            c.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
            c.globalCompositeOperation = 'lighter';
            c.globalAlpha = 0.7;
            const gs = L.laneW * 0.9;
            c.drawImage(GL.byColor[col], sp.headX - sp.ox - gs / 2, sp.headY - sp.oy - gs / 2, gs, gs);
            c.restore();
          } else {
            const sp = SP.palm;
            const bx = xOf(side * (L.roadHalf + L.laneW * 0.6), s);
            c.save();
            c.translate(bx, y);
            c.scale(side < 0 ? xs : -xs, xs);
            c.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
            c.restore();
          }
        }
      }
    }

    function drawBeams(c) {
      if (g.phase === 'over') return;
      const pwx = (g.laneF - 1) * L.laneW;
      const x0 = tukX(), y0 = L.by - L.laneW * 0.08;
      const dF = 12, sF = sOf(dF), yF = yOf(sF);
      const gr = c.createLinearGradient(0, y0, 0, yF);
      gr.addColorStop(0, 'rgba(255,243,196,0.3)');
      gr.addColorStop(1, 'rgba(255,243,196,0)');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = gr;
      c.beginPath();
      [-1, 1].forEach((sd) => {
        const bx = x0 + sd * L.laneW * 0.18;
        c.moveTo(bx - L.laneW * 0.05, y0);
        c.lineTo(bx + L.laneW * 0.05, y0);
        c.lineTo(xOf(pwx + sd * L.laneW * 0.2 + L.laneW * 0.32, sF), yF);
        c.lineTo(xOf(pwx + sd * L.laneW * 0.2 - L.laneW * 0.32, sF), yF);
        c.closePath();
      });
      c.fill();
      c.restore();
    }

    function drawSpr(c, sp, x, y, sc) {
      c.drawImage(sp.c, x - sp.ox * sc, y - sp.oy * sc, sp.w * sc, sp.h * sc);
    }

    function drawGate(c, o, x, y, xs) {
      let a = clamp((D_SPAWN - o.d) / 7, 0, 1);
      if (o.fading) a *= o.fade;
      if (a <= 0.01) return;
      const sp = o.sprite;
      c.save();
      c.globalAlpha = a;
      if (!o.set.resolved && o.d < 28) {
        const k = 1 - o.d / 28;
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = a * 0.35 * k * (0.8 + 0.2 * Math.sin(g.t * 14));
        const gw = sp.gw * 1.5 * xs, gh = sp.gh * 1.25 * xs;
        c.drawImage(GL.byColor[o.color], x - gw / 2, y - sp.gh * xs * 0.55 - gh / 2, gw, gh);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = a;
      }
      drawSpr(c, sp, x, y, xs);
      if (o.reveal) {
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = a * (0.6 + 0.4 * Math.sin(g.t * 20));
        const gw = sp.gw * 1.4 * xs, gh = sp.gh * 1.3 * xs;
        c.drawImage(GL.green, x - gw / 2, y - sp.gh * xs * 0.55 - gh / 2, gw, gh);
      }
      c.restore();
    }

    function drawCoin(c, o, x, y, xs) {
      const bob = Math.sin(g.t * 6 + o.phase) * 3 * xs;
      const lift = L.laneW * 0.24 * xs;
      const sz = SP.coin.w * xs;
      const spin = Math.abs(Math.cos(g.t * 5 + o.phase));
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath(); c.ellipse(x, y, sz * 0.35, sz * 0.09, 0, 0, Math.PI * 2); c.fill();
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.5;
      c.drawImage(GL.gold, x - sz, y - lift + bob - sz, sz * 2, sz * 2);
      c.restore();
      c.save();
      c.translate(x, y - lift + bob);
      c.scale(Math.max(0.16, spin), 1);
      c.drawImage(SP.coin.c, -sz / 2, -sz / 2, sz, sz);
      c.restore();
    }

    function drawObjects(c) {
      const objs = g.objects.slice().sort((a, b) => b.d - a.d);
      for (const o of objs) {
        if (o.d > D_SPAWN + 1 || o.d < L.dBottom) continue;
        const s = sOf(o.d), xs = xsOf(s), y = yOf(s);
        const x = xOf((o.lane - 1) * L.laneW, s);
        if (o.type === 'gate') drawGate(c, o, x, y, xs);
        else if (o.type === 'coin') drawCoin(c, o, x, y, xs);
        else if (o.type === 'cone') {
          const a = clamp((D_SPAWN - o.d) / 5, 0, 1);
          c.globalAlpha = a;
          drawSpr(c, SP.cone, x - L.laneW * 0.2 * xs, y, xs);
          drawSpr(c, SP.cone, x + L.laneW * 0.2 * xs, y, xs);
          c.globalAlpha = 1;
        } else if (o.type === 'taxi') {
          const a = clamp((D_SPAWN - o.d) / 5, 0, 1);
          c.fillStyle = 'rgba(0,0,0,' + (0.4 * a) + ')';
          c.beginPath(); c.ellipse(x, y, L.laneW * 0.42 * xs, L.laneW * 0.07 * xs, 0, 0, Math.PI * 2); c.fill();
          c.globalAlpha = a;
          drawSpr(c, o.variant ? SP.taxi2 : SP.taxi, x, y, xs);
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = a * (0.55 + 0.25 * Math.sin(g.t * 9 + o.d));
          const gs = L.laneW * 0.35 * xs, u = L.laneW * 0.78 * xs;
          c.drawImage(GL.red, x - u * 0.4 - gs / 2, y - u * 0.41 - gs / 2, gs, gs);
          c.drawImage(GL.red, x + u * 0.4 - gs / 2, y - u * 0.41 - gs / 2, gs, gs);
          c.restore();
          c.globalAlpha = 1;
        }
      }
    }

    function drawTuk(c) {
      const sp = SP.tuk, u = sp.u;
      const x = tukX(), y = L.by;
      const driving = g.phase === 'run' || g.phase === 'countdown';
      const bounce = driving ? Math.sin(g.t * 24) * 1.2 + Math.sin(g.t * 7.3) * 0.8 : 0;
      let rot = clamp(g.laneV * 0.075, -0.17, 0.17);
      let hop = 0;
      if (g.phase === 'crash' || g.phase === 'over') {
        const ct = g.phase === 'crash' ? g.crashT : 1.15;
        rot = easeOutCubic(Math.min(1, ct / 1.0)) * (Math.PI * 2 + 0.35);
        hop = Math.sin(Math.min(1, ct / 0.7) * Math.PI) * u * 0.45;
      }
      // underglow + shadow
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.55 + (g.nitro > 0 ? 0.4 : 0);
      c.drawImage(g.nitro > 0 ? GL.gold : GL.cyan, x - u * 0.8, y - u * 0.13, u * 1.6, u * 0.3);
      c.restore();
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.beginPath(); c.ellipse(x, y + 2, u * 0.56, u * 0.08, 0, 0, Math.PI * 2); c.fill();
      c.save();
      c.translate(x, y + bounce - hop - u * 0.55);
      c.rotate(rot);
      if (g.hurtT > 0 && Math.floor(g.t * 14) % 2 === 0) c.globalAlpha = 0.35;
      const stretch = g.nitro > 0 ? 1 + 0.03 * Math.sin(g.t * 40) : 1;
      c.scale(1, stretch);
      c.drawImage(sp.c, -sp.ox, -sp.oy + u * 0.55, sp.w, sp.h);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.45 + 0.25 * Math.sin(g.t * 6);
      const gs = u * 0.4;
      c.drawImage(GL.red, -u * 0.355 - gs / 2, u * 0.55 - u * 0.33 - gs / 2, gs, gs);
      c.drawImage(GL.red, u * 0.355 - gs / 2, u * 0.55 - u * 0.33 - gs / 2, gs, gs);
      c.restore();
    }

    function drawParticles(c) {
      if (!g.particles.length) return;
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (const p of g.particles) {
        const k = clamp(p.life / p.max, 0, 1);
        c.globalAlpha = k;
        if (p.kind === 'shard') {
          c.save();
          c.translate(p.x, p.y); c.rotate(p.rot);
          c.fillStyle = p.color;
          c.beginPath(); c.moveTo(0, -p.size); c.lineTo(p.size * 0.6, p.size * 0.5); c.lineTo(-p.size * 0.5, p.size * 0.4); c.closePath(); c.fill();
          c.restore();
        } else if (p.kind === 'spark') {
          c.strokeStyle = p.color; c.lineWidth = p.size;
          c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke();
        } else if (p.kind === 'ring') {
          const r = p.r0 + (1 - k) * p.r1;
          c.strokeStyle = p.color; c.lineWidth = 5 * k + 1;
          c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.5, 0, 0, Math.PI * 2); c.stroke();
        } else {
          const r = p.size * (p.kind === 'flame' ? 0.35 + 0.65 * k : 1);
          c.fillStyle = p.color;
          c.beginPath(); c.arc(p.x, p.y, r, 0, Math.PI * 2); c.fill();
        }
      }
      c.restore();
    }

    function drawStreaks(c) {
      if (!streaks.length) return;
      const vx = xOf(0, 0), vy = L.hy;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round';
      for (const s of streaks) {
        const cs = Math.cos(s.a), sn = Math.sin(s.a);
        c.globalAlpha = clamp(s.life / 0.7, 0, 1) * 0.55;
        c.strokeStyle = g.nitro > 0 ? '#a5f3fc' : '#fbcfe8';
        c.lineWidth = 1 + s.r / 400;
        c.beginPath();
        c.moveTo(vx + cs * s.r, vy + sn * s.r);
        c.lineTo(vx + cs * (s.r + s.len), vy + sn * (s.r + s.len));
        c.stroke();
      }
      c.restore();
    }

    function drawFloaters(c) {
      for (const f of g.floaters) {
        const age = f.max - f.life;
        const a = clamp(f.life / (f.max * 0.4), 0, 1);
        const sc = age < 0.18 ? Math.max(0.01, easeOutBack(age / 0.18)) : 1;
        c.save();
        c.globalAlpha = a;
        c.translate(f.x, f.y);
        c.scale(sc, sc);
        if (f.glow) txt(c, f.text, 0, 0, f.size, f.color, { w: 900, stroke: hexA(f.glow, 0.35), sw: f.size * 0.5, mw: W - 24 });
        txt(c, f.text, 0, 0, f.size, f.color, { w: 900, stroke: 'rgba(8,3,20,0.85)', sw: f.size * 0.2, mw: W - 24 });
        c.restore();
      }
    }

    function drawPill(c) {
      const pw = Math.min(W - 20, 460);
      const ph = clamp(H * 0.078, 54, 70);
      const px = (W - pw) / 2, py = 10;
      pillRect = { x: px, y: py, w: pw, h: ph };
      const co = g.callout;
      let cols = ['#22d3ee', '#f472b6'];
      if (co && co.result === 'good') cols = ['#34d399', '#a7f3d0'];
      else if (co && co.result === 'bad') cols = ['#fb7185', '#f43f5e'];
      else if (co && co.mystery) cols = ['#a78bfa', '#facc15'];
      const pulse = co ? co.pulse : 0;
      c.save();
      rr(c, px, py, pw, ph, ph / 2);
      c.strokeStyle = hexA(cols[0], 0.16 + pulse * 0.3);
      c.lineWidth = 9 + pulse * 8;
      c.stroke();
      c.fillStyle = 'rgba(10,5,28,0.86)';
      c.fill();
      const gr = c.createLinearGradient(px, 0, px + pw, 0);
      gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[1]);
      c.strokeStyle = gr; c.lineWidth = 2.5 + pulse * 1.5;
      c.stroke();
      const iy = py + ph / 2, ix = px + ph * 0.52;
      let icon = '🔊';
      if (co && co.result === 'good') icon = '✅';
      else if (co && co.result === 'bad') icon = '❌';
      else if (co && co.mystery) icon = '🎧';
      else if (!co) icon = '🛺';
      c.font = (ph * 0.42) + 'px ' + EMOJI_FONT;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#fff';
      c.fillText(icon, ix, iy);
      if (pulse > 0 && co && !co.result) {
        c.strokeStyle = hexA(cols[0], pulse);
        c.lineWidth = 2;
        for (let i = 1; i <= 2; i++) {
          c.beginPath();
          c.arc(ix + ph * 0.08, iy, ph * (0.3 + i * 0.1 + (1 - pulse) * 0.08), -0.7, 0.7);
          c.stroke();
        }
      }
      // replay glyph
      if (co) txt(c, '↻', px + pw - ph * 0.42, iy, ph * 0.34, hexA(cols[1], 0.85), { w: 900 });
      const tx0 = px + ph * 0.98, tx1 = px + pw - ph * (co ? 0.78 : 0.4);
      const tcx = (tx0 + tx1) / 2, tw = tx1 - tx0;
      if (!co) {
        txt(c, 'Tap a lane · or swipe ⟷', tcx, iy - ph * 0.12, ph * 0.27, '#ffffff', { w: 900, mw: tw });
        txt(c, 'Match the Thai you HEAR!', tcx, iy + ph * 0.22, ph * 0.19, '#a5f3fc', { w: 700, mw: tw });
      } else if (co.mystery && !co.result) {
        txt(c, 'LISTEN!  2×', tcx, iy - ph * 0.12, ph * 0.34, '#facc15', { w: 900, mw: tw });
        txt(c, 'Ear-only gate · tap to replay', tcx, iy + ph * 0.24, ph * 0.18, '#c4b5fd', { w: 700, mw: tw });
      } else {
        const e = co.entry;
        txt(c, e.thai, tcx, iy - ph * 0.13, ph * 0.34, co.result === 'bad' ? '#fecdd3' : '#ffffff', { w: 800, f: THAI_FONT, mw: tw });
        const sub = co.result ? e.rom + '  =  ' + e.emoji + ' ' + e.label : e.rom;
        txt(c, sub, tcx, iy + ph * 0.25, ph * 0.19, co.result === 'good' ? '#a7f3d0' : co.result === 'bad' ? '#fda4af' : '#a5f3fc', { w: 700, mw: tw });
      }
      if (co && co.set && !co.set.resolved) {
        const f = clamp(1 - co.set.gates[0].d / D_SPAWN, 0, 1);
        const bx = px + ph * 0.5, bw = pw - ph, by = py + ph - 6;
        c.fillStyle = 'rgba(255,255,255,0.12)'; rr(c, bx, by, bw, 3, 1.5); c.fill();
        c.fillStyle = cols[0]; rr(c, bx, by, Math.max(3, bw * f), 3, 1.5); c.fill();
      }
      c.restore();
    }

    function drawMiniHud(c) {
      const y = pillRect.y + pillRect.h + 18;
      const x0 = pillRect.x + 6, x1 = pillRect.x + pillRect.w - 6;
      c.save();
      c.font = '18px ' + EMOJI_FONT;
      c.textAlign = 'left'; c.textBaseline = 'middle';
      for (let i = 0; i < MAX_HEARTS; i++) {
        c.globalAlpha = i < g.hearts ? 1 : 0.3;
        c.fillText(i < g.hearts ? '❤️' : '🖤', x0 + i * 24, y);
      }
      c.globalAlpha = 1;
      txt(c, fmt(g.score), x1, y - 1, 20, '#ffffff', { w: 900, a: 'right', stroke: 'rgba(8,3,20,0.8)', sw: 4 });
      const tier = TIERS[g.tier];
      txt(c, 'T' + tier.n + ' · ' + tier.name, x1, y + 17, 11, tier.hue, { w: 800, a: 'right', stroke: 'rgba(8,3,20,0.8)', sw: 3 });
      if (g.combo >= 2) {
        const label = '🔥 ' + g.combo + 'x';
        c.font = '900 16px ' + UI_FONT;
        const w = c.measureText(label).width + 22;
        c.fillStyle = 'rgba(250,204,21,0.16)';
        rr(c, W / 2 - w / 2, y - 13, w, 26, 13); c.fill();
        c.strokeStyle = 'rgba(250,204,21,0.7)'; c.lineWidth = 1.5; c.stroke();
        txt(c, label, W / 2, y, 16, '#fde68a', { w: 900 });
      }
      c.restore();
    }

    function drawOverlays(c) {
      // hurt flash
      if (g.flash > 0) {
        const gr = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
        gr.addColorStop(0, 'rgba(255,30,70,0)');
        gr.addColorStop(1, 'rgba(255,30,70,' + (0.6 * g.flash) + ')');
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
      }
      if (g.nitro > 0 || g.goldFlash > 0) {
        const k = Math.max(g.goldFlash, Math.min(1, g.nitro) * 0.5);
        const gr = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.3, W / 2, H * 0.55, Math.max(W, H) * 0.8);
        gr.addColorStop(0, 'rgba(34,211,238,0)');
        gr.addColorStop(1, 'rgba(34,211,238,' + (0.35 * k) + ')');
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
      }
      drawPill(c);
      if (showCanvasHud) drawMiniHud(c);
      // tier banner
      if (g.tierBanner > 0) {
        const tier = TIERS[g.tier];
        const t = 2.2 - g.tierBanner;
        const a = Math.min(1, t * 5, g.tierBanner * 2.5);
        const sc = t < 0.3 ? Math.max(0.01, easeOutBack(t / 0.3)) : 1;
        c.save();
        c.globalAlpha = a;
        c.translate(W / 2, H * 0.42);
        c.scale(sc, sc);
        c.shadowColor = tier.hue; c.shadowBlur = 18;
        txt(c, '⚡ SPEED TIER ' + tier.n, 0, -18, Math.min(32, W * 0.08), tier.hue, { w: 900, stroke: 'rgba(8,3,20,0.9)', sw: 6, mw: W - 30 });
        txt(c, tier.name.toUpperCase(), 0, 18, Math.min(22, W * 0.055), '#ffffff', { w: 900, stroke: 'rgba(8,3,20,0.9)', sw: 5, mw: W - 30 });
        c.restore();
      }
      // countdown
      if (g.phase === 'countdown') {
        const n = clamp(Math.ceil(g.countdown / 0.5), 1, 3);
        const local = 1 - ((g.countdown % 0.5) + 0.5) % 0.5 / 0.5;
        const sc = 1.5 - 0.5 * easeOutCubic(clamp(local * 2, 0, 1));
        c.save();
        txt(c, '🛺 BANGKOK TUK-TUK RUSH', W / 2, H * 0.36, Math.min(24, W * 0.058), '#fde68a', { w: 900, stroke: 'rgba(8,3,20,0.9)', sw: 5, mw: W - 24 });
        c.translate(W / 2, H * 0.5);
        c.scale(sc, sc);
        c.shadowColor = '#f472b6'; c.shadowBlur = 24;
        txt(c, String(n), 0, 0, 86, '#ffffff', { w: 900, stroke: 'rgba(8,3,20,0.9)', sw: 8 });
        c.restore();
      }
      // first-run tap zone hints
      if ((g.phase === 'countdown' || (g.phase === 'run' && g.gatesSeen <= 1)) && !g.hurtT) {
        const a = g.phase === 'countdown' ? 0.9 : 0.55;
        const yy = H - Math.min(46, H * 0.06);
        c.save();
        c.globalAlpha = a;
        const labels = ['◀ TAP', 'TAP', 'TAP ▶'];
        for (let i = 0; i < 3; i++) {
          const cx = W / 6 + i * W / 3, w = Math.min(W / 3 - 16, 130);
          c.fillStyle = 'rgba(10,5,28,0.55)';
          rr(c, cx - w / 2, yy - 16, w, 32, 16); c.fill();
          c.strokeStyle = i === 0 ? 'rgba(34,211,238,0.6)' : i === 1 ? 'rgba(250,204,21,0.6)' : 'rgba(244,114,182,0.6)';
          c.lineWidth = 1.5; c.stroke();
          txt(c, labels[i], cx, yy, 13, '#ffffff', { w: 900 });
        }
        c.restore();
      }
      // game over card
      if (g.phase === 'over') {
        const a = Math.min(1, g.overT * 3);
        c.save();
        c.globalAlpha = a;
        c.fillStyle = 'rgba(5,2,15,0.62)';
        c.fillRect(0, 0, W, H);
        const cw = Math.min(W - 36, 360), ch = 270;
        const cx = W / 2 - cw / 2, cy = H * 0.5 - ch / 2;
        c.shadowColor = '#f472b6'; c.shadowBlur = 24;
        c.fillStyle = 'rgba(16,7,40,0.95)';
        rr(c, cx, cy, cw, ch, 22); c.fill();
        c.shadowBlur = 0;
        const gr = c.createLinearGradient(cx, 0, cx + cw, 0);
        gr.addColorStop(0, '#22d3ee'); gr.addColorStop(1, '#f472b6');
        c.strokeStyle = gr; c.lineWidth = 2.5; c.stroke();
        txt(c, '💥 Tuk-Tuk Down!', W / 2, cy + 38, 26, '#ffffff', { w: 900, mw: cw - 30 });
        txt(c, fmt(g.score), W / 2, cy + 96, 54, '#facc15', { w: 900, mw: cw - 30 });
        if (g.newBest) txt(c, '🏆 NEW BEST!', W / 2, cy + 142, 20, '#fde68a', { w: 900 });
        else txt(c, 'Best ' + fmt(best), W / 2, cy + 142, 17, '#c4b5fd', { w: 800 });
        txt(c, '฿' + g.baht + ' earned  ·  🚧 ' + g.gatesCleared + ' gates  ·  🔥 ' + g.bestCombo + ' best', W / 2, cy + 180, 14, '#e2e8f0', { w: 700, mw: cw - 24 });
        if (g.overT > 0.7) {
          const p = 0.75 + 0.25 * Math.sin(g.t * 6);
          c.globalAlpha = a * p;
          c.fillStyle = 'rgba(250,204,21,0.15)';
          rr(c, W / 2 - 118, cy + 208, 236, 42, 21); c.fill();
          c.strokeStyle = '#facc15'; c.lineWidth = 2; c.stroke();
          txt(c, '🛺 Tap to Drive Again', W / 2, cy + 229, 18, '#fde68a', { w: 900, mw: 226 });
        }
        c.restore();
      }
      if (paused && g.phase !== 'over') {
        c.save();
        c.fillStyle = 'rgba(5,2,15,0.55)';
        c.fillRect(0, 0, W, H);
        txt(c, '⏸ Paused', W / 2, H * 0.5, 34, '#ffffff', { w: 900, stroke: 'rgba(8,3,20,0.9)', sw: 6 });
        c.restore();
      }
    }

    function render() {
      if (!g || !SP.tuk) return;
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#05010d';
      c.fillRect(0, 0, W, H);
      let sx = 0, sy = 0;
      if (g.shake > 0.1) { sx = (Math.random() * 2 - 1) * g.shake; sy = (Math.random() * 2 - 1) * g.shake; }
      c.save();
      c.translate(sx, sy);
      drawSky(c);
      drawSkyline(c);
      drawGround(c);
      drawRoad(c);
      drawScenery(c);
      drawBeams(c);
      drawObjects(c);
      drawTuk(c);
      drawParticles(c);
      drawStreaks(c);
      drawFloaters(c);
      c.restore();
      drawOverlays(c);
    }

    // ------------------------------------------------ loop
    function frame(ts) {
      raf = 0;
      if (destroyed) return;
      const now = ts / 1000;
      const dt = lastT ? Math.min(0.05, Math.max(0, now - lastT)) : 0;
      lastT = now;
      const t0 = performance.now();
      if (!paused && !hidden) update(dt);
      render();
      frameMs = frameMs * 0.95 + (performance.now() - t0) * 0.05;
      if (!paused && !hidden && !destroyed) raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (!raf && !destroyed && !paused && !hidden) { lastT = 0; raf = requestAnimationFrame(frame); }
    }

    function restart() {
      if (destroyed) return;
      g = newGame();
      streaks = [];
      emitHud();
      if (paused) render(); else kick();
    }

    // ------------------------------------------------ wire up
    g = newGame();
    resize();
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('contextmenu', onContext);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    let ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => resize()); ro.observe(canvas); }
    hidden = !!document.hidden;
    emitHud();
    kick();

    return {
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onCancel);
        canvas.removeEventListener('contextmenu', onContext);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVis);
        if (ro) ro.disconnect();
        synth.close();
        if (fallbackAudio) { try { fallbackAudio.pause(); } catch (e) { /* ignore */ } fallbackAudio = null; }
        canvas.style.touchAction = prevTouchAction;
        canvas.style.userSelect = prevUserSelect;
        gateCache.clear();
        SP = {};
      },
      resize() { resize(); },
      setMuted(m) {
        muted = !!m;
        if (muted && fallbackAudio) { try { fallbackAudio.pause(); } catch (e) { /* ignore */ } }
      },
      restart() { restart(); },
      setPaused(p) {
        p = !!p;
        if (p === paused) return;
        paused = p;
        if (paused) { if (raf) { cancelAnimationFrame(raf); raf = 0; } render(); }
        else kick();
      },
      replayCallout() { replayCallout(); },
      getState() {
        return {
          phase: g.phase, score: g.score, highScore: Math.max(best, g.score), hearts: g.hearts, combo: g.combo,
          bestCombo: g.bestCombo, gatesCleared: g.gatesCleared, speedTier: TIERS[g.tier].n, lane: g.laneTarget,
          baht: g.baht, paused, muted, frameMs: Math.round(frameMs * 100) / 100,
          activeGate: g.activeSet ? {
            distance: g.activeSet.gates[0].d,
            mystery: g.activeSet.mystery,
            targetId: g.activeSet.target.id,
            correctLane: g.activeSet.gates.findIndex((o) => o.correct),
            labels: g.activeSet.gates.map((o) => o.entry.label)
          } : null
        };
      }
    };
  }

  window.KhrapFlowGameTukTuk = { mount, deck: DECK, tiers: TIERS.map((t) => ({ n: t.n, name: t.name })) };
})();
