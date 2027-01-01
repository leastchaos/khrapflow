/* ==========================================================================
   KhrapFlow — 🍜 Bangkok Street Suika (Shower Arcade)
   60fps HTML5 Canvas 2D drop & merge physics game with real Bangkok Thai audio.
   - Sub-stepped (6x) circle physics: gravity, air damping, restitution,
     positional correction, normal + friction impulses, rolling spin.
   - 10 street-food progression tiers, each mapped to a verified MP3 on disk.
   - 1-thumb drag/tap aim & release-to-drop (350ms wet-finger cooldown).
   Mount contract:
     window.KhrapFlowGameSuika.mount(canvasEl, callbacks)
       -> { destroy(), resize(), setMuted(bool), restart(), useShake(), setPaused(bool) }
   ========================================================================== */
(function () {
  'use strict';

  // ------------------------------------------------------------------------
  // Tunables
  // ------------------------------------------------------------------------
  const STORAGE_KEY = 'khrapflow_suika_best_v1';
  const TAU = Math.PI * 2;

  const CUP_W = 380;          // inner cup width (world units)
  const CUP_H = 470;          // inner cup height (rim y=0 -> floor y=CUP_H)
  const CORNER_R = 46;        // rounded bottom corners
  const TOP_H = 206;          // space above the rim (craving strip + meaning pill + dropper)
  const SIDE_PAD = 24;
  const BOTTOM_PAD = 26;
  const HOLD_Y = -60;         // dropper orb centre
  const RAIL_Y = -110;
  const STRIP_Y = -200;       // top of the craving / next strip
  const STRIP_H = 34;
  const MEAN_Y = -146;        // Meaning Pill (held orb / last merge → Thai · rom = English)
  const MEAN_H = 30;
  const MEANING_HOLD = 4, MEANING_FADE = 0.45;
  const DANGER_Y = 46;        // overflow line inside the cup

  const SUBSTEPS = 6;
  const SOLVER_ITERS = 2;     // Gauss-Seidel contact passes per sub-step (deep stacks stay crisp)
  const MAX_DT = 0.033;
  const GRAVITY = 1450;
  const AIR_DAMP = 0.3;       // per second (linear)
  const ANG_DAMP = 0.9;       // per second (rolling resistance)
  const WALL_E = 0.28;
  const ORB_E = 0.18;
  const BOUNCE_MIN = 70;      // below this closing speed contacts are inelastic (no jitter)
  const MU = 0.32;
  const MAX_V = 2400;

  const DANGER_TIME = 2.2;
  const DROP_COOLDOWN = 0.35;
  const SHAKE_COST = 15;
  const SHAKE_COOLDOWN = 1.2;
  const COMBO_WINDOW = 1.15;

  const SPAWN_WEIGHTS = [34, 28, 20, 11, 7];               // tiers 0-4 only
  const TIER_POINTS = [2, 6, 14, 30, 60, 120, 220, 380, 600, 1000];
  const CRAVE_REWARD = { 2: 10, 3: 15, 4: 25, 5: 40, 6: 60, 7: 80, 8: 100 };
  const SUPERNOVA_POINTS = 2000;
  const SUPERNOVA_BAHT = 100;

  // ------------------------------------------------------------------------
  // 10 Bangkok progression tiers — every audio file verified on disk
  // (thai_app/audio/songs/*_call.mp3 and thai_app/audio/*_nat.mp3).
  // `say` / `sayRom` = exactly what the MP3 speaks (male speaker); `sayEn` = its English meaning.
  // ------------------------------------------------------------------------
  const TIERS = [
    { r: 20, emoji: '💧', thai: 'น้ำ', rom: 'náam', en: 'Water',
      c: ['#ecfeff', '#22d3ee', '#0e7490'], glow: '#22d3ee',
      audio: './audio/songs/khaw_02_call.mp3', say: 'ขอน้ำครับ', sayRom: 'khǎw náam khráp', sayEn: 'Water, please' },
    { r: 26, emoji: '🧊', thai: 'น้ำแข็ง', rom: 'náam-khǎeng', en: 'Ice',
      c: ['#f0f9ff', '#7dd3fc', '#0369a1'], glow: '#7dd3fc',
      audio: './audio/songs/khaw_03_call.mp3', say: 'ขอน้ำแข็งครับ', sayRom: 'khǎw náam-khǎeng khráp', sayEn: 'Ice, please' },
    { r: 33, emoji: '☕', thai: 'กาแฟ', rom: 'kaa-fae', en: 'Coffee',
      c: ['#fffbeb', '#fbbf24', '#b45309'], glow: '#fbbf24',
      audio: './audio/songs/go_02_call.mp3', say: 'ไปกินกาแฟ', sayRom: 'pai kin kaa-fae', sayEn: "Let's go get coffee" },
    { r: 40, emoji: '🌶️', thai: 'ไม่เผ็ด', rom: 'mâi phèt', en: 'Not spicy',
      c: ['#fff7ed', '#fb923c', '#c2410c'], glow: '#fb923c',
      audio: './audio/songs/not_01_call.mp3', say: 'ไม่เผ็ด', sayRom: 'mâi phèt', sayEn: 'Not spicy' },
    { r: 48, emoji: '🍬', thai: 'หวานน้อย', rom: 'wǎan nói', en: 'Less sweet',
      c: ['#fff1f2', '#fb7185', '#be123c'], glow: '#fb7185',
      audio: './audio/songs/khaw_06_call.mp3', say: 'ขอหวานน้อยครับ', sayRom: 'khǎw wǎan nói khráp', sayEn: 'Less sweet, please' },
    { r: 57, emoji: '🍜', thai: 'อร่อย', rom: 'à-ròi', en: 'Delicious',
      c: ['#ecfdf5', '#34d399', '#047857'], glow: '#34d399',
      audio: './audio/songs/vibe_01_call.mp3', say: 'อร่อยมาก', sayRom: 'à-ròi mâak', sayEn: 'Very delicious!' },
    { r: 67, emoji: '🚕', thai: 'ไปกันเลย', rom: 'pai kan loei', en: "Let's go!",
      c: ['#fefce8', '#facc15', '#a16207'], glow: '#facc15',
      audio: './audio/songs/vibe_12_call.mp3', say: 'ไปกันเลย', sayRom: 'pai kan loei', sayEn: "Let's go!" },
    { r: 78, emoji: '🏷️', thai: 'ลดหน่อย', rom: 'lót nòi', en: 'Discount',
      c: ['#fdf4ff', '#e879f9', '#a21caf'], glow: '#e879f9',
      audio: './audio/m05_p03_nat.mp3', say: 'ลดหน่อยได้ไหมครับ', sayRom: 'lót nòi dâi mái khráp', sayEn: 'Can you give a discount?' },
    { r: 90, emoji: '🙏', thai: 'ขอบคุณ', rom: 'khàwp-khun', en: 'Thank you',
      c: ['#f5f3ff', '#a78bfa', '#6d28d9'], glow: '#a78bfa',
      audio: './audio/m01_p02_nat.mp3', say: 'ขอบคุณมากครับ', sayRom: 'khàwp-khun mâak khráp', sayEn: 'Thank you very much' },
    { r: 104, emoji: '👑', thai: 'สุดยอด', rom: 'sùt yâwt', en: 'Awesome!',
      c: ['#fffbeb', '#fcd34d', '#d97706'], glow: '#fde047', rainbow: true,
      audio: './audio/songs/vibe_06_call.mp3', say: 'สุดยอด', sayRom: 'sùt yâwt', sayEn: 'Awesome! / The best!' }
  ];
  const MAX_TIER = TIERS.length - 1;

  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
  const THAI_FONT = '"Noto Sans Thai","Sarabun","Leelawadee UI","Thonburi","Tahoma",system-ui,sans-serif';
  const UI_FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Thai","Leelawadee UI",sans-serif';

  // ------------------------------------------------------------------------
  // Small helpers
  // ------------------------------------------------------------------------
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const nowSec = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

  function pickWeighted(weights) {
    let total = 0;
    for (let i = 0; i < weights.length; i++) total += weights[i];
    let r = Math.random() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r <= 0) return i;
    }
    return weights.length - 1;
  }

  function hexA(hex, a) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function popScale(p) {
    // squash-and-stretch pop: 0.6 -> 1.18 -> 1.0
    if (p >= 1) return 1;
    if (p < 0.45) return 0.6 + 0.58 * easeOutCubic(p / 0.45);
    return 1.18 - 0.18 * easeInOut((p - 0.45) / 0.55);
  }

  function readBest() {
    try {
      const v = parseInt(window.localStorage.getItem(STORAGE_KEY) || '0', 10);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (_) { return 0; }
  }
  function writeBest(v) {
    try { window.localStorage.setItem(STORAGE_KEY, String(Math.floor(v))); } catch (_) { /* private mode */ }
  }

  // ------------------------------------------------------------------------
  // Pure cup physics (no DOM) — sub-stepped circle solver
  // ------------------------------------------------------------------------
  function createCupPhysics() {
    const orbs = [];
    const mergeQueue = [];
    let nextId = 1;

    function addOrb(tier, x, y, vx, vy, extra) {
      const t = TIERS[tier];
      const o = {
        id: nextId++, tier, r: t.r, pr: t.r, m: t.r * t.r,
        x, y, vx: vx || 0, vy: vy || 0, w: 0, a: Math.random() * TAU,
        age: 0, grow: 1, pop: 1, squash: 0, dangerT: 0, dead: false, queued: false
      };
      if (extra) Object.assign(o, extra);
      if (o.grow < 1) o.pr = o.r * (0.62 + 0.38 * easeOutCubic(o.grow));
      orbs.push(o);
      return o;
    }

    // Contact with an immovable surface. (nx, ny) points from the orb centre into the surface.
    function staticContact(o, nx, ny, pen) {
      o.x -= nx * pen;
      o.y -= ny * pen;
      const vn = o.vx * nx + o.vy * ny;
      if (vn <= 0) return;
      const e = vn > BOUNCE_MIN ? WALL_E : 0;
      const jn = (1 + e) * vn;
      o.vx -= jn * nx;
      o.vy -= jn * ny;
      // Coulomb friction + rolling (solid disc: I = 0.5 m r^2)
      const tx = -ny, ty = nx;
      const vt = o.vx * tx + o.vy * ty + o.w * o.pr;
      const maxF = MU * jn;
      const dv = clamp(-vt / 3, -maxF, maxF);
      o.vx += dv * tx;
      o.vy += dv * ty;
      o.w += (2 * dv) / o.pr;
      if (vn > 260) o.squash = Math.max(o.squash, Math.min(0.2, vn / 2800));
    }

    function collideWalls(o) {
      const r = o.pr;
      if (o.x - r < 0) staticContact(o, -1, 0, r - o.x);
      if (o.x + r > CUP_W) staticContact(o, 1, 0, o.x + r - CUP_W);
      if (o.y + r > CUP_H) staticContact(o, 0, 1, o.y + r - CUP_H);
      if (r < CORNER_R && o.y > CUP_H - CORNER_R) {
        const cy = CUP_H - CORNER_R;
        let cx = -1;
        if (o.x < CORNER_R) cx = CORNER_R;
        else if (o.x > CUP_W - CORNER_R) cx = CUP_W - CORNER_R;
        if (cx >= 0) {
          const dx = o.x - cx, dy = o.y - cy;
          const d = Math.sqrt(dx * dx + dy * dy);
          const lim = CORNER_R - r;
          if (d > lim && d > 1e-6) staticContact(o, dx / d, dy / d, d - lim);
        }
      }
    }

    function collidePair(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const R = a.pr + b.pr;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R * R) return;
      let d = Math.sqrt(d2);
      let nx, ny;
      if (d < 1e-6) { d = 1e-6; nx = 0; ny = 1; } else { nx = dx / d; ny = dy / d; }

      if (a.tier === b.tier && !a.queued && !b.queued && !a.noMerge && !b.noMerge) {
        a.queued = b.queued = true;
        mergeQueue.push(a, b);
        return;
      }

      const pen = R - d;
      const ima = 1 / a.m, imb = 1 / b.m, sum = ima + imb;
      const corr = pen / sum;
      a.x -= nx * corr * ima; a.y -= ny * corr * ima;
      b.x += nx * corr * imb; b.y += ny * corr * imb;

      let rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn >= 0) return;
      const e = -vn > BOUNCE_MIN ? ORB_E : 0;
      const j = (-(1 + e) * vn) / sum;
      a.vx -= j * nx * ima; a.vy -= j * ny * ima;
      b.vx += j * nx * imb; b.vy += j * ny * imb;

      // friction + spin transfer at the contact point
      const tx = -ny, ty = nx;
      rvx = b.vx - a.vx; rvy = b.vy - a.vy;
      const vt = rvx * tx + rvy * ty - b.w * b.pr - a.w * a.pr;
      const maxF = MU * j;
      const jt = clamp(-vt / (3 * sum), -maxF, maxF);
      a.vx -= jt * tx * ima; a.vy -= jt * ty * ima;
      b.vx += jt * tx * imb; b.vy += jt * ty * imb;
      a.w -= (2 * jt * ima) / a.pr;
      b.w -= (2 * jt * imb) / b.pr;

      if (-vn > 320) {
        const s = Math.min(0.16, -vn / 3200);
        a.squash = Math.max(a.squash, s);
        b.squash = Math.max(b.squash, s);
      }
    }

    function substep(h, onMerge) {
      const airK = Math.exp(-AIR_DAMP * h);
      const angK = Math.exp(-ANG_DAMP * h);
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        if (o.dead) continue;
        o.vy += GRAVITY * h;
        o.vx *= airK; o.vy *= airK; o.w *= angK;
        const sp2 = o.vx * o.vx + o.vy * o.vy;
        if (sp2 > MAX_V * MAX_V) { const k = MAX_V / Math.sqrt(sp2); o.vx *= k; o.vy *= k; }
        o.x += o.vx * h; o.y += o.vy * h;
        o.a += o.w * h;
        if (o.grow < 1) {
          o.grow = Math.min(1, o.grow + h / 0.14);
          o.pr = o.r * (0.62 + 0.38 * easeOutCubic(o.grow));
        }
      }
      const n = orbs.length;
      for (let it = 0; it < SOLVER_ITERS; it++) {
        for (let i = 0; i < n; i++) {
          const a = orbs[i];
          if (a.dead || a.queued) continue;
          for (let k = i + 1; k < n; k++) {
            const b = orbs[k];
            if (b.dead || b.queued) continue;
            collidePair(a, b);
            if (a.queued) break;
          }
        }
        for (let i = 0; i < n; i++) if (!orbs[i].dead && !orbs[i].queued) collideWalls(orbs[i]);
      }

      if (mergeQueue.length) {
        for (let q = 0; q < mergeQueue.length; q += 2) {
          const a = mergeQueue[q], b = mergeQueue[q + 1];
          a.dead = b.dead = true;
          if (onMerge) onMerge(a, b);
        }
        mergeQueue.length = 0;
      }
      let w = 0;
      for (let i = 0; i < orbs.length; i++) if (!orbs[i].dead) orbs[w++] = orbs[i];
      orbs.length = w;
    }

    function step(dt, onMerge) {
      dt = clamp(dt, 0, MAX_DT);
      if (dt <= 0) return;
      const h = dt / SUBSTEPS;
      for (let s = 0; s < SUBSTEPS; s++) substep(h, onMerge);
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        o.age += dt;
        if (o.pop < 1) o.pop = Math.min(1, o.pop + dt / 0.3);
        if (o.squash > 0) o.squash = Math.max(0, o.squash - dt * 1.4);
      }
    }

    function clear() { orbs.length = 0; mergeQueue.length = 0; }

    return { orbs, addOrb, step, clear };
  }

  // ------------------------------------------------------------------------
  // Game controller
  // ------------------------------------------------------------------------
  function mount(canvasEl, callbacks) {
    if (!canvasEl || typeof canvasEl.getContext !== 'function') {
      throw new Error('KhrapFlowGameSuika.mount: a <canvas> element is required');
    }
    const cb = callbacks || {};
    const ctx = canvasEl.getContext('2d');
    const phys = createCupPhysics();

    const safe = (fn) => function () {
      if (typeof fn !== 'function') return undefined;
      try { return fn.apply(null, arguments); } catch (err) { if (window.console) console.warn('[Suika] callback error', err); return undefined; }
    };
    const emitHud = safe(cb.onHudUpdate);
    const emitOver = safe(cb.onGameOver);
    const sfxRaw = safe(cb.playSfx);
    const thaiRaw = safe(cb.playThaiAudio);
    const getBaht = safe(cb.getBaht);
    const spendBaht = safe(cb.spendBaht);

    // view
    let cssW = 390, cssH = 700, dpr = 1, scale = 1, offX = 0, offY = 0;
    let sprites = [];
    let bgCanvas = null, fgCanvas = null;
    const bokeh = [];
    for (let i = 0; i < 26; i++) {
      bokeh.push({ x: Math.random(), y: Math.random(), r: rand(6, 34), c: ['#f472b6', '#22d3ee', '#a78bfa', '#facc15', '#34d399'][i % 5], a: rand(0.05, 0.16) });
    }

    // runtime flags
    let destroyed = false, paused = false, muted = false;
    let rafId = 0, lastT = 0;
    const originalTouchAction = canvasEl.style.touchAction;
    canvasEl.style.touchAction = 'none';

    let st = null;
    let highScore = readBest();

    function newState() {
      return {
        t: 0,
        score: 0,
        combo: 0,
        lastMergeT: -99,
        merges: 0,
        drops: 0,
        maxTier: 0,
        bahtEarned: 0,
        held: { tier: 0 },
        next: { tier: pickWeighted([40, 35, 25]) },
        aimX: CUP_W / 2,
        cooldownUntil: 0,
        over: false,
        overT: 0,
        particles: [],
        floaters: [],
        rings: [],
        callout: null,
        meaning: null,      // { tier, t } → Meaning Pill shows the last merge for MEANING_HOLD s
        meanKey: '', meanKeyT: 0,
        craving: null,
        cravingNextAt: 9,
        cravingSince: 0,
        shakeT: 0, shakeMag: 0,
        flash: 0, flashColor: '#ffffff',
        shakeCooldownUntil: 0,
        dangerGraceUntil: 0,
        dangerPct: 0,
        lastSpeakT: -99, lastSpeakTier: -1,
        milestoneTiers: {},
        hudDirty: true, hudT: 0, bahtDelta: 0
      };
    }

    function sfx(name, arg) { if (!muted) sfxRaw(name, arg); }
    function speak(tier) {
      if (muted) return;
      const t = st.t;
      if (t - st.lastSpeakT < 0.7 && tier <= st.lastSpeakTier) return; // no audio spam on rapid chains
      st.lastSpeakT = t;
      st.lastSpeakTier = tier;
      thaiRaw(TIERS[tier].audio);
    }

    // ---------------------------------------------------------------- sizing
    function measure() {
      let w = 0, h = 0;
      try {
        const rect = canvasEl.getBoundingClientRect();
        w = rect.width; h = rect.height;
      } catch (_) { /* detached */ }
      if (!(w > 0 && h > 0) && canvasEl.parentElement) {
        w = canvasEl.parentElement.clientWidth;
        h = canvasEl.parentElement.clientHeight;
      }
      if (!(w > 0 && h > 0)) { w = canvasEl.clientWidth || 390; h = canvasEl.clientHeight || 700; }
      return { w: Math.max(200, w), h: Math.max(260, h) };
    }

    function resize() {
      if (destroyed) return;
      const m = measure();
      cssW = m.w; cssH = m.h;
      dpr = clamp((window.devicePixelRatio || 1), 1, 3);
      const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
      if (canvasEl.width !== pw) canvasEl.width = pw;
      if (canvasEl.height !== ph) canvasEl.height = ph;
      const worldW = CUP_W + SIDE_PAD * 2;
      const worldH = TOP_H + CUP_H + BOTTOM_PAD;
      scale = Math.min(cssW / worldW, cssH / worldH);
      offX = (cssW - CUP_W * scale) / 2;
      const used = worldH * scale;
      offY = (cssH - used) / 2 + TOP_H * scale;
      buildSprites();
      buildBackground();
    }

    // --------------------------------------------------------------- sprites
    function makeCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w));
      c.height = Math.max(1, Math.ceil(h));
      return c;
    }

    function fitFont(g, text, weight, family, size, maxW) {
      g.font = weight + ' ' + size + 'px ' + family;
      const w = g.measureText(text).width;
      if (w > maxW && w > 0) {
        size = (size * maxW) / w;
        g.font = weight + ' ' + size + 'px ' + family;
      }
      return size;
    }

    function drawOrbArt(g, tier, S) {
      const t = TIERS[tier];
      const r = t.r;
      // outer neon glow
      g.save();
      g.shadowColor = t.glow;
      g.shadowBlur = r * 0.42 * S;
      g.beginPath(); g.arc(0, 0, r, 0, TAU);
      g.fillStyle = t.c[1];
      g.fill();
      g.restore();
      // candy radial body
      const gr = g.createRadialGradient(-r * 0.35, -r * 0.42, r * 0.06, 0, 0, r * 1.02);
      gr.addColorStop(0, t.c[0]);
      gr.addColorStop(0.55, t.c[1]);
      gr.addColorStop(1, t.c[2]);
      g.beginPath(); g.arc(0, 0, r, 0, TAU);
      g.fillStyle = gr;
      g.fill();
      if (t.rainbow) {
        let rg = null;
        if (typeof g.createConicGradient === 'function') {
          rg = g.createConicGradient(0, 0, 0);
          ['#f87171', '#fbbf24', '#facc15', '#4ade80', '#22d3ee', '#818cf8', '#e879f9', '#f87171']
            .forEach((c, i, arr) => rg.addColorStop(i / (arr.length - 1), c));
        } else {
          rg = g.createLinearGradient(-r, -r, r, r);
          rg.addColorStop(0, '#f87171'); rg.addColorStop(0.5, '#4ade80'); rg.addColorStop(1, '#818cf8');
        }
        g.save();
        g.globalAlpha = 0.32;
        g.globalCompositeOperation = 'overlay';
        g.beginPath(); g.arc(0, 0, r, 0, TAU);
        g.fillStyle = rg; g.fill();
        g.restore();
      }
      // inner rim light + outer edge
      g.lineWidth = Math.max(1.2, r * 0.05);
      g.strokeStyle = 'rgba(255,255,255,0.42)';
      g.beginPath(); g.arc(0, 0, r * 0.955, 0, TAU); g.stroke();
      g.lineWidth = 1.4;
      g.strokeStyle = hexA(t.c[2], 0.9);
      g.beginPath(); g.arc(0, 0, r - 0.7, 0, TAU); g.stroke();
      // bottom reflected bounce light
      const bl = g.createRadialGradient(0, r * 0.62, 0, 0, r * 0.62, r * 0.55);
      bl.addColorStop(0, 'rgba(255,255,255,0.22)');
      bl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = bl;
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();

      // content (kept upright for readability)
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      const thaiText = (text, y, size, maxW) => {
        fitFont(g, text, '800', THAI_FONT, size, maxW);
        g.lineWidth = Math.max(2, size * 0.2);
        g.strokeStyle = hexA(t.c[2], 0.85);
        g.strokeText(text, 0, y);
        g.fillStyle = '#ffffff';
        g.fillText(text, 0, y);
      };
      if (tier <= 1) {
        g.font = Math.round(r * 1.02) + 'px ' + EMOJI_FONT;
        g.fillText(t.emoji, 0, r * 0.06);
      } else if (tier <= 4) {
        g.font = Math.round(r * 0.78) + 'px ' + EMOJI_FONT;
        g.fillText(t.emoji, 0, -r * 0.2);
        thaiText(t.thai, r * 0.5, r * 0.36, r * 1.5);
      } else {
        g.font = Math.round(r * 0.6) + 'px ' + EMOJI_FONT;
        g.fillText(t.emoji, 0, -r * 0.38);
        thaiText(t.thai, r * 0.15, r * 0.34, r * 1.6);
        fitFont(g, t.rom, '700 italic', UI_FONT, r * 0.19, r * 1.3);
        g.fillStyle = 'rgba(255,255,255,0.92)';
        g.lineWidth = Math.max(1.5, r * 0.035);
        g.strokeStyle = hexA(t.c[2], 0.7);
        g.strokeText(t.rom, 0, r * 0.52);
        g.fillText(t.rom, 0, r * 0.52);
      }
      // glossy glass highlight (on top of everything)
      g.save();
      g.translate(-r * 0.32, -r * 0.5);
      g.rotate(-0.55);
      const hl = g.createLinearGradient(0, -r * 0.26, 0, r * 0.26);
      hl.addColorStop(0, 'rgba(255,255,255,0.85)');
      hl.addColorStop(1, 'rgba(255,255,255,0.04)');
      g.fillStyle = hl;
      g.beginPath(); g.ellipse(0, 0, r * 0.44, r * 0.2, 0, 0, TAU); g.fill();
      g.restore();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath(); g.arc(r * 0.42, -r * 0.5, Math.max(1, r * 0.055), 0, TAU); g.fill();
    }

    function buildSprites() {
      const S = scale * dpr;
      sprites = TIERS.map((t, tier) => {
        const half = t.r * 1.36 + 4;
        const c = makeCanvas(half * 2 * S, half * 2 * S);
        const g = c.getContext('2d');
        g.setTransform(S, 0, 0, S, c.width / 2, c.height / 2);
        drawOrbArt(g, tier, S);
        return { canvas: c, half };
      });
    }

    function cupPath(g, inset) {
      // inner cup outline (rim at y=0, rounded flat bottom)
      const L = -inset, R = CUP_W + inset, T = -10, B = CUP_H + inset, cr = CORNER_R + inset;
      g.beginPath();
      g.moveTo(L, T);
      g.lineTo(L, B - cr);
      g.arc(L + cr, B - cr, cr, Math.PI, Math.PI / 2, true);
      g.lineTo(R - cr, B);
      g.arc(R - cr, B - cr, cr, Math.PI / 2, 0, true);
      g.lineTo(R, T);
    }

    function buildBackground() {
      const pw = canvasEl.width, ph = canvasEl.height;
      bgCanvas = makeCanvas(pw, ph);
      fgCanvas = makeCanvas(pw, ph);
      const g = bgCanvas.getContext('2d');
      // night-market sky
      const sky = g.createLinearGradient(0, 0, 0, ph);
      sky.addColorStop(0, '#120a2e');
      sky.addColorStop(0.55, '#1e1147');
      sky.addColorStop(1, '#0b1026');
      g.fillStyle = sky;
      g.fillRect(0, 0, pw, ph);
      // neon bokeh
      for (const b of bokeh) {
        const x = b.x * pw, y = b.y * ph, r = b.r * dpr;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, hexA(b.c, b.a));
        rg.addColorStop(1, hexA(b.c, 0));
        g.fillStyle = rg;
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      // skyline silhouettes
      g.fillStyle = 'rgba(8,6,24,0.75)';
      let x = 0;
      let seed = 7;
      const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
      while (x < pw) {
        const bw = (22 + rnd() * 46) * dpr;
        const bh = (40 + rnd() * 150) * dpr;
        g.fillRect(x, ph - bh, bw - 3 * dpr, bh);
        if (rnd() > 0.6) { g.fillRect(x + bw * 0.4, ph - bh - 18 * dpr, 3 * dpr, 18 * dpr); }
        x += bw;
      }
      g.fillStyle = 'rgba(250,204,21,0.12)';
      seed = 11;
      for (let i = 0; i < 80; i++) g.fillRect(rnd() * pw, ph - rnd() * 170 * dpr, 2.5 * dpr, 3.5 * dpr);

      // cup (world transform)
      const S = scale * dpr;
      g.setTransform(S, 0, 0, S, offX * dpr, offY * dpr);
      // glass body
      cupPath(g, 0);
      g.closePath();
      const glass = g.createLinearGradient(0, 0, CUP_W, 0);
      glass.addColorStop(0, 'rgba(56,189,248,0.10)');
      glass.addColorStop(0.5, 'rgba(167,139,250,0.06)');
      glass.addColorStop(1, 'rgba(244,114,182,0.10)');
      g.fillStyle = glass;
      g.fill();
      // subtle iced-tea liquid tint at the bottom
      g.save();
      cupPath(g, 0); g.closePath(); g.clip();
      const tea = g.createLinearGradient(0, CUP_H * 0.35, 0, CUP_H);
      tea.addColorStop(0, 'rgba(251,146,60,0)');
      tea.addColorStop(1, 'rgba(251,146,60,0.10)');
      g.fillStyle = tea;
      g.fillRect(0, 0, CUP_W, CUP_H);
      // faint measuring ticks
      g.strokeStyle = 'rgba(255,255,255,0.06)';
      g.lineWidth = 1.2;
      for (let y = 100; y < CUP_H - 20; y += 60) {
        g.beginPath(); g.moveTo(CUP_W - 26, y); g.lineTo(CUP_W - 8, y); g.stroke();
      }
      g.restore();
      // neon walls (double stroke)
      g.lineCap = 'round';
      g.save();
      g.shadowColor = '#22d3ee';
      g.shadowBlur = 18 * dpr;
      g.strokeStyle = 'rgba(34,211,238,0.95)';
      g.lineWidth = 5;
      cupPath(g, 6); g.stroke();
      g.restore();
      g.save();
      g.shadowColor = '#f472b6';
      g.shadowBlur = 14 * dpr;
      g.strokeStyle = 'rgba(244,114,182,0.75)';
      g.lineWidth = 2;
      cupPath(g, 11); g.stroke();
      g.restore();
      // rim lips
      g.fillStyle = '#e0f2fe';
      g.beginPath(); g.arc(-6, -10, 4.2, 0, TAU); g.fill();
      g.beginPath(); g.arc(CUP_W + 6, -10, 4.2, 0, TAU); g.fill();
      // dropper rail
      g.save();
      g.shadowColor = '#a78bfa';
      g.shadowBlur = 10 * dpr;
      g.strokeStyle = 'rgba(167,139,250,0.55)';
      g.lineWidth = 2;
      g.setLineDash([2, 7]);
      g.beginPath(); g.moveTo(4, RAIL_Y); g.lineTo(CUP_W - 4, RAIL_Y); g.stroke();
      g.restore();

      // foreground glass highlights (drawn over orbs)
      const f = fgCanvas.getContext('2d');
      f.setTransform(S, 0, 0, S, offX * dpr, offY * dpr);
      f.save();
      cupPath(f, 0); f.closePath(); f.clip();
      const streak = f.createLinearGradient(8, 0, 34, 0);
      streak.addColorStop(0, 'rgba(255,255,255,0)');
      streak.addColorStop(0.5, 'rgba(255,255,255,0.10)');
      streak.addColorStop(1, 'rgba(255,255,255,0)');
      f.fillStyle = streak;
      f.fillRect(8, 10, 26, CUP_H - 70);
      const streak2 = f.createLinearGradient(CUP_W - 22, 0, CUP_W - 12, 0);
      streak2.addColorStop(0, 'rgba(255,255,255,0)');
      streak2.addColorStop(0.5, 'rgba(255,255,255,0.08)');
      streak2.addColorStop(1, 'rgba(255,255,255,0)');
      f.fillStyle = streak2;
      f.fillRect(CUP_W - 22, 30, 10, CUP_H - 120);
      f.restore();
    }

    // ----------------------------------------------------------------- juice
    function burst(x, y, color, count, speed, life) {
      const P = st.particles;
      for (let i = 0; i < count; i++) {
        if (P.length > 420) P.shift();
        const ang = rand(0, TAU);
        const sp = speed * rand(0.35, 1);
        P.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - speed * 0.2, t: 0, life: life * rand(0.6, 1.1), size: rand(2, 5.5), color, star: Math.random() < 0.3 });
      }
    }

    function floater(x, y, text, sub, color, size, life) {
      st.floaters.push({ x, y, text, sub: sub || '', color: color || '#ffffff', size: size || 20, t: 0, life: life || 1.1 });
      if (st.floaters.length > 16) st.floaters.shift();
    }

    function shakeScreen(mag, dur) {
      st.shakeMag = Math.max(st.shakeMag, mag);
      st.shakeT = Math.max(st.shakeT, dur);
    }

    function awardBaht(amount) {
      if (!(amount > 0)) return;
      st.bahtEarned += amount;
      st.bahtDelta += amount; // accumulate: several awards can land in one frame
      st.hudDirty = true;
    }

    // --------------------------------------------------------------- craving
    function spawnCraving() {
      const hi = clamp(Math.max(st.maxTier + 1, 4), 3, 7);
      const options = [];
      for (let t = 2; t <= hi; t++) options.push(t);
      const weights = options.map((t) => (t >= st.maxTier - 1 ? 3 : 1));
      const tier = options[pickWeighted(weights)];
      st.craving = { tier, reward: CRAVE_REWARD[tier] || 20 };
      st.cravingSince = st.t;
      st.hudDirty = true;
    }

    function cravingPayload() {
      if (!st.craving) return null;
      const T = TIERS[st.craving.tier];
      return {
        tier: st.craving.tier,
        emoji: T.emoji,
        thai: T.thai,
        rom: T.rom,
        en: T.en,
        reward: st.craving.reward,
        text: '🎯 Merge a ' + T.emoji + ' ' + T.thai + ' for +฿' + st.craving.reward + '!'
      };
    }

    // ----------------------------------------------------------------- merge
    function onMerge(a, b) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const t = st.t;
      st.combo = t - st.lastMergeT < COMBO_WINDOW ? st.combo + 1 : 1;
      st.lastMergeT = t;
      st.merges += 1;
      const mult = Math.min(3, 1 + 0.25 * (st.combo - 1));

      if (a.tier >= MAX_TIER) {
        // 👑 + 👑 = MEGA SUPERNOVA — clears both crowns
        const pts = Math.round(SUPERNOVA_POINTS * mult);
        st.score += pts;
        awardBaht(SUPERNOVA_BAHT);
        ['#fde047', '#f472b6', '#22d3ee', '#a78bfa', '#4ade80', '#fb923c'].forEach((c) => burst(mx, my, c, 26, 900, 1.4));
        st.rings.push({ x: mx, y: my, t: 0, life: 0.9, color: '#fde047', maxR: 320 });
        st.rings.push({ x: mx, y: my, t: -0.12, life: 0.9, color: '#f472b6', maxR: 260 });
        st.flash = 1; st.flashColor = '#fff7cc';
        shakeScreen(16, 0.6);
        // shockwave pushes the survivors outward
        for (const o of phys.orbs) {
          if (o.dead) continue;
          const dx = o.x - mx, dy = o.y - my;
          const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          const k = (900 * (1 - Math.min(1, d / 420))) / Math.sqrt(o.r / 20);
          o.vx += (dx / d) * k;
          o.vy += (dy / d) * k - 120;
        }
        floater(mx, my - 30, '👑 Awesome! +' + pts, 'สุดยอด · sùt yâwt · SUPERNOVA +฿' + SUPERNOVA_BAHT, '#fde047', 30, 2.0);
        st.callout = { tier: MAX_TIER, t: 0, life: 2.0, mega: true };
        st.meaning = { tier: MAX_TIER, t: 0 };
        sfx('win');
        speak(MAX_TIER);
        st.dangerGraceUntil = t + 1.2;
        st.hudDirty = true;
        return;
      }

      const tier = a.tier + 1;
      const T = TIERS[tier];
      const nx = clamp(mx, T.r, CUP_W - T.r);
      const ny = Math.min(my, CUP_H - T.r);
      phys.addOrb(tier, nx, ny, (a.vx + b.vx) * 0.25, (a.vy + b.vy) * 0.25 - 60, {
        grow: 0, pop: 0, age: 0.6, w: (a.w + b.w) * 0.5
      });
      const pts = Math.round(TIER_POINTS[tier] * mult);
      st.score += pts;

      burst(nx, ny, T.c[1], 14 + tier * 3, 260 + tier * 38, 0.75);
      burst(nx, ny, '#ffffff', 5 + tier, 180 + tier * 20, 0.5);
      st.rings.push({ x: nx, y: ny, t: 0, life: 0.45, color: T.glow, maxR: T.r * 1.7 });
      if (tier >= 5) shakeScreen(2 + tier * 0.9, 0.18 + tier * 0.02);

      floater(nx, ny - T.r * 0.4, T.emoji + ' ' + T.en.replace(/!$/, '') + '! +' + pts, T.thai + ' · ' + T.rom, T.c[0], 17 + tier * 1.6, 1.15);
      if (st.combo >= 2) {
        floater(nx, ny - T.r * 0.4 - 34 - tier, '🔥 ' + st.combo + 'x CHAIN!', '', '#fb923c', 18 + Math.min(10, st.combo * 1.5), 1.0);
      }
      // The top Meaning Pill now teaches every merge (no in-cup callout colliding with the popups).
      st.meaning = { tier, t: 0 };
      sfx('pass', st.combo);
      speak(tier);

      if (tier > st.maxTier) {
        st.maxTier = tier;
        if (tier >= 6 && !st.milestoneTiers[tier]) {
          st.milestoneTiers[tier] = true;
          const bonus = (tier - 4) * 5;
          awardBaht(bonus);
          floater(CUP_W / 2, 150, '✨ NEW: ' + T.emoji + ' ' + T.en.replace(/!$/, '') + '! +฿' + bonus, T.thai + ' · ' + T.rom, '#fde047', 20, 1.8);
          sfx('milestone');
        }
      }

      if (st.craving && tier === st.craving.tier) {
        const reward = st.craving.reward;
        awardBaht(reward);
        floater(nx, ny - T.r - 20, '🎯 Craving served! +฿' + reward, '', '#4ade80', 20, 1.5);
        burst(nx, ny, '#facc15', 18, 380, 0.9);
        sfx('milestone');
        st.craving = null;
        st.cravingNextAt = t + rand(5, 9);
      }
      st.hudDirty = true;
    }

    // ------------------------------------------------------------------ flow
    function aimRadius() { return st.held ? TIERS[st.held.tier].r : 20; }
    function clampAim(x) { const r = aimRadius(); return clamp(x, r + 1, CUP_W - r - 1); }

    function nextSpawnTier() {
      // early drops stay small; later the full 0-4 dropper range unlocks
      if (st.drops < 4) return pickWeighted([45, 35, 20]);
      if (st.drops < 10) return pickWeighted([36, 30, 22, 12]);
      return pickWeighted(SPAWN_WEIGHTS);
    }

    function drop() {
      if (st.over || paused || !st.held) return false;
      if (st.t < st.cooldownUntil) return false;
      const tier = st.held.tier;
      const x = clampAim(st.aimX);
      phys.addOrb(tier, x, HOLD_Y, 0, 140, { age: 0 });
      st.held = null;
      st.drops += 1;
      st.cooldownUntil = st.t + DROP_COOLDOWN;
      sfx('tap');
      st.hudDirty = true;
      return true;
    }

    function refillDropper() {
      if (!st.held && !st.over && st.t >= st.cooldownUntil) {
        st.held = st.next;
        st.next = { tier: nextSpawnTier() };
        st.aimX = clampAim(st.aimX);
        st.hudDirty = true;
      }
    }

    function gameOver() {
      if (st.over) return;
      st.over = true;
      st.overT = 0;
      st.held = null;
      if (st.score > highScore) { highScore = st.score; }
      writeBest(highScore);
      shakeScreen(10, 0.45);
      st.flash = 0.7; st.flashColor = '#ef4444';
      for (const o of phys.orbs) if (o.dangerT > 0) burst(o.x, o.y, '#ef4444', 26, 420, 1.0);
      sfx('miss');
      pushHud(true);
      emitOver({
        score: st.score,
        highScore,
        bahtEarned: st.bahtEarned,
        maxTierReached: st.maxTier,
        merges: st.merges
      });
    }

    function useShake() {
      if (destroyed || st.over || paused) return false;
      if (st.t < st.shakeCooldownUntil) return false;
      if (!phys.orbs.length) return false;
      const bal = getBaht();
      if (typeof bal === 'number' && bal < SHAKE_COST) {
        floater(CUP_W / 2, 200, '🌪️ Need ฿' + SHAKE_COST + ' to shake!', '', '#fca5a5', 18, 1.2);
        sfx('miss');
        return false;
      }
      if (typeof cb.spendBaht === 'function') {
        const ok = spendBaht(SHAKE_COST);
        if (ok === false) {
          floater(CUP_W / 2, 200, '🌪️ Need ฿' + SHAKE_COST + ' to shake!', '', '#fca5a5', 18, 1.2);
          sfx('miss');
          return false;
        }
      }
      st.shakeCooldownUntil = st.t + SHAKE_COOLDOWN;
      st.dangerGraceUntil = st.t + 1.6;
      for (const o of phys.orbs) {
        const massK = 1 / Math.sqrt(o.r / 20);
        o.vy -= (420 + Math.random() * 260) * massK;
        o.vx += rand(-200, 200) * massK;
        o.w += rand(-6, 6);
      }
      shakeScreen(9, 0.5);
      for (let i = 0; i < 4; i++) burst(rand(30, CUP_W - 30), CUP_H - 20, '#7dd3fc', 8, 320, 0.7);
      floater(CUP_W / 2, 180, '🌪️ SHAKE! -฿' + SHAKE_COST, '', '#7dd3fc', 22, 1.0);
      sfx('tap');
      st.hudDirty = true;
      return true;
    }

    function restart() {
      if (destroyed) return;
      phys.clear();
      st = newState();
      st.held = { tier: nextSpawnTier() };
      lastT = 0;
      pushHud(true);
    }

    // ------------------------------------------------------------------- HUD
    function pushHud(force) {
      const delta = st.bahtDelta;
      if (!force && !st.hudDirty && st.t - st.hudT < 0.25) return;
      st.hudDirty = false;
      st.hudT = st.t;
      st.bahtDelta = 0;
      emitHud({
        score: st.score,
        highScore: Math.max(highScore, st.score),
        combo: st.t - st.lastMergeT < COMBO_WINDOW ? st.combo : 0,
        nextTier: st.next ? st.next.tier : 0,
        heldTier: st.held ? st.held.tier : null,
        craving: cravingPayload(),
        bahtDelta: delta,
        bahtEarned: st.bahtEarned,
        dangerPct: Math.round(st.dangerPct * 100) / 100,
        maxTierReached: st.maxTier,
        gameOver: st.over
      });
    }

    // ---------------------------------------------------------------- update
    function update(dt) {
      st.t += dt;
      if (st.shakeT > 0) { st.shakeT -= dt; if (st.shakeT <= 0) st.shakeMag = 0; }
      if (st.flash > 0) st.flash = Math.max(0, st.flash - dt * 2.2);

      if (!st.over) {
        phys.step(dt, onMerge);
        refillDropper();

        // overflow detection: settled orbs above the danger line for 2.2s
        let worst = 0;
        const grace = st.t < st.dangerGraceUntil;
        for (const o of phys.orbs) {
          const above = o.y - o.pr < DANGER_Y;
          if (!grace && above && o.age > 1.0 && Math.abs(o.vy) < 260) {
            o.dangerT += dt;
          } else if (!above || grace) {
            o.dangerT = Math.max(0, o.dangerT - dt * 2.5);
          }
          if (o.dangerT > worst) worst = o.dangerT;
        }
        const pct = clamp(worst / DANGER_TIME, 0, 1);
        if (Math.abs(pct - st.dangerPct) > 0.04 || (pct === 0) !== (st.dangerPct === 0)) st.hudDirty = true;
        st.dangerPct = pct;
        if (worst >= DANGER_TIME) gameOver();

        // customer cravings
        if (!st.craving && st.t >= st.cravingNextAt && st.drops >= 5) spawnCraving();
        if (st.craving && st.t - st.cravingSince > 50) { st.craving = null; st.cravingNextAt = st.t + 2; st.hudDirty = true; }
        if (st.score > highScore && st.hudDirty === false && st.t - st.hudT > 0.5) st.hudDirty = true;
      } else {
        st.overT += dt;
        for (const o of phys.orbs) { if (o.squash > 0) o.squash = Math.max(0, o.squash - dt); }
      }

      // particles
      const P = st.particles;
      let w = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        p.t += dt;
        if (p.t >= p.life) continue;
        p.vy += 600 * dt;
        p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx * dt; p.y += p.vy * dt;
        P[w++] = p;
      }
      P.length = w;
      st.floaters = st.floaters.filter((f) => (f.t += dt) < f.life);
      st.rings = st.rings.filter((r) => (r.t += dt) < r.life);
      if (st.callout) { st.callout.t += dt; if (st.callout.t > st.callout.life) st.callout = null; }
      if (st.meaning) { st.meaning.t += dt; if (st.meaning.t > MEANING_HOLD + MEANING_FADE) st.meaning = null; }
      st.meanKeyT += dt;

      pushHud(false);
    }

    // ---------------------------------------------------------------- render
    function worldTransform(sx, sy) {
      const S = scale * dpr;
      ctx.setTransform(S, 0, 0, S, (offX + sx) * dpr, (offY + sy) * dpr);
    }

    function drawOrb(o) {
      const sp = sprites[o.tier];
      if (!sp) return;
      const s = popScale(o.pop);
      const sq = o.squash;
      const size = sp.half * 2;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.scale(s * (1 + sq), s * (1 - sq));
      ctx.drawImage(sp.canvas, -sp.half, -sp.half, size, size);
      // rolling candy seams show spin while text stays upright
      const r = o.r;
      ctx.fillStyle = 'rgba(255,255,255,0.33)';
      const dotR = Math.max(1.2, r * 0.045);
      for (let k = 0; k < 6; k++) {
        const ang = o.a + (k * TAU) / 6;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.86, Math.sin(ang) * r * 0.86, dotR, 0, TAU);
        ctx.fill();
      }
      if (TIERS[o.tier].rainbow) {
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'hsla(' + ((st.t * 120) % 360) + ',95%,65%,0.85)';
        ctx.beginPath(); ctx.arc(0, 0, r + 3, o.a, o.a + Math.PI * 1.2); ctx.stroke();
        ctx.strokeStyle = 'hsla(' + ((st.t * 120 + 180) % 360) + ',95%,65%,0.85)';
        ctx.beginPath(); ctx.arc(0, 0, r + 3, o.a + Math.PI, o.a + Math.PI * 2.2); ctx.stroke();
      }
      ctx.restore();

      if (o.dangerT > 0.05) {
        const k = clamp(o.dangerT / DANGER_TIME, 0, 1);
        const pulse = 0.6 + 0.4 * Math.sin(st.t * 18);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(239,68,68,' + (0.35 + 0.5 * pulse) + ')';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        ctx.stroke();
        ctx.font = '800 16px ' + UI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(40,0,0,0.8)';
        const label = '⚠ ' + Math.max(0, DANGER_TIME - o.dangerT).toFixed(1);
        ctx.strokeText(label, o.x, o.y - o.r - 18);
        ctx.fillStyle = '#fecaca';
        ctx.fillText(label, o.x, o.y - o.r - 18);
      }
    }

    function roundRect(g, x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.closePath();
    }

    function drawTopStrip() {
      // craving pill
      const pillW = CUP_W - 84;
      roundRect(ctx, 0, STRIP_Y, pillW, STRIP_H, 17);
      ctx.fillStyle = 'rgba(15,10,40,0.78)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      const cv = st.craving;
      const glowK = cv ? 0.55 + 0.35 * Math.sin(st.t * 4) : 0.35;
      ctx.strokeStyle = cv ? 'rgba(250,204,21,' + glowK + ')' : 'rgba(167,139,250,0.45)';
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const cyy = STRIP_Y + STRIP_H / 2 + 1;
      if (cv) {
        const T = TIERS[cv.tier];
        const txt = '🎯 Merge ' + T.emoji + ' ' + T.thai + ' (' + T.en.replace(/!$/, '') + ') → +฿' + cv.reward;
        fitFont(ctx, txt, '800', UI_FONT, 15, pillW - 22);
        ctx.fillStyle = '#fef9c3';
        ctx.fillText(txt, 12, cyy);
      } else {
        const txt = st.drops < 3 ? '👆 Drag, release to drop · merge twins!' : '🍜 Bangkok Street Suika · merge to 👑';
        fitFont(ctx, txt, '700', UI_FONT, 14, pillW - 22);
        ctx.fillStyle = 'rgba(221,214,254,0.9)';
        ctx.fillText(txt, 12, cyy);
      }
      // next preview
      const bx = CUP_W - 76;
      roundRect(ctx, bx, STRIP_Y - 8, 76, STRIP_H + 24, 16);
      ctx.fillStyle = 'rgba(15,10,40,0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34,211,238,0.5)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = '800 10px ' + UI_FONT;
      ctx.fillStyle = 'rgba(165,243,252,0.9)';
      ctx.fillText('NEXT', bx + 20, STRIP_Y + 8);
      if (st.next) {
        const sp = sprites[st.next.tier];
        if (sp) {
          const targetR = 17;
          const k = targetR / TIERS[st.next.tier].r;
          const size = sp.half * 2 * k;
          ctx.drawImage(sp.canvas, bx + 46 - size / 2, STRIP_Y + 18 - size / 2, size, size);
        }
        const nt = TIERS[st.next.tier].en;
        fitFont(ctx, nt, '800', UI_FONT, 11, 68);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillText(nt, bx + 38, STRIP_Y + STRIP_H + 7);
      }
      drawMeaningPill();
    }

    // Meaning Pill: last merge (4s, glowing) → otherwise the orb you are holding.
    function drawMeaningPill() {
      let T = null, tag = '', isMerge = false, thai = '', rom = '', en = '';
      let ka = 0;
      if (st.meaning) {
        ka = st.meaning.t < MEANING_HOLD ? 1 : clamp(1 - (st.meaning.t - MEANING_HOLD) / MEANING_FADE, 0, 1);
      }
      if (st.meaning && ka > 0.5) {
        T = TIERS[st.meaning.tier]; isMerge = true; tag = 'MERGED';
        thai = T.say; rom = T.sayRom; en = T.sayEn;
      } else {
        const h = st.held || st.next;
        if (h) {
          T = TIERS[h.tier]; tag = st.held ? 'HOLDING' : 'NEXT';
          thai = T.thai; rom = T.rom; en = T.en;
        }
      }
      const key = T ? tag + T.emoji : '';
      if (key !== st.meanKey) { st.meanKey = key; st.meanKeyT = 0; }
      const inK = easeOutCubic(clamp(st.meanKeyT / 0.25, 0, 1));
      const x0 = 0, w = CUP_W, y0 = MEAN_Y, h = MEAN_H;
      const accent = T ? T.glow : '#a78bfa';
      const glowA = isMerge ? 0.55 + 0.3 * Math.sin(st.t * 5) : 0.35;
      ctx.save();
      roundRect(ctx, x0, y0, w, h, h / 2);
      ctx.fillStyle = 'rgba(15,10,40,0.86)';
      ctx.shadowColor = accent;
      ctx.shadowBlur = (isMerge ? 14 : 6) * dpr;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = isMerge ? 2 : 1.3;
      ctx.strokeStyle = hexA(accent, glowA);
      ctx.stroke();
      if (!T) { ctx.restore(); return; }
      ctx.globalAlpha = inK;
      const cy = y0 + h / 2 + 1 + (1 - inK) * 4;
      // tag chip
      ctx.font = '900 10px ' + UI_FONT;
      const tagW = ctx.measureText(tag).width + 14;
      roundRect(ctx, x0 + 6, y0 + 6, tagW, h - 12, (h - 12) / 2);
      ctx.fillStyle = isMerge ? hexA(accent, 0.9) : 'rgba(167,139,250,0.28)';
      ctx.fill();
      ctx.fillStyle = isMerge ? '#1a1033' : '#ddd6fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, x0 + 6 + tagW / 2, y0 + h / 2 + 0.5);
      // segments: emoji · Thai · rom = English (shrink together to fit)
      const segs = [
        { t: T.emoji + ' ', f: EMOJI_FONT, w8: '', size: 15, color: '#ffffff' },
        { t: thai, f: THAI_FONT, w8: '800 ', size: 16, color: '#ffffff' },
        { t: ' · ' + rom, f: UI_FONT, w8: 'italic 700 ', size: 13, color: '#a5f3fc' },
        { t: ' = ' + en, f: UI_FONT, w8: '900 ', size: 15, color: '#fde047' }
      ];
      const left = x0 + 6 + tagW + 8, maxW = w - (left - x0) - 12;
      let total = 0;
      for (const s of segs) { ctx.font = s.w8 + s.size + 'px ' + s.f; s.mw = ctx.measureText(s.t).width; total += s.mw; }
      const k = Math.min(1, maxW / Math.max(1, total));
      let xx = left;
      ctx.textAlign = 'left';
      for (const s of segs) {
        ctx.font = s.w8 + (s.size * k).toFixed(2) + 'px ' + s.f;
        ctx.fillStyle = s.color;
        ctx.fillText(s.t, xx, cy);
        xx += s.mw * k;
      }
      ctx.restore();
    }

    function drawCallout() {
      const c = st.callout;
      if (!c) return;
      const T = TIERS[c.tier];
      const k = c.t / c.life;
      const inK = clamp(c.t / 0.18, 0, 1);
      const alpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      const sc = c.mega ? 0.7 + 0.5 * easeOutCubic(inK) : 0.75 + 0.25 * easeOutCubic(inK) + (inK < 1 ? 0 : 0.02 * Math.sin(c.t * 12));
      const cx = CUP_W / 2, cy = 112;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      const w = 300, h = 74;
      roundRect(ctx, -w / 2, -h / 2, w, h, 22);
      const bg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      bg.addColorStop(0, hexA(T.c[2], 0.92));
      bg.addColorStop(1, hexA(T.c[1], 0.88));
      ctx.fillStyle = bg;
      ctx.shadowColor = T.glow;
      ctx.shadowBlur = 18 * dpr;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.stroke();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = '34px ' + EMOJI_FONT;
      ctx.fillText(T.emoji, -w / 2 + 34, 0);
      ctx.textAlign = 'left';
      fitFont(ctx, T.say, '800', THAI_FONT, 26, w - 86);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.strokeText(T.say, -w / 2 + 64, -12);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(T.say, -w / 2 + 64, -12);
      const sub = T.sayRom + ' = ' + T.sayEn;
      fitFont(ctx, sub, '700 italic', UI_FONT, 14, w - 86);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(sub, -w / 2 + 64, 19);
      ctx.restore();
    }

    function render() {
      if (!bgCanvas) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(bgCanvas, 0, 0);

      let sx = 0, sy = 0;
      if (st.shakeT > 0 && st.shakeMag > 0) {
        sx = rand(-1, 1) * st.shakeMag * scale;
        sy = rand(-1, 1) * st.shakeMag * scale;
      }
      worldTransform(sx, sy);

      // danger line
      const dp = st.dangerPct;
      const near = phys.orbs.some((o) => o.age > 0.6 && o.y - o.pr < DANGER_Y + 60);
      const pulse = 0.5 + 0.5 * Math.sin(st.t * (dp > 0 ? 14 : 3));
      ctx.save();
      ctx.setLineDash([12, 9]);
      ctx.lineDashOffset = -st.t * 30;
      ctx.lineWidth = dp > 0 ? 3.5 : 2.2;
      ctx.strokeStyle = 'rgba(248,113,113,' + (dp > 0 ? 0.55 + 0.45 * pulse : near ? 0.5 + 0.3 * pulse : 0.32) + ')';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = (dp > 0 ? 16 : 6) * dpr;
      ctx.beginPath(); ctx.moveTo(4, DANGER_Y); ctx.lineTo(CUP_W - 4, DANGER_Y); ctx.stroke();
      ctx.restore();
      if (dp > 0) {
        ctx.fillStyle = 'rgba(239,68,68,' + (0.08 + 0.14 * dp * pulse) + ')';
        ctx.fillRect(0, -10, CUP_W, DANGER_Y + 10);
      }

      // aim line + held orb
      if (st.held && !st.over) {
        const T = TIERS[st.held.tier];
        const x = clampAim(st.aimX);
        let hitY = CUP_H;
        for (const o of phys.orbs) {
          const dx = Math.abs(o.x - x);
          if (dx < o.pr) {
            const yy = o.y - Math.sqrt(o.pr * o.pr - dx * dx);
            if (yy < hitY && yy > HOLD_Y) hitY = yy;
          }
        }
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.lineDashOffset = -st.t * 40;
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.moveTo(x, HOLD_Y + T.r + 2); ctx.lineTo(x, hitY); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = hexA(T.glow, 0.55);
        ctx.beginPath(); ctx.arc(x, hitY, 4, 0, TAU); ctx.fill();
        // hanger
        ctx.strokeStyle = 'rgba(221,214,254,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, RAIL_Y); ctx.lineTo(x, HOLD_Y - T.r); ctx.stroke();
        const bob = Math.sin(st.t * 3) * 1.5;
        const sp = sprites[st.held.tier];
        const ready = st.t >= st.cooldownUntil;
        ctx.globalAlpha = ready ? 1 : 0.6;
        ctx.drawImage(sp.canvas, x - sp.half, HOLD_Y + bob - sp.half, sp.half * 2, sp.half * 2);
        ctx.globalAlpha = 1;
      }

      // orbs (small first so big ones sit visually on top)
      for (const o of phys.orbs) drawOrb(o);

      // foreground glass
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(fgCanvas, sx * dpr, sy * dpr);
      worldTransform(sx, sy);

      // rings
      for (const r of st.rings) {
        if (r.t < 0) continue;
        const k = r.t / r.life;
        ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.strokeStyle = hexA(r.color, 0.8 * (1 - k));
        ctx.beginPath(); ctx.arc(r.x, r.y, r.maxR * easeOutCubic(k), 0, TAU); ctx.stroke();
      }
      // particles
      for (const p of st.particles) {
        const k = 1 - p.t / p.life;
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        if (p.star) {
          const s = p.size * 1.4;
          ctx.fillRect(p.x - s / 2, p.y - 0.8, s, 1.6);
          ctx.fillRect(p.x - 0.8, p.y - s / 2, 1.6, s);
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      drawCallout();

      // floating popups
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const f of st.floaters) {
        const k = f.t / f.life;
        const rise = easeOutCubic(Math.min(1, k * 1.4)) * 46;
        const a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
        const pop = k < 0.15 ? 0.7 + 2 * k : 1;
        const x = clamp(f.x, 70, CUP_W - 70);
        const y = f.y - rise;
        ctx.globalAlpha = a;
        ctx.font = '900 ' + Math.round(f.size * pop) + 'px ' + UI_FONT;
        fitFont(ctx, f.text, '900', UI_FONT + ',' + THAI_FONT, Math.round(f.size * pop), CUP_W - 20);
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(15,10,40,0.85)';
        ctx.strokeText(f.text, x, y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, x, y);
        if (f.sub) {
          fitFont(ctx, f.sub, '700 italic', UI_FONT, Math.round(f.size * 0.6), CUP_W - 30);
          ctx.lineWidth = 4;
          ctx.strokeText(f.sub, x, y + f.size * 0.85);
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.fillText(f.sub, x, y + f.size * 0.85);
        }
      }
      ctx.globalAlpha = 1;

      drawTopStrip();

      // game over veil
      if (st.over) {
        const k = clamp(st.overT / 0.6, 0, 1);
        ctx.fillStyle = 'rgba(10,6,30,' + 0.55 * k + ')';
        ctx.fillRect(-SIDE_PAD, STRIP_Y - 12, CUP_W + SIDE_PAD * 2, CUP_H - STRIP_Y + 30);
        ctx.globalAlpha = k;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 34px ' + UI_FONT;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.strokeText('🍜 Cup Overflow!', CUP_W / 2, CUP_H * 0.36);
        ctx.fillStyle = '#fecaca';
        ctx.fillText('🍜 Cup Overflow!', CUP_W / 2, CUP_H * 0.36);
        ctx.font = '800 22px ' + UI_FONT;
        ctx.fillStyle = '#ffffff';
        ctx.fillText('Score ' + st.score + (st.score >= highScore && st.score > 0 ? '  🏆 NEW BEST!' : '  · Best ' + highScore), CUP_W / 2, CUP_H * 0.36 + 44);
        if (st.bahtEarned > 0) {
          ctx.fillStyle = '#fde047';
          ctx.fillText('+฿' + st.bahtEarned + ' earned', CUP_W / 2, CUP_H * 0.36 + 78);
        }
        ctx.globalAlpha = 1;
      }

      if (st.flash > 0) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = st.flash * 0.45;
        ctx.fillStyle = st.flashColor;
        ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
        ctx.globalAlpha = 1;
      }
    }

    // ------------------------------------------------------------------ loop
    function frame(ts) {
      if (destroyed) return;
      rafId = window.requestAnimationFrame(frame);
      const t = ts / 1000;
      let dt = lastT ? t - lastT : 1 / 60;
      lastT = t;
      if (dt > 0.25) dt = 1 / 60; // tab was hidden — don't lurch
      dt = Math.min(dt, MAX_DT);
      if (!paused) update(dt);
      render();
    }

    // ----------------------------------------------------------------- input
    let pointerActive = false;
    let activePointerId = null;

    function toWorldX(clientX) {
      const rect = canvasEl.getBoundingClientRect();
      return (clientX - rect.left - offX) / scale;
    }
    function onPointerDown(e) {
      if (destroyed) return;
      if (e.button !== undefined && e.button > 0) return;
      pointerActive = true;
      activePointerId = e.pointerId;
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
      st.aimX = toWorldX(e.clientX);
      if (st.held) st.aimX = clampAim(st.aimX);
      if (e.cancelable) e.preventDefault();
    }
    function onPointerMove(e) {
      if (destroyed) return;
      if (pointerActive && e.pointerId !== activePointerId) return;
      if (!pointerActive && e.pointerType !== 'mouse') return;
      st.aimX = toWorldX(e.clientX);
      if (st.held) st.aimX = clampAim(st.aimX);
    }
    function onPointerUp(e) {
      if (destroyed || !pointerActive || e.pointerId !== activePointerId) return;
      pointerActive = false;
      activePointerId = null;
      try { canvasEl.releasePointerCapture(e.pointerId); } catch (_) { /* noop */ }
      st.aimX = toWorldX(e.clientX);
      if (st.held) st.aimX = clampAim(st.aimX);
      drop();
      if (e.cancelable) e.preventDefault();
    }
    function onPointerCancel() { pointerActive = false; activePointerId = null; }

    const keys = { left: false, right: false };
    let keyTimer = 0;
    function onKeyDown(e) {
      if (destroyed || !canvasEl.isConnected) return;
      const tg = e.target && e.target.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = true; e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter' || e.key === 's' || e.key === 'S') {
        if (!e.repeat) drop();
        e.preventDefault();
      }
    }
    function onKeyUp(e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    }
    keyTimer = window.setInterval(() => {
      if (destroyed || paused || !st || st.over) return;
      const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dir) st.aimX = clampAim(st.aimX + dir * 7);
    }, 16);

    function onVisibility() { if (document.hidden) lastT = 0; }

    canvasEl.addEventListener('pointerdown', onPointerDown);
    canvasEl.addEventListener('pointermove', onPointerMove);
    canvasEl.addEventListener('pointerup', onPointerUp);
    canvasEl.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', onVisibility);

    let ro = null;
    if (typeof window.ResizeObserver === 'function') {
      ro = new window.ResizeObserver(() => resize());
      try { ro.observe(canvasEl); } catch (_) { ro = null; }
    }
    const onWinResize = () => resize();
    if (!ro) window.addEventListener('resize', onWinResize);

    // Thai webfonts may land after first paint — re-bake text sprites once they do.
    let fontTimer = window.setTimeout(() => { if (!destroyed) buildSprites(); }, 1200);
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(() => { if (!destroyed) buildSprites(); }).catch(() => {});
    }

    // ----------------------------------------------------------------- start
    st = newState();
    st.held = { tier: nextSpawnTier() };
    resize();
    pushHud(true);
    rafId = window.requestAnimationFrame(frame);

    const controller = {
      destroy() {
        if (destroyed) return;
        if (st && st.score > highScore) { highScore = st.score; writeBest(highScore); }
        destroyed = true;
        window.cancelAnimationFrame(rafId);
        window.clearInterval(keyTimer);
        window.clearTimeout(fontTimer);
        canvasEl.removeEventListener('pointerdown', onPointerDown);
        canvasEl.removeEventListener('pointermove', onPointerMove);
        canvasEl.removeEventListener('pointerup', onPointerUp);
        canvasEl.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', onWinResize);
        document.removeEventListener('visibilitychange', onVisibility);
        if (ro) { try { ro.disconnect(); } catch (_) { /* noop */ } }
        canvasEl.style.touchAction = originalTouchAction;
        phys.clear();
        sprites = [];
        bgCanvas = fgCanvas = null;
      },
      resize,
      setMuted(v) { muted = !!v; },
      setPaused(v) { paused = !!v; lastT = 0; },
      restart,
      useShake,
      drop,
      getState() {
        return {
          score: st.score, highScore, combo: st.combo, merges: st.merges, maxTierReached: st.maxTier,
          bahtEarned: st.bahtEarned, orbs: phys.orbs.length, over: st.over, dangerPct: st.dangerPct,
          heldTier: st.held ? st.held.tier : null,
          meaning: st.meaning ? { tier: st.meaning.tier, thai: TIERS[st.meaning.tier].say, en: TIERS[st.meaning.tier].sayEn, t: st.meaning.t } : null
        };
      }
    };
    return controller;
  }

  window.KhrapFlowGameSuika = {
    mount,
    TIERS,
    SHAKE_COST,
    _internals: { createCupPhysics, CUP_W, CUP_H, HOLD_Y, DANGER_Y }
  };
})();
