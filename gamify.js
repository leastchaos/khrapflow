/* ==========================================================================
   KhrapFlow — Addictive Game-Loop, Daily Habit & Bangkok Passport Module
   - Daily Goal Ring (5 / 10 / 20 cards) + XP Economy + 6 Bangkok Ranks
   - Streak Flame + Freeze Shield (auto-earned every 3d, cap 2) + Comeback Bonus
   - Day-0 3-Second Interactive Starter Card + Smart 1-Tap Continue CTA
   - Daily Mystery Phrase ("Today's Bangkok Secret", deterministic per day)
   - 60-Second Bangkok Blitz rapid-fire arcade overlay (#blitz-overlay)
   - Bangkok Passport 12-neighborhood mastery stamps (#passport-modal + strip)
   - Zero secrets; syncs cleanly inside Firestore `settings.gamify`
   ========================================================================== */

'use strict';

(() => {
  const STORAGE_KEY = 'khrapflow_gamify_v1';
  const FEMALE_THAI_RE = /(?:ค่ะ|คะ|นะคะ|ดิฉัน|หนู)/;

  const BANGKOK_RANKS = [
    { level: 1, minXp: 0,    icon: '🛬', title: 'BKK Arrival',       sub: 'Landing at Suvarnabhumi' },
    { level: 2, minXp: 150,  icon: '☕', title: 'Sukhumvit Regular', sub: 'Ordering coffee like a pro' },
    { level: 3, minXp: 450,  icon: '🍜', title: 'Ari Foodie',        sub: 'Confident street food & Grab' },
    { level: 4, minXp: 1000, icon: '💼', title: 'Silom Insider',     sub: 'Smooth meetings & hosting' },
    { level: 5, minXp: 2000, icon: '🌃', title: 'Thonglor Fluent',   sub: 'Effortless Bangkok banter' },
    { level: 6, minXp: 3500, icon: '👑', title: 'Bangkok Local',     sub: 'Natural khráp mastery' },
  ];

  const PASSPORT_DISTRICTS = {
    m01: { district: 'Siam Square',      code: 'BKK-01', icon: '🙏', tag: 'Core Reflexes' },
    m02: { district: 'Suvarnabhumi',     code: 'BKK-02', icon: '✈️', tag: 'Airport & Hotel' },
    m03: { district: 'BTS Asok',         code: 'BKK-03', icon: '🚕', tag: 'Grab & Transit' },
    m04: { district: 'Yaowarat & Ari',   code: 'BKK-04', icon: '🍜', tag: 'Food & Cafés' },
    m05: { district: 'Chatuchak',        code: 'BKK-05', icon: '🛍️', tag: 'Markets' },
    m06: { district: 'Silom CBD',        code: 'BKK-06', icon: '💼', tag: 'Business & LINE' },
    m07: { district: 'Thonglor',         code: 'BKK-07', icon: '🍽️', tag: 'Client Dining' },
    m08: { district: 'Ekkamai',          code: 'BKK-08', icon: '💬', tag: 'Local Friends' },
    m09: { district: 'Phrom Phong',      code: 'BKK-09', icon: '🩺', tag: 'Care & Fixes' },
    m10: { district: 'Chao Phraya',      code: 'BKK-10', icon: '🌙', tag: 'Evening Plans' },
    m11: { district: 'MBK & Pratunam',   code: 'BKK-11', icon: '🔢', tag: 'Baht & Time' },
    m12: { district: 'Victory Monument', code: 'BKK-12', icon: '⚡', tag: 'Spoken Glue' },
  };

  const DEFAULT_STATE = {
    xp: 0,
    dailyGoal: 10,
    dailyXp: {},
    freezes: 1,
    freezeAwardedAtStreak: 0,
    freezeUsedDates: [],
    comebackEligibleDate: null,
    comebackClaimedDate: null,
    bestCombo: 0,
    blitzBestScore: 0,
    blitzBestStreak: 0,
    blitzPlayed: 0,
    mysteryCompletedDate: null,
    mysteryCompletedId: null,
    ringClosedDates: [],
    unlockedStamps: {},
    day0PreviewPlayed: false,
    updatedAt: null,
  };

  let state = loadState();
  let lastAppState = null;
  let day0StatsExpanded = false;
  let mysteryRevealedDate = null;
  let eventsBound = false;

  // Live per-session gamification counters
  let run = {
    active: false,
    combo: 0,
    maxCombo: 0,
    xpEarned: 0,
    baseXp: 0,
    comboBonusXp: 0,
    ringBonusXp: 0,
    comebackBonusXp: 0,
    ringClosedThisRun: false,
    newStamps: [],
    cardsCounted: new Set(),
  };

  // 60-Second Bangkok Blitz runtime
  const blitz = {
    open: false,
    phase: 'ready', // 'ready' | 'playing' | 'done'
    secondsLeft: 60,
    timerId: null,
    nextTimeoutId: null,
    score: 0,
    attempts: 0,
    combo: 0,
    maxCombo: 0,
    pool: [],
    poolIdx: 0,
    current: null,
    choices: [],
    answered: false,
    chosenIdx: null,
    isNewPb: false,
    xpEarned: 0,
    keyHandlerBound: false,
  };

  // ========================================================================
  // Helpers & Bridge Adapters
  // ========================================================================

  function getBridge() {
    return window.__khrapflowBridge || {};
  }

  function getSfx() {
    return window.KhrapFlowSFX || null;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function localDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function dateDiffDays(prevKey, currKey) {
    if (!prevKey || !currKey) return 999;
    const a = new Date(`${prevKey}T00:00:00`);
    const b = new Date(`${currKey}T00:00:00`);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 999;
    return Math.round((b - a) / 86400000);
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h >>> 0);
  }

  function shuffle(arr) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function notify(msg, type = 'success') {
    const bridge = getBridge();
    if (typeof bridge.showToast === 'function') {
      bridge.showToast(msg, type);
    }
  }

  function playClip(url, el = null, onEnded = null, fallbackThai = null, rate = 0.94) {
    const bridge = getBridge();
    if (typeof bridge.playAudioUrl === 'function') {
      bridge.playAudioUrl(url, el, onEnded, fallbackThai, rate);
      return;
    }
    if (typeof bridge.playUrl === 'function') {
      bridge.playUrl(url, el, onEnded, fallbackThai, rate);
      return;
    }
    if (url) {
      try {
        const a = new Audio(url);
        a.onended = () => { if (typeof onEnded === 'function') onEnded(); };
        a.play().catch(() => {});
      } catch {
        // Ignore
      }
    }
  }

  function stopClip() {
    const bridge = getBridge();
    if (typeof bridge.stopAudio === 'function') {
      bridge.stopAudio();
    }
  }

  function triggerSession(mode, moduleId = null, limit = 12) {
    const bridge = getBridge();
    if (typeof bridge.startSession === 'function') {
      if (moduleId) bridge.startSession(mode, moduleId, limit);
      else bridge.startSession(mode);
    }
  }

  function fetchAppState(explicitState = null) {
    if (explicitState) {
      lastAppState = explicitState;
      return explicitState;
    }
    const bridge = getBridge();
    if (typeof bridge.getAppState === 'function') {
      const st = bridge.getAppState();
      if (st) {
        lastAppState = st;
        return st;
      }
    }
    return lastAppState;
  }

  function getCurriculum(appSt) {
    const bridge = getBridge();
    if (appSt && appSt.curriculum) return appSt.curriculum;
    if (typeof bridge.getCurriculum === 'function') return bridge.getCurriculum();
    return null;
  }

  function getProgress(appSt) {
    const bridge = getBridge();
    if (appSt && appSt.progress) return appSt.progress;
    if (typeof bridge.getProgress === 'function') return bridge.getProgress();
    return { cards: {}, daily_counts: {}, streak_days: 0, last_active_date: null };
  }

  function isMaleSafePhrase(p) {
    return Boolean(p && p.thai && !FEMALE_THAI_RE.test(p.thai));
  }

  // ========================================================================
  // Persistence & Firestore-Safe Compact Sync (fits inside settings.gamify)
  // ========================================================================

  function trimDateMap(obj, maxKeys = 60) {
    const keys = Object.keys(obj || {}).sort();
    const keep = keys.slice(-maxKeys);
    const out = {};
    for (const k of keep) {
      const n = Number(obj[k]) || 0;
      if (n > 0) out[k] = Math.round(n);
    }
    return out;
  }

  function trimDateArray(arr, maxItems = 60) {
    return Array.from(new Set((Array.isArray(arr) ? arr : []).filter((d) => typeof d === 'string' && d.length >= 8)))
      .sort()
      .slice(-maxItems);
  }

  function normalizeState(raw) {
    const merged = { ...DEFAULT_STATE, ...(raw && typeof raw === 'object' ? raw : {}) };
    merged.xp = Math.max(0, Math.round(Number(merged.xp) || 0));
    merged.dailyGoal = [5, 10, 20].includes(Number(merged.dailyGoal)) ? Number(merged.dailyGoal) : 10;
    merged.dailyXp = trimDateMap(merged.dailyXp, 60);
    merged.freezes = Math.max(0, Math.min(2, Math.floor(Number(merged.freezes) || 0)));
    merged.freezeAwardedAtStreak = Math.max(0, Math.floor(Number(merged.freezeAwardedAtStreak) || 0));
    merged.freezeUsedDates = trimDateArray(merged.freezeUsedDates, 30);
    merged.bestCombo = Math.max(0, Math.floor(Number(merged.bestCombo) || 0));
    merged.blitzBestScore = Math.max(0, Math.floor(Number(merged.blitzBestScore) || 0));
    merged.blitzBestStreak = Math.max(0, Math.floor(Number(merged.blitzBestStreak) || 0));
    merged.blitzPlayed = Math.max(0, Math.floor(Number(merged.blitzPlayed) || 0));
    merged.ringClosedDates = trimDateArray(merged.ringClosedDates, 60);
    merged.unlockedStamps = (merged.unlockedStamps && typeof merged.unlockedStamps === 'object') ? { ...merged.unlockedStamps } : {};
    merged.day0PreviewPlayed = Boolean(merged.day0PreviewPlayed);
    return merged;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return normalizeState(DEFAULT_STATE);
      return normalizeState(JSON.parse(raw));
    } catch {
      return normalizeState(DEFAULT_STATE);
    }
  }

  function saveState(schedulePush = true) {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
    if (schedulePush) {
      const bridge = getBridge();
      if (typeof bridge.scheduleGistAutoPush === 'function') {
        bridge.scheduleGistAutoPush();
      }
    }
  }

  function exportState() {
    return {
      xp: state.xp,
      dailyGoal: state.dailyGoal,
      dailyXp: trimDateMap(state.dailyXp, 30),
      freezes: state.freezes,
      freezeAwardedAtStreak: state.freezeAwardedAtStreak,
      freezeUsedDates: trimDateArray(state.freezeUsedDates, 20),
      bestCombo: state.bestCombo,
      blitzBestScore: state.blitzBestScore,
      blitzBestStreak: state.blitzBestStreak,
      blitzPlayed: state.blitzPlayed,
      mysteryCompletedDate: state.mysteryCompletedDate,
      mysteryCompletedId: state.mysteryCompletedId,
      ringClosedDates: trimDateArray(state.ringClosedDates, 30),
      unlockedStamps: state.unlockedStamps,
      updatedAt: state.updatedAt || new Date().toISOString(),
    };
  }

  function mergeRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return;
    const r = normalizeState(remote);
    const localTs = state.updatedAt ? new Date(state.updatedAt).getTime() : 0;
    const remoteTs = r.updatedAt ? new Date(r.updatedAt).getTime() : 0;

    state.xp = Math.max(state.xp, r.xp);
    state.bestCombo = Math.max(state.bestCombo, r.bestCombo);
    state.blitzBestScore = Math.max(state.blitzBestScore, r.blitzBestScore);
    state.blitzBestStreak = Math.max(state.blitzBestStreak, r.blitzBestStreak);
    state.blitzPlayed = Math.max(state.blitzPlayed, r.blitzPlayed);
    state.freezeAwardedAtStreak = Math.max(state.freezeAwardedAtStreak, r.freezeAwardedAtStreak);
    state.freezeUsedDates = trimDateArray([...state.freezeUsedDates, ...r.freezeUsedDates], 30);
    state.ringClosedDates = trimDateArray([...state.ringClosedDates, ...r.ringClosedDates], 60);

    const mergedDailyXp = { ...state.dailyXp };
    for (const [k, v] of Object.entries(r.dailyXp || {})) {
      mergedDailyXp[k] = Math.max(Number(mergedDailyXp[k]) || 0, Number(v) || 0);
    }
    state.dailyXp = trimDateMap(mergedDailyXp, 60);

    const tierOrder = { locked: 0, bronze: 1, silver: 2, gold: 3 };
    for (const [modId, tier] of Object.entries(r.unlockedStamps || {})) {
      const cur = state.unlockedStamps[modId] || 'locked';
      if ((tierOrder[tier] || 0) > (tierOrder[cur] || 0)) {
        state.unlockedStamps[modId] = tier;
      }
    }

    if (r.mysteryCompletedDate && (!state.mysteryCompletedDate || r.mysteryCompletedDate >= state.mysteryCompletedDate)) {
      state.mysteryCompletedDate = r.mysteryCompletedDate;
      state.mysteryCompletedId = r.mysteryCompletedId;
    }

    if (remoteTs > localTs) {
      state.dailyGoal = r.dailyGoal;
      state.freezes = r.freezes;
    }

    saveState(false);
  }

  // ========================================================================
  // Rank, Daily Goal & Passport Math
  // ========================================================================

  function getRankInfo(xp = state.xp) {
    let current = BANGKOK_RANKS[0];
    let next = null;
    for (let i = 0; i < BANGKOK_RANKS.length; i += 1) {
      if (xp >= BANGKOK_RANKS[i].minXp) {
        current = BANGKOK_RANKS[i];
        next = BANGKOK_RANKS[i + 1] || null;
      }
    }
    const span = next ? Math.max(1, next.minXp - current.minXp) : 1;
    const into = next ? Math.max(0, xp - current.minXp) : 1;
    const pct = next ? Math.min(100, Math.round((into / span) * 100)) : 100;
    return {
      current,
      next,
      pct,
      xpToNext: next ? Math.max(0, next.minXp - xp) : 0,
    };
  }

  function getTodayCardCount(appSt) {
    const prog = getProgress(appSt);
    const today = localDateKey();
    const dailyCounts = (prog && prog.daily_counts) || {};
    return Math.max(0, Number(dailyCounts[today]) || 0);
  }

  function computePassportStamps(appSt) {
    const curr = getCurriculum(appSt);
    const prog = getProgress(appSt);
    const cards = (prog && prog.cards) || {};
    const modules = [...((curr && curr.modules) || [])]
      .filter((m) => !m.is_custom)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    const phrases = (curr && curr.phrases) || [];

    return modules.map((mod) => {
      const modPhrases = phrases.filter((p) => p.module_id === mod.id);
      const total = modPhrases.length;
      let covered = 0;
      let weak = 0;
      for (const p of modPhrases) {
        const pr = cards[p.id];
        if (pr && pr.covered) {
          covered += 1;
          if (pr.last_rating === 'again' || pr.last_rating === 'hard' || (pr.lapses || 0) > 0) {
            weak += 1;
          }
        }
      }
      const pct = total > 0 ? Math.round((covered / total) * 100) : 0;
      let tier = 'locked';
      if (total > 0 && covered >= total) tier = 'gold';
      else if (pct >= 50) tier = 'silver';
      else if (covered > 0) tier = 'bronze';

      const flawless = tier === 'gold' && weak === 0;
      const meta = PASSPORT_DISTRICTS[mod.id] || {
        district: mod.title,
        code: String(mod.id || '').toUpperCase(),
        icon: mod.icon || '🇹🇭',
        tag: mod.track || 'core',
      };

      return {
        moduleId: mod.id,
        title: mod.title,
        district: meta.district,
        code: meta.code,
        icon: meta.icon,
        tag: meta.tag,
        covered,
        total,
        weak,
        pct,
        tier,
        flawless,
      };
    });
  }

  function detectNewStampUpgrades(appSt) {
    const tierOrder = { locked: 0, bronze: 1, silver: 2, gold: 3 };
    const stamps = computePassportStamps(appSt);
    const upgraded = [];
    for (const s of stamps) {
      const prev = state.unlockedStamps[s.moduleId] || 'locked';
      if ((tierOrder[s.tier] || 0) > (tierOrder[prev] || 0)) {
        state.unlockedStamps[s.moduleId] = s.tier;
        upgraded.push(s);
      }
    }
    if (upgraded.length > 0) {
      saveState(true);
    }
    return upgraded;
  }

  // ========================================================================
  // Streak Freeze & Comeback Shield Hook (for app.js applyStandaloneReview)
  // ========================================================================

  function tryConsumeStreakFreeze(prog, todayKey = localDateKey()) {
    if (!prog || !prog.last_active_date || prog.last_active_date === todayKey) {
      return { preserved: false };
    }
    const diff = dateDiffDays(prog.last_active_date, todayKey);
    const prevStreak = Number(prog.streak_days) || 0;

    if (diff === 2 && prevStreak > 0 && state.freezes > 0) {
      const missedDate = localDateKey(new Date(Date.now() - 86400000));
      if (!state.freezeUsedDates.includes(missedDate)) {
        state.freezes = Math.max(0, state.freezes - 1);
        state.freezeUsedDates = trimDateArray([...state.freezeUsedDates, missedDate], 30);
        const newStreak = prevStreak + 1;
        saveState(true);
        const sfx = getSfx();
        if (sfx) sfx.playMilestone();
        notify(`🧊 Streak Freeze saved your ${newStreak}-day streak!`, 'success');
        return { preserved: true, newStreak };
      }
    }

    if (diff >= 2 && prevStreak >= 2 && state.comebackClaimedDate !== todayKey) {
      state.comebackEligibleDate = todayKey;
      saveState(false);
    }

    return { preserved: false };
  }

  function checkEarnStreakFreeze(streakDays) {
    const s = Number(streakDays) || 0;
    if (s >= 3 && s >= state.freezeAwardedAtStreak + 3 && state.freezes < 2) {
      state.freezes = Math.min(2, state.freezes + 1);
      state.freezeAwardedAtStreak = s;
      saveState(true);
      notify(`🧊 Earned a Streak Freeze! (${state.freezes}/2 banked)`, 'success');
    }
  }

  // ========================================================================
  // XP Awarding, Floating Popups & Combo HUD
  // ========================================================================

  function addXpInternal(amount, label = '', opts = {}) {
    const pts = Math.max(0, Math.round(Number(amount) || 0));
    if (pts <= 0) return 0;

    const prevRank = getRankInfo(state.xp).current.level;
    const today = localDateKey();
    state.xp += pts;
    state.dailyXp[today] = (Number(state.dailyXp[today]) || 0) + pts;
    state.dailyXp = trimDateMap(state.dailyXp, 60);
    saveState(true);

    const newRankInfo = getRankInfo(state.xp);
    if (newRankInfo.current.level > prevRank) {
      const sfx = getSfx();
      if (sfx) sfx.playRingClose();
      notify(`🎉 Rank Up! ${newRankInfo.current.icon} Lv.${newRankInfo.current.level} ${newRankInfo.current.title}`, 'success');
    } else if (opts.toast && label) {
      notify(`+${pts} XP · ${label}`, 'success');
    }

    if (opts.floatPop) {
      spawnXpFloat(pts, label);
    }

    return pts;
  }

  function awardBonusXp(xp, label = 'Bonus') {
    const pts = addXpInternal(xp, label, { toast: true, floatPop: false });
    const sfx = getSfx();
    if (pts > 0 && sfx) sfx.playMilestone();
    renderAll();
    return pts;
  }

  function spawnXpFloat(pts, sub = '') {
    const anchor = document.getElementById('xp-float-anchor') || document.querySelector('.session-topbar');
    if (!anchor) return;
    const el = document.createElement('span');
    el.className = 'gamify-xp-float';
    el.textContent = sub ? `+${pts} XP ${sub}` : `+${pts} XP`;
    anchor.appendChild(el);
    setTimeout(() => el.remove(), 1150);
  }

  function updateSessionComboHud() {
    const pill = document.getElementById('session-combo-pill');
    if (!pill) return;
    if (!run.active || run.combo < 2) {
      pill.classList.add('hidden');
      pill.classList.remove('combo-hot', 'combo-fire', 'combo-pop');
      return;
    }
    const mult = run.combo >= 5 ? '2×' : (run.combo >= 3 ? '1.5×' : '');
    pill.textContent = mult ? `🔥 ${run.combo} · ${mult}` : `🔥 ${run.combo}`;
    pill.classList.remove('hidden', 'combo-pop');
    pill.classList.toggle('combo-hot', run.combo >= 3 && run.combo < 5);
    pill.classList.toggle('combo-fire', run.combo >= 5);
    // Retrigger pop animation
    void pill.offsetWidth;
    pill.classList.add('combo-pop');
  }

  function onSessionStart() {
    const appSt = fetchAppState();
    const todayCount = getTodayCardCount(appSt);
    run = {
      active: true,
      combo: 0,
      maxCombo: 0,
      xpEarned: 0,
      baseXp: 0,
      comboBonusXp: 0,
      ringBonusXp: 0,
      comebackBonusXp: 0,
      ringClosedThisRun: todayCount >= state.dailyGoal,
      newStamps: [],
      cardsCounted: new Set(),
    };
    updateSessionComboHud();
  }

  function onCardResult(entry, ratingInfo, isOverride = false) {
    if (!entry || !ratingInfo) return;
    const cardKey = `${entry.session_card_idx ?? ''}_${entry.phrase_id || ''}`;
    if (isOverride || run.cardsCounted.has(cardKey)) {
      return;
    }
    run.cardsCounted.add(cardKey);
    run.active = true;

    const sfx = getSfx();
    const rating = ratingInfo.rating || 'good';
    const isPass = rating === 'good' || rating === 'easy';
    const isHard = rating === 'hard';

    if (isPass) {
      run.combo += 1;
      if (run.combo > run.maxCombo) run.maxCombo = run.combo;
      if (run.combo > state.bestCombo) state.bestCombo = run.combo;

      let base = rating === 'easy' ? 20 : 15;
      if (entry.ai_score !== null && entry.ai_score !== undefined && Number(entry.ai_score) >= 9) {
        base = Math.max(base, 22);
      }
      if (entry.spoke_aloud) base += 5;

      const mult = run.combo >= 5 ? 2.0 : (run.combo >= 3 ? 1.5 : 1.0);
      const total = Math.round(base * mult);
      const bonus = total - base;

      run.baseXp += base;
      run.comboBonusXp += bonus;
      run.xpEarned += total;

      addXpInternal(total, mult > 1 ? `(${mult}×)` : '', { floatPop: true });

      if (sfx) {
        if (run.combo === 3 || run.combo === 5 || run.combo === 10) sfx.playMilestone();
        else sfx.playPass(run.combo);
      }
    } else if (isHard) {
      run.combo = 0;
      const base = entry.spoke_aloud ? 10 : 8;
      run.baseXp += base;
      run.xpEarned += base;
      addXpInternal(base, '', { floatPop: true });
      if (sfx) sfx.playTap();
    } else {
      run.combo = 0;
      if (sfx) sfx.playMiss();
    }

    // Comeback bonus on first card after a broken streak
    const today = localDateKey();
    if (state.comebackEligibleDate === today && state.comebackClaimedDate !== today) {
      state.comebackClaimedDate = today;
      run.comebackBonusXp += 25;
      run.xpEarned += 25;
      addXpInternal(25, 'Comeback Bonus!', { toast: true });
    }

    // Check Daily Goal Ring completion + Streak Freeze unlock + New Passport Stamps
    const appSt = fetchAppState();
    const todayCount = getTodayCardCount(appSt);
    if (!run.ringClosedThisRun && todayCount >= state.dailyGoal && !state.ringClosedDates.includes(today)) {
      run.ringClosedThisRun = true;
      state.ringClosedDates = trimDateArray([...state.ringClosedDates, today], 60);
      run.ringBonusXp += 50;
      run.xpEarned += 50;
      addXpInternal(50, 'Daily Goal Ring Closed!', { toast: true });
      if (sfx) sfx.playRingClose();
    }

    if (appSt && appSt.stats) {
      checkEarnStreakFreeze(appSt.stats.streak_days);
    }

    const upgraded = detectNewStampUpgrades(appSt);
    if (upgraded.length > 0) {
      run.newStamps.push(...upgraded);
    }

    updateSessionComboHud();
  }

  function onSessionComplete() {
    run.active = false;
    updateSessionComboHud();
    const sfx = getSfx();
    if (sfx) sfx.playSprintWin();
    launchConfettiBurst();
  }

  function renderSummaryBonusHtml() {
    const appSt = fetchAppState();
    const todayCount = getTodayCardCount(appSt);
    const goal = state.dailyGoal;
    const ringPct = Math.min(100, Math.round((todayCount / Math.max(1, goal)) * 100));
    const rank = getRankInfo(state.xp);
    const closed = todayCount >= goal;

    const chips = [];
    if (run.xpEarned > 0) chips.push(`<span class="gamify-sum-chip xp">+${run.xpEarned} XP</span>`);
    if (run.maxCombo >= 3) chips.push(`<span class="gamify-sum-chip combo">🔥 ${run.maxCombo}x Max Combo</span>`);
    if (run.ringBonusXp > 0) chips.push(`<span class="gamify-sum-chip ring">⭕ Ring Closed +50 XP</span>`);
    if (run.comebackBonusXp > 0) chips.push(`<span class="gamify-sum-chip comeback">💪 Comeback +25 XP</span>`);

    const stampHtml = run.newStamps.length > 0
      ? `<div class="gamify-sum-stamps">
          ${run.newStamps.map((s) => `<span class="gamify-stamp-toast">${esc(s.icon)} ${esc(s.district)} · ${esc(s.tier.toUpperCase())} STAMP!</span>`).join('')}
        </div>`
      : '';

    return `
      <div class="gamify-summary-box" id="gamify-summary-box">
        <div class="gamify-sum-top">
          <div class="gamify-sum-rank">
            <span class="gamify-sum-icon">${rank.current.icon}</span>
            <div>
              <div class="gamify-sum-title">Lv.${rank.current.level} ${esc(rank.current.title)}</div>
              <div class="gamify-sum-sub">${state.xp.toLocaleString()} XP${rank.next ? ` · ${rank.xpToNext} XP to ${esc(rank.next.title)}` : ' · Max Rank!'}</div>
            </div>
          </div>
          <div class="gamify-sum-ring-pill ${closed ? 'closed' : ''}">
            ${closed ? '✓ Daily Ring' : `${todayCount}/${goal} Today`}
          </div>
        </div>
        <div class="gamify-xp-bar"><div class="gamify-xp-fill" style="width:${rank.pct}%"></div></div>
        ${chips.length > 0 ? `<div class="gamify-sum-chips">${chips.join('')}</div>` : ''}
        <div class="gamify-sum-ring-row">
          <span>Daily Goal Ring</span>
          <span>${ringPct}% (${todayCount}/${goal})</span>
        </div>
        <div class="gamify-mini-ring-bar"><div class="gamify-mini-ring-fill ${closed ? 'closed' : ''}" style="width:${ringPct}%"></div></div>
        ${stampHtml}
      </div>
    `;
  }

  function launchConfettiBurst() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const host = document.querySelector('.summary-card');
    if (!host) return;
    const wrap = document.createElement('div');
    wrap.className = 'gamify-confetti-wrap';
    wrap.setAttribute('aria-hidden', 'true');
    const colors = ['#F2B84B', '#34D399', '#60A5FA', '#C084FC', '#FB923C'];
    for (let i = 0; i < 24; i += 1) {
      const p = document.createElement('span');
      p.className = 'gamify-confetti-piece';
      p.style.left = `${8 + Math.random() * 84}%`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${(Math.random() * 0.35).toFixed(2)}s`;
      p.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 90)}px`);
      p.style.setProperty('--rot', `${Math.round(180 + Math.random() * 360)}deg`);
      wrap.appendChild(p);
    }
    host.appendChild(wrap);
    setTimeout(() => wrap.remove(), 1700);
  }

  // ========================================================================
  // Daily Mystery Phrase ("Today's Bangkok Secret")
  // ========================================================================

  function pickDailyMysteryPhrase(appSt) {
    const curr = getCurriculum(appSt);
    const prog = getProgress(appSt);
    const cards = (prog && prog.cards) || {};
    const phrases = ((curr && curr.phrases) || []).filter((p) => !p.is_custom && isMaleSafePhrase(p));
    if (phrases.length === 0) return null;

    const today = localDateKey();
    // If already solved today, keep showing the solved phrase
    if (state.mysteryCompletedDate === today && state.mysteryCompletedId) {
      const found = phrases.find((p) => p.id === state.mysteryCompletedId);
      if (found) return found;
    }

    // Prefer high-utility uncovered or due phrases deterministically seeded by today's date
    const preferred = phrases.filter((p) => !cards[p.id] || !cards[p.id].covered || cards[p.id].last_rating === 'again');
    const pool = preferred.length >= 10 ? preferred : phrases;
    const idx = hashString(`khrapflow_mystery_${today}`) % pool.length;
    return pool[idx];
  }

  function renderDailyMystery(appSt) {
    const slot = document.getElementById('gamify-daily-mystery');
    if (!slot) return;

    const stats = (appSt && appSt.stats) || {};
    if ((stats.covered_count || 0) === 0) {
      // Keep Day-0 landing laser-focused on the 3-second starter card
      slot.innerHTML = '';
      return;
    }

    const phrase = pickDailyMysteryPhrase(appSt);
    if (!phrase) {
      slot.innerHTML = '';
      return;
    }

    const curr = getCurriculum(appSt);
    const mod = ((curr && curr.modules) || []).find((m) => m.id === phrase.module_id);
    const today = localDateKey();
    const solved = state.mysteryCompletedDate === today;
    const revealed = solved || mysteryRevealedDate === today;
    const audioUrl = `./audio/${phrase.id}_nat.mp3`;

    if (solved) {
      slot.innerHTML = `
        <div class="mystery-card mystery-solved">
          <div class="mystery-top">
            <span class="mystery-eyebrow">✨ Today's Bangkok Secret · Solved</span>
            <span class="mystery-xp-pill solved">✓ +30 XP</span>
          </div>
          <div class="mystery-solved-row">
            <div class="mystery-solved-text">
              <div class="mystery-rom">${esc(phrase.romanization)}</div>
              <div class="mystery-en">${esc(phrase.english)}</div>
            </div>
            <button type="button" class="mystery-play-btn" data-gamify-play="${esc(audioUrl)}" data-gamify-thai="${esc(phrase.thai)}" aria-label="Replay mystery phrase">🔊</button>
          </div>
        </div>
      `;
      return;
    }

    if (!revealed) {
      slot.innerHTML = `
        <div class="mystery-card">
          <div class="mystery-top">
            <span class="mystery-eyebrow">🎁 Today's Bangkok Secret · ${esc(mod ? `${mod.icon || ''} ${mod.title}` : 'Daily Bonus')}</span>
            <span class="mystery-xp-pill">+30 XP</span>
          </div>
          <p class="mystery-clue">How do you say: <strong>“${esc(phrase.english)}”</strong> in natural male Bangkok Thai?</p>
          <div class="mystery-blur-bar" aria-hidden="true">${esc(phrase.romanization)}</div>
          <button type="button" class="btn-mystery-reveal" data-mystery-action="reveal" data-phrase-id="${esc(phrase.id)}">
            <span>🎧 Reveal, Hear &amp; Echo (+30 XP)</span>
          </button>
        </div>
      `;
      return;
    }

    slot.innerHTML = `
      <div class="mystery-card mystery-revealed">
        <div class="mystery-top">
          <span class="mystery-eyebrow">🎁 Today's Bangkok Secret · Echo Aloud</span>
          <span class="mystery-xp-pill">+30 XP</span>
        </div>
        <div class="mystery-reveal-body">
          <div class="mystery-rom">${esc(phrase.romanization)}</div>
          <div class="mystery-en">${esc(phrase.english)}</div>
          ${phrase.literal_gloss ? `<div class="mystery-gloss">Chunks: ${esc(phrase.literal_gloss)}</div>` : ''}
          ${phrase.usage_tip ? `<div class="mystery-tip">💡 ${esc(phrase.usage_tip)}</div>` : ''}
        </div>
        <div class="mystery-actions">
          <button type="button" class="btn-secondary mystery-replay-btn" data-gamify-play="${esc(audioUrl)}" data-gamify-thai="${esc(phrase.thai)}">🔊 Replay Male</button>
          <button type="button" class="btn-primary mystery-claim-btn" data-mystery-action="claim" data-phrase-id="${esc(phrase.id)}">✓ Said It Aloud · Claim +30 XP</button>
        </div>
      </div>
    `;
  }

  function handleMysteryReveal(phraseId) {
    const appSt = fetchAppState();
    const curr = getCurriculum(appSt);
    const phrase = ((curr && curr.phrases) || []).find((p) => p.id === phraseId);
    if (!phrase) return;
    mysteryRevealedDate = localDateKey();
    const sfx = getSfx();
    if (sfx) sfx.playTap();
    renderDailyMystery(appSt);
    playClip(`./audio/${phrase.id}_nat.mp3`, null, null, phrase.thai, 0.94);
  }

  function handleMysteryClaim(phraseId) {
    const appSt = fetchAppState();
    const today = localDateKey();
    if (state.mysteryCompletedDate === today) return;

    const bridge = getBridge();
    if (typeof bridge.applyStandaloneReview === 'function') {
      try {
        bridge.applyStandaloneReview(phraseId, 'good', {
          drillType: 'speak_recall',
          spokeAloud: true,
          reason: 'Daily Bangkok Secret',
        });
      } catch {
        // Ignore bridge differences
      }
    }

    state.mysteryCompletedDate = today;
    state.mysteryCompletedId = phraseId;
    addXpInternal(30, "Today's Bangkok Secret!", { toast: true });
    const sfx = getSfx();
    if (sfx) sfx.playMilestone();

    if (typeof bridge.refreshState === 'function') {
      Promise.resolve(bridge.refreshState()).then(() => renderAll());
    } else {
      renderAll();
    }
  }

  // ========================================================================
  // Home Habit HUD, Day-0 3-Second Starter & Smart 1-Tap Hero CTA
  // ========================================================================

  function renderHeaderBadge(appSt) {
    const badge = document.getElementById('streak-badge');
    if (!badge) return;
    const stats = (appSt && appSt.stats) || {};
    const prog = getProgress(appSt);
    const streak = Number(stats.streak_days) || 0;
    const today = localDateKey();
    const practicedToday = prog.last_active_date === today || getTodayCardCount(appSt) > 0;

    badge.classList.remove('active-streak', 'streak-at-risk', 'streak-lit');
    if (streak > 0 && practicedToday) {
      badge.innerHTML = `<span class="streak-flame-icon" aria-hidden="true">🔥</span><span>${streak}d</span>`;
      badge.classList.add('active-streak', 'streak-lit');
      badge.title = `${streak}-day streak active · ${state.freezes} Freeze Shield(s) · Tap for Bangkok Passport`;
    } else if (streak > 0) {
      badge.innerHTML = `<span class="streak-flame-icon" aria-hidden="true">⏳</span><span>${streak}d</span>`;
      badge.classList.add('streak-at-risk');
      badge.title = `Practice today to keep your ${streak}-day streak alive! Tap for Passport`;
    } else {
      badge.innerHTML = `<span class="streak-flame-icon" aria-hidden="true">🔥</span><span>Day 1</span>`;
      badge.title = 'Start your Bangkok Thai streak · Tap for Passport';
    }
  }

  function renderHeroHud(appSt) {
    const hud = document.getElementById('gamify-hero-hud');
    if (!hud) return;

    const todayCount = getTodayCardCount(appSt);
    const goal = state.dailyGoal;
    const pct = Math.min(100, Math.round((todayCount / Math.max(1, goal)) * 100));
    const closed = todayCount >= goal;
    const rank = getRankInfo(state.xp);

    // SVG ring geometry (r = 21, circumference = 131.95)
    const r = 21;
    const circ = 2 * Math.PI * r;
    const offset = circ * (1 - pct / 100);

    hud.innerHTML = `
      <div class="habit-hud">
        <button type="button" class="habit-ring-btn ${closed ? 'ring-closed' : ''}" data-open-passport="true" title="Daily Goal: ${todayCount}/${goal} cards · Tap to customize or view Bangkok Passport">
          <svg class="habit-ring-svg" viewBox="0 0 52 52" width="52" height="52" aria-hidden="true">
            <circle class="habit-ring-bg" cx="26" cy="26" r="${r}" />
            <circle class="habit-ring-fg" cx="26" cy="26" r="${r}"
              stroke-dasharray="${circ.toFixed(1)}"
              stroke-dashoffset="${offset.toFixed(1)}" />
          </svg>
          <span class="habit-ring-val">${closed ? '✓' : `${todayCount}/${goal}`}</span>
        </button>

        <button type="button" class="habit-rank-btn" data-open-passport="true" title="View Bangkok Passport & Ranks">
          <div class="habit-rank-top">
            <span class="habit-rank-badge">${rank.current.icon} Lv.${rank.current.level} ${esc(rank.current.title)}</span>
            <span class="habit-xp-text">${state.xp.toLocaleString()} XP</span>
          </div>
          <div class="gamify-xp-bar"><div class="gamify-xp-fill" style="width:${rank.pct}%"></div></div>
          <div class="habit-rank-sub">
            ${closed
              ? '✨ Daily ring closed! Keep stacking XP'
              : `${Math.max(1, goal - todayCount)} more card${goal - todayCount === 1 ? '' : 's'} to close today's ring (+50 XP)`}
          </div>
        </button>

        <button type="button" class="habit-shield-chip" data-open-passport="true" title="Streak Freeze Shields (auto-earned every 3 streak days)">
          <span aria-hidden="true">🧊</span>
          <span>${state.freezes}</span>
        </button>
      </div>
    `;
  }

  function renderDay0Starter(appSt) {
    const slot = document.getElementById('gamify-day0-slot');
    const practiceTab = document.getElementById('tab-practice');
    const kpiGrid = document.querySelector('#tab-practice .kpi-grid');
    const stats = (appSt && appSt.stats) || {};
    const isDay0 = (stats.covered_count || 0) === 0;

    if (practiceTab) {
      practiceTab.classList.toggle('is-day0-mode', isDay0 && !day0StatsExpanded);
    }
    if (kpiGrid) {
      kpiGrid.classList.toggle('kpi-collapsed-day0', isDay0 && !day0StatsExpanded);
    }

    if (!slot) return;
    if (!isDay0) {
      slot.innerHTML = '';
      return;
    }

    const curr = getCurriculum(appSt);
    const first = ((curr && curr.phrases) || []).find((p) => p.id === 'm01_p01') || {
      id: 'm01_p01',
      romanization: 'sà-wàt-dii khráp',
      english: 'Hello.',
      thai: 'สวัสดีครับ',
    };
    const audioUrl = `./audio/${first.id}_nat.mp3`;

    slot.innerHTML = `
      <div class="day0-card">
        <div class="day0-eyebrow">⚡ Speak Thai in 3 Seconds · First Male Phrase</div>
        <div class="day0-main">
          <button type="button" class="day0-orb ${state.day0PreviewPlayed ? 'played' : ''}" data-day0-play="${esc(audioUrl)}" data-day0-thai="${esc(first.thai)}" aria-label="Play Hello in male Bangkok Thai">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </button>
          <div class="day0-copy">
            <div class="day0-rom">${esc(first.romanization)}</div>
            <div class="day0-en">“${esc(first.english)}” · polite male Bangkok greeting</div>
          </div>
        </div>
        <div class="day0-footer">
          <span class="day0-hint">${state.day0PreviewPlayed ? '🔥 Sounded great! Tap below for your 3-min starter sprint.' : 'Tap ▶ to hear a Bangkok native, then echo aloud.'}</span>
          <button type="button" class="day0-toggle-stats" data-day0-toggle-stats="true">
            ${day0StatsExpanded ? 'Hide stats' : 'Show stats'}
          </button>
        </div>
      </div>
    `;
  }

  function enhanceHeroCta(appSt) {
    const btnMain = document.querySelector('#btn-start-daily .btn-hero-main span');
    const btnMeta = document.getElementById('daily-sprint-meta');
    const weakBtn = document.getElementById('btn-start-weak');
    if (!btnMain || !btnMeta) return;

    const stats = (appSt && appSt.stats) || {};
    const covered = stats.covered_count || 0;
    const due = stats.due_count || 0;
    const weak = stats.weak_count || 0;
    const todayCount = getTodayCardCount(appSt);
    const remaining = Math.max(0, state.dailyGoal - todayCount);

    if (weakBtn) {
      weakBtn.classList.toggle('pill-btn-muted', weak === 0);
    }

    if (covered === 0) {
      btnMain.textContent = 'Start First 3-Min Sprint';
      btnMeta.textContent = '1-Tap Launch · Core male reflexes + first 2-turn dialogues';
    } else if (remaining > 0 && remaining <= 5) {
      btnMain.textContent = `1-Tap Continue · Close Ring (${remaining} left)`;
      btnMeta.textContent = `Complete ${remaining} more card${remaining === 1 ? '' : 's'} for +50 XP Daily Bonus`;
    } else if (due > 0) {
      btnMain.textContent = `1-Tap Continue · Clear ${due} Due`;
      btnMeta.textContent = `${weak > 0 ? `${weak} weak + ` : ''}Smart FSRS mix · ~4 min`;
    } else {
      const curr = getCurriculum(appSt);
      const nextMod = ((curr && curr.modules) || []).find((m) => {
        const ps = ((curr && curr.phrases) || []).filter((p) => p.module_id === m.id);
        const cards = (getProgress(appSt).cards) || {};
        return ps.some((p) => !(cards[p.id] && cards[p.id].covered));
      });
      btnMain.textContent = nextMod ? `1-Tap Continue · ${nextMod.title.split(',')[0]}` : '1-Tap Continue · 5-Min Sprint';
      btnMeta.textContent = 'Fresh Bangkok phrases + active speaking & 5-tone coaching';
    }
  }

  // ========================================================================
  // Bangkok Passport Strip (Missions Tab) & Full Passport Modal
  // ========================================================================

  function renderPassportStrip(appSt) {
    const slot = document.getElementById('passport-strip-slot');
    if (!slot) return;

    const stamps = computePassportStamps(appSt);
    if (stamps.length === 0) {
      slot.innerHTML = '';
      return;
    }

    const earnedCount = stamps.filter((s) => s.tier !== 'locked').length;
    const goldCount = stamps.filter((s) => s.tier === 'gold').length;

    slot.innerHTML = `
      <div class="passport-strip-card">
        <div class="passport-strip-head">
          <div>
            <span class="passport-strip-title">🛂 Bangkok Passport</span>
            <span class="passport-strip-sub">${earnedCount}/${stamps.length} neighborhoods stamped · ${goldCount} Gold</span>
          </div>
          <button type="button" class="btn-ghost-sm" data-open-passport="true">Open Passport →</button>
        </div>
        <div class="passport-mini-row">
          ${stamps.map((s) => `
            <button type="button" class="passport-mini-stamp tier-${s.tier}" data-open-passport="true" title="${esc(s.district)} — ${s.pct}% (${s.tier})">
              <span class="pms-icon" aria-hidden="true">${esc(s.icon)}</span>
              <span class="pms-name">${esc(s.district.split(' ')[0])}</span>
              <span class="pms-tier">${s.tier === 'gold' ? '★' : (s.tier === 'silver' ? 'II' : (s.tier === 'bronze' ? 'I' : '·'))}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function openPassportModal() {
    const modal = document.getElementById('passport-modal');
    if (!modal) return;
    const sfx = getSfx();
    if (sfx) sfx.playTap();
    renderPassportModalContent();
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closePassportModal() {
    const modal = document.getElementById('passport-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    if (!blitz.open) {
      document.body.style.overflow = '';
    }
  }

  function renderPassportModalContent() {
    const modal = document.getElementById('passport-modal');
    if (!modal) return;

    const appSt = fetchAppState();
    const stats = (appSt && appSt.stats) || {};
    const streak = Number(stats.streak_days) || 0;
    const todayCount = getTodayCardCount(appSt);
    const rank = getRankInfo(state.xp);
    const stamps = computePassportStamps(appSt);
    const earned = stamps.filter((s) => s.tier !== 'locked').length;

    modal.innerHTML = `
      <div class="modal-card passport-modal-card">
        <div class="modal-header-row">
          <div>
            <h3 class="modal-title">🛂 Bangkok Passport &amp; Habit</h3>
            <p class="passport-modal-sub">${earned}/${stamps.length} neighborhoods stamped · ${state.xp.toLocaleString()} total XP</p>
          </div>
          <button type="button" class="icon-btn icon-btn-sm" data-close-passport="true" aria-label="Close passport">×</button>
        </div>

        <div class="passport-hero-stats">
          <div class="ph-stat">
            <span class="ph-val">🔥 ${streak}d</span>
            <span class="ph-lbl">Streak</span>
          </div>
          <div class="ph-stat">
            <span class="ph-val">🧊 ${state.freezes}/2</span>
            <span class="ph-lbl">Freezes</span>
          </div>
          <div class="ph-stat">
            <span class="ph-val">⚡ ${state.blitzBestScore}</span>
            <span class="ph-lbl">60s Blitz PB</span>
          </div>
          <div class="ph-stat">
            <span class="ph-val">🎯 ${state.bestCombo}x</span>
            <span class="ph-lbl">Best Combo</span>
          </div>
        </div>

        <div class="passport-rank-box">
          <div class="passport-rank-row">
            <strong>${rank.current.icon} Lv.${rank.current.level} ${esc(rank.current.title)}</strong>
            <span>${rank.next ? `${rank.xpToNext} XP → ${esc(rank.next.title)}` : 'Max Rank!'}</span>
          </div>
          <div class="gamify-xp-bar"><div class="gamify-xp-fill" style="width:${rank.pct}%"></div></div>
          <p class="passport-freeze-note">Auto-earn <strong>+1 Streak Freeze</strong> every 3 consecutive days (max 2). Freezes protect your streak if you miss 1 day.</p>
        </div>

        <div class="passport-goal-picker">
          <span class="passport-goal-lbl">Daily Ring Target (${todayCount}/${state.dailyGoal} today)</span>
          <div class="passport-goal-chips" role="radiogroup" aria-label="Daily card goal">
            ${[5, 10, 20].map((g) => `
              <button type="button" class="goal-chip ${state.dailyGoal === g ? 'active' : ''}" data-set-daily-goal="${g}">
                ${g} cards${g === 5 ? ' · Chill' : (g === 10 ? ' · Steady' : ' · Intense')}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="passport-grid">
          ${stamps.map((s) => `
            <div class="passport-stamp-card tier-${s.tier}">
              <div class="psc-top">
                <span class="psc-code">${esc(s.code)}</span>
                <span class="psc-tier-pill tier-${s.tier}">${s.flawless ? '★ GOLD' : s.tier.toUpperCase()}</span>
              </div>
              <div class="psc-emblem" aria-hidden="true">${esc(s.icon)}</div>
              <div class="psc-district">${esc(s.district)}</div>
              <div class="psc-tag">${esc(s.tag)} · ${s.covered}/${s.total}</div>
              <div class="mini-bar"><div class="mini-bar-fill" style="width:${s.pct}%"></div></div>
              <button type="button" class="psc-drill-btn" data-passport-drill="${esc(s.moduleId)}">
                ${s.tier === 'gold' ? 'Polish →' : 'Drill →'}
              </button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function setDailyGoal(goal) {
    const g = [5, 10, 20].includes(Number(goal)) ? Number(goal) : 10;
    state.dailyGoal = g;
    saveState(true);
    const sfx = getSfx();
    if (sfx) sfx.playTap();
    renderAll();
    const modal = document.getElementById('passport-modal');
    if (modal && !modal.classList.contains('hidden')) {
      renderPassportModalContent();
    }
    const sel = document.getElementById('pref-daily-goal');
    if (sel) sel.value = String(g);
  }

  // ========================================================================
  // 60-Second Bangkok Blitz (Rapid-Fire Arcade Mode)
  // ========================================================================

  function buildBlitzPool(appSt) {
    const curr = getCurriculum(appSt);
    const prog = getProgress(appSt);
    const cards = (prog && prog.cards) || {};
    const all = ((curr && curr.phrases) || []).filter(
      (p) => !p.is_custom && isMaleSafePhrase(p) && Array.isArray(p.distractors_en) && p.distractors_en.length >= 2
    );
    const covered = shuffle(all.filter((p) => cards[p.id] && cards[p.id].covered));
    const core = shuffle(all.filter((p) => !(cards[p.id] && cards[p.id].covered)));
    return [...covered, ...core];
  }

  function openBlitz() {
    const overlay = document.getElementById('blitz-overlay');
    if (!overlay) return;
    stopClip();
    clearBlitzTimers();
    const appSt = fetchAppState();

    blitz.open = true;
    blitz.phase = 'ready';
    blitz.secondsLeft = 60;
    blitz.score = 0;
    blitz.attempts = 0;
    blitz.combo = 0;
    blitz.maxCombo = 0;
    blitz.pool = buildBlitzPool(appSt);
    blitz.poolIdx = 0;
    blitz.current = null;
    blitz.choices = [];
    blitz.answered = false;
    blitz.chosenIdx = null;
    blitz.isNewPb = false;
    blitz.xpEarned = 0;

    overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    renderBlitz();
  }

  function clearBlitzTimers() {
    if (blitz.timerId) {
      clearInterval(blitz.timerId);
      blitz.timerId = null;
    }
    if (blitz.nextTimeoutId) {
      clearTimeout(blitz.nextTimeoutId);
      blitz.nextTimeoutId = null;
    }
  }

  function closeBlitz() {
    clearBlitzTimers();
    stopClip();
    blitz.open = false;
    blitz.phase = 'ready';
    const overlay = document.getElementById('blitz-overlay');
    if (overlay) overlay.classList.add('hidden');
    document.body.style.overflow = '';
    renderAll();
  }

  function startBlitzRun() {
    if (blitz.pool.length === 0) {
      notify('Curriculum still loading — try again in a moment.', 'info');
      return;
    }
    const sfx = getSfx();
    if (sfx) sfx.playTap();

    blitz.phase = 'playing';
    blitz.secondsLeft = 60;
    blitz.score = 0;
    blitz.attempts = 0;
    blitz.combo = 0;
    blitz.maxCombo = 0;
    blitz.poolIdx = 0;
    blitz.isNewPb = false;
    blitz.xpEarned = 0;

    clearBlitzTimers();
    blitz.timerId = setInterval(() => {
      blitz.secondsLeft -= 1;
      const tickEl = document.getElementById('blitz-timer-num');
      const barEl = document.getElementById('blitz-timer-fill');
      if (tickEl) {
        tickEl.textContent = `${Math.max(0, blitz.secondsLeft)}s`;
        tickEl.classList.toggle('urgent', blitz.secondsLeft <= 10);
      }
      if (barEl) {
        barEl.style.width = `${Math.max(0, (blitz.secondsLeft / 60) * 100)}%`;
        barEl.classList.toggle('urgent', blitz.secondsLeft <= 10);
      }
      if (blitz.secondsLeft > 0 && blitz.secondsLeft <= 10) {
        const s = getSfx();
        if (s) s.playCountdownTick(blitz.secondsLeft <= 5);
      }
      if (blitz.secondsLeft <= 0) {
        finishBlitzRun();
      }
    }, 1000);

    loadNextBlitzCard();
  }

  function loadNextBlitzCard() {
    if (!blitz.open || blitz.phase !== 'playing') return;
    if (blitz.poolIdx >= blitz.pool.length) {
      blitz.pool = shuffle(blitz.pool);
      blitz.poolIdx = 0;
    }
    const p = blitz.pool[blitz.poolIdx];
    blitz.poolIdx += 1;
    blitz.current = p;
    blitz.choices = shuffle([...new Set([p.english, ...(p.distractors_en || [])])].filter(Boolean).slice(0, 4));
    blitz.answered = false;
    blitz.chosenIdx = null;
    renderBlitz();

    const orb = document.getElementById('btn-blitz-audio');
    playClip(`./audio/${p.id}_nat.mp3`, orb, null, p.thai, 0.96);
  }

  function handleBlitzChoice(idx) {
    if (!blitz.open || blitz.phase !== 'playing' || blitz.answered || !blitz.current) return;
    const chosen = blitz.choices[idx];
    if (chosen === undefined) return;

    blitz.answered = true;
    blitz.chosenIdx = idx;
    blitz.attempts += 1;

    const correct = chosen === blitz.current.english;
    const sfx = getSfx();

    if (correct) {
      blitz.score += 1;
      blitz.combo += 1;
      if (blitz.combo > blitz.maxCombo) blitz.maxCombo = blitz.combo;
      if (blitz.combo > state.bestCombo) state.bestCombo = blitz.combo;
      if (sfx) {
        if (blitz.combo === 5 || blitz.combo === 10) sfx.playMilestone();
        else sfx.playPass(blitz.combo);
      }
    } else {
      blitz.combo = 0;
      if (sfx) sfx.playMiss();
    }

    renderBlitz();
    blitz.nextTimeoutId = setTimeout(() => {
      loadNextBlitzCard();
    }, correct ? 360 : 950);
  }

  function finishBlitzRun() {
    clearBlitzTimers();
    stopClip();
    blitz.phase = 'done';
    state.blitzPlayed += 1;

    const prevPb = state.blitzBestScore;
    blitz.isNewPb = blitz.score > prevPb && blitz.score > 0;
    if (blitz.score > state.blitzBestScore) state.blitzBestScore = blitz.score;
    if (blitz.maxCombo > state.blitzBestStreak) state.blitzBestStreak = blitz.maxCombo;

    const baseXp = blitz.score * 4;
    const pbBonus = blitz.isNewPb ? 40 : 0;
    const comboBonus = blitz.maxCombo >= 5 ? 15 : 0;
    blitz.xpEarned = baseXp + pbBonus + comboBonus;
    if (blitz.xpEarned > 0) {
      addXpInternal(blitz.xpEarned, blitz.isNewPb ? '60s Blitz New PB!' : '60s Blitz', { toast: false });
    } else {
      saveState(true);
    }

    const sfx = getSfx();
    if (sfx) {
      if (blitz.isNewPb || blitz.score >= 8) sfx.playSprintWin();
      else sfx.playMilestone();
    }
    renderBlitz();
  }

  function renderBlitz() {
    const overlay = document.getElementById('blitz-overlay');
    if (!overlay) return;

    if (blitz.phase === 'ready') {
      overlay.innerHTML = `
        <div class="blitz-inner">
          <div class="blitz-topbar">
            <span class="blitz-brand">⚡ 60-Second Bangkok Blitz</span>
            <button type="button" class="icon-btn" data-blitz-action="close" aria-label="Close Blitz">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
          <div class="blitz-card blitz-ready-card">
            <div class="blitz-hero-bolt" aria-hidden="true">⚡</div>
            <h2>How many Bangkok phrases can your ear catch in 60 seconds?</h2>
            <p>Native male <code>khráp</code> audio plays automatically. Tap the exact meaning as fast as you can — zero FSRS penalty on misses or timeouts.</p>
            <div class="blitz-pb-row">
              <div class="blitz-pb-box">
                <span class="blitz-pb-val">${state.blitzBestScore}</span>
                <span class="blitz-pb-lbl">Personal Best</span>
              </div>
              <div class="blitz-pb-box">
                <span class="blitz-pb-val">${state.blitzBestStreak}x</span>
                <span class="blitz-pb-lbl">Best Combo</span>
              </div>
              <div class="blitz-pb-box">
                <span class="blitz-pb-val">+40</span>
                <span class="blitz-pb-lbl">New PB Bonus XP</span>
              </div>
            </div>
            <button type="button" class="btn-primary btn-full blitz-start-btn" data-blitz-action="start">
              <span>⚡ Start 60-Second Blitz</span>
            </button>
            <p class="blitz-keys-hint">Desktop keys: <kbd>1</kbd>–<kbd>4</kbd> answer · <kbd>R</kbd> replay · <kbd>Esc</kbd> exit</p>
          </div>
        </div>
      `;
      return;
    }

    if (blitz.phase === 'done') {
      const acc = blitz.attempts > 0 ? Math.round((blitz.score / blitz.attempts) * 100) : 0;
      overlay.innerHTML = `
        <div class="blitz-inner">
          <div class="blitz-topbar">
            <span class="blitz-brand">⚡ 60-Second Blitz Complete</span>
            <button type="button" class="icon-btn" data-blitz-action="close" aria-label="Close Blitz">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
          <div class="blitz-card blitz-done-card">
            ${blitz.isNewPb ? '<div class="blitz-pb-banner">🏆 NEW PERSONAL BEST!</div>' : ''}
            <div class="blitz-final-score">${blitz.score}</div>
            <div class="blitz-final-lbl">Phrases Nailed in 60s</div>
            <div class="blitz-pb-row">
              <div class="blitz-pb-box">
                <span class="blitz-pb-val">${acc}%</span>
                <span class="blitz-pb-lbl">Accuracy</span>
              </div>
              <div class="blitz-pb-box">
                <span class="blitz-pb-val">🔥 ${blitz.maxCombo}x</span>
                <span class="blitz-pb-lbl">Max Combo</span>
              </div>
              <div class="blitz-pb-box">
                <span class="blitz-pb-val">+${blitz.xpEarned}</span>
                <span class="blitz-pb-lbl">XP Earned</span>
              </div>
            </div>
            <div class="blitz-done-actions">
              <button type="button" class="btn-primary" data-blitz-action="start">⚡ Go Again</button>
              <button type="button" class="btn-secondary" data-blitz-action="close">Back to Home</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // Playing phase
    const p = blitz.current;
    const pct = Math.max(0, (blitz.secondsLeft / 60) * 100);
    const urgent = blitz.secondsLeft <= 10;
    const choicesHtml = blitz.choices
      .map((choice, idx) => {
        let cls = 'choice-btn blitz-choice';
        if (blitz.answered) {
          if (choice === p.english) cls += ' correct';
          else if (idx === blitz.chosenIdx) cls += ' wrong';
          else cls += ' dimmed';
        }
        return `<button type="button" class="${cls}" data-blitz-choice="${idx}" ${blitz.answered ? 'disabled' : ''}>
          <span class="choice-num">${idx + 1}</span>
          <span>${esc(choice)}</span>
        </button>`;
      })
      .join('');

    overlay.innerHTML = `
      <div class="blitz-inner">
        <div class="blitz-topbar">
          <button type="button" class="icon-btn" data-blitz-action="close" aria-label="Exit Blitz">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
          <div class="blitz-timer-wrap">
            <div class="blitz-timer-track">
              <div id="blitz-timer-fill" class="blitz-timer-fill ${urgent ? 'urgent' : ''}" style="width:${pct}%"></div>
            </div>
          </div>
          <span id="blitz-timer-num" class="blitz-timer-num ${urgent ? 'urgent' : ''}">${blitz.secondsLeft}s</span>
        </div>

        <div class="blitz-scorebar">
          <span class="blitz-score-pill">Score: <strong>${blitz.score}</strong></span>
          <span class="blitz-combo-pill ${blitz.combo >= 3 ? 'hot' : ''}">${blitz.combo >= 2 ? `🔥 ${blitz.combo}x Combo` : `PB: ${state.blitzBestScore}`}</span>
        </div>

        <div class="blitz-card blitz-play-card">
          <div class="blitz-audio-row">
            <button type="button" id="btn-blitz-audio" class="audio-orb blitz-orb" data-blitz-action="replay" aria-label="Replay native Thai audio">
              <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02z"/>
              </svg>
            </button>
            <button type="button" class="speed-btn" data-blitz-action="slow">🐢 Slow</button>
          </div>
          ${blitz.answered
            ? `<div class="blitz-reveal-rom">${esc(p.romanization)}</div>`
            : `<p class="blitz-prompt-hint">Tap the matching English meaning</p>`}
          <div class="choices-grid">${choicesHtml}</div>
        </div>
      </div>
    `;
  }

  // ========================================================================
  // Delegated Event Binding & Public API
  // ========================================================================

  function bindGlobalListeners() {
    if (eventsBound) return;
    eventsBound = true;

    document.addEventListener('click', (e) => {
      const t = e.target;

      // Streak badge or any passport trigger
      if (t.closest('#streak-badge') || t.closest('[data-open-passport]')) {
        openPassportModal();
        return;
      }

      if (t.closest('[data-close-passport]')) {
        closePassportModal();
        return;
      }

      const modal = document.getElementById('passport-modal');
      if (modal && t === modal) {
        closePassportModal();
        return;
      }

      const goalBtn = t.closest('[data-set-daily-goal]');
      if (goalBtn) {
        setDailyGoal(Number(goalBtn.dataset.setDailyGoal));
        return;
      }

      const drillModBtn = t.closest('[data-passport-drill]');
      if (drillModBtn) {
        const modId = drillModBtn.dataset.passportDrill;
        closePassportModal();
        triggerSession('mission', modId);
        return;
      }

      // Blitz launch button on Home
      if (t.closest('#btn-start-blitz')) {
        openBlitz();
        return;
      }

      // Blitz internal controls
      const blitzAct = t.closest('[data-blitz-action]');
      if (blitzAct) {
        const act = blitzAct.dataset.blitzAction;
        if (act === 'close') closeBlitz();
        else if (act === 'start') startBlitzRun();
        else if (act === 'replay' && blitz.current) {
          playClip(`./audio/${blitz.current.id}_nat.mp3`, blitzAct, null, blitz.current.thai, 0.96);
        } else if (act === 'slow' && blitz.current) {
          playClip(`./audio/${blitz.current.id}_slow.mp3`, blitzAct, null, blitz.current.thai, 0.78);
        }
        return;
      }

      const blitzChoice = t.closest('[data-blitz-choice]');
      if (blitzChoice && !blitzChoice.disabled) {
        handleBlitzChoice(Number(blitzChoice.dataset.blitzChoice));
        return;
      }

      // Day-0 3-second audio preview
      const day0Play = t.closest('[data-day0-play]');
      if (day0Play) {
        state.day0PreviewPlayed = true;
        saveState(false);
        playClip(day0Play.dataset.day0Play, day0Play, null, day0Play.dataset.day0Thai, 0.92);
        renderDay0Starter(fetchAppState());
        return;
      }

      if (t.closest('[data-day0-toggle-stats]')) {
        day0StatsExpanded = !day0StatsExpanded;
        renderDay0Starter(fetchAppState());
        return;
      }

      // Daily Mystery Phrase actions
      const mystBtn = t.closest('[data-mystery-action]');
      if (mystBtn) {
        const act = mystBtn.dataset.mysteryAction;
        if (act === 'reveal') handleMysteryReveal(mystBtn.dataset.phraseId);
        else if (act === 'claim') handleMysteryClaim(mystBtn.dataset.phraseId);
        return;
      }

      const quickPlay = t.closest('[data-gamify-play]');
      if (quickPlay) {
        playClip(quickPlay.dataset.gamifyPlay, quickPlay, null, quickPlay.dataset.gamifyThai, 0.94);
      }
    });

    // Blitz & Passport keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const passportModal = document.getElementById('passport-modal');
      if (passportModal && !passportModal.classList.contains('hidden')) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closePassportModal();
        }
        return;
      }
      if (!blitz.open) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeBlitz();
        return;
      }
      if (blitz.phase === 'playing') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          handleBlitzChoice(Number(e.key) - 1);
        } else if (e.key.toLowerCase() === 'r' && blitz.current) {
          e.preventDefault();
          playClip(`./audio/${blitz.current.id}_nat.mp3`, document.getElementById('btn-blitz-audio'), null, blitz.current.thai, 0.96);
        }
      }
    });
  }

  function renderAll(explicitState = null) {
    const appSt = fetchAppState(explicitState);
    if (!appSt) return;
    renderHeaderBadge(appSt);
    renderHeroHud(appSt);
    renderDay0Starter(appSt);
    enhanceHeroCta(appSt);
    renderDailyMystery(appSt);
    renderPassportStrip(appSt);

    const sel = document.getElementById('pref-daily-goal');
    if (sel) sel.value = String(state.dailyGoal);
  }

  function init(appSt = null) {
    bindGlobalListeners();
    if (appSt) renderAll(appSt);
  }

  // Auto-bind listeners safely on script load
  bindGlobalListeners();

  window.KhrapFlowGamify = {
    init,
    renderAll,
    renderHomeWidgets: renderAll,
    renderPassportHeader: renderPassportStrip,
    renderHeaderBadge,
    onSessionStart,
    onCardResult,
    onSessionComplete,
    renderSummaryBonusHtml,
    awardBonusXp,
    tryConsumeStreakFreeze,
    openBlitz,
    closeBlitz,
    openPassportModal,
    closePassportModal,
    setDailyGoal,
    exportState,
    mergeRemoteState,
    getState: () => ({ ...state }),
  };
})();
