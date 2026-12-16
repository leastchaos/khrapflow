/* ==========================================================================
   KhrapFlow — Standalone Offline-Capable Conversational Male Thai PWA
   - Strictly relative paths (./) for GitHub Pages subpath & local LAN hosting
   - Auto-fallback Standalone localStorage FSRS engine (zero server required)
   - Live Web Audio API Covered-Only OLED Sleep Player (gapless rain + ducking)
   - 3-Tier Speech Judge (Record A/B + Free th-TH + On-Demand Gemini 3.8 Flash)
   - Custom Trip Pack generator (localStorage) + Import/Export JSON backup
   Zero external CDN dependencies. Zero hardcoded API keys.
   ========================================================================== */

'use strict';

(() => {
  const PREFS_KEY = 'khrapflow_prefs_v1';
  const PROGRESS_KEY = 'khrapflow_progress_v1';
  const CUSTOM_MISSIONS_KEY = 'khrapflow_custom_missions_v1';
  const GEMINI_KEY_STORAGE = 'khrapflow_gemini_key';

  // Verified live Gemini Flash multimodal audio models (fallback order)
  const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3-flash-preview'];

  const DEFAULT_PREFS = {
    autoPlay: true,
    showThai: false,
    pauseTimer: true,
    slowNew: false,
    audioOnly: false,
    uploadGdrive: false,
    playerMode: 'video',
    sleepTimer: 'full', // 'full' | '15' | '30' | 'loop'
    rainVol: 48,        // 0..100
    oledDim: 72,        // 20..100
  };

  const TONE_META = {
    mid:     { label: 'mid',     mark: '─', path: 'M 3 11 L 29 11' },
    low:     { label: 'low',     mark: '╲', path: 'M 3 13 Q 15 17 29 17' },
    falling: { label: 'falling', mark: '⌃', path: 'M 3 10 Q 13 2 20 10 L 29 18' },
    high:    { label: 'high',    mark: '╱', path: 'M 3 14 Q 16 10 29 4' },
    rising:  { label: 'rising',  mark: '⌄', path: 'M 3 12 Q 13 19 20 12 L 29 4' },
  };

  // ---- Application State ----
  let prefs = loadJsonStorage(PREFS_KEY, DEFAULT_PREFS);
  let backendMode = 'standalone'; // 'server' | 'standalone'
  let baseCurriculum = null;
  let appState = null;
  let phraseMap = new Map();
  let moduleMap = new Map();
  let activeTab = 'practice';
  let activeTrackFilter = 'all';
  const expandedMissionIds = new Set();

  // ---- Drill Session State ----
  let session = null;
  let cardState = null;
  let isSubmittingReview = false;

  // ---- Local Server Nightly Polling (server mode only) ----
  let nightlyPollTimer = null;

  // ---- Drill Audio & Timers ----
  const audioEl = new Audio();
  audioEl.preload = 'auto';
  let activeAudioBtn = null;
  let shadowTimer = null;
  let shadowActive = false;
  let recallInterval = null;

  // ---- Tier 1: Voice Recorder (MediaRecorder) ----
  let mediaRecorder = null;
  let mediaStream = null;
  let recChunks = [];
  let recTimerInterval = null;
  let recStartTs = 0;
  let isRecording = false;
  const userVoiceAudio = new Audio();

  // ---- Tier 2: Web Speech Recognition (th-TH) ----
  let recognition = null;
  let micListening = false;

  // ---- Live OLED Sleep Player State (Web Audio API) ----
  const sleepCtx = {
    active: false,
    paused: false,
    runToken: 0,
    audioCtx: null,
    masterGain: null,
    rainGain: null,
    voiceGain: null,
    rainSource: null,
    rainBuffer: null,
    activeVoiceSource: null,
    bufferCache: new Map(),
    items: [],
    itemIndex: 0,
    startedAt: 0,
    deadlineAt: null,
    timerInterval: null,
    wakeLock: null,
    inFadeTail: false,
  };

  // ---- DOM Helpers ----
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const dom = {
    globalAlert: $('#global-alert'),
    streakBadge: $('#streak-badge'),
    desktopSleepDot: $('#desktop-sleep-dot'),
    mobileSleepDot: $('#mobile-sleep-dot'),

    // Practice Home
    heroHeadline: $('#hero-headline'),
    heroSubcopy: $('#hero-subcopy'),
    dailySprintMeta: $('#daily-sprint-meta'),
    btnStartDaily: $('#btn-start-daily'),
    btnStartWeak: $('#btn-start-weak'),
    btnStartDialogue: $('#btn-start-dialogue'),
    pillWeakCount: $('#pill-weak-count'),
    kpiCovered: $('#kpi-covered'),
    kpiTotal: $('#kpi-total'),
    kpiCoveredBar: $('#kpi-covered-bar'),
    kpiDue: $('#kpi-due'),
    kpiWeak: $('#kpi-weak'),
    kpiSleepCard: $('#kpi-sleep-card'),
    kpiSleepStatus: $('#kpi-sleep-status'),
    kpiSleepSub: $('#kpi-sleep-sub'),
    nextMissionContainer: $('#next-mission-container'),
    toneLegendGrid: $('#tone-legend-grid'),

    // Missions
    missionsList: $('#missions-list'),
    btnOpenCustomPack: $('#btn-open-custom-pack'),

    // Sleep Tab
    sleepEmptyState: $('#sleep-empty-state'),
    sleepReadyContent: $('#sleep-ready-content'),
    btnSleepStartDrill: $('#btn-sleep-start-drill'),
    sleepPhraseCount: $('#sleep-phrase-count'),
    sleepEstDuration: $('#sleep-est-duration'),
    sleepTimerChips: $('#sleep-timer-chips'),
    btnStartLiveSleep: $('#btn-start-live-sleep'),
    localNightlyRenderBox: $('#local-nightly-render-box'),
    optAudioOnly: $('#opt-audio-only'),
    optUploadGdrive: $('#opt-upload-gdrive'),
    sleepFormatDesc: $('#sleep-format-desc'),
    btnGenerateNightly: $('#btn-generate-nightly'),
    nightlyProgressBox: $('#nightly-progress-box'),
    nightlyStageText: $('#nightly-stage-text'),
    nightlyPctText: $('#nightly-pct-text'),
    nightlyProgressFill: $('#nightly-progress-fill'),
    nightlyErrorBox: $('#nightly-error-box'),
    sleepBucketsContainer: $('#sleep-buckets-container'),
    nightlyPlayerCard: $('#nightly-player-card'),
    playerMetaTitle: $('#player-meta-title'),
    playerModeSwitch: $('#player-mode-switch'),
    playerMediaSlot: $('#player-media-slot'),
    playerDownloads: $('#player-downloads'),

    // OLED Live Sleep Overlay
    sleepOverlay: $('#sleep-overlay'),
    sleepOledContent: $('#sleep-oled-content'),
    oledPassLabel: $('#oled-pass-label'),
    oledTimerDisplay: $('#oled-timer-display'),
    btnExitSleep: $('#btn-exit-sleep'),
    oledCueStage: $('#oled-cue-stage'),
    oledDialogueBox: $('#oled-dialogue-box'),
    oledRomanization: $('#oled-romanization'),
    oledTones: $('#oled-tones'),
    oledEnglish: $('#oled-english'),
    oledGloss: $('#oled-gloss'),
    oledThai: $('#oled-thai'),
    oledItemCounter: $('#oled-item-counter'),
    oledProgressFill: $('#oled-progress-fill'),
    oledCoveredBadge: $('#oled-covered-badge'),
    btnOledPrev: $('#btn-oled-prev'),
    btnOledPlayPause: $('#btn-oled-playpause'),
    iconOledPause: $('#icon-oled-pause'),
    iconOledPlay: $('#icon-oled-play'),
    btnOledNext: $('#btn-oled-next'),
    sliderRainVol: $('#slider-rain-vol'),
    valRainVol: $('#val-rain-vol'),
    sliderOledDim: $('#slider-oled-dim'),
    valOledDim: $('#val-oled-dim'),
    oledTimerPills: $('#oled-timer-pills'),

    // Settings
    runtimeModeBadge: $('#runtime-mode-badge'),
    prefAutoplay: $('#pref-autoplay'),
    prefShowThai: $('#pref-show-thai'),
    prefPauseTimer: $('#pref-pause-timer'),
    prefSlowNew: $('#pref-slow-new'),
    geminiKeyStatus: $('#gemini-key-status'),
    inputGeminiKey: $('#input-gemini-key'),
    btnToggleKeyVis: $('#btn-toggle-key-vis'),
    btnSaveGeminiKey: $('#btn-save-gemini-key'),
    btnClearGeminiKey: $('#btn-clear-gemini-key'),
    btnExportProgress: $('#btn-export-progress'),
    btnImportProgress: $('#btn-import-progress'),
    importProgressInput: $('#import-progress-input'),
    btnResetProgress: $('#btn-reset-progress'),

    // Session Overlay
    sessionOverlay: $('#session-overlay'),
    btnCloseSession: $('#btn-close-session'),
    sessionProgressFill: $('#session-progress-fill'),
    sessionCounter: $('#session-counter'),
    sessionStage: $('#session-stage'),

    // Custom Trip Pack Modal
    customPackModal: $('#custom-pack-modal'),
    btnCloseCustomPack: $('#btn-close-custom-pack'),
    btnCancelCustomPack: $('#btn-cancel-custom-pack'),
    customPackNoKey: $('#custom-pack-nokey'),
    btnGotoKeySettings: $('#btn-goto-key-settings'),
    customPackTopic: $('#custom-pack-topic'),
    customPackTrack: $('#custom-pack-track'),
    customPackStatus: $('#custom-pack-status'),
    btnGenerateCustomPack: $('#btn-generate-custom-pack'),

    // Reset Modal & Toast
    confirmModal: $('#confirm-modal'),
    btnModalCancel: $('#btn-modal-cancel'),
    btnModalConfirm: $('#btn-modal-confirm'),
    toastRegion: $('#toast-region'),
  };

  // ========================================================================
  // Storage & General Utilities
  // ========================================================================

  function loadJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return Array.isArray(fallback) ? [...fallback] : { ...fallback };
      const parsed = JSON.parse(raw);
      if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
        return { ...fallback, ...parsed };
      }
      return parsed;
    } catch {
      return Array.isArray(fallback) ? [...fallback] : { ...fallback };
    }
  }

  function saveJsonStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota or private mode issues
    }
  }

  function savePrefs() {
    saveJsonStorage(PREFS_KEY, prefs);
  }

  function getGeminiKey() {
    try {
      return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
    } catch {
      return '';
    }
  }

  function setGeminiKey(key) {
    try {
      const cleaned = String(key || '').trim();
      if (cleaned) localStorage.setItem(GEMINI_KEY_STORAGE, cleaned);
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch {
      // Ignore
    }
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    dom.toastRegion.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function showGlobalAlert(msg) {
    if (!msg) {
      dom.globalAlert.classList.add('hidden');
      dom.globalAlert.textContent = '';
      return;
    }
    dom.globalAlert.textContent = msg;
    dom.globalAlert.classList.remove('hidden');
  }

  function localDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function isSameLocalDay(isoStr, targetDateKey = localDateKey()) {
    if (!isoStr) return false;
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return false;
    return localDateKey(d) === targetDateKey;
  }

  function formatDuration(sec) {
    if (!Number.isFinite(sec) || sec <= 0) return '0 min';
    const mins = Math.floor(sec / 60);
    const rem = Math.round(sec % 60);
    if (mins === 0) return `${rem}s`;
    if (rem === 0) return `${mins} min`;
    return `${mins}m ${String(rem).padStart(2, '0')}s`;
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function formatDateTime(iso) {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function normalizeRelativeUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url) || url.startsWith('blob:') || url.startsWith('data:')) {
      return url;
    }
    if (url.startsWith('./') || url.startsWith('../')) return url;
    if (url.startsWith('/')) return `.${url}`;
    return `./${url}`;
  }

  function isLocalHostEnv() {
    const h = location.hostname || '';
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '[::1]' ||
      /^192\.168\./.test(h) ||
      /^10\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
      h.endsWith('.local')
    );
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && (data.error || data.detail || data.message)) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function shuffleArray(arr) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // ========================================================================
  // 5-Tone Visual Contour Helpers
  // ========================================================================

  function normalizeTone(tone) {
    const t = String(tone || 'mid').toLowerCase().trim();
    return TONE_META[t] ? t : 'mid';
  }

  function renderToneSvg(tone, width = 30, height = 18) {
    const meta = TONE_META[normalizeTone(tone)];
    return `<svg viewBox="0 0 32 22" width="${width}" height="${height}" fill="none" aria-hidden="true">
      <path d="${meta.path}" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  function renderToneLegend() {
    const order = ['mid', 'low', 'falling', 'high', 'rising'];
    dom.toneLegendGrid.innerHTML = order
      .map((t) => {
        const meta = TONE_META[t];
        return `<div class="tone-key-item tone-${t}">
          ${renderToneSvg(t, 28, 16)}
          <span class="tone-key-name">${meta.label}</span>
          <span class="tone-key-mark">${meta.mark}</span>
        </div>`;
      })
      .join('');
  }

  function renderSyllableStrip(syllables) {
    if (!Array.isArray(syllables) || syllables.length === 0) return '';
    return `<div class="tone-strip" aria-label="5-tone syllable contours">
      ${syllables
        .map((s) => {
          const t = normalizeTone(s.tone);
          const meta = TONE_META[t];
          return `<div class="syllable-pill tone-${t}" title="${esc(s.text)} — ${meta.label} tone">
            <span class="syllable-text">${esc(s.text)}</span>
            ${renderToneSvg(t, 28, 15)}
            <span class="syllable-tone-meta">${meta.mark} ${meta.label}</span>
          </div>`;
        })
        .join('')}
    </div>`;
  }

  // ========================================================================
  // Custom Missions Storage & Merged Curriculum
  // ========================================================================

  function loadCustomMissions() {
    const data = loadJsonStorage(CUSTOM_MISSIONS_KEY, { modules: [], phrases: [] });
    if (!Array.isArray(data.modules)) data.modules = [];
    if (!Array.isArray(data.phrases)) data.phrases = [];
    return data;
  }

  function saveCustomMissions(data) {
    saveJsonStorage(CUSTOM_MISSIONS_KEY, data);
  }

  function buildMergedCurriculum(base) {
    const custom = loadCustomMissions();
    const baseModules = (base && Array.isArray(base.modules)) ? base.modules : [];
    const basePhrases = (base && Array.isArray(base.phrases)) ? base.phrases : [];
    return {
      ...(base || { version: 1, app_name: 'KhrapFlow' }),
      modules: [...baseModules, ...custom.modules],
      phrases: [...basePhrases, ...custom.phrases],
    };
  }

  function deleteCustomMission(moduleId) {
    const custom = loadCustomMissions();
    custom.modules = custom.modules.filter((m) => m.id !== moduleId);
    custom.phrases = custom.phrases.filter((p) => p.module_id !== moduleId);
    saveCustomMissions(custom);
    showToast('Custom trip pack removed.', 'info');
    refreshState(true);
  }

  // ========================================================================
  // Standalone Client-Side FSRS Engine & Strictly Covered-Only Sleep Planner
  // ========================================================================

  function loadStandaloneProgress() {
    const data = loadJsonStorage(PROGRESS_KEY, {
      cards: {},
      streak_days: 0,
      last_active_date: null,
    });
    if (!data.cards || typeof data.cards !== 'object') data.cards = {};
    return data;
  }

  function saveStandaloneProgress(prog) {
    saveJsonStorage(PROGRESS_KEY, prog);
  }

  function isCardWeak(prog) {
    if (!prog || !prog.covered) return false;
    return prog.last_rating === 'again' || prog.last_rating === 'hard' || (prog.lapses || 0) > 0;
  }

  function isCardDue(prog, nowMs = Date.now()) {
    if (!prog || !prog.covered) return false;
    if (!prog.due_at) return true;
    const dueMs = new Date(prog.due_at).getTime();
    return Number.isNaN(dueMs) || dueMs <= nowMs;
  }

  function computeStandaloneStatsAndPreview(curriculum, progress) {
    const phrases = (curriculum && curriculum.phrases) || [];
    const cards = (progress && progress.cards) || {};
    const nowMs = Date.now();
    const todayKey = localDateKey();

    let coveredCount = 0;
    let dueCount = 0;
    let weakCount = 0;
    let todayCoveredCount = 0;

    const weakItems = [];
    const todayItems = [];
    const reviewItems = [];

    // STRICT COVERED-ONLY INVARIANT: iterate phrases and ONLY include prog.covered === true
    for (const p of phrases) {
      const prog = cards[p.id];
      if (!prog || !prog.covered) continue;

      coveredCount += 1;
      const weak = isCardWeak(prog);
      const due = isCardDue(prog, nowMs);
      const reviewedToday = isSameLocalDay(prog.last_reviewed_at, todayKey) || isSameLocalDay(prog.covered_at, todayKey);

      if (due) dueCount += 1;
      if (weak) weakCount += 1;
      if (isSameLocalDay(prog.covered_at, todayKey)) todayCoveredCount += 1;

      const summary = {
        id: p.id,
        english: p.english,
        romanization: p.romanization,
        thai: p.thai,
        module_id: p.module_id,
        track: p.track,
        last_rating: prog.last_rating || 'good',
      };

      if (weak) {
        weakItems.push({ summary, sortKey: prog.last_reviewed_at || '' });
      } else if (reviewedToday) {
        todayItems.push({ summary, sortKey: prog.last_reviewed_at || '' });
      } else {
        reviewItems.push({ summary, due, sortKey: prog.due_at || prog.last_reviewed_at || '' });
      }
    }

    reviewItems.sort((a, b) => {
      if (a.due !== b.due) return a.due ? -1 : 1;
      return String(a.sortKey).localeCompare(String(b.sortKey));
    });

    const weakBucket = weakItems.map((x) => x.summary);
    const todayBucket = todayItems.map((x) => x.summary);
    const reviewBucket = reviewItems.map((x) => x.summary);
    const totalSleepPhrases = weakBucket.length + todayBucket.length + reviewBucket.length;

    // Estimate duration for 3 passes + 3m rain tail
    const estMinutes = totalSleepPhrases > 0
      ? Math.max(4, Math.round((totalSleepPhrases * 34 + weakBucket.length * 14 + 180) / 60))
      : 0;

    return {
      stats: {
        covered_count: coveredCount,
        total_count: phrases.length,
        due_count: dueCount,
        weak_count: weakCount,
        today_covered_count: todayCoveredCount,
        streak_days: progress.streak_days || 0,
      },
      nightly_preview: {
        ready: totalSleepPhrases > 0,
        phrase_count: totalSleepPhrases,
        estimated_minutes: estMinutes,
        buckets: {
          weak: weakBucket,
          today: todayBucket,
          review: reviewBucket,
        },
        latest_output: null,
      },
    };
  }

  function applyStandaloneReview(phraseId, rating, drillType, spokeAloud) {
    const prog = loadStandaloneProgress();
    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = localDateKey(now);

    // Update daily streak
    if (prog.last_active_date !== todayKey) {
      if (prog.last_active_date) {
        const prev = new Date(`${prog.last_active_date}T00:00:00`);
        const curr = new Date(`${todayKey}T00:00:00`);
        const diffDays = Math.round((curr - prev) / 86400000);
        prog.streak_days = diffDays === 1 ? (prog.streak_days || 0) + 1 : 1;
      } else {
        prog.streak_days = 1;
      }
      prog.last_active_date = todayKey;
    }

    const existing = prog.cards[phraseId] || {
      covered: false,
      covered_at: null,
      reps: 0,
      lapses: 0,
      interval_days: 0,
      ease: 2.5,
      due_at: null,
      last_rating: null,
      last_reviewed_at: null,
      spoke_count: 0,
      listen_correct: 0,
      listen_total: 0,
    };

    let reps = existing.reps || 0;
    let lapses = existing.lapses || 0;
    let ease = existing.ease || 2.5;
    let intervalDays = existing.interval_days || 0;
    let dueMs = now.getTime();

    if (rating === 'again') {
      lapses += 1;
      reps = 0;
      ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
      intervalDays = 0.01;
      dueMs = now.getTime() + 10 * 60 * 1000; // 10 min
    } else if (rating === 'hard') {
      reps += 1;
      ease = Math.max(1.3, Number((ease - 0.15).toFixed(2)));
      intervalDays = reps === 1 ? 0.5 : Math.max(0.5, Number((intervalDays * 1.2).toFixed(2)));
      dueMs = now.getTime() + intervalDays * 86400000;
    } else if (rating === 'easy') {
      reps += 1;
      ease = Math.min(3.0, Number((ease + 0.15).toFixed(2)));
      intervalDays = reps === 1 ? 3 : Math.max(4, Number((intervalDays * ease * 1.3).toFixed(1)));
      dueMs = now.getTime() + intervalDays * 86400000;
    } else {
      // good
      reps += 1;
      intervalDays = reps === 1 ? 1 : (reps === 2 ? 3 : Number((intervalDays * ease).toFixed(1)));
      dueMs = now.getTime() + intervalDays * 86400000;
    }

    const updated = {
      ...existing,
      covered: true,
      covered_at: existing.covered_at || nowIso,
      reps,
      lapses,
      ease,
      interval_days: intervalDays,
      due_at: new Date(dueMs).toISOString(),
      last_rating: rating,
      last_reviewed_at: nowIso,
      spoke_count: (existing.spoke_count || 0) + (spokeAloud ? 1 : 0),
      listen_total: (existing.listen_total || 0) + (drillType === 'listen_tap' ? 1 : 0),
      listen_correct: (existing.listen_correct || 0) + (drillType === 'listen_tap' && rating !== 'again' ? 1 : 0),
    };

    prog.cards[phraseId] = updated;
    saveStandaloneProgress(prog);

    const curriculum = appState.curriculum;
    const computed = computeStandaloneStatsAndPreview(curriculum, prog);
    return {
      card_progress: updated,
      stats: computed.stats,
      nightly_preview: computed.nightly_preview,
    };
  }

  function makeAudioForPhrase(phrase) {
    if (phrase.is_custom) {
      return { slow_url: null, natural_url: null, prompt_url: null, is_custom: true };
    }
    return {
      slow_url: `./audio/${phrase.id}_slow.mp3`,
      natural_url: `./audio/${phrase.id}_nat.mp3`,
      prompt_url: phrase.dialogue_prompt ? `./audio/${phrase.id}_prompt.mp3` : null,
      is_custom: false,
    };
  }

  function buildStandaloneSession(mode, moduleId = null, limit = 12) {
    const curriculum = appState.curriculum;
    const phrases = (curriculum && curriculum.phrases) || [];
    const cardsMap = (appState.progress && appState.progress.cards) || {};
    const nowMs = Date.now();

    let selected = [];

    if (mode === 'mission' && moduleId) {
      const modPhrases = phrases.filter((p) => p.module_id === moduleId);
      const weak = modPhrases.filter((p) => isCardWeak(cardsMap[p.id]));
      const uncovered = modPhrases.filter((p) => !cardsMap[p.id] || !cardsMap[p.id].covered);
      const due = modPhrases.filter((p) => cardsMap[p.id] && cardsMap[p.id].covered && !isCardWeak(cardsMap[p.id]) && isCardDue(cardsMap[p.id], nowMs));
      const rest = modPhrases.filter((p) => !weak.includes(p) && !uncovered.includes(p) && !due.includes(p));
      selected = [...weak, ...due, ...uncovered, ...rest].slice(0, limit);
    } else if (mode === 'weak') {
      selected = phrases.filter((p) => isCardWeak(cardsMap[p.id])).slice(0, limit);
    } else if (mode === 'dialogue') {
      const withDialogue = phrases.filter((p) => Boolean(p.dialogue_prompt));
      const weak = withDialogue.filter((p) => isCardWeak(cardsMap[p.id]));
      const due = withDialogue.filter((p) => cardsMap[p.id]?.covered && !weak.includes(p) && isCardDue(cardsMap[p.id], nowMs));
      const uncovered = withDialogue.filter((p) => !cardsMap[p.id]?.covered);
      const coveredRest = withDialogue.filter((p) => cardsMap[p.id]?.covered && !weak.includes(p) && !due.includes(p));
      selected = [...weak, ...due, ...uncovered, ...coveredRest].slice(0, limit);
    } else {
      // daily smart mix: weak + due + next i+1 uncovered phrases
      const weak = phrases.filter((p) => isCardWeak(cardsMap[p.id]));
      const due = phrases.filter((p) => cardsMap[p.id]?.covered && !weak.includes(p) && isCardDue(cardsMap[p.id], nowMs));
      const uncovered = phrases.filter((p) => !cardsMap[p.id]?.covered);
      const coveredRest = phrases.filter((p) => cardsMap[p.id]?.covered && !weak.includes(p) && !due.includes(p));
      const seen = new Set();
      for (const p of [...weak, ...due, ...uncovered, ...coveredRest]) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        selected.push(p);
        if (selected.length >= limit) break;
      }
    }

    const cards = selected.map((phrase, idx) => {
      const prog = cardsMap[phrase.id];
      const isNew = !(prog && prog.covered);
      let drillType = 'listen_tap';
      if (mode === 'dialogue') {
        drillType = phrase.dialogue_prompt ? 'dialogue_reply' : 'speak_recall';
      } else {
        // Interleave all 3 drill types so every sprint trains ear, 2-turn dialogue, and active speech
        const slot = idx % 3;
        if (slot === 0) {
          drillType = phrase.is_custom ? 'speak_recall' : 'listen_tap';
        } else if (slot === 1) {
          drillType = phrase.dialogue_prompt ? 'dialogue_reply' : 'speak_recall';
        } else {
          drillType = 'speak_recall';
        }
      }

      const choices = drillType === 'listen_tap'
        ? shuffleArray([...new Set([phrase.english, ...(phrase.distractors_en || [])])].filter(Boolean).slice(0, 4))
        : [];

      return {
        phrase,
        drill_type: drillType,
        choices_en: choices,
        is_new: isNew,
        audio: makeAudioForPhrase(phrase),
      };
    });

    return {
      session_id: `local_${Date.now()}`,
      mode,
      cards,
    };
  }

  // ========================================================================
  // Drill Audio Player + Browser Speech Synthesis Fallback (for Custom Packs)
  // ========================================================================

  function clearPlayingIndicator() {
    if (activeAudioBtn) {
      activeAudioBtn.classList.remove('playing');
      activeAudioBtn = null;
    }
    $$('.playing').forEach((el) => el.classList.remove('playing'));
  }

  function stopBrowserTts() {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  function speakBrowserThai(text, rate = 0.92, triggerEl = null, onEnded = null) {
    stopAudio();
    if (!('speechSynthesis' in window) || !text) {
      if (typeof onEnded === 'function') onEnded();
      return;
    }
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'th-TH';
      utter.rate = rate;
      if (triggerEl) {
        activeAudioBtn = triggerEl;
        triggerEl.classList.add('playing');
      }
      utter.onend = () => {
        clearPlayingIndicator();
        if (typeof onEnded === 'function') onEnded();
      };
      utter.onerror = () => {
        clearPlayingIndicator();
        if (typeof onEnded === 'function') onEnded();
      };
      window.speechSynthesis.speak(utter);
    } catch {
      clearPlayingIndicator();
      if (typeof onEnded === 'function') onEnded();
    }
  }

  function stopAudio() {
    shadowActive = false;
    if (shadowTimer) {
      clearTimeout(shadowTimer);
      shadowTimer = null;
    }
    audioEl.onended = null;
    audioEl.onerror = null;
    try {
      audioEl.pause();
      audioEl.currentTime = 0;
    } catch {
      // Ignore
    }
    try {
      userVoiceAudio.pause();
      userVoiceAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    stopBrowserTts();
    clearPlayingIndicator();
  }

  function playUrl(url, triggerEl = null, onEnded = null, fallbackThaiText = null, fallbackRate = 0.92) {
    if (!url) {
      if (fallbackThaiText) {
        speakBrowserThai(fallbackThaiText, fallbackRate, triggerEl, onEnded);
      }
      return;
    }
    const resolved = normalizeRelativeUrl(url);
    stopAudio();
    if (triggerEl) {
      activeAudioBtn = triggerEl;
      triggerEl.classList.add('playing');
    }
    audioEl.src = resolved;
    audioEl.onended = () => {
      clearPlayingIndicator();
      if (typeof onEnded === 'function') onEnded();
    };
    audioEl.onerror = () => {
      clearPlayingIndicator();
      if (fallbackThaiText) {
        speakBrowserThai(fallbackThaiText, fallbackRate, triggerEl, onEnded);
      }
    };
    const p = audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => clearPlayingIndicator());
    }
  }

  function startShadowLoop(slowUrl, naturalUrl, triggerEl, fallbackThai = null) {
    stopAudio();
    shadowActive = true;
    const first = slowUrl || naturalUrl;
    const second = naturalUrl || slowUrl;

    playUrl(first, triggerEl, () => {
      if (!shadowActive) return;
      if (triggerEl) triggerEl.classList.add('playing');
      showToast('Repeat out loud...', 'info');
      shadowTimer = setTimeout(() => {
        if (!shadowActive) return;
        playUrl(second, triggerEl, () => {
          shadowActive = false;
        }, fallbackThai, 0.95);
      }, 2200);
    }, fallbackThai, 0.78);
  }

  // ========================================================================
  // Pimsleur 3-Second Recall Beat Timer
  // ========================================================================

  function stopRecallTimer() {
    if (recallInterval) {
      clearInterval(recallInterval);
      recallInterval = null;
    }
  }

  function startRecallTimer() {
    stopRecallTimer();
    if (!prefs.pauseTimer) return;

    const totalMs = 3000;
    const start = Date.now();
    if (cardState) {
      cardState.recallPct = 0;
      cardState.recallText = 'Speak aloud · 3s';
    }

    const tick = () => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / totalMs) * 100);
      const rem = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
      const text = elapsed >= totalMs ? 'Ready — tap Reveal & Compare' : `Speak aloud · ${rem}s`;
      if (cardState) {
        cardState.recallPct = pct;
        cardState.recallText = text;
      }
      const fillEl = $('#recall-beat-fill');
      const textEl = $('#recall-beat-text');
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (textEl) textEl.textContent = text;
      if (elapsed >= totalMs) stopRecallTimer();
    };

    tick();
    recallInterval = setInterval(tick, 60);
  }

  // ========================================================================
  // 3-Tier Speech Judging (Tier 1 Record A/B, Tier 2 th-TH, Tier 3 Gemini)
  // ========================================================================

  function cleanupCardRecording() {
    stopRecording(true);
    if (cardState && cardState.recordingUrl) {
      try {
        URL.revokeObjectURL(cardState.recordingUrl);
      } catch {
        // Ignore
      }
      cardState.recordingUrl = null;
      cardState.recordingBlob = null;
    }
  }

  function stopRecording(discard = false) {
    if (recTimerInterval) {
      clearInterval(recTimerInterval);
      recTimerInterval = null;
    }
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try {
        if (discard) mediaRecorder.onstop = null;
        mediaRecorder.stop();
      } catch {
        // Ignore
      }
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    isRecording = false;
  }

  function pickSupportedRecorderMime() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
  }

  async function toggleVoiceRecording() {
    if (!cardState) return;
    if (isRecording) {
      stopRecording(false);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      cardState.speechStatus = { text: 'Voice recorder unavailable in this browser — speak aloud & tap Reveal.', verdict: null };
      renderCurrentCard();
      return;
    }

    stopAudio();
    stopMic();
    cardState.spokeAloud = true;
    cardState.aiCoachResult = null;
    cardState.aiCoachError = null;

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedRecorderMime();
      recChunks = [];
      mediaRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };

      mediaRecorder.onstop = () => {
        if (mediaStream) {
          mediaStream.getTracks().forEach((t) => t.stop());
          mediaStream = null;
        }
        isRecording = false;
        if (recTimerInterval) {
          clearInterval(recTimerInterval);
          recTimerInterval = null;
        }
        if (recChunks.length > 0 && cardState) {
          if (cardState.recordingUrl) {
            try { URL.revokeObjectURL(cardState.recordingUrl); } catch {}
          }
          const finalMime = (mediaRecorder && mediaRecorder.mimeType) || mimeType || 'audio/webm';
          const blob = new Blob(recChunks, { type: finalMime });
          cardState.recordingBlob = blob;
          cardState.recordingUrl = URL.createObjectURL(blob);
          const durSec = Math.min(6, Math.max(0.4, (Date.now() - recStartTs) / 1000)).toFixed(1);
          cardState.speechStatus = { text: `Recorded ${durSec}s — tap Native → Me or ✨ AI Tone Coach`, verdict: null };
        }
        renderCurrentCard();
      };

      isRecording = true;
      recStartTs = Date.now();
      cardState.speechStatus = { text: 'Recording... 0.0s / 6.0s (tap to stop)', verdict: null };
      mediaRecorder.start();
      renderCurrentCard();

      recTimerInterval = setInterval(() => {
        const elapsed = (Date.now() - recStartTs) / 1000;
        const statusEl = $('#speech-status-line');
        if (statusEl) {
          statusEl.textContent = `Recording... ${Math.min(6, elapsed).toFixed(1)}s / 6.0s (tap to stop)`;
        }
        if (elapsed >= 6.0) {
          stopRecording(false);
        }
      }, 100);
    } catch {
      stopRecording(true);
      cardState.speechStatus = { text: 'Microphone permission denied — speak aloud & tap Reveal.', verdict: null };
      renderCurrentCard();
    }
  }

  function playUserRecording(triggerEl = null) {
    if (!cardState || !cardState.recordingUrl) return;
    stopAudio();
    if (triggerEl) {
      activeAudioBtn = triggerEl;
      triggerEl.classList.add('playing');
    }
    userVoiceAudio.src = cardState.recordingUrl;
    userVoiceAudio.onended = () => clearPlayingIndicator();
    userVoiceAudio.onerror = () => clearPlayingIndicator();
    const p = userVoiceAudio.play();
    if (p && typeof p.catch === 'function') p.catch(() => clearPlayingIndicator());
  }

  function playNativeThenMe(triggerEl) {
    if (!cardState || !cardState.recordingUrl) return;
    const audio = cardState.card.audio || {};
    const nativeUrl = audio.natural_url || audio.slow_url;
    const thaiText = cardState.card.phrase.thai;
    stopAudio();
    shadowActive = true;

    playUrl(nativeUrl, triggerEl, () => {
      if (!shadowActive) return;
      if (triggerEl) triggerEl.classList.add('playing');
      shadowTimer = setTimeout(() => {
        if (!shadowActive) return;
        shadowActive = false;
        playUserRecording(triggerEl);
      }, 360);
    }, thaiText, 0.94);
  }

  // ---- Tier 2: Built-in Free th-TH Speech Recognition ----
  function stopMic() {
    micListening = false;
    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort();
      } catch {
        // Ignore
      }
      recognition = null;
    }
    const btn = $('#btn-mic-check');
    if (btn) btn.classList.remove('listening');
  }

  function normalizeThaiText(s) {
    return String(s || '')
      .replace(/[\s\u200B.,!?'"()\-ๆ]/g, '')
      .trim();
  }

  function charOverlapScore(heard, target) {
    const a = normalizeThaiText(heard);
    const b = normalizeThaiText(target);
    if (!a || !b) return 0;
    if (a.includes(b) || b.includes(a)) return 1;
    // Bigram Dice coefficient + unigram fallback for short Thai words
    if (a.length < 3 || b.length < 3) {
      const setA = new Set(a.split(''));
      let hits = 0;
      for (const ch of b) if (setA.has(ch)) hits += 1;
      return hits / Math.max(1, b.length);
    }
    const bigrams = (str) => {
      const out = [];
      for (let i = 0; i < str.length - 1; i += 1) out.push(str.slice(i, i + 2));
      return out;
    };
    const ba = bigrams(a);
    const bb = bigrams(b);
    const counts = new Map();
    ba.forEach((g) => counts.set(g, (counts.get(g) || 0) + 1));
    let inter = 0;
    bb.forEach((g) => {
      const c = counts.get(g) || 0;
      if (c > 0) {
        inter += 1;
        counts.set(g, c - 1);
      }
    });
    return (2 * inter) / (ba.length + bb.length);
  }

  function toggleFreeThaiCheck(phrase) {
    if (!cardState) return;
    if (micListening) {
      stopMic();
      cardState.speechStatus = { text: 'th-TH check stopped.', verdict: null };
      renderCurrentCard();
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      cardState.spokeAloud = true;
      cardState.speechStatus = { text: 'Free th-TH check unsupported in this browser — use Record + A/B Compare!', verdict: null };
      renderCurrentCard();
      return;
    }

    stopAudio();
    stopRecording(true);
    cardState.spokeAloud = true;

    try {
      recognition = new SpeechRec();
      recognition.lang = 'th-TH';
      recognition.interimResults = false;
      recognition.maxAlternatives = 4;
      micListening = true;
      cardState.speechStatus = { text: 'Listening for Thai (th-TH)... speak now', verdict: null };
      renderCurrentCard();

      recognition.onresult = (event) => {
        const results = event.results && event.results[0];
        let bestText = '';
        let bestScore = 0;
        if (results) {
          for (let i = 0; i < results.length; i += 1) {
            const t = results[i].transcript || '';
            const sc = charOverlapScore(t, phrase.thai);
            if (sc >= bestScore) {
              bestScore = sc;
              bestText = t;
            }
          }
        }
        const pct = Math.round(bestScore * 100);
        let verdict = 'retry';
        let label = 'Try Again';
        if (bestScore >= 0.72) {
          verdict = 'pass';
          label = 'Pass';
        } else if (bestScore >= 0.40) {
          verdict = 'close';
          label = 'Close';
        }
        const heardNote = prefs.showThai && bestText ? ` (“${bestText}”)` : '';
        cardState.speechStatus = {
          text: `${pct}% match${heardNote}`,
          verdict: { cls: verdict, label },
        };
        stopMic();
        renderCurrentCard();
      };

      recognition.onerror = (event) => {
        const code = event && event.error;
        let msg = 'Free th-TH check unavailable — use Record + A/B Compare.';
        if (code === 'not-allowed' || code === 'service-not-allowed') msg = 'Mic permission blocked — speak aloud & tap Reveal.';
        else if (code === 'no-speech') msg = 'No speech detected — try again.';
        cardState.speechStatus = { text: msg, verdict: null };
        stopMic();
        renderCurrentCard();
      };

      recognition.onend = () => {
        if (micListening) {
          stopMic();
          renderCurrentCard();
        }
      };

      recognition.start();
    } catch {
      cardState.speechStatus = { text: 'Free th-TH check unavailable in this browser.', verdict: null };
      stopMic();
      renderCurrentCard();
    }
  }

  // ---- Tier 3: On-Demand Gemini Flash AI Tone Coach ----
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = String(reader.result || '');
        const idx = str.indexOf(',');
        resolve(idx >= 0 ? str.slice(idx + 1) : str);
      };
      reader.onerror = () => reject(new Error('Could not read audio blob'));
      reader.readAsDataURL(blob);
    });
  }

  function cleanAudioMime(mime) {
    const raw = String(mime || 'audio/webm').split(';')[0].trim().toLowerCase();
    return raw || 'audio/webm';
  }

  function extractJsonFromGeminiResponse(data) {
    const text =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts.map((p) => p.text || '').join('').trim();
    if (!text) throw new Error('Empty Gemini response');
    const cleaned = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '').trim();
    return JSON.parse(cleaned);
  }

  async function callGeminiJson(parts, temperature = 0.2) {
    const apiKey = getGeminiKey();
    if (!apiKey) {
      throw new Error('NO_KEY');
    }

    let lastErr = null;
    for (const model of GEMINI_MODELS) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature,
          },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        return extractJsonFromGeminiResponse(json);
      }

      let errMsg = `Gemini API error (${res.status})`;
      try {
        const errBody = await res.json();
        if (errBody && errBody.error && errBody.error.message) {
          errMsg = errBody.error.message;
        }
      } catch {
        // Ignore
      }
      lastErr = new Error(errMsg);
      // Retry fallback model only on 404/503
      if (res.status !== 404 && res.status !== 503) {
        throw lastErr;
      }
    }
    throw lastErr || new Error('Gemini request failed');
  }

  async function runAiToneCoach() {
    if (!cardState) return;
    const apiKey = getGeminiKey();
    if (!apiKey) {
      showToast('Add your personal Gemini key in Settings to use AI Tone Coach.', 'info');
      cardState.aiCoachError = 'No Gemini key saved yet. Open Settings → AI Tone Coach to add your device-only key.';
      renderCurrentCard();
      return;
    }
    if (!cardState.recordingBlob) {
      showToast('Tap 🎙️ Record first (1–6s), then tap ✨ AI Tone Coach.', 'info');
      cardState.aiCoachError = 'Record your voice first (🎙️ Record), then tap ✨ AI Tone Coach.';
      renderCurrentCard();
      return;
    }

    cardState.aiCoachLoading = true;
    cardState.aiCoachError = null;
    cardState.aiCoachResult = null;
    renderCurrentCard();

    try {
      const p = cardState.card.phrase;
      const base64Audio = await blobToBase64(cardState.recordingBlob);
      const mimeType = cleanAudioMime(cardState.recordingBlob.type);
      const expectedSyllables = (p.syllables || []).map((s) => `${s.text}(${s.tone})`).join(' ');

      const prompt = [
        'You are an expert Bangkok Thai pronunciation and tone coach for a male learner.',
        `Target phrase: Thai="${p.thai}", Romanization="${p.romanization}", English="${p.english}".`,
        `Expected 5-tone syllable targets: ${expectedSyllables}.`,
        'Listen carefully to the learner audio and judge their Thai tones, vowel lengths, and male politeness (khráp).',
        'Return strict JSON ONLY with this exact shape:',
        '{"score_10": <integer 1-10>, "verdict": "<short 2-4 word label like Natural Bangkok Flow | Watch 1 Tone | Retry Tones>", "syllables": [{"text": "<syllable>", "status": "ok"|"fix", "note": "<very short 2-6 word tone note>"}], "overall_tip": "<1 concise actionable tip in plain English>"}',
      ].join('\n');

      const result = await callGeminiJson(
        [
          { inlineData: { mimeType, data: base64Audio } },
          { text: prompt },
        ],
        0.2
      );

      cardState.aiCoachLoading = false;
      cardState.aiCoachResult = result;
      renderCurrentCard();
    } catch (err) {
      cardState.aiCoachLoading = false;
      cardState.aiCoachError = err.message === 'NO_KEY'
        ? 'Add your personal Gemini key in Settings first.'
        : `AI Tone Coach failed: ${err.message}`;
      renderCurrentCard();
    }
  }

  // ========================================================================
  // Bonus: Custom Trip Pack Generator (Gemini -> localStorage)
  // ========================================================================

  function openCustomPackModal() {
    const hasKey = Boolean(getGeminiKey());
    dom.customPackNoKey.classList.toggle('hidden', hasKey);
    dom.customPackStatus.classList.add('hidden');
    dom.customPackStatus.classList.remove('error');
    dom.btnGenerateCustomPack.disabled = !hasKey;
    dom.customPackModal.classList.remove('hidden');
    if (hasKey) dom.customPackTopic.focus();
  }

  function closeCustomPackModal() {
    dom.customPackModal.classList.add('hidden');
  }

  async function generateCustomTripPack() {
    const topic = (dom.customPackTopic.value || '').trim();
    const track = dom.customPackTrack.value || 'leisure';
    if (topic.length < 4) {
      showToast('Describe your Thailand scenario first.', 'info');
      return;
    }

    dom.btnGenerateCustomPack.disabled = true;
    dom.customPackStatus.classList.remove('hidden', 'error');
    dom.customPackStatus.textContent = 'Generating 8 male spoken Bangkok Thai phrases with 5-tone contours...';

    const prompt = [
      'Create a custom spoken Bangkok Thai phrase pack for a MALE learner traveling for leisure/business in Thailand.',
      `Scenario: "${topic}"`,
      `Track: "${track}"`,
      'STRICT RULES:',
      '1. Exactly 8 high-frequency natural spoken Bangkok Thai phrases.',
      '2. Every user reply phrase.thai MUST be male speech ending naturally in ครับ — ZERO female particles (ค่ะ, คะ, ดิฉัน, หนู).',
      '3. ZERO ASCII Latin letters or Arabic digits inside any Thai script field (transliterate loanwords into Thai script).',
      '4. Every syllables array MUST match romanization syllable-for-syllable with accurate spoken Bangkok tones ("mid"|"low"|"falling"|"high"|"rising").',
      '5. Include realistic dialogue_prompt (local female/male speaker) on at least 4 of the 8 phrases.',
      'Return strict JSON ONLY:',
      '{"title": "<short 3-5 word mission title>", "subtitle": "<short 1-line subtitle>", "icon": "<single relevant emoji>", "phrases": [{"english": "...", "thai": "...", "romanization": "...", "syllables": [{"text": "...", "tone": "mid"|"low"|"falling"|"high"|"rising"}], "literal_gloss": "word · word · [polite-m]", "usage_tip": "...", "distractors_en": ["...", "...", "..."], "dialogue_prompt": null | {"speaker_gender": "female"|"male", "role": "...", "thai": "...", "romanization": "...", "english": "..."}}]}',
    ].join('\n');

    try {
      const pack = await callGeminiJson([{ text: prompt }], 0.35);
      if (!pack || !Array.isArray(pack.phrases) || pack.phrases.length === 0) {
        throw new Error('Gemini returned no phrases.');
      }

      const packId = `custom_${Date.now().toString(36)}`;
      const existingCustom = loadCustomMissions();
      const nextOrder = 100 + existingCustom.modules.length + 1;

      const cleanPhrases = pack.phrases
        .filter((p) => p && p.english && p.thai && p.romanization)
        .filter((p) => !/[ค่ะคะ]|ดิฉัน|หนู/.test(p.thai))
        .slice(0, 10)
        .map((p, idx) => ({
          id: `${packId}_p${String(idx + 1).padStart(2, '0')}`,
          module_id: packId,
          track,
          difficulty: 2,
          english: String(p.english).trim(),
          thai: String(p.thai).trim(),
          romanization: String(p.romanization).trim(),
          syllables: Array.isArray(p.syllables) ? p.syllables.map((s) => ({
            text: String(s.text || '').trim(),
            tone: normalizeTone(s.tone),
          })) : [],
          literal_gloss: String(p.literal_gloss || '').trim(),
          usage_tip: String(p.usage_tip || '').trim(),
          distractors_en: Array.isArray(p.distractors_en) ? p.distractors_en.slice(0, 3).map(String) : [],
          dialogue_prompt: p.dialogue_prompt && p.dialogue_prompt.thai ? {
            speaker_gender: p.dialogue_prompt.speaker_gender === 'male' ? 'male' : 'female',
            role: String(p.dialogue_prompt.role || 'Bangkok Local'),
            thai: String(p.dialogue_prompt.thai).trim(),
            romanization: String(p.dialogue_prompt.romanization || '').trim(),
            english: String(p.dialogue_prompt.english || '').trim(),
          } : null,
          is_custom: true,
        }));

      if (cleanPhrases.length === 0) {
        throw new Error('Generated phrases did not pass male-speech validation.');
      }

      const modObj = {
        id: packId,
        order: nextOrder,
        track,
        title: String(pack.title || topic.slice(0, 36)).trim(),
        subtitle: String(pack.subtitle || `Custom pack · ${topic.slice(0, 56)}`).trim(),
        icon: String(pack.icon || '✨').trim(),
        is_custom: true,
      };

      existingCustom.modules.push(modObj);
      existingCustom.phrases.push(...cleanPhrases);
      saveCustomMissions(existingCustom);

      dom.customPackTopic.value = '';
      closeCustomPackModal();
      await refreshState(true);
      showToast(`Created "${modObj.title}" (${cleanPhrases.length} phrases)!`, 'success');
      startSession('mission', modObj.id, cleanPhrases.length);
    } catch (err) {
      dom.customPackStatus.classList.add('error');
      dom.customPackStatus.textContent = err.message === 'NO_KEY'
        ? 'Add your Gemini API key in Settings first.'
        : `Could not generate pack: ${err.message}`;
    } finally {
      dom.btnGenerateCustomPack.disabled = false;
    }
  }

  // ========================================================================
  // Live Covered-Only OLED Sleep Player (Web Audio API — Zero PC Needed!)
  // ========================================================================

  function buildCoveredSleepSequence() {
    if (!appState || !appState.nightly_preview) return [];
    const buckets = appState.nightly_preview.buckets || {};
    const cards = (appState.progress && appState.progress.cards) || {};

    const resolveCoveredOnly = (arr) => {
      const out = [];
      for (const raw of arr || []) {
        const id = typeof raw === 'string' ? raw : (raw && (raw.id || raw.phrase_id));
        if (!id) continue;
        // Double-check strict covered-only invariant!
        const pr = cards[id];
        if (!pr || !pr.covered) continue;
        const full = phraseMap.get(id);
        if (full) out.push(full);
      }
      return out;
    };

    const weak = resolveCoveredOnly(buckets.weak);
    const today = resolveCoveredOnly(buckets.today);
    const review = resolveCoveredOnly(buckets.review);

    const uniqueCovered = [];
    const seen = new Set();
    for (const p of [...weak, ...today, ...review]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        uniqueCovered.push(p);
      }
    }

    if (uniqueCovered.length === 0) return [];

    const seq = [];

    // Pass 1: Weak -> Today -> Review (+ 2nd recall pass of Weak spots)
    const pass1List = weak.length > 0 ? [...weak, ...today, ...review, ...weak] : [...today, ...review];
    for (const phrase of pass1List) {
      seq.push({ pass: 1, passTitle: 'Pass 1 · Deep Consolidation', kind: 'standard', phrase });
    }

    // Pass 2: Covered 2-Turn Bangkok Dialogues
    const dialogueCovered = uniqueCovered.filter((p) => Boolean(p.dialogue_prompt));
    for (const phrase of dialogueCovered) {
      seq.push({ pass: 2, passTitle: 'Pass 2 · 2-Turn Bangkok Dialogues', kind: 'dialogue', phrase });
    }

    // Pass 3: Whisper-Calm Recall
    for (const phrase of uniqueCovered) {
      seq.push({ pass: 3, passTitle: 'Pass 3 · Whisper-Calm Recall', kind: 'whisper', phrase });
    }

    return seq;
  }

  function ensureSleepAudioContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!sleepCtx.audioCtx) {
      const ctx = new AC();
      const masterGain = ctx.createGain();
      const rainGain = ctx.createGain();
      const voiceGain = ctx.createGain();
      masterGain.gain.value = 1.0;
      rainGain.gain.value = Math.max(0.0001, (prefs.rainVol / 100) * 0.55);
      voiceGain.gain.value = 0.92;
      rainGain.connect(masterGain);
      voiceGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      sleepCtx.audioCtx = ctx;
      sleepCtx.masterGain = masterGain;
      sleepCtx.rainGain = rainGain;
      sleepCtx.voiceGain = voiceGain;
    }
    if (sleepCtx.audioCtx.state === 'suspended') {
      sleepCtx.audioCtx.resume().catch(() => {});
    }
    return sleepCtx.audioCtx;
  }

  function getBaseRainGain() {
    const pct = Math.max(0, Math.min(100, Number(prefs.rainVol) || 0));
    return Math.max(0.0001, (pct / 100) * 0.55);
  }

  function duckRain(ducked) {
    if (!sleepCtx.audioCtx || !sleepCtx.rainGain || sleepCtx.inFadeTail) return;
    const now = sleepCtx.audioCtx.currentTime;
    const base = getBaseRainGain();
    // -10 dB under voice (~0.316x amplitude) with smooth exponential ramp — zero clicks/pumps
    const target = ducked ? Math.max(0.0001, base * 0.316) : base;
    const dur = ducked ? 0.16 : 0.55;
    try {
      sleepCtx.rainGain.gain.cancelScheduledValues(now);
      sleepCtx.rainGain.gain.setValueAtTime(Math.max(0.0001, sleepCtx.rainGain.gain.value), now);
      sleepCtx.rainGain.gain.exponentialRampToValueAtTime(target, now + dur);
    } catch {
      sleepCtx.rainGain.gain.value = target;
    }
  }

  async function fetchDecodedAudioBuffer(relUrl) {
    if (!sleepCtx.audioCtx || !relUrl) return null;
    if (sleepCtx.bufferCache.has(relUrl)) {
      return sleepCtx.bufferCache.get(relUrl);
    }
    try {
      const res = await fetch(relUrl);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const buf = await sleepCtx.audioCtx.decodeAudioData(arr);
      if (sleepCtx.bufferCache.size > 48) {
        const firstKey = sleepCtx.bufferCache.keys().next().value;
        sleepCtx.bufferCache.delete(firstKey);
      }
      sleepCtx.bufferCache.set(relUrl, buf);
      return buf;
    } catch {
      return null;
    }
  }

  async function startSleepRainBed() {
    const ctx = ensureSleepAudioContext();
    if (!ctx) return;
    if (sleepCtx.rainSource) {
      try { sleepCtx.rainSource.stop(); } catch {}
      sleepCtx.rainSource = null;
    }
    const buf = sleepCtx.rainBuffer || (await fetchDecodedAudioBuffer('./audio/rain_loop.mp3'));
    if (!buf || !sleepCtx.active) return;
    sleepCtx.rainBuffer = buf;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(sleepCtx.rainGain);

    const now = ctx.currentTime;
    sleepCtx.rainGain.gain.setValueAtTime(0.0001, now);
    sleepCtx.rainGain.gain.exponentialRampToValueAtTime(getBaseRainGain(), now + 1.2);
    src.start(now);
    sleepCtx.rainSource = src;
  }

  function sleepDelay(ms, token) {
    return new Promise((resolve) => {
      const start = Date.now();
      const check = () => {
        if (!sleepCtx.active || sleepCtx.runToken !== token) {
          resolve(false);
          return;
        }
        if (sleepCtx.paused) {
          setTimeout(check, 120);
          return;
        }
        if (Date.now() - start >= ms) {
          resolve(true);
        } else {
          setTimeout(check, Math.min(120, ms - (Date.now() - start)));
        }
      };
      check();
    });
  }

  async function playSleepVoiceClip(relUrl, token, fallbackText = null, fallbackLang = 'th-TH') {
    if (!sleepCtx.active || sleepCtx.runToken !== token) return false;
    while (sleepCtx.paused && sleepCtx.active && sleepCtx.runToken === token) {
      await new Promise((r) => setTimeout(r, 120));
    }
    if (!sleepCtx.active || sleepCtx.runToken !== token) return false;

    const ctx = ensureSleepAudioContext();
    const buf = (ctx && relUrl) ? await fetchDecodedAudioBuffer(relUrl) : null;
    if (!sleepCtx.active || sleepCtx.runToken !== token) return false;

    if (buf && ctx) {
      duckRain(true);
      return new Promise((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(sleepCtx.voiceGain);
        sleepCtx.activeVoiceSource = src;

        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          if (sleepCtx.activeVoiceSource === src) sleepCtx.activeVoiceSource = null;
          setTimeout(() => duckRain(false), 200);
          resolve(ok);
        };

        src.onended = () => finish(sleepCtx.active && sleepCtx.runToken === token);
        try {
          src.start(ctx.currentTime);
        } catch {
          finish(false);
        }
      });
    }

    // Fallback for custom Gemini phrases (no pre-built MP3)
    if (fallbackText && 'speechSynthesis' in window) {
      duckRain(true);
      return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(fallbackText);
        u.lang = fallbackLang;
        u.rate = fallbackLang === 'th-TH' ? 0.85 : 0.88;
        u.onend = () => {
          setTimeout(() => duckRain(false), 200);
          resolve(sleepCtx.active && sleepCtx.runToken === token);
        };
        u.onerror = () => {
          duckRain(false);
          resolve(true);
        };
        try {
          window.speechSynthesis.speak(u);
        } catch {
          duckRain(false);
          resolve(true);
        }
      });
    }

    return true;
  }

  function updateOledVisuals(item, cueStageText) {
    if (!item) return;
    const p = item.phrase;
    dom.oledPassLabel.textContent = item.passTitle;
    dom.oledCueStage.textContent = cueStageText;
    dom.oledRomanization.textContent = p.romanization;
    dom.oledTones.innerHTML = renderSyllableStrip(p.syllables);
    dom.oledEnglish.textContent = p.english;
    dom.oledGloss.textContent = p.literal_gloss || '';
    dom.oledThai.textContent = p.thai || '';

    if (item.kind === 'dialogue' && p.dialogue_prompt) {
      dom.oledDialogueBox.classList.remove('hidden');
      dom.oledDialogueBox.innerHTML = `<strong>${esc(p.dialogue_prompt.role || 'Local')}:</strong> ${esc(p.dialogue_prompt.romanization)} <em>(${esc(p.dialogue_prompt.english)})</em>`;
    } else {
      dom.oledDialogueBox.classList.add('hidden');
      dom.oledDialogueBox.innerHTML = '';
    }

    const total = sleepCtx.items.length;
    const idx = Math.min(total, sleepCtx.itemIndex + 1);
    dom.oledItemCounter.textContent = `${idx} / ${total}`;
    const pct = total > 0 ? Math.round((idx / total) * 100) : 0;
    dom.oledProgressFill.style.width = `${pct}%`;

    updateMediaSessionMetadata(item);
  }

  function updateMediaSessionMetadata(item) {
    if (!('mediaSession' in navigator) || !item) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.phrase.romanization,
        artist: `KhrapFlow · ${item.passTitle}`,
        album: item.phrase.english,
      });
    } catch {
      // Ignore unsupported MediaMetadata environments
    }
  }

  function bindMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    const trySet = (action, handler) => {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch {}
    };
    trySet('play', () => { if (sleepCtx.active && sleepCtx.paused) toggleSleepPause(); });
    trySet('pause', () => { if (sleepCtx.active && !sleepCtx.paused) toggleSleepPause(); });
    trySet('previoustrack', () => { if (sleepCtx.active) jumpSleepItem(-1); });
    trySet('nexttrack', () => { if (sleepCtx.active) jumpSleepItem(1); });
  }

  async function requestSleepWakeLock() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
    try {
      sleepCtx.wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      sleepCtx.wakeLock = null;
    }
  }

  function releaseSleepWakeLock() {
    if (sleepCtx.wakeLock) {
      try { sleepCtx.wakeLock.release(); } catch {}
      sleepCtx.wakeLock = null;
    }
  }

  function applySleepTimerSelection(mode) {
    prefs.sleepTimer = mode;
    savePrefs();
    $$('[data-sleep-timer]').forEach((b) => b.classList.toggle('active', b.dataset.sleepTimer === mode));
    $$('[data-oled-timer]').forEach((b) => b.classList.toggle('active', b.dataset.oledTimer === mode));

    if (sleepCtx.active) {
      if (mode === '15') sleepCtx.deadlineAt = Date.now() + 15 * 60 * 1000;
      else if (mode === '30') sleepCtx.deadlineAt = Date.now() + 30 * 60 * 1000;
      else sleepCtx.deadlineAt = null;
      updateOledTimerText();
    }
  }

  function updateOledTimerText() {
    if (prefs.sleepTimer === '15' || prefs.sleepTimer === '30') {
      const remSec = sleepCtx.deadlineAt ? Math.max(0, (sleepCtx.deadlineAt - Date.now()) / 1000) : 0;
      dom.oledTimerDisplay.textContent = `${formatClock(remSec)} left`;
    } else if (prefs.sleepTimer === 'loop') {
      dom.oledTimerDisplay.textContent = 'Looping covered';
    } else {
      dom.oledTimerDisplay.textContent = 'Full + 3m Rain';
    }
  }

  async function runSleepSequenceLoop(token) {
    while (sleepCtx.active && sleepCtx.runToken === token) {
      // Check timer deadline (for 15m / 30m modes)
      if (sleepCtx.deadlineAt && Date.now() >= sleepCtx.deadlineAt) {
        await runRainFadeTail(45, token);
        return;
      }

      if (sleepCtx.itemIndex >= sleepCtx.items.length) {
        if (prefs.sleepTimer === 'loop' || (sleepCtx.deadlineAt && Date.now() < sleepCtx.deadlineAt - 45000)) {
          sleepCtx.itemIndex = 0;
        } else {
          // 3-minute (180s) warm rain fade-out tail!
          await runRainFadeTail(180, token);
          return;
        }
      }

      const item = sleepCtx.items[sleepCtx.itemIndex];
      const p = item.phrase;
      const isCustom = Boolean(p.is_custom);
      const enUrl = isCustom ? null : `./audio/en/${p.id}_en.mp3`;
      const slowUrl = isCustom ? null : `./audio/${p.id}_slow.mp3`;
      const natUrl = isCustom ? null : `./audio/${p.id}_nat.mp3`;
      const promptUrl = (!isCustom && p.dialogue_prompt) ? `./audio/${p.id}_prompt.mp3` : null;

      if (item.kind === 'dialogue' && p.dialogue_prompt) {
        updateOledVisuals(item, `Local (${p.dialogue_prompt.role || 'Bangkok'})`);
        if (!(await playSleepVoiceClip(promptUrl, token, p.dialogue_prompt.thai, 'th-TH'))) return;
        updateOledVisuals(item, 'Recall your male reply...');
        if (!(await sleepDelay(1100, token))) return;
        updateOledVisuals(item, 'Slow male Thai');
        if (!(await playSleepVoiceClip(slowUrl, token, p.thai, 'th-TH'))) return;
        if (!(await sleepDelay(800, token))) return;
        updateOledVisuals(item, 'Natural Bangkok pace');
        if (!(await playSleepVoiceClip(natUrl, token, p.thai, 'th-TH'))) return;
        updateOledVisuals(item, 'Breathe & absorb...');
        if (!(await sleepDelay(2400, token))) return;
      } else if (item.kind === 'whisper') {
        updateOledVisuals(item, 'English cue');
        if (!(await playSleepVoiceClip(enUrl, token, p.english, 'en-US'))) return;
        updateOledVisuals(item, 'Silent recall...');
        if (!(await sleepDelay(1600, token))) return;
        updateOledVisuals(item, 'Calm male Thai');
        if (!(await playSleepVoiceClip(natUrl, token, p.thai, 'th-TH'))) return;
        updateOledVisuals(item, 'Rest...');
        if (!(await sleepDelay(2600, token))) return;
      } else {
        // Pass 1 Standard
        updateOledVisuals(item, 'English cue');
        if (!(await playSleepVoiceClip(enUrl, token, p.english, 'en-US'))) return;
        if (!(await sleepDelay(600, token))) return;
        updateOledVisuals(item, 'Slow male Thai');
        if (!(await playSleepVoiceClip(slowUrl, token, p.thai, 'th-TH'))) return;
        if (!(await sleepDelay(900, token))) return;
        updateOledVisuals(item, 'Natural Bangkok pace');
        if (!(await playSleepVoiceClip(natUrl, token, p.thai, 'th-TH'))) return;
        updateOledVisuals(item, 'Breathe & absorb...');
        if (!(await sleepDelay(2400, token))) return;
      }

      sleepCtx.itemIndex += 1;
    }
  }

  async function runRainFadeTail(fadeSeconds, token) {
    if (!sleepCtx.active || sleepCtx.runToken !== token) return;
    sleepCtx.inFadeTail = true;
    dom.oledPassLabel.textContent = 'Sleep Fade-Out';
    dom.oledCueStage.textContent = `Warm rain fading smoothly (${Math.round(fadeSeconds / 60 * 10) / 10} min)`;
    dom.oledDialogueBox.classList.add('hidden');
    dom.oledRomanization.textContent = 'fǎn dii ná khráp';
    dom.oledTones.innerHTML = '';
    dom.oledEnglish.textContent = 'Sweet dreams — covered phrases consolidated.';
    dom.oledGloss.textContent = '';
    dom.oledThai.textContent = 'ฝันดีนะครับ';
    dom.oledProgressFill.style.width = '100%';

    if (sleepCtx.audioCtx && sleepCtx.rainGain) {
      const now = sleepCtx.audioCtx.currentTime;
      try {
        sleepCtx.rainGain.gain.cancelScheduledValues(now);
        sleepCtx.rainGain.gain.setValueAtTime(Math.max(0.0001, sleepCtx.rainGain.gain.value), now);
        sleepCtx.rainGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
      } catch {
        // Ignore
      }
    }

    const ok = await sleepDelay(fadeSeconds * 1000, token);
    if (ok && sleepCtx.active && sleepCtx.runToken === token) {
      stopLiveSleepSession();
      showToast('Bedtime sleep session finished. Goodnight!', 'success');
    }
  }

  async function startLiveSleepSession() {
    const seq = buildCoveredSleepSequence();
    if (seq.length === 0) {
      showToast('0 covered phrases — complete your first drill to unlock!', 'info');
      return;
    }

    stopAudio();
    sleepCtx.active = true;
    sleepCtx.paused = false;
    sleepCtx.inFadeTail = false;
    sleepCtx.items = seq;
    sleepCtx.itemIndex = 0;
    sleepCtx.runToken += 1;
    sleepCtx.startedAt = Date.now();
    const token = sleepCtx.runToken;

    if (prefs.sleepTimer === '15') sleepCtx.deadlineAt = Date.now() + 15 * 60 * 1000;
    else if (prefs.sleepTimer === '30') sleepCtx.deadlineAt = Date.now() + 30 * 60 * 1000;
    else sleepCtx.deadlineAt = null;

    // Show ultra-dim OLED overlay
    dom.sleepOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    dom.sliderRainVol.value = String(prefs.rainVol);
    dom.valRainVol.textContent = `${prefs.rainVol}%`;
    dom.sliderOledDim.value = String(prefs.oledDim);
    dom.valOledDim.textContent = `${prefs.oledDim}%`;
    dom.sleepOledContent.style.opacity = String(Math.max(0.2, prefs.oledDim / 100));
    dom.iconOledPause.classList.remove('hidden');
    dom.iconOledPlay.classList.add('hidden');
    dom.oledCoveredBadge.textContent = `${appState.nightly_preview.phrase_count} covered only`;
    applySleepTimerSelection(prefs.sleepTimer);

    updateOledVisuals(seq[0], 'Starting warm rain...');
    bindMediaSessionHandlers();
    requestSleepWakeLock();

    if (sleepCtx.timerInterval) clearInterval(sleepCtx.timerInterval);
    sleepCtx.timerInterval = setInterval(updateOledTimerText, 1000);
    updateOledTimerText();

    await startSleepRainBed();
    if (sleepCtx.active && sleepCtx.runToken === token) {
      runSleepSequenceLoop(token);
    }
  }

  function stopSleepActiveVoice() {
    if (sleepCtx.activeVoiceSource) {
      try {
        sleepCtx.activeVoiceSource.onended = null;
        sleepCtx.activeVoiceSource.stop();
      } catch {}
      sleepCtx.activeVoiceSource = null;
    }
    stopBrowserTts();
  }

  function toggleSleepPause() {
    if (!sleepCtx.active) return;
    sleepCtx.paused = !sleepCtx.paused;
    dom.iconOledPause.classList.toggle('hidden', sleepCtx.paused);
    dom.iconOledPlay.classList.toggle('hidden', !sleepCtx.paused);

    if (sleepCtx.audioCtx) {
      if (sleepCtx.paused) {
        sleepCtx.audioCtx.suspend().catch(() => {});
        dom.oledCueStage.textContent = 'Paused';
      } else {
        sleepCtx.audioCtx.resume().catch(() => {});
      }
    }
  }

  function jumpSleepItem(delta) {
    if (!sleepCtx.active || sleepCtx.items.length === 0) return;
    stopSleepActiveVoice();
    sleepCtx.inFadeTail = false;
    sleepCtx.paused = false;
    dom.iconOledPause.classList.remove('hidden');
    dom.iconOledPlay.classList.add('hidden');
    if (sleepCtx.audioCtx && sleepCtx.audioCtx.state === 'suspended') {
      sleepCtx.audioCtx.resume().catch(() => {});
    }
    sleepCtx.itemIndex = Math.max(0, Math.min(sleepCtx.items.length - 1, sleepCtx.itemIndex + delta));
    sleepCtx.runToken += 1;
    duckRain(false);
    runSleepSequenceLoop(sleepCtx.runToken);
  }

  function stopLiveSleepSession() {
    sleepCtx.active = false;
    sleepCtx.paused = false;
    sleepCtx.inFadeTail = false;
    sleepCtx.runToken += 1;
    if (sleepCtx.timerInterval) {
      clearInterval(sleepCtx.timerInterval);
      sleepCtx.timerInterval = null;
    }
    stopSleepActiveVoice();
    if (sleepCtx.rainSource) {
      try { sleepCtx.rainSource.stop(); } catch {}
      sleepCtx.rainSource = null;
    }
    releaseSleepWakeLock();
    dom.sleepOverlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  // ========================================================================
  // State Loading, Auto-Fallback & Indexing
  // ========================================================================

  function indexCurriculum() {
    phraseMap = new Map();
    moduleMap = new Map();
    if (!appState || !appState.curriculum) return;
    (appState.curriculum.modules || []).forEach((m) => moduleMap.set(m.id, m));
    (appState.curriculum.phrases || []).forEach((p) => phraseMap.set(p.id, p));
  }

  async function probeLocalBackend() {
    if (!isLocalHostEnv()) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 800);
    try {
      const res = await fetch('./api/state', { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.curriculum && Array.isArray(data.curriculum.phrases)) {
        return data;
      }
      return null;
    } catch {
      clearTimeout(timer);
      return null;
    }
  }

  async function loadStandaloneState() {
    if (!baseCurriculum) {
      const res = await fetch('./data/curriculum.json');
      if (!res.ok) throw new Error(`Could not load ./data/curriculum.json (${res.status})`);
      baseCurriculum = await res.json();
    }
    const mergedCurriculum = buildMergedCurriculum(baseCurriculum);
    const progress = loadStandaloneProgress();
    const computed = computeStandaloneStatsAndPreview(mergedCurriculum, progress);
    return {
      curriculum: mergedCurriculum,
      progress,
      stats: computed.stats,
      nightly_preview: computed.nightly_preview,
    };
  }

  async function refreshState(silent = false) {
    try {
      if (backendMode === 'server') {
        const data = await apiJson('./api/state');
        baseCurriculum = data.curriculum;
        data.curriculum = buildMergedCurriculum(baseCurriculum);
        // Merge any custom phrase progress from localStorage seamlessly
        const localProg = loadStandaloneProgress();
        if (localProg.cards) {
          for (const [pid, cprog] of Object.entries(localProg.cards)) {
            if (pid.startsWith('custom_') && !data.progress.cards[pid]) {
              data.progress.cards[pid] = cprog;
            }
          }
        }
        appState = data;
      } else {
        appState = await loadStandaloneState();
      }
      indexCurriculum();
      showGlobalAlert('');
      renderAll();
      return appState;
    } catch (err) {
      if (!silent) {
        showGlobalAlert(`Could not load KhrapFlow data: ${err.message}`);
      }
      return null;
    }
  }

  // ========================================================================
  // Navigation & Tab Rendering
  // ========================================================================

  function setTab(tabName) {
    activeTab = tabName;
    $$('.tab-panel').forEach((el) => el.classList.toggle('active', el.id === `tab-${tabName}`));
    $$('.nav-btn, .bnav-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));

    if (tabName === 'sleep' && backendMode === 'server') {
      checkNightlyStatusOnce();
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderAll() {
    if (!appState) return;
    renderHeader();
    renderPracticeTab();
    renderMissionsTab();
    renderSleepTab();
    syncSettingsInputs();
  }

  function renderHeader() {
    const stats = appState.stats || {};
    const streak = stats.streak_days || 0;
    dom.streakBadge.textContent = streak > 0 ? `${streak}d streak` : 'Day 1';
    dom.streakBadge.classList.toggle('active-streak', streak > 0);

    const ready = Boolean(appState.nightly_preview && appState.nightly_preview.ready && appState.nightly_preview.phrase_count > 0);
    dom.desktopSleepDot.classList.toggle('hidden', !ready);
    dom.mobileSleepDot.classList.toggle('hidden', !ready);
  }

  function getCardProgress(phraseId) {
    return (appState && appState.progress && appState.progress.cards && appState.progress.cards[phraseId]) || null;
  }

  // ---- Practice Home ----
  function renderPracticeTab() {
    const stats = appState.stats || {};
    const preview = appState.nightly_preview || {};
    const covered = stats.covered_count || 0;
    const total = stats.total_count || (appState.curriculum && appState.curriculum.phrases ? appState.curriculum.phrases.length : 150);
    const due = stats.due_count || 0;
    const weak = stats.weak_count || 0;
    const todayCovered = stats.today_covered_count || 0;

    if (covered === 0) {
      dom.heroHeadline.textContent = 'Start speaking Bangkok Thai today.';
      dom.heroSubcopy.textContent = 'Male spoken reflexes, 5-tone contours, and 2-turn dialogues — zero script grind.';
      dom.dailySprintMeta.textContent = '12 cards · Core male reflexes + first dialogues';
    } else if (due > 0 || weak > 0) {
      dom.heroHeadline.textContent = `${due} due · ${weak} weak spot${weak === 1 ? '' : 's'} ready.`;
      dom.heroSubcopy.textContent = `You have covered ${covered} of ${total} phrases (${todayCovered} today). Keep your reflexes sharp.`;
      dom.dailySprintMeta.textContent = '12 cards · FSRS due + weak + next i+1 phrases';
    } else {
      dom.heroHeadline.textContent = 'All reviews clear. Push ahead.';
      dom.heroSubcopy.textContent = `${covered} phrases covered so far. Drill fresh leisure & business phrases to expand tonight's sleep recap.`;
      dom.dailySprintMeta.textContent = '12 cards · Fresh i+1 phrases & 2-turn exchanges';
    }

    dom.pillWeakCount.textContent = String(weak);
    dom.pillWeakCount.classList.toggle('has-weak', weak > 0);

    dom.kpiCovered.textContent = String(covered);
    dom.kpiTotal.textContent = `/ ${total}`;
    const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0;
    dom.kpiCoveredBar.style.width = `${pct}%`;

    dom.kpiDue.textContent = String(due);
    dom.kpiWeak.textContent = String(weak);

    const sleepCount = preview.phrase_count || 0;
    if (preview.ready && sleepCount > 0) {
      dom.kpiSleepStatus.textContent = `${sleepCount} ready`;
      dom.kpiSleepStatus.classList.add('ready');
      dom.kpiSleepSub.textContent = `~${Math.max(1, Math.round(preview.estimated_minutes || 0))} min tonight`;
    } else {
      dom.kpiSleepStatus.textContent = '0 covered';
      dom.kpiSleepStatus.classList.remove('ready');
      dom.kpiSleepSub.textContent = 'drill to unlock';
    }

    renderNextMissionBanner();
  }

  function renderNextMissionBanner() {
    const modules = [...((appState.curriculum && appState.curriculum.modules) || [])].sort((a, b) => a.order - b.order);
    const phrases = (appState.curriculum && appState.curriculum.phrases) || [];

    let nextMod = null;
    let nextCovered = 0;
    let nextTotal = 0;

    for (const mod of modules) {
      const modPhrases = phrases.filter((p) => p.module_id === mod.id);
      const cov = modPhrases.filter((p) => getCardProgress(p.id)?.covered).length;
      if (cov < modPhrases.length) {
        nextMod = mod;
        nextCovered = cov;
        nextTotal = modPhrases.length;
        break;
      }
    }

    if (!nextMod && modules.length > 0) {
      nextMod = modules[0];
      const modPhrases = phrases.filter((p) => p.module_id === nextMod.id);
      nextTotal = modPhrases.length;
      nextCovered = modPhrases.length;
    }

    if (!nextMod) {
      dom.nextMissionContainer.innerHTML = '';
      return;
    }

    const pct = nextTotal > 0 ? Math.round((nextCovered / nextTotal) * 100) : 0;
    dom.nextMissionContainer.innerHTML = `
      <div class="next-mission-card">
        <div class="next-mission-left">
          <div class="next-mission-eyebrow">Active Mission · ${esc(nextMod.track)}</div>
          <h3 class="next-mission-title">${esc(nextMod.icon || '')} ${esc(nextMod.title)}</h3>
          <p class="next-mission-sub">${nextCovered} / ${nextTotal} covered · ${esc(nextMod.subtitle)}</p>
          <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
        </div>
        <button type="button" class="btn-compact" data-launch-mission="${esc(nextMod.id)}">Drill →</button>
      </div>
    `;
  }

  // ---- Missions Tab ----
  function renderMissionsTab() {
    const modules = [...((appState.curriculum && appState.curriculum.modules) || [])].sort((a, b) => a.order - b.order);
    const phrases = (appState.curriculum && appState.curriculum.phrases) || [];

    const filtered = activeTrackFilter === 'all'
      ? modules
      : activeTrackFilter === 'custom'
        ? modules.filter((m) => Boolean(m.is_custom))
        : modules.filter((m) => String(m.track).toLowerCase() === activeTrackFilter);

    if (filtered.length === 0) {
      dom.missionsList.innerHTML = `<div class="empty-state-card">
        <h3>No ${esc(activeTrackFilter)} missions yet</h3>
        <p>${activeTrackFilter === 'custom' ? 'Tap ✨ Custom Trip Pack above to generate a tailored male Bangkok Thai pack for your exact trip.' : 'Switch track filter to browse all missions.'}</p>
      </div>`;
      return;
    }

    dom.missionsList.innerHTML = filtered
      .map((mod) => {
        const modPhrases = phrases.filter((p) => p.module_id === mod.id);
        let coveredCount = 0;
        let weakCount = 0;
        modPhrases.forEach((p) => {
          const pr = getCardProgress(p.id);
          if (pr && pr.covered) {
            coveredCount += 1;
            if (isCardWeak(pr)) weakCount += 1;
          }
        });
        const total = modPhrases.length;
        const pct = total > 0 ? Math.round((coveredCount / total) * 100) : 0;
        const isExpanded = expandedMissionIds.has(mod.id);
        const trackClass = `track-${String(mod.track || 'core').toLowerCase()}`;

        let drawerHtml = '';
        if (isExpanded) {
          drawerHtml = `<div class="mission-drawer">
            ${modPhrases
              .map((p) => {
                const pr = getCardProgress(p.id);
                const dotCls = pr && pr.covered ? (isCardWeak(pr) ? 'weak' : 'covered') : '';
                const quickAudio = p.is_custom ? '' : `./audio/${p.id}_nat.mp3`;
                return `<div class="phrase-mini-row">
                  <span class="phrase-status-dot ${dotCls}" title="${pr && pr.covered ? 'Covered' : 'Not yet covered'}"></span>
                  <div class="phrase-mini-text">
                    <div class="phrase-mini-rom">${esc(p.romanization)}</div>
                    <div class="phrase-mini-en">${esc(p.english)}</div>
                    ${prefs.showThai ? `<div class="phrase-mini-thai">${esc(p.thai)}</div>` : ''}
                  </div>
                  <button type="button" class="mini-play-btn" data-quick-audio="${esc(quickAudio)}" data-quick-thai="${esc(p.thai)}" aria-label="Play ${esc(p.english)}">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  </button>
                </div>`;
              })
              .join('')}
          </div>`;
        }

        return `<article class="mission-card">
          <div class="mission-top">
            <div class="mission-head">
              <div class="mission-icon" aria-hidden="true">${esc(mod.icon || '🇹🇭')}</div>
              <div class="mission-info">
                <div class="mission-badges">
                  <span class="track-badge ${trackClass}">${esc(mod.track)}</span>
                  ${mod.is_custom ? '<span class="track-badge track-custom">CUSTOM</span>' : ''}
                  ${weakCount > 0 ? `<span class="weak-mini-badge">${weakCount} weak</span>` : ''}
                </div>
                <h3 class="mission-title">${esc(mod.title)}</h3>
                <p class="mission-subtitle">${esc(mod.subtitle)}</p>
              </div>
            </div>
            ${mod.is_custom ? `<button type="button" class="btn-delete-custom" data-delete-custom="${esc(mod.id)}" title="Delete custom pack" aria-label="Delete custom pack">×</button>` : ''}
          </div>

          <div class="mission-footer">
            <div class="mission-progress-col">
              <div class="mission-progress-text">
                <span>${coveredCount} / ${total} covered</span>
                <span>${pct}%</span>
              </div>
              <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
            </div>
            <div class="mission-actions">
              <button type="button" class="btn-ghost-sm" data-toggle-drawer="${esc(mod.id)}">
                ${isExpanded ? 'Hide' : `Phrases (${total})`}
              </button>
              <button type="button" class="btn-compact" data-launch-mission="${esc(mod.id)}">Drill Mission</button>
            </div>
          </div>
          ${drawerHtml}
        </article>`;
      })
      .join('');
  }

  // ---- Tonight's Sleep Tab ----
  function resolveBucketItem(item) {
    if (typeof item === 'string') {
      return phraseMap.get(item) || { id: item, romanization: item, english: '', thai: '' };
    }
    if (item && typeof item === 'object') {
      const id = item.id || item.phrase_id;
      const full = id ? phraseMap.get(id) : null;
      return {
        id: id || '',
        romanization: item.romanization || (full && full.romanization) || '',
        english: item.english || (full && full.english) || '',
        thai: item.thai || (full && full.thai) || '',
        is_custom: Boolean(full && full.is_custom),
      };
    }
    return null;
  }

  function renderSleepTab() {
    const preview = appState.nightly_preview || {};
    const stats = appState.stats || {};
    const coveredCount = stats.covered_count || 0;
    const phraseCount = preview.phrase_count || 0;
    const isReady = Boolean(preview.ready && coveredCount > 0 && phraseCount > 0);

    // Show local MP4/Drive render controls ONLY when connected to local Python server
    dom.localNightlyRenderBox.classList.toggle('hidden', backendMode !== 'server');
    dom.optAudioOnly.checked = Boolean(prefs.audioOnly);
    dom.optUploadGdrive.checked = Boolean(prefs.uploadGdrive);
    dom.sleepFormatDesc.textContent = prefs.audioOnly
      ? 'On = Lightweight dark audio (.m4a) only — fast render'
      : 'Off = Full OLED Dark Video (.mp4) + Audio (.m4a)';

    $$('[data-sleep-timer]').forEach((b) => b.classList.toggle('active', b.dataset.sleepTimer === prefs.sleepTimer));

    if (!isReady) {
      dom.sleepEmptyState.classList.remove('hidden');
      dom.sleepReadyContent.classList.add('hidden');
    } else {
      dom.sleepEmptyState.classList.add('hidden');
      dom.sleepReadyContent.classList.remove('hidden');

      dom.sleepPhraseCount.textContent = String(phraseCount);
      const mins = Math.max(1, Math.round(preview.estimated_minutes || 0));
      dom.sleepEstDuration.textContent = `~${mins} min recap`;

      const buckets = preview.buckets || {};
      const sections = [
        { key: 'weak', title: 'Weak Spots · 2× Graduated Recall', items: buckets.weak || [], cls: 'bucket-weak' },
        { key: 'today', title: 'Learned Today', items: buckets.today || [], cls: 'bucket-today' },
        { key: 'review', title: 'Review Maintenance', items: buckets.review || [], cls: 'bucket-review' },
      ].filter((s) => s.items.length > 0);

      dom.sleepBucketsContainer.innerHTML = sections
        .map((sec) => {
          const rows = sec.items
            .map(resolveBucketItem)
            .filter(Boolean)
            .map((p) => {
              const quickAudio = p.is_custom ? '' : `./audio/${p.id}_nat.mp3`;
              return `<div class="bucket-item">
                <div>
                  <div class="bucket-item-rom">${esc(p.romanization)}</div>
                  <div class="bucket-item-en">${esc(p.english)}</div>
                  ${prefs.showThai && p.thai ? `<div class="bucket-item-thai">${esc(p.thai)}</div>` : ''}
                </div>
                <button type="button" class="mini-play-btn" data-quick-audio="${esc(quickAudio)}" data-quick-thai="${esc(p.thai)}" aria-label="Play ${esc(p.english)}">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                </button>
              </div>`;
            })
            .join('');

          return `<div class="bucket-card ${sec.cls}">
            <div class="bucket-header">
              <div class="bucket-title-row">
                <h3 class="bucket-title">${esc(sec.title)}</h3>
              </div>
              <span class="bucket-pill">${sec.items.length}</span>
            </div>
            <div class="bucket-items">${rows}</div>
          </div>`;
        })
        .join('');
    }

    renderNightlyPlayer(preview.latest_output);
  }

  function renderNightlyPlayer(latest) {
    if (!latest || !latest.exists || (!latest.video_url && !latest.audio_url)) {
      dom.nightlyPlayerCard.classList.add('hidden');
      dom.playerMediaSlot.innerHTML = '';
      return;
    }

    dom.nightlyPlayerCard.classList.remove('hidden');
    const dur = formatDuration(latest.duration_sec);
    const count = latest.phrase_count || 0;
    const when = formatDateTime(latest.created_at);
    dom.playerMetaTitle.textContent = `${count} covered phrase${count === 1 ? '' : 's'} · ${dur} · ${when}`;

    const videoUrl = latest.video_url ? normalizeRelativeUrl(latest.video_url) : '';
    const audioUrl = latest.audio_url ? normalizeRelativeUrl(latest.audio_url) : '';
    const thumbUrl = latest.thumbnail_url ? normalizeRelativeUrl(latest.thumbnail_url) : '';
    const hasVideo = Boolean(videoUrl);
    const hasAudio = Boolean(audioUrl);
    let mode = prefs.playerMode;
    if (mode === 'video' && !hasVideo) mode = 'audio';
    if (mode === 'audio' && !hasAudio) mode = 'video';

    if (hasVideo && hasAudio) {
      dom.playerModeSwitch.classList.remove('hidden');
      dom.playerModeSwitch.innerHTML = `
        <button type="button" class="player-mode-btn ${mode === 'video' ? 'active' : ''}" data-player-mode="video">Dark Video</button>
        <button type="button" class="player-mode-btn ${mode === 'audio' ? 'active' : ''}" data-player-mode="audio">Audio Only</button>
      `;
    } else {
      dom.playerModeSwitch.classList.add('hidden');
      dom.playerModeSwitch.innerHTML = '';
    }

    const cacheBust = latest.created_at ? `?t=${encodeURIComponent(latest.created_at)}` : '';
    const currentKey = `${mode}|${videoUrl}|${audioUrl}|${latest.created_at || ''}`;
    if (dom.playerMediaSlot.dataset.renderKey !== currentKey) {
      dom.playerMediaSlot.dataset.renderKey = currentKey;
      if (mode === 'video' && hasVideo) {
        const posterAttr = thumbUrl ? ` poster="${esc(thumbUrl + cacheBust)}"` : '';
        dom.playerMediaSlot.innerHTML = `<video controls playsinline preload="metadata"${posterAttr} src="${esc(videoUrl + cacheBust)}"></video>`;
      } else if (hasAudio) {
        dom.playerMediaSlot.innerHTML = `<audio controls preload="metadata" src="${esc(audioUrl + cacheBust)}"></audio>`;
      }
    }

    const links = [];
    if (hasAudio) links.push(`<a class="player-link" href="${esc(audioUrl)}" download>Download .m4a</a>`);
    if (hasVideo) links.push(`<a class="player-link" href="${esc(videoUrl)}" download>Download .mp4</a>`);
    dom.playerDownloads.innerHTML = links.join('');
  }

  // ---- Local Server Nightly Render Polling ----
  function stopNightlyPolling() {
    if (nightlyPollTimer) {
      clearTimeout(nightlyPollTimer);
      nightlyPollTimer = null;
    }
  }

  function applyNightlyStatusUI(st) {
    if (!st) return;
    if (st.status === 'running') {
      dom.btnGenerateNightly.disabled = true;
      dom.nightlyProgressBox.classList.remove('hidden');
      dom.nightlyErrorBox.classList.add('hidden');
      const pct = Math.max(0, Math.min(100, Number(st.progress_pct) || 0));
      dom.nightlyStageText.textContent = st.stage || 'Rendering covered-only sleep recap...';
      dom.nightlyPctText.textContent = `${pct}%`;
      dom.nightlyProgressFill.style.width = `${pct}%`;
    } else if (st.status === 'error') {
      dom.btnGenerateNightly.disabled = false;
      dom.nightlyProgressBox.classList.add('hidden');
      dom.nightlyErrorBox.textContent = st.error || 'Sleep recap generation failed.';
      dom.nightlyErrorBox.classList.remove('hidden');
    } else {
      dom.btnGenerateNightly.disabled = false;
      dom.nightlyProgressBox.classList.add('hidden');
      dom.nightlyErrorBox.classList.add('hidden');
    }
  }

  async function checkNightlyStatusOnce() {
    if (backendMode !== 'server') return;
    try {
      const st = await apiJson('./api/nightly/status');
      applyNightlyStatusUI(st);
      if (st.status === 'running') scheduleNightlyPoll();
    } catch {
      // Ignore
    }
  }

  function scheduleNightlyPoll() {
    stopNightlyPolling();
    if (backendMode !== 'server') return;
    nightlyPollTimer = setTimeout(async () => {
      try {
        const st = await apiJson('./api/nightly/status');
        applyNightlyStatusUI(st);
        if (st.status === 'running') {
          scheduleNightlyPoll();
        } else if (st.status === 'done') {
          stopNightlyPolling();
          showToast('Local Sleep Recap MP4/Audio is ready!', 'success');
          await refreshState(true);
        } else if (st.status === 'error') {
          stopNightlyPolling();
        }
      } catch {
        scheduleNightlyPoll();
      }
    }, 1200);
  }

  async function triggerNightlyGenerate() {
    if (backendMode !== 'server') return;
    dom.nightlyErrorBox.classList.add('hidden');
    dom.btnGenerateNightly.disabled = true;
    try {
      await apiJson('./api/nightly/generate', {
        method: 'POST',
        body: JSON.stringify({
          audio_only: Boolean(prefs.audioOnly),
          upload_gdrive: Boolean(prefs.uploadGdrive),
        }),
      });
      applyNightlyStatusUI({ status: 'running', stage: 'Starting covered-only sleep render...', progress_pct: 5 });
      scheduleNightlyPoll();
    } catch (err) {
      dom.btnGenerateNightly.disabled = false;
      dom.nightlyErrorBox.textContent = err.message || 'Could not start sleep recap.';
      dom.nightlyErrorBox.classList.remove('hidden');
    }
  }

  // ---- Settings ----
  function syncSettingsInputs() {
    dom.prefAutoplay.checked = Boolean(prefs.autoPlay);
    dom.prefShowThai.checked = Boolean(prefs.showThai);
    dom.prefPauseTimer.checked = Boolean(prefs.pauseTimer);
    dom.prefSlowNew.checked = Boolean(prefs.slowNew);

    const isServer = backendMode === 'server';
    dom.runtimeModeBadge.textContent = isServer ? 'Local Server Connected' : 'Standalone Offline PWA';
    dom.runtimeModeBadge.classList.toggle('server-mode', isServer);

    const savedKey = getGeminiKey();
    dom.inputGeminiKey.value = savedKey;
    dom.geminiKeyStatus.textContent = savedKey ? 'Saved on device' : 'Not set';
    dom.geminiKeyStatus.classList.toggle('configured', Boolean(savedKey));
  }

  // ========================================================================
  // Drill Session Engine
  // ========================================================================

  async function startSession(mode, moduleId = null, limit = 12) {
    stopAudio();
    const isCustomMission = Boolean(moduleId && String(moduleId).startsWith('custom_'));

    try {
      let data;
      if (backendMode === 'server' && !isCustomMission) {
        const params = new URLSearchParams({ mode, limit: String(limit) });
        if (moduleId) params.set('module_id', moduleId);
        data = await apiJson(`./api/session?${params.toString()}`);
        // Ensure every server-returned audio URL uses relative ./ prefix
        if (data && Array.isArray(data.cards)) {
          data.cards.forEach((c) => {
            if (c.audio) {
              if (c.audio.slow_url) c.audio.slow_url = normalizeRelativeUrl(c.audio.slow_url);
              if (c.audio.natural_url) c.audio.natural_url = normalizeRelativeUrl(c.audio.natural_url);
              if (c.audio.prompt_url) c.audio.prompt_url = normalizeRelativeUrl(c.audio.prompt_url);
            }
          });
        }
      } else {
        data = buildStandaloneSession(mode, moduleId, limit);
      }

      if (!data || !Array.isArray(data.cards) || data.cards.length === 0) {
        if (mode === 'weak') showToast('No weak spots right now — great job!', 'success');
        else showToast('No cards available for this mode yet.', 'info');
        return;
      }

      session = {
        id: data.session_id || 'session',
        mode: data.mode || mode,
        moduleId,
        cards: data.cards,
        index: 0,
        results: [],
      };
      dom.sessionOverlay.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      loadCurrentCard();
    } catch (err) {
      showToast(err.message || 'Could not start session.', 'error');
    }
  }

  function closeSession(openTab = null) {
    cleanupCardRecording();
    stopAudio();
    stopRecallTimer();
    stopMic();
    session = null;
    cardState = null;
    isSubmittingReview = false;
    dom.sessionOverlay.classList.add('hidden');
    document.body.style.overflow = '';
    refreshState(true);
    if (openTab) setTab(openTab);
  }

  function buildChoicesForCard(card) {
    if (Array.isArray(card.choices_en) && card.choices_en.length >= 2) {
      return card.choices_en;
    }
    const p = card.phrase;
    const pool = [p.english, ...(p.distractors_en || [])].filter(Boolean);
    return shuffleArray([...new Set(pool)].slice(0, 4));
  }

  function loadCurrentCard() {
    cleanupCardRecording();
    stopAudio();
    stopRecallTimer();
    stopMic();
    isSubmittingReview = false;

    if (!session) return;
    const total = session.cards.length;
    if (session.index >= total) {
      renderSessionSummary();
      return;
    }

    const card = session.cards[session.index];
    const drillType = card.drill_type || 'listen_tap';
    cardState = {
      card,
      drillType,
      choices: drillType === 'listen_tap' ? buildChoicesForCard(card) : [],
      selectedIndex: null,
      listenCorrect: null,
      revealed: false,
      showDialogueEnHint: false,
      spokeAloud: drillType !== 'listen_tap',
      localThaiOverride: null,
      recallPct: 0,
      recallText: 'Speak aloud · 3s',
      recordingBlob: null,
      recordingUrl: null,
      speechStatus: { text: 'Tier 1: Record & A/B Compare · Tier 2: Free th-TH · Tier 3: AI Tone Coach', verdict: null },
      aiCoachLoading: false,
      aiCoachResult: null,
      aiCoachError: null,
    };

    const pct = Math.round((session.index / total) * 100);
    dom.sessionProgressFill.style.width = `${pct}%`;
    dom.sessionCounter.textContent = `${session.index + 1} / ${total}`;

    renderCurrentCard();
    autoPlayPromptAudio();
    if (drillType === 'dialogue_reply' || drillType === 'speak_recall') {
      startRecallTimer();
    }
  }

  function autoPlayPromptAudio() {
    if (!prefs.autoPlay || !cardState) return;
    const { card, drillType } = cardState;
    const audio = card.audio || {};
    if (drillType === 'listen_tap') {
      const url = (card.is_new && prefs.slowNew && audio.slow_url) ? audio.slow_url : (audio.natural_url || audio.slow_url);
      const orb = $('#btn-audio-orb');
      if (url) playUrl(url, orb, null, card.phrase.thai, 0.92);
    } else if (drillType === 'dialogue_reply') {
      const url = audio.prompt_url;
      const btn = $('#btn-play-prompt');
      const dpThai = card.phrase.dialogue_prompt ? card.phrase.dialogue_prompt.thai : null;
      if (url) playUrl(url, btn, null, dpThai, 0.94);
    }
  }

  function isThaiVisibleOnCard() {
    if (cardState && cardState.localThaiOverride !== null) return cardState.localThaiOverride;
    return Boolean(prefs.showThai);
  }

  function renderSpeechJudgePanel() {
    const hasRec = Boolean(cardState.recordingUrl);
    const st = cardState.speechStatus || { text: '', verdict: null };
    const verdictHtml = st.verdict
      ? `<span class="verdict-pill verdict-${esc(st.verdict.cls)}">${esc(st.verdict.label)}</span>`
      : '';

    let aiBlock = '';
    if (cardState.aiCoachLoading) {
      aiBlock = `<div class="ai-coach-card"><div class="ai-coach-head"><span class="ai-coach-verdict">✨ Analyzing tones with Gemini...</span></div></div>`;
    } else if (cardState.aiCoachError) {
      aiBlock = `<div class="ai-coach-card"><p class="ai-coach-tip">${esc(cardState.aiCoachError)}</p></div>`;
    } else if (cardState.aiCoachResult) {
      const r = cardState.aiCoachResult;
      const sylChips = Array.isArray(r.syllables)
        ? `<div class="ai-coach-syllables">${r.syllables
            .map((s) => `<span class="ai-syl-chip ${s.status === 'ok' ? 'ok' : 'fix'}"><strong>${esc(s.text)}</strong> ${esc(s.note || '')}</span>`)
            .join('')}</div>`
        : '';
      aiBlock = `<div class="ai-coach-card">
        <div class="ai-coach-head">
          <span class="ai-coach-score">${esc(r.score_10 ?? '?')}/10</span>
          <span class="ai-coach-verdict">✨ ${esc(r.verdict || 'Tone Feedback')}</span>
        </div>
        ${sylChips}
        ${r.overall_tip ? `<p class="ai-coach-tip">${esc(r.overall_tip)}</p>` : ''}
      </div>`;
    }

    return `<div class="speech-judge-panel" aria-label="3-tier speech coaching">
      <div class="speech-tier-row">
        <button type="button" id="btn-record-voice" class="rec-btn ${isRecording ? 'recording' : ''}">
          <span>${isRecording ? '⏹ Stop' : '🎙️ Record'}</span>
        </button>
        ${hasRec ? `
          <button type="button" id="btn-play-my-voice" class="rec-btn">▶ My Voice</button>
          <button type="button" id="btn-ab-compare" class="rec-btn ab-btn">🔁 Native → Me</button>
        ` : ''}
        <button type="button" id="btn-mic-check" class="rec-btn ${micListening ? 'recording' : ''}">
          <span>🗣️ Free th-TH Check</span>
        </button>
        <button type="button" id="btn-ai-tone-coach" class="rec-btn ai-coach-btn" ${cardState.aiCoachLoading ? 'disabled' : ''}>
          <span>✨ AI Tone Coach</span>
        </button>
      </div>
      <div id="speech-status-line" class="speech-status-line">${verdictHtml}<span>${esc(st.text)}</span></div>
      ${aiBlock}
    </div>`;
  }

  function renderRevealPanel(card) {
    const p = card.phrase;
    const audio = card.audio || {};
    const showThai = isThaiVisibleOnCard();
    const suggestedRating = cardState.drillType === 'listen_tap'
      ? (cardState.listenCorrect ? 'good' : 'again')
      : null;

    const audioRow = cardState.drillType !== 'listen_tap'
      ? `<div class="speed-row">
          <button type="button" class="speed-btn" id="btn-play-slow" data-audio-url="${esc(audio.slow_url || '')}" data-audio-rate="0.78">🐢 Slow</button>
          <button type="button" class="speed-btn" id="btn-play-natural" data-audio-url="${esc(audio.natural_url || '')}" data-audio-rate="0.94">⚡ Natural</button>
          <button type="button" class="speed-btn" id="btn-shadow-loop">🔁 Shadow Loop</button>
        </div>`
      : '';

    const spokeToggle = cardState.drillType !== 'listen_tap'
      ? `<button type="button" id="btn-toggle-spoke" class="spoke-check-pill ${cardState.spokeAloud ? 'checked' : ''}">
          <span>${cardState.spokeAloud ? '✓' : '○'}</span>
          <span>Spoke aloud</span>
        </button>`
      : '';

    return `<div class="reveal-panel">
      ${audioRow}
      <div class="reveal-phonetics">
        <p class="reveal-romanization">${esc(p.romanization)}</p>
        <p class="reveal-english">${esc(p.english)}</p>
      </div>

      ${renderSyllableStrip(p.syllables)}

      ${cardState.drillType !== 'listen_tap' ? renderSpeechJudgePanel() : ''}

      <div class="gloss-tip-grid">
        ${p.literal_gloss ? `<div class="info-strip">
          <span class="info-strip-label">Literal Chunks</span>
          <span class="info-strip-text">${esc(p.literal_gloss)}</span>
        </div>` : ''}
        ${p.usage_tip ? `<div class="info-strip tip-strip">
          <span class="info-strip-label">Bangkok Tip</span>
          <span class="info-strip-text">${esc(p.usage_tip)}</span>
        </div>` : ''}
      </div>

      <div class="thai-script-footer">
        <button type="button" id="btn-card-thai-toggle" class="thai-script-toggle">
          ${showThai ? 'Hide Thai script' : 'Show Thai script'}
        </button>
        ${spokeToggle}
        ${showThai ? `<div class="thai-script-box" lang="th">${esc(p.thai)}</div>` : ''}
      </div>

      <div class="fsrs-section">
        <span class="fsrs-label">Rate recall · schedules next FSRS review</span>
        <div class="fsrs-grid">
          <button type="button" class="fsrs-btn fsrs-again ${suggestedRating === 'again' ? 'suggested' : ''}" data-rate="again">
            <strong>Again</strong>
            <span>1 · Weak 2×</span>
          </button>
          <button type="button" class="fsrs-btn fsrs-hard" data-rate="hard">
            <strong>Hard</strong>
            <span>2 · Soon</span>
          </button>
          <button type="button" class="fsrs-btn fsrs-good ${suggestedRating === 'good' ? 'suggested' : ''}" data-rate="good">
            <strong>Good</strong>
            <span>3 · Solid</span>
          </button>
          <button type="button" class="fsrs-btn fsrs-easy" data-rate="easy">
            <strong>Easy</strong>
            <span>4 · Instant</span>
          </button>
        </div>
      </div>
    </div>`;
  }

  function renderCurrentCard() {
    const { card, drillType, revealed } = cardState;
    const p = card.phrase;
    const audio = card.audio || {};
    const mod = moduleMap.get(p.module_id);
    const showThai = isThaiVisibleOnCard();

    let badgeLabel = 'EAR REFLEX';
    let badgeCls = 'drill-listen';
    if (drillType === 'dialogue_reply') {
      badgeLabel = '2-TURN DIALOGUE';
      badgeCls = 'drill-dialogue';
    } else if (drillType === 'speak_recall') {
      badgeLabel = 'SPEAK & SHADOW';
      badgeCls = 'drill-speak';
    }

    let bodyHtml = '';

    // ---- 1. LISTEN & TAP ----
    if (drillType === 'listen_tap') {
      const choicesHtml = cardState.choices
        .map((choice, idx) => {
          let cls = 'choice-btn';
          if (revealed) {
            if (choice === p.english) cls += ' correct';
            else if (idx === cardState.selectedIndex) cls += ' wrong';
            else cls += ' dimmed';
          }
          return `<button type="button" class="${cls}" data-choice-idx="${idx}" ${revealed ? 'disabled' : ''}>
            <span class="choice-num">${idx + 1}</span>
            <span>${esc(choice)}</span>
          </button>`;
        })
        .join('');

      bodyHtml = `
        <div class="audio-hero">
          <button type="button" id="btn-audio-orb" class="audio-orb" data-audio-url="${esc(audio.natural_url || audio.slow_url || '')}" data-audio-rate="0.94" aria-label="Play Thai audio">
            <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
            </svg>
          </button>
          <p class="audio-prompt-caption">${revealed ? 'Compare sound with 5-tone contours below' : 'Listen first — tap the exact English meaning'}</p>
          <div class="speed-row">
            <button type="button" class="speed-btn" id="btn-play-slow" data-audio-url="${esc(audio.slow_url || '')}" data-audio-rate="0.78">🐢 Slow</button>
            <button type="button" class="speed-btn" id="btn-play-natural" data-audio-url="${esc(audio.natural_url || '')}" data-audio-rate="0.94">⚡ Natural</button>
          </div>
        </div>

        <div class="choices-grid">${choicesHtml}</div>
        ${revealed ? renderRevealPanel(card) : ''}
      `;
    }

    // ---- 2. 2-TURN DIALOGUE REPLY ----
    else if (drillType === 'dialogue_reply') {
      const dp = p.dialogue_prompt || {
        speaker_gender: 'female',
        role: 'Bangkok Local',
        romanization: '',
        english: '',
        thai: '',
      };
      const genderLabel = dp.speaker_gender === 'male' ? 'Male local' : 'Female local';

      bodyHtml = `
        <div class="local-bubble">
          <div class="local-bubble-top">
            <span class="local-speaker-label">${esc(dp.role || 'Local')} · ${genderLabel}</span>
            <button type="button" id="btn-play-prompt" class="speed-btn" data-audio-url="${esc(audio.prompt_url || '')}" data-audio-thai="${esc(dp.thai || '')}">
              🔊 Replay Local
            </button>
          </div>
          ${dp.romanization ? `<p class="local-rom">${esc(dp.romanization)}</p>` : ''}
          ${showThai && dp.thai ? `<p class="local-thai" lang="th">${esc(dp.thai)}</p>` : ''}
          <button type="button" id="btn-toggle-dialogue-hint" class="local-hint-btn">
            ${cardState.showDialogueEnHint ? 'Hide English meaning' : 'Show English hint'}
          </button>
          ${cardState.showDialogueEnHint && dp.english ? `<p class="local-en-hint">“${esc(dp.english)}”</p>` : ''}
        </div>

        <div class="speak-prompt-box">
          <div class="speak-prompt-eyebrow">Your Male Reply (phǒm / khráp)</div>
          <p class="speak-prompt-english">${esc(p.english)}</p>
        </div>

        ${!revealed ? `
          ${prefs.pauseTimer ? `<div class="recall-beat">
            <div class="recall-beat-header">
              <span id="recall-beat-text">${esc(cardState.recallText || 'Speak aloud · 3s')}</span>
              <span>Pimsleur recall</span>
            </div>
            <div class="recall-beat-track"><div id="recall-beat-fill" class="recall-beat-fill" style="width:${Math.round(cardState.recallPct || 0)}%"></div></div>
          </div>` : ''}

          ${renderSpeechJudgePanel()}

          <button type="button" id="btn-reveal-answer" class="btn-primary btn-full">Reveal &amp; Compare</button>
        ` : renderRevealPanel(card)}
      `;
    }

    // ---- 3. SPEAK & SHADOW RECALL ----
    else {
      bodyHtml = `
        <div class="speak-prompt-box">
          <div class="speak-prompt-eyebrow">Say aloud in male Bangkok Thai</div>
          <p class="speak-prompt-english">${esc(p.english)}</p>
        </div>

        ${!revealed ? `
          ${prefs.pauseTimer ? `<div class="recall-beat">
            <div class="recall-beat-header">
              <span id="recall-beat-text">${esc(cardState.recallText || 'Speak aloud · 3s')}</span>
              <span>Pimsleur recall</span>
            </div>
            <div class="recall-beat-track"><div id="recall-beat-fill" class="recall-beat-fill" style="width:${Math.round(cardState.recallPct || 0)}%"></div></div>
          </div>` : ''}

          ${renderSpeechJudgePanel()}

          <button type="button" id="btn-reveal-answer" class="btn-primary btn-full">Reveal &amp; Listen</button>
        ` : renderRevealPanel(card)}
      `;
    }

    dom.sessionStage.innerHTML = `
      <div class="drill-card" data-drill-type="${esc(drillType)}" data-thai-visible="${showThai ? 'true' : 'false'}">
        <div class="drill-badges">
          <div class="drill-badge-left">
            <span class="drill-type-pill ${badgeCls}">${badgeLabel}</span>
            ${card.is_new ? '<span class="badge-new">NEW</span>' : ''}
          </div>
          ${mod ? `<span class="badge-role">${esc(mod.icon || '')} ${esc(mod.title)}</span>` : ''}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function handleSelectChoice(idx) {
    if (!cardState || cardState.revealed) return;
    const chosen = cardState.choices[idx];
    if (chosen === undefined) return;
    cardState.selectedIndex = idx;
    cardState.listenCorrect = chosen === cardState.card.phrase.english;
    cardState.revealed = true;
    renderCurrentCard();
  }

  function handleRevealAnswer() {
    if (!cardState || cardState.revealed) return;
    stopRecallTimer();
    stopMic();
    if (isRecording) stopRecording(false);
    cardState.revealed = true;
    renderCurrentCard();

    if (prefs.autoPlay) {
      const audio = cardState.card.audio || {};
      const url = (cardState.card.is_new && prefs.slowNew && audio.slow_url)
        ? audio.slow_url
        : (audio.natural_url || audio.slow_url);
      const btn = url === audio.slow_url ? $('#btn-play-slow') : $('#btn-play-natural');
      playUrl(url, btn, null, cardState.card.phrase.thai, 0.94);
    }
  }

  async function submitRating(rating) {
    if (!session || !cardState || !cardState.revealed || isSubmittingReview) return;
    isSubmittingReview = true;
    cleanupCardRecording();
    stopAudio();
    stopRecallTimer();
    stopMic();

    const { card, drillType, spokeAloud } = cardState;
    const phraseId = card.phrase.id;
    const isCustom = Boolean(card.phrase.is_custom);

    $$('[data-rate]', dom.sessionStage).forEach((b) => { b.disabled = true; });

    try {
      let resp;
      if (backendMode === 'server' && !isCustom) {
        resp = await apiJson('./api/review', {
          method: 'POST',
          body: JSON.stringify({
            phrase_id: phraseId,
            rating,
            drill_type: drillType,
            spoke_aloud: Boolean(spokeAloud),
          }),
        });
      } else {
        resp = applyStandaloneReview(phraseId, rating, drillType, Boolean(spokeAloud));
      }

      if (appState && resp) {
        if (resp.card_progress) {
          if (!appState.progress) appState.progress = { cards: {} };
          if (!appState.progress.cards) appState.progress.cards = {};
          appState.progress.cards[phraseId] = resp.card_progress;
        }
        if (resp.stats) appState.stats = resp.stats;
        if (resp.nightly_preview) appState.nightly_preview = resp.nightly_preview;
      }

      session.results.push({ phrase_id: phraseId, rating, spoke_aloud: Boolean(spokeAloud) });
      session.index += 1;
      loadCurrentCard();
    } catch (err) {
      isSubmittingReview = false;
      $$('[data-rate]', dom.sessionStage).forEach((b) => { b.disabled = false; });
      showToast(err.message || 'Could not save review.', 'error');
    }
  }

  function renderSessionSummary() {
    dom.sessionProgressFill.style.width = '100%';
    const total = session.results.length;
    dom.sessionCounter.textContent = `${total} / ${total}`;

    const solid = session.results.filter((r) => r.rating === 'good' || r.rating === 'easy').length;
    const spoken = session.results.filter((r) => r.spoke_aloud).length;
    const ratePct = total > 0 ? Math.round((solid / total) * 100) : 100;
    const sleepCount = (appState && appState.nightly_preview && appState.nightly_preview.phrase_count) || 0;

    dom.sessionStage.innerHTML = `
      <div class="summary-card">
        <div class="summary-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>
        <h2>Sprint complete.</h2>
        <p>Every phrase you drilled is now locked into your FSRS schedule.</p>

        <div class="summary-stats">
          <div class="summary-stat">
            <span class="summary-stat-val">${total}</span>
            <span class="summary-stat-lbl">Drilled</span>
          </div>
          <div class="summary-stat">
            <span class="summary-stat-val">${ratePct}%</span>
            <span class="summary-stat-lbl">Solid / Easy</span>
          </div>
          <div class="summary-stat">
            <span class="summary-stat-val">${spoken}</span>
            <span class="summary-stat-lbl">Spoken Aloud</span>
          </div>
        </div>

        <div class="summary-sleep-note">
          🌙 <strong>Tonight's Live Sleep Session</strong> now queues <strong>${sleepCount} covered phrase${sleepCount === 1 ? '' : 's'}</strong> — strictly covered-only.
        </div>

        <div class="summary-actions">
          <button type="button" id="btn-summary-sleep" class="btn-primary">Open Tonight's Sleep</button>
          <button type="button" id="btn-summary-done" class="btn-secondary">Back to Home</button>
        </div>
      </div>
    `;
  }

  // ========================================================================
  // Export, Import & Reset Progress
  // ========================================================================

  function exportProgressJson() {
    if (!appState) return;
    const payload = {
      exported_at: new Date().toISOString(),
      app: 'KhrapFlow',
      version: 2,
      stats: appState.stats,
      progress: appState.progress,
      custom_missions: loadCustomMissions(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khrapflow-progress-${localDateKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Progress JSON exported.', 'success');
  }

  async function importProgressFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const importedProgress = (parsed && parsed.progress && parsed.progress.cards)
        ? parsed.progress
        : (parsed && parsed.cards ? parsed : null);

      if (!importedProgress || typeof importedProgress.cards !== 'object') {
        throw new Error('Invalid KhrapFlow progress JSON format.');
      }

      saveStandaloneProgress({
        cards: importedProgress.cards,
        streak_days: Number(importedProgress.streak_days) || (parsed.stats && Number(parsed.stats.streak_days)) || 0,
        last_active_date: importedProgress.last_active_date || localDateKey(),
      });

      if (parsed.custom_missions && Array.isArray(parsed.custom_missions.modules)) {
        saveCustomMissions(parsed.custom_missions);
      }

      const coveredCount = Object.values(importedProgress.cards).filter((c) => c && c.covered).length;
      await refreshState(true);
      showToast(`Imported ${coveredCount} covered phrase${coveredCount === 1 ? '' : 's'} cleanly!`, 'success');
    } catch (err) {
      showToast(err.message || 'Import failed.', 'error');
    } finally {
      dom.importProgressInput.value = '';
    }
  }

  function openResetModal() {
    dom.confirmModal.classList.remove('hidden');
  }

  function closeResetModal() {
    dom.confirmModal.classList.add('hidden');
  }

  async function confirmResetProgress() {
    closeResetModal();
    try {
      if (backendMode === 'server') {
        await apiJson('./api/reset-progress', { method: 'POST', body: '{}' });
      }
      saveStandaloneProgress({ cards: {}, streak_days: 0, last_active_date: null });
      showToast('Progress reset cleanly.', 'success');
      await refreshState();
    } catch (err) {
      showToast(err.message || 'Reset failed.', 'error');
    }
  }

  // ========================================================================
  // Event Binding
  // ========================================================================

  function bindEvents() {
    // Tab navigation
    $$('.nav-btn, .bnav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    // Home actions
    dom.btnStartDaily.addEventListener('click', () => startSession('daily'));
    dom.btnStartWeak.addEventListener('click', () => startSession('weak'));
    dom.btnStartDialogue.addEventListener('click', () => startSession('dialogue'));
    dom.kpiSleepCard.addEventListener('click', () => setTab('sleep'));

    dom.nextMissionContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-launch-mission]');
      if (btn) startSession('mission', btn.dataset.launchMission);
    });

    // Missions tab
    dom.btnOpenCustomPack.addEventListener('click', openCustomPackModal);
    dom.btnCloseCustomPack.addEventListener('click', closeCustomPackModal);
    dom.btnCancelCustomPack.addEventListener('click', closeCustomPackModal);
    dom.customPackModal.addEventListener('click', (e) => {
      if (e.target === dom.customPackModal) closeCustomPackModal();
    });
    dom.btnGotoKeySettings.addEventListener('click', () => {
      closeCustomPackModal();
      setTab('settings');
      dom.inputGeminiKey.focus();
    });
    dom.btnGenerateCustomPack.addEventListener('click', generateCustomTripPack);

    $$('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeTrackFilter = chip.dataset.track;
        $$('.filter-chip').forEach((c) => c.classList.toggle('active', c === chip));
        renderMissionsTab();
      });
    });

    dom.missionsList.addEventListener('click', (e) => {
      const del = e.target.closest('[data-delete-custom]');
      if (del) {
        deleteCustomMission(del.dataset.deleteCustom);
        return;
      }
      const launch = e.target.closest('[data-launch-mission]');
      if (launch) {
        startSession('mission', launch.dataset.launchMission);
        return;
      }
      const toggle = e.target.closest('[data-toggle-drawer]');
      if (toggle) {
        const id = toggle.dataset.toggleDrawer;
        if (expandedMissionIds.has(id)) expandedMissionIds.delete(id);
        else expandedMissionIds.add(id);
        renderMissionsTab();
        return;
      }
      const audioBtn = e.target.closest('[data-quick-audio]');
      if (audioBtn) {
        playUrl(audioBtn.dataset.quickAudio, audioBtn, null, audioBtn.dataset.quickThai || null, 0.94);
      }
    });

    // Sleep tab actions
    dom.btnSleepStartDrill.addEventListener('click', () => startSession('daily'));
    dom.btnStartLiveSleep.addEventListener('click', startLiveSleepSession);

    dom.sleepTimerChips.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-sleep-timer]');
      if (chip) applySleepTimerSelection(chip.dataset.sleepTimer);
    });

    dom.optAudioOnly.addEventListener('change', () => {
      prefs.audioOnly = dom.optAudioOnly.checked;
      savePrefs();
      renderSleepTab();
    });
    dom.optUploadGdrive.addEventListener('change', () => {
      prefs.uploadGdrive = dom.optUploadGdrive.checked;
      savePrefs();
    });
    dom.btnGenerateNightly.addEventListener('click', triggerNightlyGenerate);

    dom.sleepBucketsContainer.addEventListener('click', (e) => {
      const audioBtn = e.target.closest('[data-quick-audio]');
      if (audioBtn) {
        playUrl(audioBtn.dataset.quickAudio, audioBtn, null, audioBtn.dataset.quickThai || null, 0.94);
      }
    });

    dom.playerModeSwitch.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-player-mode]');
      if (!btn) return;
      prefs.playerMode = btn.dataset.playerMode;
      savePrefs();
      if (appState && appState.nightly_preview) {
        renderNightlyPlayer(appState.nightly_preview.latest_output);
      }
    });

    // OLED Live Sleep Overlay controls
    dom.btnExitSleep.addEventListener('click', stopLiveSleepSession);
    dom.btnOledPlayPause.addEventListener('click', toggleSleepPause);
    dom.btnOledPrev.addEventListener('click', () => jumpSleepItem(-1));
    dom.btnOledNext.addEventListener('click', () => jumpSleepItem(1));

    dom.sliderRainVol.addEventListener('input', () => {
      prefs.rainVol = Number(dom.sliderRainVol.value);
      dom.valRainVol.textContent = `${prefs.rainVol}%`;
      savePrefs();
      if (sleepCtx.audioCtx && sleepCtx.rainGain && !sleepCtx.inFadeTail) {
        sleepCtx.rainGain.gain.setTargetAtTime(getBaseRainGain(), sleepCtx.audioCtx.currentTime, 0.08);
      }
    });

    dom.sliderOledDim.addEventListener('input', () => {
      prefs.oledDim = Number(dom.sliderOledDim.value);
      dom.valOledDim.textContent = `${prefs.oledDim}%`;
      dom.sleepOledContent.style.opacity = String(Math.max(0.2, prefs.oledDim / 100));
      savePrefs();
    });

    dom.oledTimerPills.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-oled-timer]');
      if (pill) applySleepTimerSelection(pill.dataset.oledTimer);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && sleepCtx.active && !sleepCtx.paused) {
        requestSleepWakeLock();
      }
    });

    // Settings toggles & Gemini API Key
    dom.prefAutoplay.addEventListener('change', () => {
      prefs.autoPlay = dom.prefAutoplay.checked;
      savePrefs();
    });
    dom.prefShowThai.addEventListener('change', () => {
      prefs.showThai = dom.prefShowThai.checked;
      savePrefs();
      renderMissionsTab();
      renderSleepTab();
    });
    dom.prefPauseTimer.addEventListener('change', () => {
      prefs.pauseTimer = dom.prefPauseTimer.checked;
      savePrefs();
    });
    dom.prefSlowNew.addEventListener('change', () => {
      prefs.slowNew = dom.prefSlowNew.checked;
      savePrefs();
    });

    dom.btnToggleKeyVis.addEventListener('click', () => {
      const isPwd = dom.inputGeminiKey.type === 'password';
      dom.inputGeminiKey.type = isPwd ? 'text' : 'password';
      dom.btnToggleKeyVis.textContent = isPwd ? 'Hide' : 'Show';
    });

    dom.btnSaveGeminiKey.addEventListener('click', () => {
      const val = dom.inputGeminiKey.value.trim();
      setGeminiKey(val);
      syncSettingsInputs();
      showToast(val ? 'Gemini key saved locally on this device.' : 'Gemini key cleared.', 'success');
    });

    dom.btnClearGeminiKey.addEventListener('click', () => {
      setGeminiKey('');
      dom.inputGeminiKey.value = '';
      syncSettingsInputs();
      showToast('Gemini key cleared from this device.', 'info');
    });

    dom.btnExportProgress.addEventListener('click', exportProgressJson);
    dom.btnImportProgress.addEventListener('click', () => dom.importProgressInput.click());
    dom.importProgressInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importProgressFile(file);
    });

    dom.btnResetProgress.addEventListener('click', openResetModal);
    dom.btnModalCancel.addEventListener('click', closeResetModal);
    dom.btnModalConfirm.addEventListener('click', confirmResetProgress);
    dom.confirmModal.addEventListener('click', (e) => {
      if (e.target === dom.confirmModal) closeResetModal();
    });

    // Session Overlay events
    dom.btnCloseSession.addEventListener('click', () => closeSession());

    dom.sessionStage.addEventListener('click', (e) => {
      const target = e.target;

      const choiceBtn = target.closest('[data-choice-idx]');
      if (choiceBtn && !choiceBtn.disabled) {
        handleSelectChoice(Number(choiceBtn.dataset.choiceIdx));
        return;
      }

      const rateBtn = target.closest('[data-rate]');
      if (rateBtn && !rateBtn.disabled) {
        submitRating(rateBtn.dataset.rate);
        return;
      }

      const audioBtn = target.closest('[data-audio-url]');
      if (audioBtn && !audioBtn.disabled) {
        const fallbackThai = audioBtn.dataset.audioThai || (cardState ? cardState.card.phrase.thai : null);
        const rate = Number(audioBtn.dataset.audioRate) || 0.94;
        playUrl(audioBtn.dataset.audioUrl, audioBtn, null, fallbackThai, rate);
        return;
      }

      if (target.closest('#btn-shadow-loop')) {
        if (cardState) {
          const a = cardState.card.audio || {};
          startShadowLoop(a.slow_url, a.natural_url, target.closest('#btn-shadow-loop'), cardState.card.phrase.thai);
        }
        return;
      }

      if (target.closest('#btn-record-voice')) {
        toggleVoiceRecording();
        return;
      }

      if (target.closest('#btn-play-my-voice')) {
        playUserRecording(target.closest('#btn-play-my-voice'));
        return;
      }

      if (target.closest('#btn-ab-compare')) {
        playNativeThenMe(target.closest('#btn-ab-compare'));
        return;
      }

      if (target.closest('#btn-mic-check')) {
        if (cardState) toggleFreeThaiCheck(cardState.card.phrase);
        return;
      }

      if (target.closest('#btn-ai-tone-coach')) {
        runAiToneCoach();
        return;
      }

      if (target.closest('#btn-reveal-answer')) {
        handleRevealAnswer();
        return;
      }

      if (target.closest('#btn-toggle-dialogue-hint')) {
        if (cardState) {
          cardState.showDialogueEnHint = !cardState.showDialogueEnHint;
          renderCurrentCard();
        }
        return;
      }

      if (target.closest('#btn-card-thai-toggle')) {
        if (cardState) {
          cardState.localThaiOverride = !isThaiVisibleOnCard();
          renderCurrentCard();
        }
        return;
      }

      if (target.closest('#btn-toggle-spoke')) {
        if (cardState) {
          cardState.spokeAloud = !cardState.spokeAloud;
          renderCurrentCard();
        }
        return;
      }

      if (target.closest('#btn-summary-sleep')) {
        closeSession('sleep');
        return;
      }
      if (target.closest('#btn-summary-done')) {
        closeSession('practice');
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (!dom.confirmModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closeResetModal();
        return;
      }
      if (!dom.customPackModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closeCustomPackModal();
        return;
      }
      if (sleepCtx.active) {
        if (e.key === 'Escape') stopLiveSleepSession();
        else if (e.code === 'Space') { e.preventDefault(); toggleSleepPause(); }
        else if (e.key === 'ArrowRight') jumpSleepItem(1);
        else if (e.key === 'ArrowLeft') jumpSleepItem(-1);
        return;
      }

      if (!session || dom.sessionOverlay.classList.contains('hidden')) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        closeSession();
        return;
      }

      if (!cardState) return;
      const key = e.key.toLowerCase();

      if (['1', '2', '3', '4'].includes(key)) {
        e.preventDefault();
        const idx = Number(key) - 1;
        if (cardState.revealed) {
          submitRating(['again', 'hard', 'good', 'easy'][idx]);
        } else if (cardState.drillType === 'listen_tap') {
          handleSelectChoice(idx);
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (!cardState.revealed && (cardState.drillType === 'dialogue_reply' || cardState.drillType === 'speak_recall')) {
          handleRevealAnswer();
        } else {
          const a = cardState.card.audio || {};
          playUrl(a.natural_url || a.slow_url, $('#btn-play-natural') || $('#btn-audio-orb'), null, cardState.card.phrase.thai, 0.94);
        }
        return;
      }

      if (key === 'r') {
        e.preventDefault();
        const a = cardState.card.audio || {};
        if (cardState.drillType === 'dialogue_reply' && !cardState.revealed && a.prompt_url) {
          const dpThai = cardState.card.phrase.dialogue_prompt ? cardState.card.phrase.dialogue_prompt.thai : null;
          playUrl(a.prompt_url, $('#btn-play-prompt'), null, dpThai, 0.94);
        } else {
          playUrl(a.natural_url || a.slow_url, $('#btn-play-natural') || $('#btn-audio-orb'), null, cardState.card.phrase.thai, 0.94);
        }
        return;
      }

      if (key === 's') {
        e.preventDefault();
        const a = cardState.card.audio || {};
        playUrl(a.slow_url, $('#btn-play-slow'), null, cardState.card.phrase.thai, 0.78);
        return;
      }

      if (key === 't') {
        e.preventDefault();
        cardState.localThaiOverride = !isThaiVisibleOnCard();
        renderCurrentCard();
      }
    });
  }

  // ========================================================================
  // Service Worker Registration & Boot
  // ========================================================================

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
  }

  async function init() {
    renderToneLegend();
    syncSettingsInputs();
    bindEvents();
    registerServiceWorker();

    const serverState = await probeLocalBackend();
    if (serverState) {
      backendMode = 'server';
      baseCurriculum = serverState.curriculum;
      serverState.curriculum = buildMergedCurriculum(baseCurriculum);
      appState = serverState;
      indexCurriculum();
      renderAll();
      checkNightlyStatusOnce();
    } else {
      backendMode = 'standalone';
      await refreshState();
    }
  }

  init();
})();
