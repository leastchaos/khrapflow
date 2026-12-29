/* ==========================================================================
   KhrapFlow — Thai Beats Song Studio (window.KhrapFlowSongStudio)
   100% Lessons-First Karaoke & Dual-Engine Audio Studio:
   - Engine A (flow_song): Synced Google Flow Music MP3s with millisecond
     karaoke sync, instant tap-to-seek, seamless line looping, pitch-preserved
     tempo (0.85x / 1.0x / 1.15x), live 12-bar Web Audio visualizer, and
     1-tap Pure Thai spoken tone reference clips (./audio/{phrase_id}_nat.mp3).
   - Engine B (beat_stem): Sample-accurate 25ms lookahead Web Audio scheduler
     (120ms horizon) for Call-and-Response Lesson Remixes, My Revision Mix,
     Recently Covered, OLED Sleep Groove Mode, and Bonus Pattern Beats.
   - Zero secrets. Zero IPA. Zero female Thai particles. Zero nested <button>.
   ========================================================================== */

'use strict';

(() => {
  const SONGS_JSON_URL = './data/songs.json';
  const PREFS_KEY = 'khrapflow_song_studio_prefs_v1';
  const HISTORY_KEY = 'khrapflow_song_studio_hist_v1';

  const MODES = [
    { id: 'overview', label: 'Overview', key: '1' },
    { id: 'lyrics', label: 'Lyrics', key: '2' },
    { id: 'listen', label: 'Listen', key: '3' },
    { id: 'sing', label: 'Sing', key: '4' },
  ];

  const TEMPOS = [
    { rate: 0.85, label: '0.85× Slow' },
    { rate: 1.0, label: '1.0× Groove' },
    { rate: 1.15, label: '1.15× Hype' },
  ];

  const SLEEP_TEMPO_LABEL = '0.90× Chill';

  const SLEEP_TIMERS = [0, 10, 15, 20, 30, 45];
  const SLEEP_FADE_SEC = 12;

  const LYRIC_DISPLAYS = [
    { id: 'all', label: 'All' },
    { id: 'en_rom', label: 'EN+Rom' },
    { id: 'thai', label: 'Thai' },
    { id: 'memory', label: 'Memory: EN' },
  ];

  const FALLBACK_BEATS = [
    { id: 'trap_110', label: '🔥 Trap Bounce', bpm: 110, bars: 4, url: './audio/songs/beats/trap_110.mp3' },
    { id: 'boombap_104', label: '🥁 Boom-Bap', bpm: 104, bars: 4, url: './audio/songs/beats/boombap_104.mp3' },
    { id: 'lofi_96', label: '🎧 Bangkok Lo-Fi', bpm: 96, bars: 4, url: './audio/songs/beats/lofi_96.mp3' },
    { id: 'funk_116', label: '⚡ Street Funk', bpm: 116, bars: 4, url: './audio/songs/beats/funk_116.mp3' },
  ];

  const MODULE_SHORT_NAMES = {
    m01: 'Reflexes',
    m02: 'Airport',
    m03: 'Taxi & Grab',
    m04: 'Street Food',
    m05: 'Markets',
    m06: 'Business',
    m07: 'Client Dining',
    m08: 'Socializing',
    m09: 'Fix & Rx',
    m10: 'Evening',
    m11: 'Numbers',
    m12: 'Spoken Glue',
  };

  const REMIX_ACCENTS = {
    core: '#F2B84B',
    leisure: '#38BDF8',
    business: '#A78BFA',
    custom: '#34D399',
  };

  const TONE_MARKS = {
    mid: { mark: '─', label: 'Mid' },
    low: { mark: '↘', label: 'Low' },
    falling: { mark: '⌃', label: 'Fall' },
    high: { mark: '↗', label: 'High' },
    rising: { mark: '⌄', label: 'Rise' },
  };

  const LOOKAHEAD_MS = 25;
  const SCHEDULE_AHEAD_SEC = 0.12;
  const DUCK_GAIN = 0.78;
  const FLOW_REF_DUCK_GAIN = 0.22;
  const MAX_CACHE_BUFFERS = 130;

  // ---- Utilities ----
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hexToRgb(hex) {
    const clean = String(hex || '#38BDF8').replace('#', '').trim();
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    if (!Number.isFinite(num)) return [56, 189, 248];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function contrastInk(hex) {
    const [r, g, b] = hexToRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.56 ? '#06101B' : '#FFFFFF';
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore quota errors
    }
  }

  function getBridge() {
    return window.__khrapflowBridge || {};
  }

  function showToast(msg, type = 'info') {
    const b = getBridge();
    if (typeof b.showToast === 'function') b.showToast(msg, type);
  }

  function normalizeTone(t) {
    const s = String(t || 'mid').toLowerCase().trim();
    if (TONE_MARKS[s]) return s;
    return 'mid';
  }

  function formatTimeSec(sec) {
    const safe = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function getModuleShortName(mod) {
    if (!mod) return '';
    if (MODULE_SHORT_NAMES[mod.id]) return MODULE_SHORT_NAMES[mod.id];
    const clean = String(mod.title || mod.id).replace(/[&,]/g, ' ').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).join(' ') || mod.id.toUpperCase();
  }

  function getModuleCodeLabel(modId) {
    const s = String(modId || '').trim();
    if (/^m\d+$/i.test(s)) return s.toUpperCase();
    return s.toUpperCase().slice(0, 6);
  }

  function getTempoLabel(rate) {
    const found = TEMPOS.find((t) => t.rate === rate);
    if (found) return found.label;
    if (Math.abs(rate - 0.9) < 0.01) return SLEEP_TEMPO_LABEL;
    return `${rate.toFixed(2)}×`;
  }

  // ---- Persistent Preferences ----
  const savedPrefs = loadJson(PREFS_KEY, {});
  const validSavedTempo =
    TEMPOS.some((t) => t.rate === savedPrefs.tempoRate)
      ? savedPrefs.tempoRate
      : 1.0;

  const state = {
    open: false,
    loaded: false,
    loadingCatalog: false,
    loadingAudio: false,
    loadError: '',

    beats: FALLBACK_BEATS.slice(),
    bonusSongs: [],       // Bonus pattern tracks (dont_yaa, not_mai, etc.)
    flowSongs: [],        // Google Flow Music lesson songs (type: 'flow_song')
    flowSongsByModule: new Map(),
    personalMixes: [],    // revision_mix, recent_mix
    remixSongs: [],       // Beat call-and-response remixes for every curriculum module
    remixSongsByModule: new Map(),
    lessonModules: [],    // Ordered curriculum modules for the Lesson Chip Strip
    moduleEnginePref: {}, // { m01: 'flow' | 'beat' }

    activeSongId: null,
    activeBeatId: savedPrefs.beatId || null,
    mode: MODES.some((m) => m.id === savedPrefs.mode) ? savedPrefs.mode : 'lyrics',
    tempoRate: validSavedTempo,
    lyricDisplay: LYRIC_DISPLAYS.some((d) => d.id === savedPrefs.lyricDisplay) ? savedPrefs.lyricDisplay : 'all',
    introEnabled: typeof savedPrefs.introEnabled === 'boolean' ? savedPrefs.introEnabled : true,
    beatVolume: Number.isFinite(Number(savedPrefs.beatVolume)) ? Math.min(1, Math.max(0, Number(savedPrefs.beatVolume))) : 0.72,
    vocalVolume: Number.isFinite(Number(savedPrefs.vocalVolume)) ? Math.min(1, Math.max(0, Number(savedPrefs.vocalVolume))) : 0.96,
    flowVolume: Number.isFinite(Number(savedPrefs.flowVolume)) ? Math.min(1, Math.max(0, Number(savedPrefs.flowVolume))) : 0.92,
    daytimeBeatVolume: null,
    loopLine: false,
    autoLoopTrack: Boolean(savedPrefs.autoLoopTrack),

    // OLED Sleep Groove Mode & English Cue
    sleepMode: false,
    includeEnCue: Boolean(savedPrefs.includeEnCue),
    sleepTimerMinutes: 0,
    sleepTimerEndMs: 0,
    sleepFadingOut: false,
    sleepCountdownText: '',

    drawerOpen: false,
    drawerTab: 'lessons', // 'lessons' | 'bonus'
    mixerOpen: false,
    completeModal: null,

    // Playback state
    playing: false,
    phase: 'idle', // 'idle' | 'intro' | 'en' | 'call' | 'echo' | 'flow'
    activeLineIdx: 0,
    activeBeatDot: -1,
    turnProgress: 0,
    auditionLineIdx: -1,
    pureThaiPlayingIdx: -1,
    flowCurrentSec: 0,
    flowDurationSec: 0,

    // Sing mode + Mic Rhythm Meter
    micEnabled: false,
    micError: '',
    micLevel: 0,
    rhythmCombo: 0,
    bestComboRun: 0,
    onBeatHits: 0,
    currentLineHit: false,
    onBeatToastUntil: 0,
    linesGroovedInRun: 0,
    completedCountInSession: 0,
  };

  function persistPrefs() {
    saveJson(PREFS_KEY, {
      beatId: state.activeBeatId,
      mode: state.mode,
      tempoRate: state.sleepMode ? 1.0 : state.tempoRate,
      lyricDisplay: state.lyricDisplay,
      introEnabled: state.introEnabled,
      beatVolume: state.sleepMode && state.daytimeBeatVolume !== null ? state.daytimeBeatVolume : state.beatVolume,
      vocalVolume: state.vocalVolume,
      flowVolume: state.flowVolume,
      autoLoopTrack: state.autoLoopTrack,
      includeEnCue: state.includeEnCue,
    });
  }

  // ---- Audio Engine State ----
  const audio = {
    ctx: null,
    masterGain: null,
    analyser: null,
    freqBuf: null,
    beatGain: null,
    beatDuckGain: null,
    vocalGain: null,
    flowGain: null,
    flowDuckGain: null,

    // Flow <audio> element pipeline
    flowEl: null,
    flowSource: null,
    flowWebAudioBound: false,
    flowLoadedUrl: '',
    flowPlayToken: 0,

    beatSource: null,
    beatSourceBeatId: null,
    activeVocalSources: new Set(),
    auditionToken: 0,
    pureThaiToken: 0,

    // LRU Buffer cache
    bufferCache: new Map(),
    inFlight: new Map(),

    // Scheduler state
    schedulerTimer: null,
    sleepTickTimer: null,
    sleepStopTimer: null,
    rafId: null,
    nextEventTime: 0,
    nextStep: null,
    pendingBeatId: null,
    visualQueue: [],
    currentVisual: null,

    // Mic analyzer
    micStream: null,
    micSource: null,
    micAnalyser: null,
    micTimeBuf: null,
    micNoiseFloor: 0.015,
    micHotFrames: 0,
  };

  let eventsBound = false;
  let keydownBound = false;
  let visibilityBound = false;

  // ---- DOM Helpers ----
  function getOverlay() {
    let el = document.getElementById('song-studio-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'song-studio-overlay';
      el.className = 'song-studio-overlay hidden';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Thai Beats Song Studio');
      const root = document.createElement('div');
      root.id = 'song-studio-root';
      root.className = 'ss-root';
      el.appendChild(root);
      document.body.appendChild(el);
    }
    return el;
  }

  function getRoot() {
    const overlay = getOverlay();
    let root = document.getElementById('song-studio-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'song-studio-root';
      root.className = 'ss-root';
      overlay.appendChild(root);
    }
    return root;
  }

  // ---- Curriculum Lookup & Active Lesson Detection ----
  function getCurriculumPhraseMap() {
    const b = getBridge();
    const cur = typeof b.getCurriculum === 'function' ? b.getCurriculum() : null;
    const map = new Map();
    if (cur && Array.isArray(cur.phrases)) {
      for (const p of cur.phrases) {
        if (p && p.id) map.set(p.id, p);
      }
    }
    return map;
  }

  function mapCurriculumPhraseToLine(p, badge = '', badgeKind = '') {
    const isCustom = Boolean(p.is_custom);
    return {
      id: p.id,
      phrase_id: p.id,
      en: p.english || '',
      thai: p.thai || '',
      rom: p.romanization || '',
      syllables: Array.isArray(p.syllables) ? p.syllables : [],
      en_url: isCustom ? null : `./audio/en/${p.id}_en.mp3`,
      call_url: isCustom ? null : `./audio/${p.id}_nat.mp3`,
      echo_url: isCustom ? null : `./audio/${p.id}_nat_v2.mp3`,
      fallback_echo_url: isCustom ? null : `./audio/${p.id}_nat.mp3`,
      pure_thai_url: isCustom ? null : `./audio/${p.id}_nat.mp3`,
      call_ms: 0,
      echo_ms: 0,
      isCustom,
      badge,
      badgeKind,
    };
  }

  function detectCurrentActiveModuleId() {
    const b = getBridge();
    const cur = typeof b.getCurriculum === 'function' ? b.getCurriculum() : null;
    const prog = typeof b.getProgress === 'function' ? b.getProgress() : null;
    const modules = (cur && Array.isArray(cur.modules))
      ? cur.modules.slice().sort((a, z) => (Number(a.order) || 999) - (Number(z.order) || 999))
      : [];
    const phrases = (cur && Array.isArray(cur.phrases)) ? cur.phrases : [];
    const cards = (prog && prog.cards && typeof prog.cards === 'object') ? prog.cards : {};

    const coreLessons = modules.filter((m) => /^m\d+$/i.test(String(m.id || '')) && !m.is_custom);
    const ordered = coreLessons.length ? coreLessons : modules;
    if (!ordered.length) return 'm01';

    let anyCovered = false;
    let firstIncompleteModId = null;
    let mostRecentModId = null;
    let mostRecentMs = 0;

    for (const mod of ordered) {
      const modPhrases = phrases.filter((p) => p && p.module_id === mod.id);
      if (!modPhrases.length) continue;

      let masteredCount = 0;
      let coveredCount = 0;
      let modLatestMs = 0;

      for (const p of modPhrases) {
        const cp = cards[p.id];
        if (!cp) continue;
        if (cp.covered) {
          coveredCount += 1;
          anyCovered = true;
        }
        const isMastered = Boolean(
          cp.covered && (Number(cp.stage) >= 3 || (Number(cp.reps) >= 3 && (Number(cp.lapses) || 0) === 0))
        );
        if (isMastered) masteredCount += 1;

        if (cp.last_reviewed_at) {
          const ms = new Date(cp.last_reviewed_at).getTime();
          if (!Number.isNaN(ms) && ms > modLatestMs) modLatestMs = ms;
        }
      }

      if (modLatestMs > mostRecentMs) {
        mostRecentMs = modLatestMs;
        mostRecentModId = mod.id;
      }

      if (!firstIncompleteModId && (coveredCount < modPhrases.length || masteredCount < modPhrases.length)) {
        firstIncompleteModId = mod.id;
      }
    }

    if (!anyCovered) return ordered[0].id || 'm01';
    if (firstIncompleteModId) return firstIncompleteModId;
    if (mostRecentModId) return mostRecentModId;
    return ordered[0].id || 'm01';
  }

  function getPreferredSongForModule(moduleId, forceEngine = null) {
    const flowSong = state.flowSongsByModule.get(moduleId) || null;
    const remixSong = state.remixSongsByModule.get(moduleId) || null;
    const pref = forceEngine || state.moduleEnginePref[moduleId] || 'flow';

    if (pref === 'beat' && remixSong) return remixSong;
    if (flowSong) return flowSong;
    if (remixSong) return remixSong;
    return null;
  }

  function getDefaultLessonSong() {
    const activeModId = detectCurrentActiveModuleId();
    return (
      getPreferredSongForModule(activeModId) ||
      state.flowSongs[0] ||
      state.remixSongs[0] ||
      state.personalMixes[0] ||
      state.bonusSongs[0] ||
      null
    );
  }

  // ---- Flow Song Normalization ----
  function normalizeFlowSong(raw, phraseMap) {
    if (!raw || typeof raw !== 'object') return null;
    const modId = String(raw.module_id || raw.moduleId || '').trim();
    const id = String(raw.id || (modId ? `flow_${modId}` : '')).trim();
    if (!id || !raw.audio_url) return null;

    const rawLines = Array.isArray(raw.lines) ? raw.lines : [];
    const lines = rawLines.map((ln, idx) => {
      const phraseId = String(ln.phrase_id || ln.phraseId || '').trim();
      const curPhrase = phraseId ? phraseMap.get(phraseId) : null;
      const startMs = Number.isFinite(Number(ln.start_ms)) ? Math.max(0, Number(ln.start_ms)) : 0;
      const nextStart = rawLines[idx + 1] && Number.isFinite(Number(rawLines[idx + 1].start_ms))
        ? Number(rawLines[idx + 1].start_ms)
        : 0;
      const endMs = Number.isFinite(Number(ln.end_ms)) && Number(ln.end_ms) > startMs
        ? Number(ln.end_ms)
        : (nextStart > startMs ? nextStart : startMs + 3500);

      const syllables = Array.isArray(ln.syllables) && ln.syllables.length
        ? ln.syllables
        : (curPhrase && Array.isArray(curPhrase.syllables) ? curPhrase.syllables : []);

      const pureUrl = ln.pure_thai_url
        || (phraseId ? `./audio/${phraseId}_nat.mp3` : null)
        || ln.call_url
        || null;

      return {
        id: ln.id || `${id}_l${idx + 1}`,
        phrase_id: phraseId,
        section: ln.section || '',
        en: ln.en || (curPhrase ? curPhrase.english : '') || '',
        thai: ln.thai || (curPhrase ? curPhrase.thai : '') || '',
        rom: ln.rom || (curPhrase ? curPhrase.romanization : '') || '',
        lyric_hook: ln.lyric_hook || '',
        start_ms: startMs,
        end_ms: endMs,
        syllables,
        pure_thai_url: pureUrl,
        call_url: ln.call_url || pureUrl,
        echo_url: ln.echo_url || (phraseId ? `./audio/${phraseId}_nat_v2.mp3` : pureUrl),
        fallback_echo_url: pureUrl,
      };
    });

    const durationMs = Number.isFinite(Number(raw.duration_ms)) && Number(raw.duration_ms) > 0
      ? Number(raw.duration_ms)
      : (lines.length ? lines[lines.length - 1].end_ms : 0);

    return {
      ...raw,
      id,
      module_id: modId,
      moduleId: modId,
      type: 'flow_song',
      isFlowSong: true,
      isLessonSong: Boolean(modId),
      isBonus: false,
      isRemix: false,
      title: raw.title || (modId ? `LESSON ${modId.replace(/^m0?/i, '')}` : 'FLOW SONG'),
      anchor_thai: raw.anchor_thai || 'ครับ',
      anchor_rom: raw.anchor_rom || 'khráp',
      anchor_en: raw.anchor_en || 'GOOGLE FLOW SONG',
      pattern_formula: raw.pattern_formula || raw.tagline || 'Original Google Flow studio lesson song.',
      tagline: raw.tagline || 'Original Google Flow Music track built from your lesson phrases.',
      accent: raw.accent || '#38BDF8',
      audio_url: raw.audio_url,
      duration_ms: durationMs,
      bpm: Number(raw.bpm) || 108,
      lines,
    };
  }

  // ---- Revision Mix & Lesson Remix Builders ----
  function computePhraseUrgency(phrase, cardProg, nowMs) {
    const cp = cardProg || {};
    let isDue = false;
    if (!cp.due_at) {
      isDue = true;
    } else {
      const dueMs = new Date(cp.due_at).getTime();
      isDue = Number.isNaN(dueMs) || dueMs <= nowMs;
    }

    let troubleScore = 0;
    if (
      window.KhrapFlowPedagogy &&
      typeof window.KhrapFlowPedagogy.computeTroublemakerScore === 'function'
    ) {
      troubleScore = Number(window.KhrapFlowPedagogy.computeTroublemakerScore(phrase, cp)) || 0;
    } else {
      troubleScore += (Number(cp.lapses) || 0) * 35;
      if (cp.last_rating === 'again') troubleScore += 32;
      else if (cp.last_rating === 'hard') troubleScore += 16;
      if (Number(cp.stage) === 1) troubleScore += 14;
      const stab = Number(cp.stability);
      if (Number.isFinite(stab)) troubleScore += Math.max(0, 15 - stab);
    }

    const isWeak =
      troubleScore >= 20 ||
      cp.last_rating === 'again' ||
      cp.last_rating === 'hard' ||
      (Number(cp.lapses) || 0) > 0 ||
      Number(cp.stage) === 1;

    let badge = 'Review';
    let badgeKind = 'review';
    if (isWeak && isDue) {
      badge = 'Weak · Due';
      badgeKind = 'weak';
    } else if (isWeak) {
      badge = 'Weak';
      badgeKind = 'weak';
    } else if (isDue) {
      badge = 'Due';
      badgeKind = 'due';
    }

    const stabNum = Number.isFinite(Number(cp.stability)) ? Number(cp.stability) : 999;
    const rankScore = (isDue ? 1000 : 0) + (isWeak ? 500 : 0) + troubleScore * 10 - Math.min(200, stabNum);

    return { isDue, isWeak, troubleScore, rankScore, badge, badgeKind };
  }

  function buildRevisionMixBundle() {
    const b = getBridge();
    const cur = typeof b.getCurriculum === 'function' ? b.getCurriculum() : null;
    const prog = typeof b.getProgress === 'function' ? b.getProgress() : null;
    const phrases = (cur && Array.isArray(cur.phrases)) ? cur.phrases : [];
    const cards = (prog && prog.cards && typeof prog.cards === 'object') ? prog.cards : {};
    const nowMs = Date.now();

    const coveredItems = [];
    let dueCount = 0;
    let weakCount = 0;

    for (const p of phrases) {
      if (!p || !p.id) continue;
      const cp = cards[p.id];
      if (!cp || !cp.covered) continue;
      const u = computePhraseUrgency(p, cp, nowMs);
      if (u.isDue) dueCount += 1;
      if (u.isWeak) weakCount += 1;
      const reviewedMs = cp.last_reviewed_at ? new Date(cp.last_reviewed_at).getTime() : 0;
      coveredItems.push({
        phrase: p,
        cardProg: cp,
        ...u,
        reviewedMs: Number.isNaN(reviewedMs) ? 0 : reviewedMs,
      });
    }

    const isStarterFallback = coveredItems.length === 0;
    let selectedRevision = [];
    let selectedRecent = [];

    if (isStarterFallback) {
      const m01 = phrases.filter((p) => p.module_id === 'm01').slice(0, 8);
      const fallbackSet = m01.length ? m01 : phrases.slice(0, 8);
      selectedRevision = fallbackSet.map((p) => mapCurriculumPhraseToLine(p, 'Starter', 'starter'));
      selectedRecent = fallbackSet.map((p) => mapCurriculumPhraseToLine(p, 'Starter', 'starter'));
    } else {
      const byUrgency = coveredItems.slice().sort((a, z) => {
        if (z.rankScore !== a.rankScore) return z.rankScore - a.rankScore;
        return a.reviewedMs - z.reviewedMs;
      });
      selectedRevision = byUrgency.slice(0, 12).map((item) =>
        mapCurriculumPhraseToLine(item.phrase, item.badge, item.badgeKind)
      );

      const byRecent = coveredItems.slice().sort((a, z) => z.reviewedMs - a.reviewedMs);
      selectedRecent = byRecent.slice(0, 12).map((item) =>
        mapCurriculumPhraseToLine(item.phrase, item.isWeak ? 'Weak' : 'Fresh', item.isWeak ? 'weak' : 'fresh')
      );
    }

    const lofiBeat = getBeatById('lofi_96') || state.beats[0];
    const starterNote = isStarterFallback
      ? 'Complete a sprint to personalize your Revision Mix! Previewing 8 Core Bangkok phrases.'
      : '';

    const revisionSong = {
      id: 'revision_mix',
      type: 'beat_stem',
      isFlowSong: false,
      isPersonalMix: true,
      isRevisionMix: true,
      isStarterFallback,
      starterNote,
      title: 'MY REVISION MIX',
      anchor_thai: '🎯 ทบทวน',
      anchor_rom: 'thóp-thuan',
      anchor_en: isStarterFallback ? 'CORE PREVIEW' : `${dueCount} DUE · ${weakCount} WEAK`,
      pattern_formula: isStarterFallback
        ? 'Complete your first sprint to auto-build a due & weak beat mix from your covered Thai!'
        : `Auto-ranked ${selectedRevision.length} covered phrases: Due today & weak spots first!`,
      tagline: isStarterFallback
        ? '8 starter m01 phrases · unlocks personalized FSRS revision mix after Sprint 1'
        : `${dueCount} due · ${weakCount} weak · refreshes live from your FSRS & Tone Gym history`,
      accent: '#F59E0B',
      default_beat: lofiBeat ? lofiBeat.id : 'lofi_96',
      beats_per_line: 8,
      intro_url: null,
      intro_text: '',
      intro_rom: '',
      intro_en: '',
      lines: selectedRevision,
    };

    const recentSong = {
      id: 'recent_mix',
      type: 'beat_stem',
      isFlowSong: false,
      isPersonalMix: true,
      isRecentMix: true,
      isStarterFallback,
      starterNote,
      title: 'RECENTLY COVERED',
      anchor_thai: '🔥 ล่าสุด',
      anchor_rom: 'lâa-sùt',
      anchor_en: isStarterFallback ? 'CORE PREVIEW' : `${selectedRecent.length} FRESH PHRASES`,
      pattern_formula: isStarterFallback
        ? 'Drill any mission to spin your newest covered phrases into an instant Thai beat!'
        : `Your ${selectedRecent.length} most recently practiced phrases locked on beat!`,
      tagline: isStarterFallback
        ? 'Starter preview · updates automatically as you cover new phrases'
        : 'Freshly covered phrases in reverse-chronological order · ideal for commute or sleep',
      accent: '#34D399',
      default_beat: state.beats[0] ? state.beats[0].id : 'trap_110',
      beats_per_line: 8,
      intro_url: null,
      intro_text: '',
      intro_rom: '',
      intro_en: '',
      lines: selectedRecent,
    };

    const summary = {
      count: selectedRevision.length,
      coveredCount: coveredItems.length,
      dueCount,
      weakCount,
      isStarterFallback,
      topPhrases: selectedRevision.slice(0, 5).map((ln) => ({
        id: ln.id,
        thai: ln.thai,
        rom: ln.rom,
        en: ln.en,
        badge: ln.badge,
        badgeKind: ln.badgeKind,
      })),
    };

    return {
      personalMixes: selectedRevision.length ? [revisionSong, recentSong] : [],
      summary,
    };
  }

  function buildRemixSongs() {
    const b = getBridge();
    const cur = typeof b.getCurriculum === 'function' ? b.getCurriculum() : null;
    if (!cur || !Array.isArray(cur.modules) || !Array.isArray(cur.phrases)) {
      state.lessonModules = [];
      state.remixSongsByModule = new Map();
      return [];
    }

    const byMod = new Map();
    for (const p of cur.phrases) {
      if (!p || !p.module_id) continue;
      if (!byMod.has(p.module_id)) byMod.set(p.module_id, []);
      byMod.get(p.module_id).push(p);
    }

    const sortedMods = cur.modules.slice().sort((a, z) => (Number(a.order) || 999) - (Number(z.order) || 999));
    const remixes = [];
    const remixMap = new Map();
    const lessonMods = [];

    for (const mod of sortedMods) {
      const phrases = byMod.get(mod.id) || [];
      if (!phrases.length) continue;
      const trackKey = mod.is_custom ? 'custom' : (mod.track || 'core');
      const code = getModuleCodeLabel(mod.id);
      const shortName = getModuleShortName(mod);
      lessonMods.push({
        id: mod.id,
        code,
        shortName,
        title: mod.title || mod.id,
        icon: mod.icon || '🎵',
        track: trackKey,
        phraseCount: phrases.length,
        isCustom: Boolean(mod.is_custom),
      });

      const remixObj = {
        id: `remix_${mod.id}`,
        type: 'beat_stem',
        isFlowSong: false,
        isRemix: true,
        isLessonSong: true,
        isBonus: false,
        module_id: mod.id,
        moduleId: mod.id,
        moduleIcon: mod.icon || '🥁',
        track: trackKey,
        title: `${code} · ${String(mod.title || mod.id).toUpperCase()}`,
        anchor_thai: `${mod.icon || '🥁'} ${code}`,
        anchor_rom: `${phrases.length} phrases`,
        anchor_en: 'BEAT CALL-ECHO',
        pattern_formula: mod.subtitle || 'Groove through every phrase in this lesson locked to a Bangkok beat!',
        tagline: `Lesson Call & Echo · ${phrases.length} native Bangkok phrases · 8-beat groove`,
        accent: REMIX_ACCENTS[trackKey] || '#38BDF8',
        default_beat: state.beats[0] ? state.beats[0].id : 'trap_110',
        beats_per_line: 8,
        intro_url: null,
        intro_text: '',
        intro_rom: '',
        intro_en: '',
        lines: phrases.map((p) => mapCurriculumPhraseToLine(p)),
      };
      remixes.push(remixObj);
      remixMap.set(mod.id, remixObj);
    }

    state.lessonModules = lessonMods;
    state.remixSongsByModule = remixMap;
    return remixes;
  }

  function refreshDynamicMixes() {
    const bundle = buildRevisionMixBundle();
    state.personalMixes = bundle.personalMixes;
    state.remixSongs = buildRemixSongs();
    return bundle.summary;
  }

  function getAllSongs() {
    return [...state.personalMixes, ...state.flowSongs, ...state.remixSongs, ...state.bonusSongs];
  }

  function getActiveSong() {
    const all = getAllSongs();
    if (!all.length) return null;
    return all.find((s) => s.id === state.activeSongId) || getDefaultLessonSong() || all[0];
  }

  function getActiveBeat() {
    if (!state.beats.length) return FALLBACK_BEATS[0];
    return getBeatById(state.activeBeatId) || state.beats[0];
  }

  function getBeatById(id) {
    if (!id) return state.beats[0] || FALLBACK_BEATS[0];
    const exact = state.beats.find((b) => b.id === id);
    if (exact) return exact;
    const norm = String(id).toLowerCase();
    if (norm.includes('lofi') || norm.includes('lo-fi')) {
      const m = state.beats.find((b) => /lofi|lo-fi/i.test(`${b.id} ${b.label}`));
      if (m) return m;
    }
    if (norm.includes('trap')) {
      const m = state.beats.find((b) => /trap/i.test(`${b.id} ${b.label}`));
      if (m) return m;
    }
    if (norm.includes('boom')) {
      const m = state.beats.find((b) => /boom/i.test(`${b.id} ${b.label}`));
      if (m) return m;
    }
    if (norm.includes('funk')) {
      const m = state.beats.find((b) => /funk/i.test(`${b.id} ${b.label}`));
      if (m) return m;
    }
    return state.beats[0] || FALLBACK_BEATS[0];
  }

  async function loadCatalog(force = false) {
    if (state.loaded && !force) {
      refreshDynamicMixes();
      return;
    }
    state.loadingCatalog = true;
    state.loadError = '';
    const phraseMap = getCurriculumPhraseMap();

    try {
      const res = await fetch(SONGS_JSON_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (Array.isArray(data.beats) && data.beats.length) {
        state.beats = data.beats;
      }

      const flowList = [];
      const bonusList = [];

      // Parse optional data.flow_songs (supports Array OR Object/Map)
      if (Array.isArray(data.flow_songs)) {
        for (const fs of data.flow_songs) {
          const norm = normalizeFlowSong(fs, phraseMap);
          if (norm) flowList.push(norm);
        }
      } else if (data.flow_songs && typeof data.flow_songs === 'object') {
        for (const [k, fs] of Object.entries(data.flow_songs)) {
          const withMod = fs && typeof fs === 'object'
            ? { module_id: fs.module_id || fs.moduleId || k, ...fs }
            : null;
          const norm = normalizeFlowSong(withMod, phraseMap);
          if (norm) flowList.push(norm);
        }
      }

      // Parse data.songs (bonus pattern beats, plus any inline type: "flow_song")
      if (Array.isArray(data.songs) && data.songs.length) {
        for (const s of data.songs) {
          if (!s || typeof s !== 'object') continue;
          if (s.type === 'flow_song' && s.audio_url) {
            const norm = normalizeFlowSong(s, phraseMap);
            if (norm && !flowList.some((x) => x.id === norm.id)) flowList.push(norm);
          } else {
            bonusList.push({
              ...s,
              type: 'beat_stem',
              isFlowSong: false,
              isRemix: false,
              isBonus: true,
              beats_per_line: Number(s.beats_per_line) || 4,
              accent: s.accent || '#38BDF8',
              lines: Array.isArray(s.lines)
                ? s.lines.map((ln) => ({
                    ...ln,
                    pure_thai_url: ln.pure_thai_url || (ln.phrase_id ? `./audio/${ln.phrase_id}_nat.mp3` : ln.call_url || null),
                  }))
                : [],
            });
          }
        }
      }

      state.flowSongs = flowList;
      state.flowSongsByModule = new Map();
      for (const fs of flowList) {
        if (fs.moduleId) state.flowSongsByModule.set(fs.moduleId, fs);
      }
      state.bonusSongs = bonusList;
      state.loaded = true;
    } catch (err) {
      state.loadError = 'Songs pack loading unavailable — Lesson Remixes & Revision Mix ready!';
      console.warn('[KhrapFlowSongStudio] songs.json fetch fallback:', err);
    } finally {
      state.loadingCatalog = false;
      refreshDynamicMixes();
      if (!state.activeSongId) {
        const defaultSong = getDefaultLessonSong();
        if (defaultSong) {
          state.activeSongId = defaultSong.id;
          if (!state.activeBeatId && defaultSong.default_beat) {
            state.activeBeatId = getBeatById(defaultSong.default_beat).id;
          }
        }
      }
      if (!state.activeBeatId && state.beats[0]) {
        state.activeBeatId = state.beats[0].id;
      }
    }
  }

  // ---- Web Audio Setup & LRU Buffer Cache ----
  function ensureAudioContext() {
    if (!audio.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      const ctx = new Ctx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 1.0;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      const beatGain = ctx.createGain();
      beatGain.gain.value = state.beatVolume;

      const beatDuckGain = ctx.createGain();
      beatDuckGain.gain.value = 1.0;

      const vocalGain = ctx.createGain();
      vocalGain.gain.value = state.vocalVolume;

      const flowGain = ctx.createGain();
      flowGain.gain.value = state.flowVolume;

      const flowDuckGain = ctx.createGain();
      flowDuckGain.gain.value = 1.0;

      beatGain.connect(beatDuckGain);
      beatDuckGain.connect(masterGain);

      vocalGain.connect(masterGain);

      flowGain.connect(flowDuckGain);
      flowDuckGain.connect(masterGain);

      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      audio.ctx = ctx;
      audio.masterGain = masterGain;
      audio.analyser = analyser;
      audio.freqBuf = new Uint8Array(analyser.frequencyBinCount);
      audio.beatGain = beatGain;
      audio.beatDuckGain = beatDuckGain;
      audio.vocalGain = vocalGain;
      audio.flowGain = flowGain;
      audio.flowDuckGain = flowDuckGain;
    }
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
    return audio.ctx;
  }

  function ensureFlowAudioElement() {
    if (!audio.flowEl) {
      const el = document.createElement('audio');
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      if (window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
        el.crossOrigin = 'anonymous';
      }
      el.preservesPitch = true;
      el.mozPreservesPitch = true;
      el.webkitPreservesPitch = true;

      el.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(el.duration) && el.duration > 0) {
          state.flowDurationSec = el.duration;
          const timeEl = document.getElementById('ss-flow-time');
          if (timeEl) {
            timeEl.textContent = `${formatTimeSec(el.currentTime)} / ${formatTimeSec(el.duration)}`;
          }
        }
      });

      el.addEventListener('ended', () => {
        const song = getActiveSong();
        if (!state.open || !song || !song.isFlowSong || !state.playing) return;
        if (state.loopLine && song.lines[state.activeLineIdx]) {
          const ln = song.lines[state.activeLineIdx];
          el.currentTime = (ln.start_ms || 0) / 1000;
          el.play().catch(() => {});
          return;
        }
        if (state.autoLoopTrack) {
          el.currentTime = 0;
          state.activeLineIdx = 0;
          el.play().catch(() => {});
          return;
        }
        handleTrackCompleted();
      });

      el.addEventListener('error', () => {
        const song = getActiveSong();
        if (!state.open || !song || !song.isFlowSong) return;
        const wasTryingToPlay = state.playing || state.loadingAudio;
        state.loadingAudio = false;
        if (wasTryingToPlay) {
          stopPlayback(false);
          if (song.moduleId && state.remixSongsByModule.has(song.moduleId)) {
            showToast('Flow Song MP3 unavailable — switching to Beat Call-Echo remix!', 'info');
            switchModuleEngine(song.moduleId, 'beat', true);
          } else {
            showToast('Could not load Flow Song audio file.', 'error');
            renderAll();
          }
        }
      });

      audio.flowEl = el;
    }

    // Bind MediaElementAudioSourceNode ONCE with graceful CORS/re-bind fallback
    const ctx = ensureAudioContext();
    if (ctx && !audio.flowSource && !audio.flowWebAudioBound) {
      try {
        const src = ctx.createMediaElementSource(audio.flowEl);
        src.connect(audio.flowGain);
        audio.flowSource = src;
        audio.flowWebAudioBound = true;
      } catch (err) {
        audio.flowWebAudioBound = false;
        console.warn('[KhrapFlowSongStudio] Flow MediaElementAudioSourceNode fallback:', err);
      }
    }

    return audio.flowEl;
  }

  function applyFlowPlaybackRate(rate) {
    const el = audio.flowEl;
    if (!el) return;
    el.preservesPitch = true;
    el.mozPreservesPitch = true;
    el.webkitPreservesPitch = true;
    try {
      el.playbackRate = rate || 1.0;
    } catch {
      // ignore invalid rate
    }
  }

  function duckFlowForReference(durSec) {
    const safeDur = Math.max(0.25, Number(durSec) || 1.0);
    if (audio.flowWebAudioBound && audio.flowDuckGain && audio.ctx) {
      const now = audio.ctx.currentTime;
      const g = audio.flowDuckGain.gain;
      try {
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value || 1.0, now);
        g.linearRampToValueAtTime(FLOW_REF_DUCK_GAIN, now + 0.04);
        g.setValueAtTime(FLOW_REF_DUCK_GAIN, now + safeDur);
        g.linearRampToValueAtTime(1.0, now + safeDur + 0.14);
      } catch {
        // ignore
      }
    } else if (audio.flowEl && !audio.flowEl.paused) {
      const prevVol = audio.flowEl.volume;
      audio.flowEl.volume = Math.min(prevVol, 0.25);
      const token = audio.pureThaiToken;
      setTimeout(() => {
        if (audio.flowEl && audio.pureThaiToken === token) {
          audio.flowEl.volume = state.flowVolume;
        }
      }, Math.round((safeDur + 0.15) * 1000));
    }
  }

  function touchCache(url, buf) {
    if (audio.bufferCache.has(url)) {
      audio.bufferCache.delete(url);
    }
    audio.bufferCache.set(url, buf);
    if (audio.bufferCache.size > MAX_CACHE_BUFFERS) {
      const beatUrls = new Set(state.beats.map((b) => b.url));
      for (const k of audio.bufferCache.keys()) {
        if (!beatUrls.has(k)) {
          audio.bufferCache.delete(k);
          if (audio.bufferCache.size <= MAX_CACHE_BUFFERS) break;
        }
      }
    }
  }

  async function decodeUrl(url) {
    if (!url) return null;
    if (audio.bufferCache.has(url)) {
      const existing = audio.bufferCache.get(url);
      touchCache(url, existing);
      return existing;
    }
    if (audio.inFlight.has(url)) {
      return audio.inFlight.get(url);
    }

    const promise = (async () => {
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return null;
        const res = await fetch(url);
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        touchCache(url, buf);
        return buf;
      } catch {
        return null;
      } finally {
        audio.inFlight.delete(url);
      }
    })();

    audio.inFlight.set(url, promise);
    return promise;
  }

  async function decodeVocalWithFallback(primaryUrl, fallbackUrl) {
    let buf = await decodeUrl(primaryUrl);
    if (!buf && fallbackUrl && fallbackUrl !== primaryUrl) {
      buf = await decodeUrl(fallbackUrl);
    }
    return buf;
  }

  async function preloadSongStems(song, beat, priorityCount = 3) {
    if (!song) return;

    // For Google Flow Songs, warm up the <audio> element + first few Pure Thai reference clips
    if (song.isFlowSong) {
      const el = ensureFlowAudioElement();
      if (song.audio_url && audio.flowLoadedUrl !== song.audio_url) {
        audio.flowLoadedUrl = song.audio_url;
        el.src = song.audio_url;
        el.load();
      }
      const refs = song.lines.slice(0, priorityCount).map((ln) => (ln.pure_thai_url ? decodeUrl(ln.pure_thai_url) : Promise.resolve(null)));
      await Promise.all(refs);
      return;
    }

    const priority = [];
    if (beat && beat.url) priority.push(decodeUrl(beat.url));
    if (song.intro_url) priority.push(decodeUrl(song.intro_url));

    const firstLines = song.lines.slice(0, priorityCount);
    for (const ln of firstLines) {
      if (state.includeEnCue && ln.en_url) priority.push(decodeUrl(ln.en_url));
      if (ln.call_url) priority.push(decodeUrl(ln.call_url));
      if (ln.echo_url) priority.push(decodeVocalWithFallback(ln.echo_url, ln.fallback_echo_url));
    }
    await Promise.all(priority);

    const rest = song.lines.slice(priorityCount);
    if (!rest.length) return;
    (async () => {
      const batchSize = 4;
      for (let i = 0; i < rest.length; i += batchSize) {
        if (!state.open || state.activeSongId !== song.id) return;
        const slice = rest.slice(i, i + batchSize);
        await Promise.all(
          slice.flatMap((ln) => [
            state.includeEnCue && ln.en_url ? decodeUrl(ln.en_url) : Promise.resolve(null),
            ln.call_url ? decodeUrl(ln.call_url) : Promise.resolve(null),
            ln.echo_url ? decodeVocalWithFallback(ln.echo_url, ln.fallback_echo_url) : Promise.resolve(null),
          ])
        );
      }
    })();
  }

  // ---- Beat & Vocal Scheduling Helpers (Beat-Stem Engine) ----
  function getTimingParams(song, beat) {
    const bpm = Number((beat && beat.bpm) || 96);
    const rate = state.tempoRate || 1.0;
    const secPerBeat = 60 / (bpm * rate);
    const beatsPerLine = Number((song && song.beats_per_line) || 4);
    const halfBeats = beatsPerLine / 2;
    return {
      bpm,
      rate,
      secPerBeat,
      beatsPerLine,
      halfBeats,
      halfLineSec: halfBeats * secPerBeat,
      lineDurSec: beatsPerLine * secPerBeat,
    };
  }

  function startBeatLoopAt(beat, startTime) {
    const ctx = audio.ctx;
    if (!ctx || !beat || !beat.url) return;
    const buf = audio.bufferCache.get(beat.url);
    if (!buf) return;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 0;

    const nativeBarBeats = (Number(beat.bars) || 4) * 4;
    const expectedNativeDur = nativeBarBeats * (60 / (Number(beat.bpm) || 96));
    if (buf.duration >= expectedNativeDur - 0.05 && buf.duration <= expectedNativeDur + 0.35) {
      src.loopEnd = Math.min(buf.duration, expectedNativeDur);
    } else {
      src.loopEnd = buf.duration;
    }

    src.playbackRate.setValueAtTime(state.tempoRate || 1.0, startTime);
    src.connect(audio.beatGain);
    src.start(startTime);

    audio.beatSource = src;
    audio.beatSourceBeatId = beat.id;
  }

  function stopBeatLoopAt(stopTime = 0) {
    if (audio.beatSource) {
      const old = audio.beatSource;
      audio.beatSource = null;
      audio.beatSourceBeatId = null;
      try {
        if (stopTime > 0 && audio.ctx && stopTime > audio.ctx.currentTime) {
          old.stop(stopTime);
        } else {
          old.stop();
        }
      } catch {
        // already stopped
      }
      setTimeout(() => {
        try { old.disconnect(); } catch {}
      }, 300);
    }
  }

  function stopFlowAudio() {
    audio.flowPlayToken += 1;
    if (audio.flowEl) {
      try {
        audio.flowEl.pause();
      } catch {
        // ignore
      }
    }
    if (audio.flowDuckGain && audio.ctx) {
      const now = audio.ctx.currentTime;
      audio.flowDuckGain.gain.cancelScheduledValues(now);
      audio.flowDuckGain.gain.setValueAtTime(1.0, now);
    }
  }

  function stopAllVocalsNow() {
    for (const entry of audio.activeVocalSources) {
      try {
        entry.src.stop();
        entry.src.disconnect();
        entry.gain.disconnect();
      } catch {
        // ignore
      }
    }
    audio.activeVocalSources.clear();
    if (audio.beatDuckGain && audio.ctx) {
      const now = audio.ctx.currentTime;
      audio.beatDuckGain.gain.cancelScheduledValues(now);
      audio.beatDuckGain.gain.setValueAtTime(1.0, now);
    }
  }

  function scheduleDucking(tStart, durSec) {
    if (!audio.beatDuckGain || !audio.ctx) return;
    const g = audio.beatDuckGain.gain;
    const now = audio.ctx.currentTime;
    const pre = Math.max(now, tStart - 0.02);
    const duckEnd = tStart + Math.max(0.15, durSec);
    try {
      g.cancelScheduledValues(pre);
      g.setValueAtTime(1.0, pre);
      g.linearRampToValueAtTime(DUCK_GAIN, tStart + 0.03);
      g.setValueAtTime(DUCK_GAIN, duckEnd);
      g.linearRampToValueAtTime(1.0, duckEnd + 0.08);
    } catch {
      // ignore
    }
  }

  function scheduleVocalBuffer(buf, startTime, maxWindowSec, gainScale = 1.0, forcePureRate = false) {
    const ctx = audio.ctx;
    if (!ctx || !buf) return;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    let rate = 1.0;
    if (!forcePureRate && state.tempoRate < 0.9 && buf.duration / 0.94 < maxWindowSec - 0.08) {
      rate = 0.94;
    }
    src.playbackRate.setValueAtTime(rate, startTime);

    const clipDur = buf.duration / rate;
    const envGain = ctx.createGain();
    const peakGain = Math.max(0.05, Math.min(1.0, Number(gainScale) || 1.0));
    envGain.gain.setValueAtTime(peakGain, startTime);

    const maxPlay = Math.max(0.25, maxWindowSec - 0.02);
    let playDur = clipDur;
    if (clipDur > maxPlay) {
      playDur = maxPlay;
      envGain.gain.setValueAtTime(peakGain, startTime + Math.max(0.05, maxPlay - 0.045));
      envGain.gain.linearRampToValueAtTime(0.001, startTime + maxPlay);
    }

    src.connect(envGain);
    envGain.connect(audio.vocalGain);

    const entry = { src, gain: envGain };
    audio.activeVocalSources.add(entry);
    src.onended = () => {
      audio.activeVocalSources.delete(entry);
      try {
        src.disconnect();
        envGain.disconnect();
      } catch {}
    };

    src.start(startTime);
    if (clipDur > maxPlay) {
      src.stop(startTime + maxPlay + 0.01);
    }

    scheduleDucking(startTime, Math.min(clipDur, playDur));
  }

  // ---- Core 25ms Lookahead Scheduler (Beat-Stem Mode) ----
  function scheduleStep(step, eventTime) {
    const song = getActiveSong();
    if (!song || song.isFlowSong || !song.lines.length) return;

    if (audio.pendingBeatId && (step.kind === 'intro' || step.kind === 'en' || step.half === 0)) {
      const nextBeat = getBeatById(audio.pendingBeatId);
      audio.pendingBeatId = null;
      if (nextBeat && nextBeat.id !== audio.beatSourceBeatId) {
        stopBeatLoopAt(eventTime);
        startBeatLoopAt(nextBeat, eventTime);
      }
    }

    const beat = getActiveBeat();
    const timing = getTimingParams(song, beat);

    const makeFirstStepForLine = (lineIdx) => {
      const ln = song.lines[lineIdx];
      if (state.includeEnCue && ln && ln.en_url) {
        return { kind: 'en', lineIdx, half: 0 };
      }
      return { kind: 'line', lineIdx, half: 0 };
    };

    if (step.kind === 'intro') {
      const introDur = 4 * timing.secPerBeat;
      const introBuf = song.intro_url ? audio.bufferCache.get(song.intro_url) : null;
      if (introBuf) {
        scheduleVocalBuffer(introBuf, eventTime, introDur);
      }
      audio.visualQueue.push({
        time: eventTime,
        kind: 'intro',
        lineIdx: 0,
        half: 0,
        barStartTime: eventTime,
        secPerBeat: timing.secPerBeat,
        beatsPerLine: 4,
        halfLineSec: introDur,
      });
      audio.nextEventTime = eventTime + introDur;
      audio.nextStep = makeFirstStepForLine(state.activeLineIdx || 0);
      return;
    }

    if (step.kind === 'en') {
      const line = song.lines[step.lineIdx];
      const enBarSec = 4 * timing.secPerBeat;
      const enBuf = line && line.en_url ? audio.bufferCache.get(line.en_url) : null;
      if (enBuf) {
        scheduleVocalBuffer(enBuf, eventTime, enBarSec, state.sleepMode ? 0.78 : 0.88);
      } else if (line && line.en_url) {
        decodeUrl(line.en_url);
      }
      audio.visualQueue.push({
        time: eventTime,
        kind: 'en',
        lineIdx: step.lineIdx,
        half: 0,
        barStartTime: eventTime,
        secPerBeat: timing.secPerBeat,
        beatsPerLine: 4,
        halfLineSec: enBarSec,
      });
      audio.nextEventTime = eventTime + enBarSec;
      audio.nextStep = { kind: 'line', lineIdx: step.lineIdx, half: 0 };
      return;
    }

    if (step.kind === 'end') {
      audio.visualQueue.push({
        time: eventTime,
        kind: 'end',
        lineIdx: song.lines.length - 1,
        half: 1,
        barStartTime: eventTime,
        secPerBeat: timing.secPerBeat,
        beatsPerLine: timing.beatsPerLine,
        halfLineSec: timing.halfLineSec,
      });
      audio.nextStep = null;
      return;
    }

    const line = song.lines[step.lineIdx];
    if (!line) {
      audio.nextStep = null;
      return;
    }

    if (step.half === 0) {
      const callBuf = line.call_url ? audio.bufferCache.get(line.call_url) : null;
      if (callBuf) {
        scheduleVocalBuffer(callBuf, eventTime, timing.halfLineSec);
      } else if (line.call_url) {
        decodeUrl(line.call_url);
      }

      audio.visualQueue.push({
        time: eventTime,
        kind: 'call',
        lineIdx: step.lineIdx,
        half: 0,
        barStartTime: eventTime,
        secPerBeat: timing.secPerBeat,
        beatsPerLine: timing.beatsPerLine,
        halfLineSec: timing.halfLineSec,
      });

      audio.nextEventTime = eventTime + timing.halfLineSec;
      audio.nextStep = { kind: 'line', lineIdx: step.lineIdx, half: 1 };
    } else {
      if (state.mode !== 'sing') {
        const echoBuf =
          (line.echo_url && audio.bufferCache.get(line.echo_url)) ||
          (line.fallback_echo_url && audio.bufferCache.get(line.fallback_echo_url)) ||
          (line.call_url && audio.bufferCache.get(line.call_url)) ||
          null;
        if (echoBuf) {
          scheduleVocalBuffer(echoBuf, eventTime, timing.halfLineSec);
        }
      }

      audio.visualQueue.push({
        time: eventTime,
        kind: 'echo',
        lineIdx: step.lineIdx,
        half: 1,
        barStartTime: eventTime - timing.halfLineSec,
        secPerBeat: timing.secPerBeat,
        beatsPerLine: timing.beatsPerLine,
        halfLineSec: timing.halfLineSec,
      });

      audio.nextEventTime = eventTime + timing.halfLineSec;

      if (state.loopLine) {
        audio.nextStep = makeFirstStepForLine(step.lineIdx);
      } else if (step.lineIdx + 1 < song.lines.length) {
        audio.nextStep = makeFirstStepForLine(step.lineIdx + 1);
      } else if (state.autoLoopTrack) {
        audio.nextStep = makeFirstStepForLine(0);
      } else {
        audio.nextStep = { kind: 'end' };
      }
    }
  }

  function schedulerTick() {
    if (!state.playing || !audio.ctx) return;
    const horizon = audio.ctx.currentTime + SCHEDULE_AHEAD_SEC;
    while (audio.nextStep && audio.nextEventTime < horizon) {
      const step = audio.nextStep;
      const t = audio.nextEventTime;
      scheduleStep(step, t);
    }
  }

  // ---- Flow Song Playback Start & Seek ----
  async function startFlowSongPlayback(song, opts = {}) {
    const token = ++audio.flowPlayToken;
    const el = ensureFlowAudioElement();
    const ctx = ensureAudioContext();

    state.loadingAudio = true;
    renderAll();

    if (audio.flowLoadedUrl !== song.audio_url) {
      audio.flowLoadedUrl = song.audio_url;
      el.src = song.audio_url;
      el.load();
    }

    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (audio.masterGain && ctx) {
      const nowT = ctx.currentTime;
      audio.masterGain.gain.cancelScheduledValues(nowT);
      audio.masterGain.gain.setValueAtTime(1.0, nowT);
    }
    if (audio.flowGain && ctx) {
      audio.flowGain.gain.setValueAtTime(state.flowVolume, ctx.currentTime);
    }
    if (!audio.flowWebAudioBound) {
      el.volume = state.flowVolume;
    } else {
      el.volume = 1.0;
    }

    applyFlowPlaybackRate(state.tempoRate);

    // Determine target start time
    let seekSec = null;
    if (Number.isFinite(opts.seekSec)) {
      seekSec = Math.max(0, opts.seekSec);
    } else if (Number.isInteger(opts.lineIdx) && song.lines[opts.lineIdx]) {
      seekSec = (song.lines[opts.lineIdx].start_ms || 0) / 1000;
    } else if (opts.fromCurrentTime && el.currentTime > 0 && (!el.duration || el.currentTime < el.duration - 0.5)) {
      seekSec = el.currentTime;
    } else if (state.activeLineIdx > 0 && song.lines[state.activeLineIdx]) {
      seekSec = (song.lines[state.activeLineIdx].start_ms || 0) / 1000;
    } else {
      seekSec = 0;
    }

    try {
      if (el.readyState < 1) {
        await new Promise((resolve, reject) => {
          const onReady = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Flow audio failed to load'));
          };
          const cleanup = () => {
            el.removeEventListener('loadedmetadata', onReady);
            el.removeEventListener('canplay', onReady);
            el.removeEventListener('error', onErr);
          };
          el.addEventListener('loadedmetadata', onReady);
          el.addEventListener('canplay', onReady);
          el.addEventListener('error', onErr);
        });
      }

      if (token !== audio.flowPlayToken || !state.open) {
        state.loadingAudio = false;
        return;
      }

      if (Number.isFinite(el.duration) && el.duration > 0) {
        state.flowDurationSec = el.duration;
        el.currentTime = Math.min(seekSec, Math.max(0, el.duration - 0.1));
      } else {
        el.currentTime = seekSec;
      }

      await el.play();
      if (token !== audio.flowPlayToken || !state.open) {
        el.pause();
        state.loadingAudio = false;
        return;
      }

      state.loadingAudio = false;
      state.playing = true;
      state.phase = 'flow';
      state.linesGroovedInRun = 0;
      state.rhythmCombo = 0;
      state.bestComboRun = 0;
      state.onBeatHits = 0;
      state.currentLineHit = false;

      armSleepTimerIfNeeded();
      startRafLoop();
      renderAll();
      scrollActiveLyricIntoCenter(false);
    } catch (err) {
      state.loadingAudio = false;
      state.playing = false;
      state.phase = 'idle';
      console.warn('[KhrapFlowSongStudio] Flow song play failed:', err);
      if (song.moduleId && state.remixSongsByModule.has(song.moduleId)) {
        showToast('Flow Song audio unavailable — switching to Beat Call-Echo!', 'info');
        switchModuleEngine(song.moduleId, 'beat', true);
      } else {
        showToast('Tap Play again to start audio.', 'info');
        renderAll();
      }
    }
  }

  function findFlowLineForMs(song, curMs) {
    const lines = song.lines || [];
    if (!lines.length) return { idx: 0, inIntro: false, progress: 0 };

    const firstStart = Number(lines[0].start_ms) || 0;
    if (firstStart >= 1200 && curMs < firstStart - 120) {
      const introProg = firstStart > 0 ? Math.max(0, Math.min(1, curMs / firstStart)) : 0;
      return { idx: 0, inIntro: true, progress: introProg };
    }

    let matchedIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const s = Number(ln.start_ms) || 0;
      const e = Number(ln.end_ms) || (lines[i + 1] ? Number(lines[i + 1].start_ms) : s + 3500);
      if (curMs >= s - 80) {
        matchedIdx = i;
        if (curMs <= e) {
          const span = Math.max(150, e - s);
          const prog = Math.max(0, Math.min(1, (curMs - s) / span));
          return { idx: i, inIntro: false, progress: prog };
        }
      } else {
        break;
      }
    }

    const activeLn = lines[matchedIdx];
    const s = Number(activeLn.start_ms) || 0;
    const e = Number(activeLn.end_ms) || (s + 3500);
    const prog = curMs >= e ? 1 : Math.max(0, Math.min(1, (curMs - s) / Math.max(150, e - s)));
    return { idx: matchedIdx, inIntro: false, progress: prog };
  }

  // ---- Start / Stop / Jump Controls ----
  async function startPlayback(opts = {}) {
    const song = getActiveSong();
    const beat = getActiveBeat();
    if (!song || !song.lines.length) {
      showToast('No lyrics loaded for this track yet.', 'info');
      return;
    }

    const b = getBridge();
    if (typeof b.stopAudio === 'function') b.stopAudio();

    stopPlayback(false);
    audio.auditionToken += 1;
    state.auditionLineIdx = -1;
    state.completeModal = null;

    if (Number.isInteger(opts.lineIdx)) {
      state.activeLineIdx = Math.max(0, Math.min(song.lines.length - 1, opts.lineIdx));
    }

    if (state.mode === 'overview' && !opts.keepMode) {
      state.mode = 'lyrics';
      persistPrefs();
    }

    // Route to Google Flow Song Engine if song is a flow_song
    if (song.isFlowSong) {
      await startFlowSongPlayback(song, opts);
      return;
    }

    ensureAudioContext();
    state.loadingAudio = true;
    renderAll();

    await preloadSongStems(song, beat, 3);
    if (!state.open) {
      state.loadingAudio = false;
      return;
    }

    state.loadingAudio = false;
    state.playing = true;
    state.linesGroovedInRun = 0;
    state.rhythmCombo = 0;
    state.bestComboRun = 0;
    state.onBeatHits = 0;
    state.currentLineHit = false;
    audio.visualQueue = [];
    audio.currentVisual = null;
    audio.pendingBeatId = null;

    const ctx = ensureAudioContext();
    if (!ctx) {
      state.playing = false;
      renderAll();
      return;
    }

    if (audio.masterGain) {
      const nowT = ctx.currentTime;
      audio.masterGain.gain.cancelScheduledValues(nowT);
      audio.masterGain.gain.setValueAtTime(1.0, nowT);
    }
    if (audio.beatGain) {
      audio.beatGain.gain.setValueAtTime(state.beatVolume, ctx.currentTime);
    }

    const startTime = ctx.currentTime + 0.06;
    startBeatLoopAt(beat, startTime);

    const playIntro = Boolean(
      !opts.skipIntro &&
      state.introEnabled &&
      song.intro_url &&
      state.activeLineIdx === 0 &&
      audio.bufferCache.has(song.intro_url)
    );

    const startLine = song.lines[state.activeLineIdx];
    const startWithEn = Boolean(!playIntro && state.includeEnCue && startLine && startLine.en_url);

    audio.nextEventTime = startTime;
    audio.nextStep = playIntro
      ? { kind: 'intro', lineIdx: 0, half: 0 }
      : startWithEn
        ? { kind: 'en', lineIdx: state.activeLineIdx, half: 0 }
        : { kind: 'line', lineIdx: state.activeLineIdx, half: 0 };

    state.phase = playIntro ? 'intro' : startWithEn ? 'en' : 'call';
    schedulerTick();

    audio.schedulerTimer = setInterval(schedulerTick, LOOKAHEAD_MS);
    armSleepTimerIfNeeded();
    startRafLoop();
    renderAll();
    scrollActiveLyricIntoCenter(false);
  }

  // ---- Sleep Timer & Smooth 12-Second Master-Gain Fade-Out ----
  function clearSleepTimerHandles(resetMasterGain = true) {
    if (audio.sleepTickTimer) {
      clearInterval(audio.sleepTickTimer);
      audio.sleepTickTimer = null;
    }
    if (audio.sleepStopTimer) {
      clearTimeout(audio.sleepStopTimer);
      audio.sleepStopTimer = null;
    }
    state.sleepFadingOut = false;
    state.sleepTimerEndMs = 0;
    state.sleepCountdownText = '';
    if (resetMasterGain && audio.masterGain && audio.ctx) {
      const now = audio.ctx.currentTime;
      audio.masterGain.gain.cancelScheduledValues(now);
      audio.masterGain.gain.setValueAtTime(1.0, now);
    }
    if (resetMasterGain && audio.flowEl && !audio.flowWebAudioBound) {
      audio.flowEl.volume = state.flowVolume;
    }
  }

  function formatCountdown(sec) {
    const clamped = Math.max(0, Math.ceil(sec));
    const m = Math.floor(clamped / 60);
    const s = clamped % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function armSleepTimerIfNeeded() {
    clearSleepTimerHandles(false);
    if (!state.playing || !state.sleepTimerMinutes || state.sleepTimerMinutes <= 0) return;

    state.sleepTimerEndMs = Date.now() + state.sleepTimerMinutes * 60 * 1000;
    state.sleepCountdownText = formatCountdown(state.sleepTimerMinutes * 60);

    audio.sleepTickTimer = setInterval(() => {
      if (!state.playing || !state.sleepTimerEndMs) {
        clearSleepTimerHandles(false);
        return;
      }
      const remSec = (state.sleepTimerEndMs - Date.now()) / 1000;
      if (remSec <= 0) {
        clearSleepTimerHandles(true);
        stopPlayback(true);
        showToast('🌙 Sleep timer finished — goodnight!', 'info');
        return;
      }

      if (remSec <= SLEEP_FADE_SEC && !state.sleepFadingOut) {
        state.sleepFadingOut = true;
        const fadeDur = Math.max(1.5, Math.min(SLEEP_FADE_SEC, remSec));
        if (audio.masterGain && audio.ctx) {
          const now = audio.ctx.currentTime;
          const curVal = Math.max(0.01, audio.masterGain.gain.value || 1.0);
          audio.masterGain.gain.cancelScheduledValues(now);
          audio.masterGain.gain.setValueAtTime(curVal, now);
          audio.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeDur);
        }
        audio.sleepStopTimer = setTimeout(() => {
          clearSleepTimerHandles(true);
          stopPlayback(true);
          showToast('🌙 Sleep Groove faded out smoothly — goodnight!', 'info');
        }, Math.round(fadeDur * 1000) + 80);
      }

      if (state.sleepFadingOut && audio.flowEl && !audio.flowWebAudioBound) {
        audio.flowEl.volume = Math.max(0, Math.min(state.flowVolume, (remSec / SLEEP_FADE_SEC) * state.flowVolume));
      }

      state.sleepCountdownText = state.sleepFadingOut ? 'Fading…' : formatCountdown(remSec);
      const chip = document.getElementById('ss-sleep-timer-chip');
      if (chip) {
        chip.textContent = `🌙 ${state.sleepCountdownText}`;
      }
    }, 1000);
  }

  function applySleepModeSettings(enable, opts = {}) {
    if (enable) {
      if (!state.sleepMode) {
        state.daytimeBeatVolume = state.beatVolume;
      }
      state.sleepMode = true;
      state.mode = opts.mode && MODES.some((m) => m.id === opts.mode) ? opts.mode : 'listen';
      state.beatVolume = Number.isFinite(Number(opts.beatVolume)) ? Number(opts.beatVolume) : 0.38;
      state.tempoRate = Number.isFinite(Number(opts.tempoRate)) ? Number(opts.tempoRate) : 0.9;
      state.includeEnCue = opts.includeEnCue !== false;
      state.autoLoopTrack = true;
      const targetBeat = getBeatById(opts.beatId || 'lofi_96');
      if (targetBeat) state.activeBeatId = targetBeat.id;
      if (Number.isFinite(Number(opts.timerMinutes))) {
        state.sleepTimerMinutes = Math.max(0, Number(opts.timerMinutes));
      } else if (!state.sleepTimerMinutes) {
        state.sleepTimerMinutes = 20;
      }
    } else {
      state.sleepMode = false;
      if (state.daytimeBeatVolume !== null) {
        state.beatVolume = state.daytimeBeatVolume;
        state.daytimeBeatVolume = null;
      }
      if (Math.abs(state.tempoRate - 0.9) < 0.01) state.tempoRate = 1.0;
    }

    if (audio.beatGain && audio.ctx) {
      audio.beatGain.gain.setValueAtTime(state.beatVolume, audio.ctx.currentTime);
    }
    applyFlowPlaybackRate(state.tempoRate);
  }

  function cycleSleepTimer() {
    const idx = SLEEP_TIMERS.indexOf(state.sleepTimerMinutes);
    const next = SLEEP_TIMERS[(idx + 1) % SLEEP_TIMERS.length];
    state.sleepTimerMinutes = next;
    if (next > 0) {
      showToast(`🌙 Sleep Timer set to ${next} min (12s smooth fade-out)`, 'info');
      if (state.playing) armSleepTimerIfNeeded();
    } else {
      clearSleepTimerHandles(true);
      showToast('Sleep Timer OFF', 'info');
    }
    renderAll();
  }

  function stopPlayback(rerender = true) {
    state.playing = false;
    state.phase = 'idle';
    state.activeBeatDot = -1;
    state.turnProgress = 0;
    audio.nextStep = null;
    audio.visualQueue = [];
    audio.currentVisual = null;
    audio.pendingBeatId = null;

    clearSleepTimerHandles(true);

    if (audio.schedulerTimer) {
      clearInterval(audio.schedulerTimer);
      audio.schedulerTimer = null;
    }
    if (audio.rafId) {
      cancelAnimationFrame(audio.rafId);
      audio.rafId = null;
    }
    stopBeatLoopAt(0);
    stopFlowAudio();
    stopAllVocalsNow();

    if (rerender && state.open) {
      renderAll();
    }
  }

  function togglePlayPause() {
    const song = getActiveSong();
    if (state.playing) {
      stopPlayback(true);
    } else if (song && song.isFlowSong) {
      startPlayback({ fromCurrentTime: true });
    } else {
      startPlayback({ skipIntro: state.activeLineIdx > 0 });
    }
  }

  function jumpToLine(idx, autoStart = true) {
    const song = getActiveSong();
    if (!song || !song.lines.length) return;
    const clamped = Math.max(0, Math.min(song.lines.length - 1, idx));
    state.activeLineIdx = clamped;
    state.currentLineHit = false;

    if (song.isFlowSong) {
      const targetLine = song.lines[clamped];
      const targetSec = (Number(targetLine && targetLine.start_ms) || 0) / 1000;
      state.flowCurrentSec = targetSec;

      if (state.playing && audio.flowEl) {
        try {
          audio.flowEl.currentTime = targetSec;
        } catch {
          // ignore if not ready yet
        }
        state.phase = 'flow';
        if (state.mode === 'listen') {
          renderStageOnly();
        } else {
          syncDynamicVisualDom();
          scrollActiveLyricIntoCenter(true);
        }
      } else if (autoStart) {
        startPlayback({ lineIdx: clamped, seekSec: targetSec });
      } else {
        if (audio.flowEl && audio.flowLoadedUrl === song.audio_url && audio.flowEl.readyState >= 1) {
          try { audio.flowEl.currentTime = targetSec; } catch {}
        }
        renderAll();
        scrollActiveLyricIntoCenter(true);
      }
      return;
    }

    if (state.playing && audio.ctx) {
      stopAllVocalsNow();
      audio.visualQueue = [];
      const beat = getActiveBeat();
      const targetLine = song.lines[clamped];
      const useEn = Boolean(state.includeEnCue && targetLine && targetLine.en_url);
      const now = audio.ctx.currentTime;
      audio.nextEventTime = now + 0.04;
      audio.nextStep = useEn
        ? { kind: 'en', lineIdx: clamped, half: 0 }
        : { kind: 'line', lineIdx: clamped, half: 0 };
      stopBeatLoopAt(0);
      startBeatLoopAt(beat, audio.nextEventTime);
      schedulerTick();
      state.phase = useEn ? 'en' : 'call';
      if (state.mode === 'listen') {
        renderStageOnly();
      } else {
        syncDynamicVisualDom();
        scrollActiveLyricIntoCenter(true);
      }
    } else if (autoStart) {
      startPlayback({ lineIdx: clamped, skipIntro: true });
    } else {
      renderAll();
      scrollActiveLyricIntoCenter(true);
    }
  }

  function stepLine(delta) {
    const song = getActiveSong();
    if (!song || !song.lines.length) return;
    const next = (state.activeLineIdx + delta + song.lines.length) % song.lines.length;
    jumpToLine(next, state.playing);
  }

  // ---- 1-Tap Pure Thai Tone Reference Playback (./audio/{phrase_id}_nat.mp3) ----
  async function playPureThaiReference(lineIdx) {
    const song = getActiveSong();
    if (!song || !song.lines[lineIdx]) return;
    const line = song.lines[lineIdx];

    const pureUrl = line.phrase_id
      ? `./audio/${line.phrase_id}_nat.mp3`
      : (line.pure_thai_url || line.call_url || null);

    const token = ++audio.pureThaiToken;
    state.pureThaiPlayingIdx = lineIdx;
    syncPureThaiButtonDom(lineIdx);

    const ctx = ensureAudioContext();
    let buf = pureUrl ? await decodeUrl(pureUrl) : null;
    if (!buf && line.call_url && line.call_url !== pureUrl) {
      buf = await decodeUrl(line.call_url);
    }
    if (token !== audio.pureThaiToken || !state.open) return;

    if (buf && ctx) {
      if (song.isFlowSong && state.playing) {
        duckFlowForReference(buf.duration);
      }
      scheduleVocalBuffer(buf, ctx.currentTime + 0.02, buf.duration + 0.2, 1.0, true);
      setTimeout(() => {
        if (token === audio.pureThaiToken) {
          state.pureThaiPlayingIdx = -1;
          syncPureThaiButtonDom(-1);
        }
      }, Math.round((buf.duration + 0.12) * 1000));
      return;
    }

    // Fallback to native TTS bridge if clip missing
    const b = getBridge();
    if (typeof b.speakNativeThai === 'function' && line.thai) {
      if (song.isFlowSong && state.playing) duckFlowForReference(1.8);
      b.speakNativeThai(line.thai, 0.94, null, () => {
        if (token === audio.pureThaiToken) {
          state.pureThaiPlayingIdx = -1;
          syncPureThaiButtonDom(-1);
        }
      });
    } else {
      state.pureThaiPlayingIdx = -1;
      syncPureThaiButtonDom(-1);
      showToast('Pure Thai audio unavailable for this line.', 'info');
    }
  }

  function syncPureThaiButtonDom(playingIdx) {
    const btns = document.querySelectorAll('#song-studio-root [data-ss-pure-thai]');
    btns.forEach((btn) => {
      const idx = Number(btn.dataset.ssPureThai);
      const isPlaying = idx === playingIdx;
      btn.classList.toggle('is-playing', isPlaying);
    });
  }

  // ---- Overview Solo Audition (Flow seek OR Beat-Stem Call+Echo) ----
  async function auditionLineSolo(lineIdx) {
    const song = getActiveSong();
    if (!song || !song.lines[lineIdx]) return;
    const line = song.lines[lineIdx];

    if (song.isFlowSong) {
      // On a Flow Song in Overview, tapping the card jumps to that verse line in Lyrics & plays!
      state.activeLineIdx = lineIdx;
      state.mode = 'lyrics';
      persistPrefs();
      startPlayback({ lineIdx, seekSec: (line.start_ms || 0) / 1000 });
      return;
    }

    if (state.playing) stopPlayback(false);
    stopAllVocalsNow();
    const token = ++audio.auditionToken;
    state.auditionLineIdx = lineIdx;
    state.activeLineIdx = lineIdx;
    renderAll();

    const ctx = ensureAudioContext();
    if (!ctx) return;

    const callBuf = await decodeUrl(line.call_url);
    if (token !== audio.auditionToken || !state.open) return;

    const echoBuf = await decodeVocalWithFallback(line.echo_url, line.fallback_echo_url);
    if (token !== audio.auditionToken || !state.open) return;

    if (!callBuf && !echoBuf) {
      const b = getBridge();
      if (typeof b.speakNativeThai === 'function' && line.thai) {
        b.speakNativeThai(line.thai, 0.92, null, () => {
          if (token === audio.auditionToken) {
            state.auditionLineIdx = -1;
            renderAll();
          }
        });
      } else {
        state.auditionLineIdx = -1;
        renderAll();
      }
      return;
    }

    const now = ctx.currentTime + 0.03;
    let totalDur = 0;
    if (callBuf) {
      scheduleVocalBuffer(callBuf, now, callBuf.duration + 0.5);
      totalDur = callBuf.duration;
    }
    if (echoBuf) {
      const gap = callBuf ? 0.32 : 0;
      scheduleVocalBuffer(echoBuf, now + totalDur + gap, echoBuf.duration + 0.5);
      totalDur += gap + echoBuf.duration;
    }

    setTimeout(() => {
      if (token === audio.auditionToken) {
        state.auditionLineIdx = -1;
        if (state.open) renderAll();
      }
    }, Math.round((totalDur + 0.15) * 1000));
  }

  // ---- Hot-Swap Beat & Tempo ----
  async function selectBeat(beatId) {
    const beat = getBeatById(beatId);
    if (!beat) return;
    state.activeBeatId = beat.id;
    persistPrefs();

    const song = getActiveSong();
    if (state.playing && audio.ctx && song && !song.isFlowSong) {
      await decodeUrl(beat.url);
      if (state.playing && state.activeBeatId === beat.id) {
        audio.pendingBeatId = beat.id;
        showToast(`${beat.label} queued for next bar`, 'info');
      }
    }
    renderAll();
  }

  function cycleTempo() {
    const curIdx = TEMPOS.findIndex((t) => t.rate === state.tempoRate);
    const next = curIdx >= 0 ? TEMPOS[(curIdx + 1) % TEMPOS.length] : TEMPOS[1];
    const oldRate = state.tempoRate;
    state.tempoRate = next.rate;
    persistPrefs();

    const song = getActiveSong();
    if (song && song.isFlowSong) {
      applyFlowPlaybackRate(next.rate);
      showToast(`⚡ Speed ${next.label} (natural Thai pitch preserved)`, 'info');
    } else if (state.playing && audio.ctx) {
      const now = audio.ctx.currentTime;
      if (audio.beatSource) {
        audio.beatSource.playbackRate.setValueAtTime(next.rate, now);
      }
      if (audio.nextEventTime > now) {
        const remaining = audio.nextEventTime - now;
        audio.nextEventTime = now + remaining * (oldRate / next.rate);
      }
    }
    renderAll();
  }

  function cycleLyricDisplay() {
    const curIdx = LYRIC_DISPLAYS.findIndex((d) => d.id === state.lyricDisplay);
    state.lyricDisplay = LYRIC_DISPLAYS[(curIdx + 1) % LYRIC_DISPLAYS.length].id;
    persistPrefs();
    renderAll();
  }

  // ---- Live Mic Rhythm Meter (Optional in Sing Mode) ----
  async function toggleMic() {
    if (state.micEnabled) {
      stopMic();
      renderAll();
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      state.micError = 'Mic not supported here — Hands-Free mode works great!';
      showToast(state.micError, 'info');
      renderAll();
      return;
    }

    try {
      const ctx = ensureAudioContext();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!state.open) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const micSource = ctx.createMediaStreamSource(stream);
      const micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 512;
      micAnalyser.smoothingTimeConstant = 0.4;
      micSource.connect(micAnalyser);

      audio.micStream = stream;
      audio.micSource = micSource;
      audio.micAnalyser = micAnalyser;
      audio.micTimeBuf = new Float32Array(micAnalyser.fftSize);
      audio.micNoiseFloor = 0.018;
      audio.micHotFrames = 0;

      state.micEnabled = true;
      state.micError = '';
      showToast('🎤 Mic Rhythm Meter ON — sing along on beat!', 'success');
      if (state.playing && !audio.rafId) startRafLoop();
      renderAll();
    } catch {
      state.micEnabled = false;
      state.micError = 'Mic permission declined — staying in Hands-Free mode';
      showToast(state.micError, 'info');
      renderAll();
    }
  }

  function stopMic() {
    state.micEnabled = false;
    state.micLevel = 0;
    audio.micHotFrames = 0;
    if (audio.micSource) {
      try { audio.micSource.disconnect(); } catch {}
      audio.micSource = null;
    }
    audio.micAnalyser = null;
    audio.micTimeBuf = null;
    if (audio.micStream) {
      try {
        audio.micStream.getTracks().forEach((t) => t.stop());
      } catch {}
      audio.micStream = null;
    }
  }

  function sampleMicRhythm(nowMs) {
    if (!state.micEnabled || !audio.micAnalyser || !audio.micTimeBuf) return;
    audio.micAnalyser.getFloatTimeDomainData(audio.micTimeBuf);
    let sumSq = 0;
    for (let i = 0; i < audio.micTimeBuf.length; i++) {
      const v = audio.micTimeBuf[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / audio.micTimeBuf.length);
    const norm = Math.min(1, rms * 6.5);
    state.micLevel = norm;

    const meterEl = document.getElementById('ss-mic-meter-fill');
    if (meterEl) meterEl.style.width = `${Math.round(norm * 100)}%`;

    if (state.mode !== 'sing' || !state.playing) return;

    const song = getActiveSong();
    const isSingWindow = song && song.isFlowSong
      ? state.phase === 'flow'
      : state.phase === 'echo';

    if (!isSingWindow) {
      audio.micNoiseFloor = audio.micNoiseFloor * 0.94 + Math.min(0.06, rms) * 0.06;
      audio.micHotFrames = 0;
    } else if (!state.currentLineHit) {
      const threshold = Math.max(0.032, audio.micNoiseFloor * 2.15);
      if (rms > threshold) {
        audio.micHotFrames += 1;
        if (audio.micHotFrames >= 4) {
          triggerOnBeatHit(nowMs);
        }
      } else {
        audio.micHotFrames = Math.max(0, audio.micHotFrames - 1);
      }
    }
  }

  function triggerOnBeatHit(nowMs) {
    state.currentLineHit = true;
    state.rhythmCombo += 1;
    state.onBeatHits += 1;
    if (state.rhythmCombo > state.bestComboRun) state.bestComboRun = state.rhythmCombo;
    state.onBeatToastUntil = nowMs + 1100;

    const comboEl = document.getElementById('ss-combo-pill');
    if (comboEl) {
      comboEl.textContent = `🔥 ${state.rhythmCombo}×`;
      comboEl.classList.remove('is-pop');
      void comboEl.offsetWidth;
      comboEl.classList.add('is-pop');
    }

    const toastEl = document.getElementById('ss-onbeat-toast');
    if (toastEl) {
      toastEl.classList.add('is-visible');
    }

    const activeRow = document.querySelector('#song-studio-root .ss-lyric-row.is-active');
    if (activeRow) {
      activeRow.classList.remove('is-hit-burst');
      void activeRow.offsetWidth;
      activeRow.classList.add('is-hit-burst');
    }
  }

  // ---- End-of-Track Rewards & Celebration ----
  function handleTrackCompleted() {
    const song = getActiveSong();
    const linesCompleted = song ? song.lines.length : 12;
    const isSing = state.mode === 'sing';
    const comboBonus = isSing ? Math.min(25, state.bestComboRun * 2) : 0;
    const xp = (isSing ? 35 : 22) + comboBonus;

    stopPlayback(false);

    if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.awardBonusXp === 'function') {
      window.KhrapFlowGamify.awardBonusXp(xp, 'Thai Beats');
    }
    const b = getBridge();
    if (typeof b.creditCallActivity === 'function') {
      b.creditCallActivity(linesCompleted);
    }
    if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playSprintWin === 'function') {
      window.KhrapFlowSFX.playSprintWin();
    }

    const hist = loadJson(HISTORY_KEY, {});
    if (song) {
      const prev = hist[song.id] || { plays: 0, bestCombo: 0 };
      hist[song.id] = {
        plays: (prev.plays || 0) + 1,
        bestCombo: Math.max(prev.bestCombo || 0, state.bestComboRun),
        lastMode: state.mode,
        lastPlayed: Date.now(),
      };
      saveJson(HISTORY_KEY, hist);
    }

    state.completedCountInSession += 1;
    state.completeModal = {
      title: song ? song.title : 'Track Complete!',
      linesCompleted,
      xp,
      mode: state.mode,
      bestCombo: state.bestComboRun,
      onBeatHits: state.onBeatHits,
      micUsed: state.micEnabled,
      isLessonSong: Boolean(song && song.moduleId),
      moduleId: song ? song.moduleId : null,
    };

    renderAll();
  }

  // ---- 60fps Visual Sync Loop (Flow Song Karaoke + Beat-Stem Scheduler + Equalizer + Mic) ----
  function startRafLoop() {
    if (audio.rafId) cancelAnimationFrame(audio.rafId);
    const loop = (ts) => {
      if (!state.open || !state.playing) {
        audio.rafId = null;
        return;
      }

      const song = getActiveSong();
      if (song && song.isFlowSong) {
        tickFlowSongVisuals(song, ts);
      } else {
        tickBeatStemVisuals();
      }

      // Live 12-Bar Audio-Reactive Visualizer in BOTH Listen & Sing modes!
      if (state.mode === 'listen' || state.mode === 'sing') {
        updateEqualizerDom(ts, song);
      }

      // Hide ON BEAT toast smoothly
      if (state.onBeatToastUntil && ts > state.onBeatToastUntil) {
        state.onBeatToastUntil = 0;
        const toastEl = document.getElementById('ss-onbeat-toast');
        if (toastEl) toastEl.classList.remove('is-visible');
      }

      sampleMicRhythm(ts);
      audio.rafId = requestAnimationFrame(loop);
    };
    audio.rafId = requestAnimationFrame(loop);
  }

  function tickFlowSongVisuals(song) {
    const el = audio.flowEl;
    if (!el) return;

    let curSec = el.currentTime || 0;
    let curMs = curSec * 1000;
    const durSec = (Number.isFinite(el.duration) && el.duration > 0)
      ? el.duration
      : ((song.duration_ms || 0) / 1000);

    // Seamless Loop Line enforcement between [start_ms, end_ms]
    if (state.loopLine && song.lines[state.activeLineIdx]) {
      const loopLn = song.lines[state.activeLineIdx];
      const sMs = Number(loopLn.start_ms) || 0;
      const eMs = Number(loopLn.end_ms) || (sMs + 3000);
      if (curMs >= Math.max(eMs - 35, sMs + 250) || curMs < Math.max(0, sMs - 250)) {
        el.currentTime = sMs / 1000;
        curSec = el.currentTime;
        curMs = curSec * 1000;
      }
    }

    state.flowCurrentSec = curSec;
    if (durSec > 0) state.flowDurationSec = durSec;

    const match = findFlowLineForMs(song, curMs);
    const nextPhase = match.inIntro ? 'intro' : 'flow';
    const lineChanged = !state.loopLine && match.idx !== state.activeLineIdx;
    const phaseChanged = nextPhase !== state.phase;

    if (lineChanged) {
      if (state.mode === 'sing' && state.micEnabled && !state.currentLineHit && state.phase === 'flow') {
        state.rhythmCombo = 0;
        const comboEl = document.getElementById('ss-combo-pill');
        if (comboEl) comboEl.textContent = '🔥 0×';
      }
      state.activeLineIdx = match.idx;
      state.currentLineHit = false;
      state.linesGroovedInRun += 1;
    }
    state.phase = nextPhase;

    // Beat dots locked to Flow Song BPM * tempoRate
    const bpm = (Number(song.bpm) || 108) * (state.tempoRate || 1.0);
    const secPerBeat = 60 / Math.max(40, bpm);
    const beatIdx = Math.floor(curSec / secPerBeat) % 4;
    if (beatIdx !== state.activeBeatDot) {
      state.activeBeatDot = beatIdx;
      updateBeatDotsDom(beatIdx);
    }

    // Active line progress sweep
    let prog = match.progress;
    if (state.loopLine && song.lines[state.activeLineIdx]) {
      const loopLn = song.lines[state.activeLineIdx];
      const sMs = Number(loopLn.start_ms) || 0;
      const eMs = Number(loopLn.end_ms) || (sMs + 3000);
      prog = Math.max(0, Math.min(1, (curMs - sMs) / Math.max(150, eMs - sMs)));
    }
    state.turnProgress = prog;
    const sweepEl = document.querySelector('#song-studio-root .ss-lyric-row.is-active .ss-turn-sweep-fill');
    if (sweepEl) {
      sweepEl.style.transform = `scaleX(${prog.toFixed(3)})`;
    }

    // Update top progress bar & timecode smoothly
    const progFill = document.getElementById('ss-progress-fill');
    if (progFill && durSec > 0) {
      progFill.style.width = `${Math.min(100, (curSec / durSec) * 100).toFixed(2)}%`;
    }
    const timeEl = document.getElementById('ss-flow-time');
    if (timeEl) {
      timeEl.textContent = `${formatTimeSec(curSec)} / ${formatTimeSec(durSec)}`;
    }

    if (lineChanged || phaseChanged) {
      if (state.mode === 'listen') {
        renderStageOnly();
      } else {
        syncDynamicVisualDom();
        if (lineChanged) scrollActiveLyricIntoCenter(true);
      }
    }
  }

  function tickBeatStemVisuals() {
    const ctx = audio.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    let visualChanged = false;
    let lineChanged = false;

    while (audio.visualQueue.length && now >= audio.visualQueue[0].time) {
      const ev = audio.visualQueue.shift();
      if (ev.kind === 'end') {
        handleTrackCompleted();
        return;
      }
      if (
        state.mode === 'sing' &&
        state.micEnabled &&
        audio.currentVisual &&
        audio.currentVisual.kind === 'echo' &&
        ev.kind === 'call' &&
        !state.currentLineHit
      ) {
        state.rhythmCombo = 0;
        const comboEl = document.getElementById('ss-combo-pill');
        if (comboEl) comboEl.textContent = '🔥 0×';
      }

      if (ev.kind === 'en') {
        state.currentLineHit = false;
        if (ev.lineIdx !== state.activeLineIdx) {
          state.activeLineIdx = ev.lineIdx;
          lineChanged = true;
        }
      } else if (ev.kind === 'call') {
        state.currentLineHit = false;
        state.linesGroovedInRun += 1;
        if (ev.lineIdx !== state.activeLineIdx) {
          state.activeLineIdx = ev.lineIdx;
          lineChanged = true;
        }
      }
      state.phase = ev.kind;
      audio.currentVisual = ev;
      visualChanged = true;
    }

    const cur = audio.currentVisual;
    if (cur) {
      const elapsedBar = Math.max(0, now - cur.barStartTime);
      const beatIdx = Math.floor(elapsedBar / cur.secPerBeat) % 4;
      if (beatIdx !== state.activeBeatDot) {
        state.activeBeatDot = beatIdx;
        updateBeatDotsDom(beatIdx);
      }

      const halfStart = cur.kind === 'echo' ? cur.barStartTime + cur.halfLineSec : cur.barStartTime;
      const prog = Math.max(0, Math.min(1, (now - halfStart) / cur.halfLineSec));
      state.turnProgress = prog;
      const sweepEl = document.querySelector('#song-studio-root .ss-lyric-row.is-active .ss-turn-sweep-fill');
      if (sweepEl) {
        sweepEl.style.transform = `scaleX(${prog.toFixed(3)})`;
      }
    }

    if (visualChanged) {
      if (state.mode === 'listen') {
        renderStageOnly();
      } else {
        syncDynamicVisualDom();
        if (lineChanged) {
          scrollActiveLyricIntoCenter(true);
        }
      }
    }
  }

  function updateBeatDotsDom(dotIdx) {
    const dots = document.querySelectorAll('#song-studio-root .ss-beat-dot');
    dots.forEach((d) => {
      const idx = Number(d.dataset.dotIdx);
      d.classList.toggle('is-lit', idx === dotIdx);
    });
  }

  function updateEqualizerDom(ts, song) {
    const bars = document.querySelectorAll('#song-studio-root .ss-eq-bar');
    if (!bars.length) return;

    let hasLiveSignal = false;
    if (audio.analyser && audio.freqBuf) {
      audio.analyser.getByteFrequencyData(audio.freqBuf);
      for (let i = 0; i < audio.freqBuf.length; i++) {
        if (audio.freqBuf[i] > 3) {
          hasLiveSignal = true;
          break;
        }
      }
    }

    if (hasLiveSignal && audio.freqBuf) {
      const binStep = Math.max(1, Math.floor(audio.freqBuf.length / (bars.length + 4)));
      bars.forEach((bar, i) => {
        const val = audio.freqBuf[Math.min(audio.freqBuf.length - 1, i * binStep + 1)] || 0;
        const scale = Math.max(0.14, Math.min(1, (val / 220) * 0.9 + 0.14));
        bar.style.transform = `scaleY(${scale.toFixed(3)})`;
      });
    } else if (state.playing && song && song.isFlowSong && !audio.flowWebAudioBound) {
      // Smooth BPM-synced visual fallback if browser CORS prevented MediaElementSource binding
      const bpm = (Number(song.bpm) || 108) * (state.tempoRate || 1.0);
      const t = (ts || performance.now()) / 1000;
      const beatPhase = (t * (bpm / 60)) * Math.PI * 2;
      bars.forEach((bar, i) => {
        const wave = 0.5 + 0.5 * Math.sin(beatPhase + i * 0.65);
        const harmonic = 0.5 + 0.5 * Math.cos(beatPhase * 0.5 - i * 0.9);
        const scale = Math.max(0.15, Math.min(0.95, 0.22 + wave * 0.45 + harmonic * 0.25));
        bar.style.transform = `scaleY(${scale.toFixed(3)})`;
      });
    }
  }

  function scrollActiveLyricIntoCenter(smooth = true) {
    requestAnimationFrame(() => {
      const vp = document.getElementById('ss-lyrics-viewport');
      if (!vp) return;
      const active = vp.querySelector('.ss-lyric-row.is-active');
      if (!active) return;
      const targetTop = active.offsetTop - vp.clientHeight / 2 + active.offsetHeight / 2;
      vp.scrollTo({
        top: Math.max(0, targetTop),
        behavior: smooth ? 'smooth' : 'auto',
      });
    });
  }

  function scrollActiveLessonChipIntoView(smooth = false) {
    requestAnimationFrame(() => {
      const strip = document.getElementById('ss-lesson-strip');
      if (!strip) return;
      const active = strip.querySelector('.ss-lesson-chip.is-active');
      if (!active) return;
      const left = active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2;
      strip.scrollTo({
        left: Math.max(0, left),
        behavior: smooth ? 'smooth' : 'auto',
      });
    });
  }

  // Lightweight in-place DOM sync during Lyrics/Sing playback
  function syncDynamicVisualDom() {
    const song = getActiveSong();
    if (!song) return;

    const introBanner = document.getElementById('ss-intro-banner');
    if (introBanner) {
      introBanner.classList.toggle('hidden', state.phase !== 'intro');
    }

    const rows = document.querySelectorAll('#song-studio-root .ss-lyric-row');
    rows.forEach((row) => {
      const idx = Number(row.dataset.lineIdx);
      const isActive = idx === state.activeLineIdx && state.phase !== 'intro';
      row.classList.toggle('is-active', isActive);
      row.classList.toggle('is-past', idx < state.activeLineIdx);
      row.classList.toggle('is-upcoming', idx > state.activeLineIdx || state.phase === 'intro');

      const isSingMode = state.mode === 'sing';
      row.classList.toggle('phase-call-sing', isActive && isSingMode && !song.isFlowSong && state.phase !== 'echo');
      row.classList.toggle('phase-sing', isActive && isSingMode && (song.isFlowSong || state.phase === 'echo'));

      if (isActive) {
        const badge = row.querySelector('.ss-phase-badge');
        if (badge) {
          badge.textContent = getPhaseBadgeLabel(song);
        }
        const loopBtn = row.querySelector('.ss-loop-inline-btn');
        if (loopBtn) {
          loopBtn.classList.toggle('is-looping', state.loopLine);
          loopBtn.textContent = state.loopLine ? '🔁 Loop ON' : '🔁';
        }
      }
    });

    if (!song.isFlowSong) {
      const progFill = document.getElementById('ss-progress-fill');
      if (progFill && song.lines.length) {
        const pct = ((state.activeLineIdx + 1) / song.lines.length) * 100;
        progFill.style.width = `${pct.toFixed(1)}%`;
      }
    }
  }

  function getPhaseBadgeLabel(song) {
    const s = song || getActiveSong();
    if (!state.playing) return s && s.isFlowSong ? '🎵 FLOW READY' : 'READY';
    if (state.phase === 'intro') return s && s.isFlowSong ? '🎵 INTRO' : '🎙️ INTRO';
    if (s && s.isFlowSong) {
      return state.mode === 'sing' ? '🎤 SING WITH FLOW' : '🎵 FLOW SONG';
    }
    if (state.phase === 'en') return '🗣️ ENGLISH CUE';
    if (state.mode === 'sing') {
      return state.phase === 'echo' ? '🎤 SING IT!' : '🔊 CALL · LISTEN';
    }
    return state.phase === 'echo' ? 'ECHO' : 'CALL';
  }

  function renderLineBadgeHtml(line) {
    if (!line || !line.badge) return '';
    return `<span class="ss-line-badge kind-${esc(line.badgeKind || 'review')}">${esc(line.badge)}</span>`;
  }

  function renderPureThaiBtnHtml(line, idx, compact = false) {
    const hasRef = Boolean(line && (line.phrase_id || line.pure_thai_url || line.call_url || line.thai));
    if (!hasRef) return '';
    const isPlaying = state.pureThaiPlayingIdx === idx;
    return `<button type="button" class="ss-pure-thai-btn ${compact ? 'is-compact' : ''} ${isPlaying ? 'is-playing' : ''}" data-ss-pure-thai="${idx}" title="Play crystal-clear spoken Thai 5-tone reference">🔊 Pure Thai</button>`;
  }

  // ---- Melody Ribbon Rendering ----
  function renderLineToneRibbon(line) {
    if (
      window.KhrapFlowPedagogy &&
      typeof window.KhrapFlowPedagogy.renderMelodyRibbon === 'function' &&
      Array.isArray(line.syllables) &&
      line.syllables.length
    ) {
      return window.KhrapFlowPedagogy.renderMelodyRibbon(line, { compact: true });
    }
    if (!Array.isArray(line.syllables) || !line.syllables.length) return '';
    const pills = line.syllables
      .map((s) => {
        const t = normalizeTone(s.tone);
        const info = TONE_MARKS[t] || TONE_MARKS.mid;
        return `<span class="ss-tone-pill tone-${t}">${esc(s.text)} <span>${info.mark}</span></span>`;
      })
      .join('');
    return `<div class="ss-tone-pills">${pills}</div>`;
  }

  function renderBeatDotsHtml() {
    return `<span class="ss-beat-dots" aria-hidden="true">
      <span class="ss-beat-dot ${state.activeBeatDot === 0 ? 'is-lit' : ''}" data-dot-idx="0"></span>
      <span class="ss-beat-dot ${state.activeBeatDot === 1 ? 'is-lit' : ''}" data-dot-idx="1"></span>
      <span class="ss-beat-dot ${state.activeBeatDot === 2 ? 'is-lit' : ''}" data-dot-idx="2"></span>
      <span class="ss-beat-dot ${state.activeBeatDot === 3 ? 'is-lit' : ''}" data-dot-idx="3"></span>
    </span>`;
  }

  function renderEqBarsHtml(compact = false) {
    const bars = Array.from({ length: 12 }, (_, i) => `<span class="ss-eq-bar" data-eq-idx="${i}"></span>`).join('');
    return `<div class="ss-eq-wrap ${compact ? 'is-compact' : ''}" aria-hidden="true">${bars}</div>`;
  }

  // ---- Prominent Horizontal Scrollable Lesson Chip Strip ----
  function renderLessonStripHtml(activeSong) {
    const isRevisionActive = Boolean(activeSong && activeSong.id === 'revision_mix');
    const isRecentActive = Boolean(activeSong && activeSong.id === 'recent_mix');
    const isBonusActive = Boolean(activeSong && activeSong.isBonus);
    const activeModId = activeSong && activeSong.moduleId ? activeSong.moduleId : null;

    const chips = [];

    // 1. My Revision
    if (state.personalMixes.some((m) => m.id === 'revision_mix')) {
      chips.push(
        `<button type="button" class="ss-lesson-chip ss-chip-revision ${isRevisionActive ? 'is-active' : ''}" data-ss-select-song="revision_mix" title="Your live FSRS Revision Mix">🎯 My Revision</button>`
      );
    }

    // 2. M01 - M12 (+ any custom lessons)
    for (const mod of state.lessonModules) {
      const hasFlow = state.flowSongsByModule.has(mod.id);
      const isActive = activeModId === mod.id;
      const flowTag = hasFlow ? '<span class="ss-flow-sparkle" title="Real Google Flow Music song attached">✨ Flow Song</span>' : '';
      chips.push(
        `<button type="button" class="ss-lesson-chip ${hasFlow ? 'has-flow' : ''} ${isActive ? 'is-active' : ''}" data-ss-select-lesson="${esc(mod.id)}" title="${esc(mod.title)}">
          <span class="ss-lesson-code">${esc(mod.code)}</span>
          <span class="ss-lesson-dot" aria-hidden="true">·</span>
          <span class="ss-lesson-short">${esc(mod.shortName)}</span>
          ${flowTag}
        </button>`
      );
    }

    // 3. Recent
    if (state.personalMixes.some((m) => m.id === 'recent_mix')) {
      chips.push(
        `<button type="button" class="ss-lesson-chip ss-chip-recent ${isRecentActive ? 'is-active' : ''}" data-ss-select-song="recent_mix" title="Recently Covered phrases on beat">🔥 Recent</button>`
      );
    }

    // 4. Bonus Beats
    if (state.bonusSongs.length) {
      chips.push(
        `<button type="button" class="ss-lesson-chip ss-chip-bonus ${isBonusActive ? 'is-active' : ''}" data-ss-action="open-bonus-drawer" title="6 Bonus Pattern Beats (อย่า, ไม่, อยาก, ได้, ขอ, ลุย)">✨ Bonus Beats${isBonusActive ? ' · ON' : ''}</button>`
      );
    }

    return `<nav id="ss-lesson-strip" class="ss-lesson-strip" aria-label="Choose KhrapFlow Lesson">${chips.join('')}</nav>`;
  }

  // ---- Engine Toggle (Flow Song vs Beat Call-Echo) when a Lesson has a Flow Song ----
  function renderEngineToggleHtml(song) {
    if (!song || !song.moduleId) return '';
    const hasFlow = state.flowSongsByModule.has(song.moduleId);
    const hasBeat = state.remixSongsByModule.has(song.moduleId);
    if (!hasFlow || !hasBeat) return '';

    return `<div class="ss-engine-switch" role="group" aria-label="Audio Engine">
      <button type="button" class="ss-engine-pill ${song.isFlowSong ? 'is-active' : ''}" data-ss-engine="flow" title="Play the real Google Flow Music studio song">🎵 Flow Song</button>
      <button type="button" class="ss-engine-pill ${!song.isFlowSong ? 'is-active' : ''}" data-ss-engine="beat" title="Switch to pure Beat Call-and-Response (spoken Thai + Echo)">🥁 Beat Call-Echo</button>
    </div>`;
  }

  // ---- Render Stage Modes ----
  function renderLyricLineContent(line, song) {
    const disp = state.lyricDisplay;
    const hookHtml = (song && song.isFlowSong && line.lyric_hook && disp !== 'memory' && disp !== 'thai')
      ? `<div class="ss-lyric-hook">${esc(line.lyric_hook)}</div>`
      : '';

    let coreHtml = '';
    if (disp === 'memory') {
      coreHtml = `<span class="ss-lyric-en">${esc(line.en)}</span><span class="ss-memory-hint">· recall Thai from beat!</span>`;
    } else if (disp === 'thai') {
      coreHtml = `<span class="ss-lyric-thai" lang="th">${esc(line.thai)}</span>`;
    } else if (disp === 'en_rom') {
      coreHtml = `<span class="ss-lyric-en">${esc(line.en)}</span><span class="ss-lyric-sep">·</span><span class="ss-lyric-rom">${esc(line.rom)}</span>`;
    } else {
      coreHtml = `<span class="ss-lyric-en">${esc(line.en)}</span><span class="ss-lyric-sep">·</span><span class="ss-lyric-thai" lang="th">${esc(line.thai)}</span><span class="ss-lyric-sep">·</span><span class="ss-lyric-rom">${esc(line.rom)}</span>`;
    }

    return `${hookHtml}<div class="ss-lyric-core">${coreHtml}</div>`;
  }

  function renderOverviewStage(song) {
    const itemsHtml = song.lines
      .map((line, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        const isAud = state.auditionLineIdx === idx;
        const sectionTag = line.section ? `<span class="ss-section-pill">${esc(line.section)}</span>` : '';
        const hookSub = song.isFlowSong && line.lyric_hook
          ? `<div class="ss-ov-hook">“${esc(line.lyric_hook)}”</div>`
          : '';
        const timeTag = song.isFlowSong && Number.isFinite(line.start_ms)
          ? `<span class="ss-ov-time">${formatTimeSec(line.start_ms / 1000)}</span>`
          : '';

        return `<div class="ss-ov-item ${isAud ? 'is-auditioning' : ''}" role="button" tabindex="0" data-ss-audition="${idx}" aria-label="${song.isFlowSong ? 'Jump to verse line' : 'Audition line'} ${idx + 1}: ${esc(line.en)}">
          <div class="ss-ov-top">
            <div class="ss-ov-left">
              <span class="ss-ov-num">${num}</span>
              ${sectionTag}
              ${timeTag}
              ${renderLineBadgeHtml(line)}
              <span class="ss-ov-en">${esc(line.en)}</span>
              <span class="ss-ov-thai" lang="th">${esc(line.thai)}</span>
              <span class="ss-ov-rom">${esc(line.rom)}</span>
            </div>
            <div class="ss-ov-actions">
              ${renderPureThaiBtnHtml(line, idx, true)}
              <span class="ss-ov-play" aria-hidden="true">${isAud ? '🔊' : '▶'}</span>
            </div>
          </div>
          ${hookSub}
          <div class="ss-ov-ribbon">${renderLineToneRibbon(line)}</div>
        </div>`;
      })
      .join('');

    const formulaLabel = song.isFlowSong
      ? '🎵 Google Flow Lesson Song · Tap a line to jump in · Tap 🔊 Pure Thai for 5-tone check'
      : 'Lesson Groove · Tap any line to audition Call + Echo · 🔊 Pure Thai for crystal-clear tone';

    return `<div class="ss-overview-scroll">
      <div class="ss-formula-card">
        <span class="ss-formula-label">${formulaLabel}</span>
        <div class="ss-formula-text">${esc(song.pattern_formula || `${song.anchor_thai} (${song.anchor_rom}) = ${song.anchor_en}`)}</div>
        ${song.tagline ? `<p class="ss-formula-tagline">${esc(song.tagline)}</p>` : ''}
        <div class="ss-formula-actions">
          <button type="button" class="ss-btn-accent" data-ss-action="start-groove">${song.isFlowSong ? '▶ Play Flow Song' : '▶ Start Groove'}</button>
          <button type="button" class="ss-btn-ghost" data-ss-action="jump-sing">🎤 Jump to Sing</button>
        </div>
      </div>
      <div class="ss-overview-list">${itemsHtml}</div>
    </div>`;
  }

  function renderLyricsOrSingStage(song) {
    const isSing = state.mode === 'sing';
    const singHudHtml = isSing
      ? `<div class="ss-sing-hud">
          <button type="button" class="ss-mic-btn ${state.micEnabled ? 'is-on' : ''}" data-ss-action="toggle-mic">
            <span>${state.micEnabled ? '🎤 Mic ON' : '🎤 Hands-Free'}</span>
            ${state.micEnabled ? '<span class="ss-mic-meter"><span id="ss-mic-meter-fill" class="ss-mic-meter-fill"></span></span>' : ''}
          </button>
          ${renderEqBarsHtml(true)}
          <div class="ss-sing-stats">
            <span id="ss-onbeat-toast" class="ss-onbeat-toast">🔥 ON BEAT!</span>
            <span id="ss-combo-pill" class="ss-combo-pill">🔥 ${state.rhythmCombo}×</span>
          </div>
        </div>`
      : '';

    const hasIntroBanner = Boolean(song.intro_url || (song.isFlowSong && song.lines[0] && song.lines[0].start_ms >= 1200));
    const introBannerHtml = hasIntroBanner
      ? `<div id="ss-intro-banner" class="ss-intro-banner ${state.phase === 'intro' ? '' : 'hidden'}">
          <span class="ss-intro-badge">${song.isFlowSong ? '🎵 INSTRUMENTAL INTRO' : '🎙️ INTRO COUNTDOWN'}</span>
          <div class="ss-intro-text" lang="th">${esc(song.isFlowSong ? (song.title || 'Get ready to groove!') : (song.intro_text || 'Let’s go!'))}</div>
          <div class="ss-intro-sub">${esc(song.isFlowSong ? 'Vocals drop in a moment — follow the highlighted line!' : `${song.intro_rom || ''}${song.intro_en ? ` · ${song.intro_en}` : ''}`)}</div>
          ${renderBeatDotsHtml()}
        </div>`
      : '';

    let lastSection = '';
    const rowsHtml = song.lines
      .map((line, idx) => {
        const isActive = idx === state.activeLineIdx && state.phase !== 'intro';
        const cls = [
          'ss-lyric-row',
          isActive ? 'is-active' : idx < state.activeLineIdx ? 'is-past' : 'is-upcoming',
          isActive && isSing && !song.isFlowSong && state.phase !== 'echo' ? 'phase-call-sing' : '',
          isActive && isSing && (song.isFlowSong || state.phase === 'echo') ? 'phase-sing' : '',
        ]
          .filter(Boolean)
          .join(' ');

        const showSectionHeader = Boolean(song.isFlowSong && line.section && line.section !== lastSection);
        if (line.section) lastSection = line.section;
        const sectionDivider = showSectionHeader
          ? `<div class="ss-section-divider"><span>${esc(line.section)}</span></div>`
          : '';

        return `${sectionDivider}<div class="${cls}" data-line-idx="${idx}" role="button" tabindex="0" aria-label="Jump to line ${idx + 1}: ${esc(line.en)}">
          <div class="ss-lyric-meta">
            <div class="ss-lyric-meta-left">
              ${renderBeatDotsHtml()}
              <span class="ss-phase-badge">${esc(getPhaseBadgeLabel(song))}</span>
              ${line.section ? `<span class="ss-section-inline">${esc(line.section)}</span>` : ''}
              ${renderLineBadgeHtml(line)}
            </div>
            <div class="ss-lyric-meta-right">
              ${renderPureThaiBtnHtml(line, idx, true)}
              <button type="button" class="ss-loop-inline-btn ${state.loopLine ? 'is-looping' : ''}" data-ss-action="toggle-loop-line" title="Loop this line (L)">${state.loopLine ? '🔁 Loop ON' : '🔁'}</button>
            </div>
          </div>
          <div class="ss-lyric-content">${!isActive && line.badge ? renderLineBadgeHtml(line) : ''}${renderLyricLineContent(line, song)}</div>
          <div class="ss-turn-sweep"><div class="ss-turn-sweep-fill"></div></div>
        </div>`;
      })
      .join('');

    return `${singHudHtml}
      ${introBannerHtml}
      <div id="ss-lyrics-viewport" class="ss-lyrics-viewport">
        <div class="ss-lyrics-list">${rowsHtml}</div>
      </div>`;
  }

  function renderListenStage(song) {
    const line = song.lines[state.activeLineIdx] || song.lines[0];
    if (!line) return '';
    const prevLine = state.activeLineIdx > 0 ? song.lines[state.activeLineIdx - 1] : null;
    const nextLine = state.activeLineIdx + 1 < song.lines.length ? song.lines[state.activeLineIdx + 1] : null;
    const disp = state.lyricDisplay;

    const isEcho = state.phase === 'echo';
    const isEn = state.phase === 'en';
    const listenPhaseCls = song.isFlowSong ? 'is-flow' : (isEn ? 'is-en' : isEcho ? 'is-echo' : '');
    const listenPhaseTxt = state.playing
      ? (song.isFlowSong
          ? (state.phase === 'intro' ? '🎵 INTRO' : (line.section ? `🎵 ${line.section.toUpperCase()}` : '🎵 FLOW SONG'))
          : (state.phase === 'intro' ? '🎙️ INTRO' : isEn ? '🗣️ ENGLISH CUE' : isEcho ? 'ECHO · RESPONSE' : 'CALL · LEADER'))
      : `LINE ${state.activeLineIdx + 1} / ${song.lines.length}`;
    const hasEnCue = !song.isFlowSong && song.lines.some((ln) => Boolean(ln.en_url));

    return `<div class="ss-listen-stage">
      <div class="ss-listen-ghost">${prevLine ? `↑ ${esc(prevLine.en)} · ${esc(prevLine.rom)}` : ' '}</div>

      <div class="ss-listen-center">
        <div class="ss-listen-head">
          <span class="ss-listen-phase ${listenPhaseCls}">${esc(listenPhaseTxt)}</span>
          ${renderLineBadgeHtml(line)}
          ${renderBeatDotsHtml()}
        </div>

        ${song.isFlowSong && line.lyric_hook && disp !== 'memory' && disp !== 'thai' ? `<p class="ss-listen-hook">“${esc(line.lyric_hook)}”</p>` : ''}
        ${disp !== 'memory' && disp !== 'en_rom' ? `<p class="ss-listen-thai" lang="th">${esc(line.thai)}</p>` : ''}
        ${disp !== 'memory' && disp !== 'thai' ? `<p class="ss-listen-rom">${esc(line.rom)}</p>` : ''}
        ${disp !== 'thai' ? `<p class="ss-listen-en">${esc(line.en)}</p>` : ''}
        ${disp === 'memory' ? `<p class="ss-memory-hint">Memory Mode — speak Thai aloud before checking!</p>` : ''}

        ${disp !== 'memory' ? `<div class="ss-listen-ribbon">${renderLineToneRibbon(line)}</div>` : ''}

        ${renderEqBarsHtml(false)}

        <div class="ss-listen-toggles">
          ${renderPureThaiBtnHtml(line, state.activeLineIdx, false)}
          ${hasEnCue ? `<button type="button" class="ss-chip-btn ${state.includeEnCue ? 'is-active' : ''}" data-ss-action="toggle-en-cue"><span>${state.includeEnCue ? '🗣️ EN Cue ON' : '🗣️ EN Cue'}</span></button>` : ''}
          <button type="button" class="ss-chip-btn ${state.autoLoopTrack ? 'is-active' : ''}" data-ss-action="toggle-autoloop">
            <span>${state.autoLoopTrack ? '♾️ Auto-Loop ON' : '♾️ Auto-Loop'}</span>
          </button>
          <button type="button" class="ss-chip-btn ${state.loopLine ? 'is-active' : ''}" data-ss-action="toggle-loop-line">
            <span>${state.loopLine ? '🔁 Line Loop ON' : '🔁 Loop Line'}</span>
          </button>
        </div>
      </div>

      <div class="ss-listen-ghost">${nextLine ? `↓ Next: ${esc(nextLine.en)} · ${esc(nextLine.rom)}` : '🏁 Final line of track'}</div>
    </div>`;
  }

  function renderTrackCard(s, activeSong, hist) {
    const isSel = activeSong && s.id === activeSong.id;
    const h = hist[s.id];
    const badge = s.isFlowSong
      ? '✨ Flow Song'
      : s.isRevisionMix
        ? (s.isStarterFallback ? '8 Starter' : `${s.lines.length} Ranked`)
        : s.isRecentMix
          ? (s.isStarterFallback ? '8 Starter' : `${s.lines.length} Fresh`)
          : (h && h.plays
            ? `✓ ${h.plays}×${h.bestCombo ? ` · 🔥${h.bestCombo}` : ''}`
            : `${s.lines.length} lines`);
    return `<button type="button" class="ss-track-card ${isSel ? 'is-selected' : ''} ${s.isFlowSong ? 'is-flow-card' : ''}" style="--card-accent: ${esc(s.accent)}" data-ss-select-song="${esc(s.id)}">
      <div class="ss-track-card-info">
        <span class="ss-track-card-title">${esc(s.title)}</span>
        <span class="ss-track-card-sub">${esc(s.anchor_thai)} (${esc(s.anchor_rom)}) = ${esc(s.anchor_en)}</span>
        <span class="ss-track-card-meta">${esc(s.tagline || s.pattern_formula || '')}</span>
      </div>
      <span class="ss-track-card-badge ${s.isFlowSong ? 'is-flow-badge' : ''}">${esc(badge)}</span>
    </button>`;
  }

  function renderDrawerHtml(activeSong) {
    if (!state.drawerOpen) return '<div class="ss-drawer-backdrop hidden"></div>';
    const hist = loadJson(HISTORY_KEY, {});

    // Build ordered lesson cards (prefer Flow Song when attached, else Remix)
    const lessonList = state.lessonModules
      .map((mod) => getPreferredSongForModule(mod.id))
      .filter(Boolean);
    const list = state.drawerTab === 'lessons' ? lessonList : state.bonusSongs;

    const personalHtml = state.personalMixes.length
      ? `<div class="ss-drawer-personal">
          <span class="ss-drawer-section-lbl">✨ Your Personal Beat Mixes (Live FSRS)</span>
          ${state.personalMixes.map((s) => renderTrackCard(s, activeSong, hist)).join('')}
        </div>`
      : '';

    const cards = list.length
      ? list.map((s) => renderTrackCard(s, activeSong, hist)).join('')
      : `<div style="padding:20px;text-align:center;color:var(--text-secondary);">No tracks available in this tab yet.</div>`;

    return `<div class="ss-drawer-backdrop" data-ss-action="close-drawer">
      <div class="ss-drawer" role="dialog" aria-label="Choose lesson song or bonus beat">
        <div class="ss-drawer-head">
          <span class="ss-drawer-title">🎵 Choose Lesson or Bonus Beat</span>
          <button type="button" class="ss-close-btn" data-ss-action="close-drawer" aria-label="Close track picker">✕</button>
        </div>
        ${personalHtml}
        <div class="ss-drawer-tabs">
          <button type="button" class="ss-drawer-tab ${state.drawerTab === 'lessons' ? 'is-active' : ''}" data-ss-drawer-tab="lessons">📚 Lessons (${lessonList.length})</button>
          <button type="button" class="ss-drawer-tab ${state.drawerTab === 'bonus' ? 'is-active' : ''}" data-ss-drawer-tab="bonus">✨ Bonus Beats (${state.bonusSongs.length})</button>
        </div>
        <div class="ss-drawer-list">${cards}</div>
      </div>
    </div>`;
  }

  function renderMixerPopoverHtml(activeBeat, activeSong) {
    if (!state.mixerOpen) return '<div class="ss-mixer-pop hidden"></div>';

    if (activeSong && activeSong.isFlowSong) {
      const canSwitchBeat = Boolean(activeSong.moduleId && state.remixSongsByModule.has(activeSong.moduleId));
      return `<div class="ss-mixer-pop" role="region" aria-label="Flow Song Audio Mix">
        <div class="ss-mixer-head">
          <span>🎚️ Flow Studio Audio Mix</span>
          <button type="button" class="ss-chip-btn" data-ss-action="toggle-mixer">Done</button>
        </div>
        <label class="ss-slider-row">
          <span>🎵 Song</span>
          <input type="range" id="ss-vol-flow" min="0" max="100" value="${Math.round(state.flowVolume * 100)}" aria-label="Flow song volume">
          <span id="ss-vol-flow-val" class="ss-slider-val">${Math.round(state.flowVolume * 100)}%</span>
        </label>
        <label class="ss-slider-row">
          <span>🔊 Pure Thai</span>
          <input type="range" id="ss-vol-vocal" min="0" max="100" value="${Math.round(state.vocalVolume * 100)}" aria-label="Pure Thai reference volume">
          <span id="ss-vol-vocal-val" class="ss-slider-val">${Math.round(state.vocalVolume * 100)}%</span>
        </label>
        ${canSwitchBeat ? `<button type="button" class="ss-btn-ghost ss-mixer-switch-btn" data-ss-engine="beat">🥁 Switch to Beat Call-Echo (4 Custom Beats)</button>` : ''}
      </div>`;
    }

    const beatOpts = state.beats
      .map(
        (b) => `<button type="button" class="ss-beat-opt ${activeBeat && b.id === activeBeat.id ? 'is-active' : ''}" data-ss-select-beat="${esc(b.id)}">
          <span>${esc(b.label)}</span>
          <span class="ss-beat-bpm">${b.bpm} BPM</span>
        </button>`
      )
      .join('');

    return `<div class="ss-mixer-pop" role="region" aria-label="Beat and Volume Mixer">
      <div class="ss-mixer-head">
        <span>🎚️ Beat &amp; Vocal Mix (Auto-Duck 0.78×)</span>
        <button type="button" class="ss-chip-btn" data-ss-action="toggle-mixer">Done</button>
      </div>
      <div class="ss-beat-grid">${beatOpts}</div>
      <label class="ss-slider-row">
        <span>🥁 Beat</span>
        <input type="range" id="ss-vol-beat" min="0" max="100" value="${Math.round(state.beatVolume * 100)}" aria-label="Beat volume">
        <span id="ss-vol-beat-val" class="ss-slider-val">${Math.round(state.beatVolume * 100)}%</span>
      </label>
      <label class="ss-slider-row">
        <span>🎙️ Vocal</span>
        <input type="range" id="ss-vol-vocal" min="0" max="100" value="${Math.round(state.vocalVolume * 100)}" aria-label="Vocal volume">
        <span id="ss-vol-vocal-val" class="ss-slider-val">${Math.round(state.vocalVolume * 100)}%</span>
      </label>
    </div>`;
  }

  function renderCompleteModalHtml() {
    if (!state.completeModal) return '<div class="ss-complete-backdrop hidden"></div>';
    const m = state.completeModal;
    const isSing = m.mode === 'sing';
    return `<div class="ss-complete-backdrop" data-ss-action="dismiss-complete">
      <div class="ss-complete-card" role="dialog" aria-label="Track complete">
        <div class="ss-complete-emoji">${isSing ? '🎤🔥' : '🎵✨'}</div>
        <h3 class="ss-complete-title">${isSing ? 'Studio Take Nailed!' : 'Lesson Track Complete!'}</h3>
        <p class="ss-complete-sub">${esc(m.title)} · Thai tones locked to the beat</p>
        <div class="ss-complete-stats">
          <div class="ss-stat-box">
            <span class="ss-stat-val">+${m.xp}</span>
            <span class="ss-stat-lbl">XP Earned</span>
          </div>
          <div class="ss-stat-box">
            <span class="ss-stat-val">${m.linesCompleted}</span>
            <span class="ss-stat-lbl">Lines</span>
          </div>
          <div class="ss-stat-box">
            <span class="ss-stat-val">${isSing && m.micUsed ? `🔥${m.bestCombo}×` : isSing ? '🎤' : '🎧'}</span>
            <span class="ss-stat-lbl">${isSing && m.micUsed ? 'Best Combo' : 'Mode'}</span>
          </div>
        </div>
        <div class="ss-complete-actions">
          <button type="button" class="ss-btn-accent" data-ss-action="run-it-back">🔁 Run It Back</button>
          <button type="button" class="ss-btn-ghost" data-ss-action="switch-to-sing">${isSing ? '🎵 Lyrics View' : '🎤 Switch to Sing'}</button>
          <button type="button" class="ss-btn-ghost" data-ss-action="next-track">⚡ Next Lesson</button>
          <button type="button" class="ss-btn-ghost" data-ss-action="drill-phrases">🎯 Drill Phrases</button>
        </div>
      </div>
    </div>`;
  }

  function renderStageOnly() {
    const stageEl = document.getElementById('ss-stage');
    const song = getActiveSong();
    if (!stageEl || !song) return;

    if (state.mode === 'overview') {
      stageEl.innerHTML = renderOverviewStage(song);
    } else if (state.mode === 'listen') {
      stageEl.innerHTML = renderListenStage(song);
    } else {
      stageEl.innerHTML = renderLyricsOrSingStage(song);
    }
  }

  function renderAll() {
    const overlay = getOverlay();
    const root = getRoot();
    const song = getActiveSong();
    const beat = getActiveBeat();

    overlay.classList.toggle('ss-sleep-mode', Boolean(state.sleepMode));
    const accentHex = state.sleepMode ? '#C59449' : ((song && song.accent) || '#38BDF8');
    const [r, g, b] = hexToRgb(accentHex);
    overlay.style.setProperty('--ss-accent', accentHex);
    overlay.style.setProperty('--ss-accent-rgb', `${r}, ${g}, ${b}`);
    overlay.style.setProperty('--ss-accent-ink', contrastInk(accentHex));

    if (!song) {
      root.innerHTML = `
        <div class="ss-topbar">
          <span class="ss-kicker">🎵 KHRAPFLOW BEATS</span>
          <button type="button" class="ss-close-btn" data-ss-action="close" aria-label="Close">✕</button>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;">
          ${state.loadingCatalog ? '<span class="ss-spinner"></span><p>Loading Thai Beats Studio...</p>' : `<p>${esc(state.loadError || 'No tracks found.')}</p>`}
        </div>`;
      return;
    }

    const tempoLabel = getTempoLabel(state.tempoRate);
    const dispObj = LYRIC_DISPLAYS.find((d) => d.id === state.lyricDisplay) || LYRIC_DISPLAYS[0];
    const durSec = song.isFlowSong
      ? (state.flowDurationSec || ((song.duration_ms || 0) / 1000))
      : 0;
    const pct = song.isFlowSong
      ? (durSec > 0 ? Math.min(100, (state.flowCurrentSec / durSec) * 100) : 0)
      : (song.lines.length ? ((state.activeLineIdx + 1) / song.lines.length) * 100 : 0);

    const sleepTimerLabel = state.sleepTimerMinutes > 0
      ? (state.sleepCountdownText || `${state.sleepTimerMinutes}m`)
      : 'Off';

    const modeTabsHtml = MODES.map(
      (m) => `<button type="button" class="ss-mode-pill ${state.mode === m.id ? 'is-active' : ''}" data-ss-mode="${m.id}" role="tab" aria-selected="${state.mode === m.id ? 'true' : 'false'}">${esc(m.label)}</button>`
    ).join('');

    let stageHtml = '';
    if (state.mode === 'overview') {
      stageHtml = renderOverviewStage(song);
    } else if (state.mode === 'listen') {
      stageHtml = renderListenStage(song);
    } else {
      stageHtml = renderLyricsOrSingStage(song);
    }

    const kickerText = state.sleepMode
      ? '🌙 OLED SLEEP GROOVE'
      : song.isFlowSong
        ? '✨ GOOGLE FLOW LESSON SONG'
        : song.isLessonSong
          ? '🥁 LESSON BEAT CALL-ECHO'
          : song.isBonus
            ? '✨ BONUS PATTERN BEAT'
            : '🎯 PERSONAL FSRS MIX';

    const transportChipsHtml = song.isFlowSong
      ? `<span id="ss-flow-time" class="ss-time-pill" title="Song playback time">${formatTimeSec(state.flowCurrentSec)} / ${formatTimeSec(durSec)}</span>
         ${song.moduleId && state.remixSongsByModule.has(song.moduleId) ? `<button type="button" class="ss-chip-btn" data-ss-engine="beat" title="Switch to pure Beat Call-and-Response">🥁 Call-Echo</button>` : ''}
         <button type="button" class="ss-chip-btn ${state.tempoRate !== 1.0 ? 'is-active' : ''}" data-ss-action="cycle-tempo" title="Switch playback speed (pitch preserved)">⚡ ${esc(tempoLabel)}</button>
         <button type="button" class="ss-chip-btn ${state.lyricDisplay !== 'all' ? 'is-active' : ''}" data-ss-action="cycle-display" title="Toggle lyric display">👁️ ${esc(dispObj.label)}</button>`
      : `${song.moduleId && state.flowSongsByModule.has(song.moduleId) ? `<button type="button" class="ss-chip-btn is-flow-chip" data-ss-engine="flow" title="Switch to the real Google Flow Music song">🎵 Flow Song</button>` : ''}
         <button type="button" class="ss-chip-btn ${state.mixerOpen ? 'is-active' : ''}" data-ss-action="cycle-beat" title="Switch backing beat (hot-swaps on next bar)">${esc(beat ? beat.label : '🔥 Beat')}</button>
         <button type="button" class="ss-chip-btn ${state.tempoRate !== 1.0 ? 'is-active' : ''}" data-ss-action="cycle-tempo" title="Switch tempo">⚡ ${esc(tempoLabel)}</button>
         <button type="button" class="ss-chip-btn ${state.lyricDisplay !== 'all' ? 'is-active' : ''}" data-ss-action="cycle-display" title="Toggle lyric display">👁️ ${esc(dispObj.label)}</button>`;

    root.innerHTML = `
      <div class="ss-topbar">
        <button type="button" class="ss-track-trigger" data-ss-action="open-drawer" aria-label="Switch lesson song or bonus beat">
          <span class="ss-track-dot" aria-hidden="true"></span>
          <span class="ss-track-trigger-label">${esc(song.title)}</span>
          <span class="ss-track-caret" aria-hidden="true">▾</span>
        </button>
        <div class="ss-topbar-right">
          <button type="button" id="ss-sleep-timer-chip" class="ss-sleep-chip ${state.sleepTimerMinutes > 0 ? 'is-on' : ''}" data-ss-action="cycle-sleep-timer" title="Sleep Timer with smooth 12s fade-out (Off/10m/15m/20m/30m/45m)">🌙 ${esc(sleepTimerLabel)}</button>
          <button type="button" class="ss-sleep-chip ${state.sleepMode ? 'is-on' : ''}" data-ss-action="toggle-sleep-mode" title="Toggle OLED black Sleep Groove mode">${state.sleepMode ? 'OLED ON' : 'OLED'}</button>
          ${!song.isFlowSong && song.intro_url ? `<button type="button" class="ss-intro-chip ${state.introEnabled ? 'is-on' : ''}" data-ss-action="toggle-intro" title="Toggle 1-bar MC intro countdown">🎙️ ${state.introEnabled ? 'ON' : 'OFF'}</button>` : ''}
          <button type="button" class="ss-close-btn" data-ss-action="close" aria-label="Close Thai Beats Studio" title="Close (Esc)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
      </div>

      ${renderLessonStripHtml(song)}

      <header class="ss-hero">
        <div class="ss-hero-top-row">
          <span class="ss-kicker">${kickerText}</span>
          ${renderEngineToggleHtml(song)}
        </div>
        <h2 class="ss-title">${esc(song.title)}</h2>
        <div class="ss-anchor-line">
          <span class="ss-anchor-thai" lang="th">${esc(song.anchor_thai)}</span>
          <span>(${esc(song.anchor_rom)})</span>
          <span class="ss-anchor-eq">=</span>
          <span class="ss-anchor-en">${esc(song.anchor_en)}</span>
        </div>
        <div class="ss-mode-bar" role="tablist" aria-label="Song Studio Mode">${modeTabsHtml}</div>
      </header>

      ${song.starterNote ? `<div class="ss-starter-note">${esc(song.starterNote)}</div>` : ''}

      <div class="ss-status-strip ${state.loadingAudio ? '' : 'hidden'}" aria-live="polite">
        <span class="ss-spinner" aria-hidden="true"></span>
        <span>${song.isFlowSong ? 'Loading Google Flow Music track...' : 'Warming up beat &amp; Bangkok vocal stems...'}</span>
      </div>

      <div id="ss-stage" class="ss-stage">${stageHtml}</div>

      <footer class="ss-transport">
        <div class="ss-progress-track ${song.isFlowSong ? 'is-seekable' : ''}" data-ss-progress-bar="1" aria-hidden="true">
          <div id="ss-progress-fill" class="ss-progress-fill" style="width:${pct.toFixed(1)}%"></div>
        </div>

        ${renderMixerPopoverHtml(beat, song)}

        <div class="ss-transport-main">
          <button type="button" class="ss-icon-btn ${state.loopLine ? 'is-active' : ''}" data-ss-action="toggle-loop-line" aria-label="Loop current line" title="Loop Line (L)">🔁</button>
          <button type="button" class="ss-icon-btn" data-ss-action="prev-line" aria-label="Previous line" title="Previous line (↑)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>
          </button>
          <button type="button" class="ss-play-btn" data-ss-action="toggle-play" aria-label="${state.playing ? 'Pause' : 'Play'}" title="Play / Pause (Space)">
            ${state.loadingAudio
              ? '<span class="ss-spinner" style="border-color:rgba(0,0,0,0.2);border-top-color:currentColor;"></span>'
              : state.playing
                ? '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
                : '<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'}
          </button>
          <button type="button" class="ss-icon-btn" data-ss-action="next-line" aria-label="Next line" title="Next line (↓)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>
          </button>
          <button type="button" class="ss-icon-btn ${state.mixerOpen ? 'is-active' : ''}" data-ss-action="toggle-mixer" aria-label="Open audio mixer" title="Audio & Volume Mix">🎚️</button>
        </div>

        <div class="ss-transport-chips">${transportChipsHtml}</div>
      </footer>

      ${renderDrawerHtml(song)}
      ${renderCompleteModalHtml()}
    `;

    scrollActiveLessonChipIntoView(false);
    if (state.mode === 'lyrics' || state.mode === 'sing') {
      scrollActiveLyricIntoCenter(false);
    }
  }

  // ---- Song & Lesson Switching ----
  function selectSong(songId, autoPlay = false) {
    const all = getAllSongs();
    const target = all.find((s) => s.id === songId);
    if (!target) return;

    const wasPlaying = state.playing;
    stopPlayback(false);
    audio.auditionToken += 1;
    state.auditionLineIdx = -1;
    state.activeSongId = target.id;
    state.activeLineIdx = 0;
    state.flowCurrentSec = 0;
    state.flowDurationSec = target.isFlowSong ? ((target.duration_ms || 0) / 1000) : 0;
    state.loopLine = false;
    state.drawerOpen = false;
    state.mixerOpen = false;
    state.completeModal = null;
    state.rhythmCombo = 0;
    state.bestComboRun = 0;
    state.onBeatHits = 0;

    if (target.moduleId) {
      state.moduleEnginePref[target.moduleId] = target.isFlowSong ? 'flow' : 'beat';
    }
    if (!target.isFlowSong && target.default_beat && state.beats.some((b) => b.id === target.default_beat)) {
      state.activeBeatId = target.default_beat;
    }

    renderAll();
    if (autoPlay || wasPlaying) {
      startPlayback({ lineIdx: 0 });
    } else {
      preloadSongStems(target, getActiveBeat(), 2);
    }
  }

  function selectLessonModule(moduleId, autoPlay = false) {
    const song = getPreferredSongForModule(moduleId);
    if (song) {
      selectSong(song.id, autoPlay);
    }
  }

  function switchModuleEngine(moduleId, engine, autoPlay = null) {
    if (!moduleId) return;
    state.moduleEnginePref[moduleId] = engine === 'beat' ? 'beat' : 'flow';
    const target = getPreferredSongForModule(moduleId, state.moduleEnginePref[moduleId]);
    if (!target) return;
    const shouldPlay = autoPlay !== null ? autoPlay : state.playing;
    selectSong(target.id, shouldPlay);
  }

  function switchMode(modeId) {
    if (!MODES.some((m) => m.id === modeId)) return;
    if (state.mode === modeId) return;
    state.mode = modeId;
    persistPrefs();
    renderAll();
    if (modeId === 'lyrics' || modeId === 'sing') {
      scrollActiveLyricIntoCenter(false);
    }
  }

  // ---- Event Delegation & Keyboard Shortcuts ----
  function ensureEventsBound() {
    if (!eventsBound) {
      eventsBound = true;
      const root = getRoot();

      root.addEventListener('click', (e) => {
        const target = e.target;
        if (!target || !target.closest) return;

        // 1-Tap Pure Thai reference button (never triggers row jump/audition!)
        const pureBtn = target.closest('[data-ss-pure-thai]');
        if (pureBtn) {
          e.stopPropagation();
          playPureThaiReference(Number(pureBtn.dataset.ssPureThai));
          return;
        }

        // Inline loop button inside active lyric row
        const loopInline = target.closest('[data-ss-action="toggle-loop-line"]');
        if (loopInline) {
          e.stopPropagation();
          state.loopLine = !state.loopLine;
          showToast(state.loopLine ? '🔁 Looping current line' : 'Loop line off', 'info');
          if (state.playing && (state.mode === 'lyrics' || state.mode === 'sing')) {
            syncDynamicVisualDom();
            const tbLoop = root.querySelector('.ss-transport [data-ss-action="toggle-loop-line"]');
            if (tbLoop) tbLoop.classList.toggle('is-active', state.loopLine);
          } else {
            renderAll();
          }
          return;
        }

        // Seekable progress bar for Flow Song
        const progBar = target.closest('[data-ss-progress-bar]');
        if (progBar) {
          const curSong = getActiveSong();
          if (curSong && curSong.isFlowSong && audio.flowEl && state.flowDurationSec > 0) {
            const rect = progBar.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
            const seekSec = ratio * state.flowDurationSec;
            state.flowCurrentSec = seekSec;
            if (state.playing) {
              try { audio.flowEl.currentTime = seekSec; } catch {}
            } else {
              startPlayback({ seekSec });
            }
          }
          return;
        }

        // Engine Switcher (Flow Song vs Beat Call-Echo)
        const engBtn = target.closest('[data-ss-engine]');
        if (engBtn) {
          const curSong = getActiveSong();
          if (curSong && curSong.moduleId) {
            switchModuleEngine(curSong.moduleId, engBtn.dataset.ssEngine);
          }
          return;
        }

        // Lesson Chip Strip selection
        const lessonChip = target.closest('[data-ss-select-lesson]');
        if (lessonChip) {
          selectLessonModule(lessonChip.dataset.ssSelectLesson, false);
          return;
        }

        // Mode pill
        const modeBtn = target.closest('[data-ss-mode]');
        if (modeBtn) {
          switchMode(modeBtn.dataset.ssMode);
          return;
        }

        // Drawer tab
        const drawerTab = target.closest('[data-ss-drawer-tab]');
        if (drawerTab) {
          state.drawerTab = drawerTab.dataset.ssDrawerTab;
          renderAll();
          return;
        }

        // Select song from chip or drawer
        const songCard = target.closest('[data-ss-select-song]');
        if (songCard) {
          selectSong(songCard.dataset.ssSelectSong, false);
          return;
        }

        // Select beat from mixer
        const beatOpt = target.closest('[data-ss-select-beat]');
        if (beatOpt) {
          selectBeat(beatOpt.dataset.ssSelectBeat);
          return;
        }

        // Nested 5-tone syllable pills
        if (target.closest('.ped-syl-cell, [data-syllable-tone], [data-hum-melody]')) {
          e.stopPropagation();
          if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.handleInteraction === 'function') {
            window.KhrapFlowPedagogy.handleInteraction(e);
          }
          return;
        }

        // Overview audition row
        const audRow = target.closest('[data-ss-audition]');
        if (audRow) {
          auditionLineSolo(Number(audRow.dataset.ssAudition));
          return;
        }

        // Lyric row tap-to-jump / instant seek
        const lyricRow = target.closest('.ss-lyric-row[data-line-idx]');
        if (lyricRow) {
          jumpToLine(Number(lyricRow.dataset.lineIdx), true);
          return;
        }

        // Backdrop dismissal
        if (target.classList.contains('ss-drawer-backdrop')) {
          state.drawerOpen = false;
          renderAll();
          return;
        }
        if (target.classList.contains('ss-complete-backdrop')) {
          state.completeModal = null;
          renderAll();
          return;
        }

        const actEl = target.closest('[data-ss-action]');
        if (!actEl) return;
        const act = actEl.dataset.ssAction;

        if (act === 'close') {
          close();
        } else if (act === 'open-drawer') {
          refreshDynamicMixes();
          state.drawerOpen = true;
          state.mixerOpen = false;
          renderAll();
        } else if (act === 'open-bonus-drawer') {
          refreshDynamicMixes();
          state.drawerTab = 'bonus';
          state.drawerOpen = true;
          state.mixerOpen = false;
          renderAll();
        } else if (act === 'close-drawer') {
          state.drawerOpen = false;
          renderAll();
        } else if (act === 'toggle-intro') {
          state.introEnabled = !state.introEnabled;
          persistPrefs();
          renderAll();
        } else if (act === 'cycle-sleep-timer') {
          cycleSleepTimer();
        } else if (act === 'toggle-sleep-mode') {
          const nextSleep = !state.sleepMode;
          applySleepModeSettings(nextSleep);
          if (state.playing && nextSleep) {
            const curSong = getActiveSong();
            if (curSong && !curSong.isFlowSong) selectBeat(state.activeBeatId);
            armSleepTimerIfNeeded();
          }
          renderAll();
        } else if (act === 'toggle-en-cue') {
          state.includeEnCue = !state.includeEnCue;
          persistPrefs();
          showToast(state.includeEnCue ? '🗣️ English Cue ON before Thai Call + Echo' : 'English Cue OFF', 'info');
          const curSong = getActiveSong();
          if (state.includeEnCue && curSong) preloadSongStems(curSong, getActiveBeat(), 3);
          renderAll();
        } else if (act === 'toggle-play') {
          togglePlayPause();
        } else if (act === 'prev-line') {
          stepLine(-1);
        } else if (act === 'next-line') {
          stepLine(1);
        } else if (act === 'toggle-mixer') {
          state.mixerOpen = !state.mixerOpen;
          renderAll();
        } else if (act === 'cycle-beat') {
          const curIdx = state.beats.findIndex((b) => b.id === state.activeBeatId);
          const next = state.beats[(curIdx + 1) % state.beats.length];
          if (next) selectBeat(next.id);
        } else if (act === 'cycle-tempo') {
          cycleTempo();
        } else if (act === 'cycle-display') {
          cycleLyricDisplay();
        } else if (act === 'toggle-mic') {
          toggleMic();
        } else if (act === 'toggle-autoloop') {
          state.autoLoopTrack = !state.autoLoopTrack;
          persistPrefs();
          renderAll();
        } else if (act === 'start-groove') {
          state.mode = 'lyrics';
          persistPrefs();
          startPlayback({ lineIdx: 0 });
        } else if (act === 'jump-sing') {
          state.mode = 'sing';
          persistPrefs();
          startPlayback({ lineIdx: 0 });
        } else if (act === 'run-it-back') {
          state.completeModal = null;
          startPlayback({ lineIdx: 0, seekSec: 0 });
        } else if (act === 'switch-to-sing') {
          const wasSing = state.mode === 'sing';
          state.completeModal = null;
          state.mode = wasSing ? 'lyrics' : 'sing';
          persistPrefs();
          startPlayback({ lineIdx: 0, seekSec: 0 });
        } else if (act === 'next-track') {
          const curSong = getActiveSong();
          if (curSong && curSong.moduleId && state.lessonModules.length) {
            const idx = state.lessonModules.findIndex((m) => m.id === curSong.moduleId);
            const nextMod = state.lessonModules[(idx + 1) % state.lessonModules.length];
            if (nextMod) {
              selectLessonModule(nextMod.id, true);
              return;
            }
          }
          const all = getAllSongs();
          const curIdx = all.findIndex((s) => s.id === state.activeSongId);
          const next = all[(curIdx + 1) % all.length];
          if (next) selectSong(next.id, true);
        } else if (act === 'drill-phrases') {
          const m = state.completeModal;
          const b = getBridge();
          close();
          if (typeof b.startSession === 'function') {
            if (m && m.moduleId) {
              b.startSession('mission', m.moduleId);
            } else {
              b.startSession('daily');
            }
          }
        }
      });

      // Volume sliders
      root.addEventListener('input', (e) => {
        const el = e.target;
        if (!el) return;
        if (el.id === 'ss-vol-beat') {
          state.beatVolume = Math.max(0, Math.min(1, Number(el.value) / 100));
          if (audio.beatGain && audio.ctx) {
            audio.beatGain.gain.setValueAtTime(state.beatVolume, audio.ctx.currentTime);
          }
          const lbl = document.getElementById('ss-vol-beat-val');
          if (lbl) lbl.textContent = `${Math.round(state.beatVolume * 100)}%`;
          persistPrefs();
        } else if (el.id === 'ss-vol-vocal') {
          state.vocalVolume = Math.max(0, Math.min(1, Number(el.value) / 100));
          if (audio.vocalGain && audio.ctx) {
            audio.vocalGain.gain.setValueAtTime(state.vocalVolume, audio.ctx.currentTime);
          }
          const lbl = document.getElementById('ss-vol-vocal-val');
          if (lbl) lbl.textContent = `${Math.round(state.vocalVolume * 100)}%`;
          persistPrefs();
        } else if (el.id === 'ss-vol-flow') {
          state.flowVolume = Math.max(0, Math.min(1, Number(el.value) / 100));
          if (audio.flowGain && audio.ctx && audio.flowWebAudioBound) {
            audio.flowGain.gain.setValueAtTime(state.flowVolume, audio.ctx.currentTime);
          } else if (audio.flowEl) {
            audio.flowEl.volume = state.flowVolume;
          }
          const lbl = document.getElementById('ss-vol-flow-val');
          if (lbl) lbl.textContent = `${Math.round(state.flowVolume * 100)}%`;
          persistPrefs();
        }
      });

      // Keyboard enter/space on lyric rows & overview audition rows
      root.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target && e.target.closest && e.target.closest('.ped-syl-cell, [data-syllable-tone], button')) return;
        const row = e.target && e.target.closest ? e.target.closest('.ss-lyric-row[data-line-idx]') : null;
        if (row) {
          e.preventDefault();
          jumpToLine(Number(row.dataset.lineIdx), true);
          return;
        }
        const ovRow = e.target && e.target.closest ? e.target.closest('.ss-ov-item[data-ss-audition]') : null;
        if (ovRow) {
          e.preventDefault();
          auditionLineSolo(Number(ovRow.dataset.ssAudition));
        }
      });
    }

    if (!keydownBound) {
      keydownBound = true;
      document.addEventListener('keydown', (e) => {
        if (!state.open) return;
        const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

        if (e.key === 'Escape') {
          e.preventDefault();
          if (state.completeModal) {
            state.completeModal = null;
            renderAll();
          } else if (state.drawerOpen) {
            state.drawerOpen = false;
            renderAll();
          } else if (state.mixerOpen) {
            state.mixerOpen = false;
            renderAll();
          } else {
            close();
          }
        } else if (e.key === ' ') {
          e.preventDefault();
          togglePlayPause();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          stepLine(-1);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          stepLine(1);
        } else if (e.key === 'l' || e.key === 'L') {
          e.preventDefault();
          state.loopLine = !state.loopLine;
          showToast(state.loopLine ? '🔁 Loop Line ON' : 'Loop Line OFF', 'info');
          renderAll();
        } else if (e.key === '1') {
          switchMode('overview');
        } else if (e.key === '2') {
          switchMode('lyrics');
        } else if (e.key === '3') {
          switchMode('listen');
        } else if (e.key === '4') {
          switchMode('sing');
        }
      });
    }

    if (!visibilityBound) {
      visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        // Keep audio running cleanly for hands-free commute / sleep playback
      });
    }
  }

  // ---- Public API ----
  async function open(songIdOrOpts = null) {
    const b = getBridge();
    if (typeof b.stopAudio === 'function') b.stopAudio();

    state.open = true;
    state.drawerOpen = false;
    state.mixerOpen = false;
    state.completeModal = null;

    const overlay = getOverlay();
    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    ensureEventsBound();
    renderAll();

    await loadCatalog(false);
    if (!state.open) return;

    // Parse options
    let targetSongId = null;
    let targetModuleId = null;
    let targetMode = null;
    let autoPlay = false;
    let sleepModeReq = false;
    let beatIdReq = null;
    let timerMinReq = null;
    let includeEnCueReq = null;

    if (typeof songIdOrOpts === 'string' && songIdOrOpts.trim()) {
      targetSongId = songIdOrOpts.trim();
    } else if (songIdOrOpts && typeof songIdOrOpts === 'object') {
      if (songIdOrOpts.songId) targetSongId = String(songIdOrOpts.songId);
      if (songIdOrOpts.moduleId) targetModuleId = String(songIdOrOpts.moduleId);
      if (songIdOrOpts.mode && MODES.some((m) => m.id === songIdOrOpts.mode)) {
        targetMode = songIdOrOpts.mode;
      }
      autoPlay = Boolean(songIdOrOpts.autoPlay);
      sleepModeReq = Boolean(songIdOrOpts.sleepMode);
      if (songIdOrOpts.beatId) beatIdReq = String(songIdOrOpts.beatId);
      if (Number.isFinite(Number(songIdOrOpts.timerMinutes))) timerMinReq = Number(songIdOrOpts.timerMinutes);
      if (typeof songIdOrOpts.includeEnCue === 'boolean') includeEnCueReq = songIdOrOpts.includeEnCue;
    }

    if (sleepModeReq) {
      applySleepModeSettings(true, {
        mode: targetMode || 'listen',
        beatId: beatIdReq || 'lofi_96',
        timerMinutes: timerMinReq !== null ? timerMinReq : 20,
        includeEnCue: includeEnCueReq !== null ? includeEnCueReq : true,
      });
    } else {
      if (state.sleepMode) applySleepModeSettings(false);
      if (beatIdReq) state.activeBeatId = getBeatById(beatIdReq).id;
      if (timerMinReq !== null) state.sleepTimerMinutes = Math.max(0, timerMinReq);
      if (includeEnCueReq !== null) state.includeEnCue = includeEnCueReq;
    }

    if (targetSongId) {
      const all = getAllSongs();
      const exact = all.find((s) => s.id === targetSongId);
      const match = exact || getPreferredSongForModule(targetSongId);
      if (match) {
        state.activeSongId = match.id;
        state.activeLineIdx = 0;
        state.flowCurrentSec = 0;
        if (!sleepModeReq && !beatIdReq && !match.isFlowSong && match.default_beat) {
          state.activeBeatId = getBeatById(match.default_beat).id;
        }
      }
    } else if (targetModuleId) {
      const match = getPreferredSongForModule(targetModuleId);
      if (match) {
        state.activeSongId = match.id;
        state.activeLineIdx = 0;
        state.flowCurrentSec = 0;
      }
    } else if (!sleepModeReq) {
      // 100% Lessons-First Default: always open on the learner's current active KhrapFlow lesson (m01-m12)
      const defaultLesson = getDefaultLessonSong();
      if (defaultLesson) {
        state.activeSongId = defaultLesson.id;
        state.activeLineIdx = 0;
        state.flowCurrentSec = 0;
        if (!beatIdReq && !defaultLesson.isFlowSong && defaultLesson.default_beat) {
          state.activeBeatId = getBeatById(defaultLesson.default_beat).id;
        }
      }
    }

    if (targetMode && !sleepModeReq) {
      state.mode = targetMode;
      persistPrefs();
    }

    renderAll();

    const activeSong = getActiveSong();
    const activeBeat = getActiveBeat();
    if ((autoPlay || sleepModeReq) && activeSong) {
      startPlayback({ lineIdx: 0, keepMode: true });
    } else if (activeSong) {
      preloadSongStems(activeSong, activeBeat, 2);
    }
  }

  function close() {
    stopPlayback(false);
    stopMic();
    if (state.sleepMode) applySleepModeSettings(false);
    audio.auditionToken += 1;
    audio.pureThaiToken += 1;
    state.auditionLineIdx = -1;
    state.pureThaiPlayingIdx = -1;
    state.open = false;
    state.drawerOpen = false;
    state.mixerOpen = false;
    state.completeModal = null;

    const overlay = document.getElementById('song-studio-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('ss-sleep-mode');
    }
    document.body.style.overflow = '';
  }

  function isOpen() {
    return Boolean(state.open);
  }

  function isPlaying() {
    return Boolean(state.open && state.playing);
  }

  function getSongs() {
    refreshDynamicMixes();
    return getAllSongs().slice();
  }

  function getRevisionMixSummary() {
    return buildRevisionMixBundle().summary;
  }

  window.KhrapFlowSongStudio = {
    open,
    close,
    isOpen,
    isPlaying,
    getSongs,
    getRevisionMixSummary,
  };
})();
