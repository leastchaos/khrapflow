/* ==========================================================================
   KhrapFlow — 🎮 Shower Arcade Shell (window.KhrapFlowArcade)
   Full-viewport, zero-scroll neon arcade hosting three 60fps Canvas games:
     🀄 Tile Jam      → window.KhrapFlowGameTileJam  (game-tile-jam.js)
     🛺 Tuk-Tuk Rush  → window.KhrapFlowGameTukTuk   (game-tuktuk-rush.js)
     🍜 Street Suika  → window.KhrapFlowGameSuika    (game-suika.js)
   - One shared ฿ Baht wallet (credited ONLY from onHudUpdate.bahtDelta).
   - Native Thai MP3 playback via a single dedicated <audio> element.
   - Backward-compatible alias: window.KhrapFlowConnect = window.KhrapFlowArcade
     (app.js syncs exportState() into settings.connect).
   ========================================================================== */

'use strict';

(() => {
  const STORAGE_KEY = 'khrapflow_arcade_v1';
  const LEGACY_KEY = 'khrapflow_connect_v1';
  const START_BAHT = 50;
  const GAME_IDS = ['tilejam', 'tuktuk', 'suika'];

  const GAMES = {
    tilejam: {
      id: 'tilejam', emoji: '🀄', label: 'Tile Jam', title: 'Bangkok Tile Jam',
      global: 'KhrapFlowGameTileJam', accent: 'sa-acc-tilejam',
    },
    tuktuk: {
      id: 'tuktuk', emoji: '🛺', label: 'Tuk-Tuk', title: 'Tuk-Tuk Rush',
      global: 'KhrapFlowGameTukTuk', accent: 'sa-acc-tuktuk',
    },
    suika: {
      id: 'suika', emoji: '🍜', label: 'Suika', title: 'Street Suika',
      global: 'KhrapFlowGameSuika', accent: 'sa-acc-suika',
    },
  };

  const COSTS = { undo: 10, shuffle: 15, magnet: 25, shake: 15 };

  // ------------------------------------------------------------------------
  // Persistence (shared wallet + light stats)
  // ------------------------------------------------------------------------
  function intOr(v, min, d) {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= min ? n : d;
  }
  function perGame(src) {
    const o = src && typeof src === 'object' ? src : {};
    const out = {};
    GAME_IDS.forEach((id) => { out[id] = intOr(o[id], 0, 0); });
    return out;
  }
  function sanitize(s) {
    const src = s && typeof s === 'object' ? s : {};
    let muted = false;
    if (typeof src.muted === 'boolean') muted = src.muted;
    else if (src.audioOn === false) muted = true; // legacy khrap-connect shape
    return {
      v: 1,
      baht: intOr(src.baht, 0, START_BAHT),
      muted,
      lastGame: GAME_IDS.includes(src.lastGame) ? src.lastGame : 'tilejam',
      best: perGame(src.best),
      plays: perGame(src.plays),
      totalEarned: intOr(src.totalEarned, 0, 0),
      totalSpent: intOr(src.totalSpent, 0, 0),
      updatedAt: Number(src.updatedAt) || 0,
    };
  }
  function readJson(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  function loadState() {
    const cur = readJson(STORAGE_KEY);
    if (cur && typeof cur === 'object') return sanitize(cur);
    // One-time migration from the retired Khrap Connect wallet.
    const legacy = readJson(LEGACY_KEY);
    const migrated = sanitize(legacy && typeof legacy === 'object'
      ? { baht: legacy.baht, audioOn: legacy.audioOn, updatedAt: legacy.updatedAt }
      : {});
    writeRaw(migrated);
    return migrated;
  }
  function writeRaw(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // Ignore quota / private-mode errors
    }
  }

  const state = loadState();
  let syncTimer = null;

  function emitSync() {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    try {
      window.dispatchEvent(new CustomEvent('khrapflow:connect-state', { detail: exportState() }));
    } catch {
      // optional hook
    }
  }
  function save(opts) {
    state.updatedAt = Date.now();
    writeRaw(state);
    if (opts && opts.immediate) { emitSync(); return; }
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(emitSync, 1500);
  }
  function exportState() {
    return {
      v: state.v,
      baht: state.baht,
      muted: state.muted,
      lastGame: state.lastGame,
      best: { ...state.best },
      plays: { ...state.plays },
      totalEarned: state.totalEarned,
      totalSpent: state.totalSpent,
      updatedAt: state.updatedAt,
    };
  }
  function mergeRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return false;
    const r = sanitize(remote);
    const remoteNewer = r.updatedAt > state.updatedAt;
    GAME_IDS.forEach((id) => {
      state.best[id] = Math.max(state.best[id], r.best[id]);
      state.plays[id] = Math.max(state.plays[id], r.plays[id]);
    });
    state.totalEarned = Math.max(state.totalEarned, r.totalEarned);
    state.totalSpent = Math.max(state.totalSpent, r.totalSpent);
    if (remoteNewer) {
      state.baht = r.baht;
      state.muted = r.muted;
      state.lastGame = r.lastGame;
    }
    state.updatedAt = Math.max(state.updatedAt, r.updatedAt);
    writeRaw(state);
    if (ui.open) {
      renderWallet(false);
      renderMute();
      applyMute();
      renderDock();
    }
    return true;
  }

  // ------------------------------------------------------------------------
  // UI state
  // ------------------------------------------------------------------------
  const ui = {
    open: false,
    overlay: null,
    root: null,
    built: false,
    game: state.lastGame,
    ctrl: null,
    canvas: null,
    session: 0,
    hud: {},
    paused: false,
    prevOverflow: '',
    toastTimer: null,
    keyBound: false,
    els: {},
  };
  let audioEl = null;

  function bridge() {
    return window.__khrapflowBridge || null;
  }

  // ------------------------------------------------------------------------
  // Audio + SFX
  // ------------------------------------------------------------------------
  function stopThaiAudio() {
    if (!audioEl) return;
    try {
      audioEl.pause();
      audioEl.removeAttribute('src');
      audioEl.load();
    } catch {
      // ignore
    }
  }
  function playThaiAudio(url) {
    if (state.muted || !ui.open || typeof url !== 'string' || !url) return;
    if (!/^(\.\/)?audio\/[\w\-/]+\.mp3$/i.test(url)) return;
    try {
      if (!audioEl) {
        audioEl = new Audio();
        audioEl.preload = 'auto';
      }
      audioEl.pause();
      audioEl.src = url;
      audioEl.currentTime = 0;
      const p = audioEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // audio unavailable
    }
  }
  function playSfx(name, arg) {
    if (state.muted) return;
    const S = window.KhrapFlowSFX;
    if (!S) return;
    try {
      if (name === 'tap' && S.playTap) S.playTap();
      else if (name === 'pass' && S.playPass) S.playPass(Number(arg) > 0 ? Number(arg) : 1);
      else if (name === 'miss' && S.playMiss) S.playMiss();
      else if (name === 'milestone' && S.playMilestone) S.playMilestone();
      else if (name === 'win' && S.playSprintWin) S.playSprintWin();
    } catch {
      // SFX optional
    }
  }
  function applyMute() {
    if (state.muted) stopThaiAudio();
    if (ui.ctrl && typeof ui.ctrl.setMuted === 'function') {
      try { ui.ctrl.setMuted(state.muted); } catch { /* ignore */ }
    }
  }

  // ------------------------------------------------------------------------
  // Wallet
  // ------------------------------------------------------------------------
  function creditBaht(amount) {
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n <= 0) return;
    state.baht += n;
    state.totalEarned += n;
    save();
    renderWallet(true, `+฿${n}`);
    renderDock();
  }
  function spendBaht(cost) {
    const c = Math.max(0, Math.round(Number(cost) || 0));
    if (c === 0) return true;
    if (state.baht >= c) {
      state.baht -= c;
      state.totalSpent += c;
      save();
      renderWallet(true, `−฿${c}`, true);
      renderDock();
      return true;
    }
    toast(`Need ฿${c} — play to earn more!`, 'warn');
    const w = ui.els.wallet;
    if (w) {
      w.classList.remove('sa-wallet-broke');
      void w.offsetWidth;
      w.classList.add('sa-wallet-broke');
    }
    return false;
  }
  function getBaht() {
    return state.baht;
  }

  function award(xp) {
    const amount = Math.max(1, Math.round(xp));
    try {
      const G = window.KhrapFlowGamify;
      if (G && typeof G.awardBonusXp === 'function') G.awardBonusXp(amount, 'Shower Arcade');
    } catch {
      // Gamify optional
    }
    try {
      const br = bridge();
      if (br && typeof br.creditCallActivity === 'function') br.creditCallActivity(2);
    } catch {
      // Bridge optional
    }
  }

  // ------------------------------------------------------------------------
  // DOM
  // ------------------------------------------------------------------------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function getOverlay() {
    let overlay = document.getElementById('shower-arcade-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'shower-arcade-overlay';
      overlay.className = 'sa-overlay hidden';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Shower Arcade');
      document.body.appendChild(overlay);
    }
    let root = document.getElementById('shower-arcade-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'shower-arcade-root';
      root.className = 'sa-root';
      overlay.appendChild(root);
    }
    ui.overlay = overlay;
    ui.root = root;
  }

  function buildShell() {
    const tabs = GAME_IDS.map((id) => {
      const g = GAMES[id];
      return `<button type="button" class="sa-tab ${g.accent}" role="tab" data-sa-game="${id}" aria-selected="false" aria-label="${esc(g.title)}">
          <span class="sa-tab-emoji" aria-hidden="true">${g.emoji}</span><span class="sa-tab-label">${esc(g.label)}</span>
        </button>`;
    }).join('');
    ui.root.innerHTML = `
      <header class="sa-top">
        <div class="sa-top-inner">
          <nav class="sa-tabs" role="tablist" aria-label="Arcade games">${tabs}</nav>
          <div class="sa-top-actions">
            <div class="sa-wallet" data-sa-el="wallet" title="Shared Baht wallet" aria-live="polite">
              <span class="sa-wallet-sym" aria-hidden="true">฿</span><b data-sa-el="walletAmt">${state.baht}</b>
              <span class="sa-wallet-pop" data-sa-el="walletPop" aria-hidden="true"></span>
            </div>
            <button type="button" class="sa-icon-btn" data-sa-action="mute" data-sa-el="mute" aria-label="Mute"></button>
            <button type="button" class="sa-icon-btn sa-close" data-sa-action="close" aria-label="Close Shower Arcade">✕</button>
          </div>
        </div>
      </header>
      <main class="sa-stage" data-sa-el="stage"></main>
      <footer class="sa-dock" data-sa-el="dock" aria-label="Game controls"></footer>
      <div class="sa-toast" data-sa-el="toast" role="status" aria-live="polite"></div>`;
    ui.els = {};
    ui.root.querySelectorAll('[data-sa-el]').forEach((el) => { ui.els[el.getAttribute('data-sa-el')] = el; });
    ui.root.addEventListener('click', onRootClick);
    ui.built = true;
    renderMute();
  }

  function renderTabs() {
    ui.root.querySelectorAll('[data-sa-game]').forEach((b) => {
      const on = b.getAttribute('data-sa-game') === ui.game;
      b.classList.toggle('sa-tab-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ui.overlay.setAttribute('data-sa-game', ui.game);
  }

  function renderWallet(bump, popText, spend) {
    const amt = ui.els.walletAmt;
    if (amt) amt.textContent = String(state.baht);
    const w = ui.els.wallet;
    if (!w || !bump) return;
    w.classList.remove('sa-wallet-bump', 'sa-wallet-spend');
    void w.offsetWidth;
    w.classList.add(spend ? 'sa-wallet-spend' : 'sa-wallet-bump');
    const pop = ui.els.walletPop;
    if (pop && popText) {
      pop.textContent = popText;
      pop.classList.remove('sa-pop-on', 'sa-pop-spend');
      void pop.offsetWidth;
      pop.classList.add('sa-pop-on');
      if (spend) pop.classList.add('sa-pop-spend');
    }
  }

  function renderMute() {
    const b = ui.els.mute;
    if (!b) return;
    b.textContent = state.muted ? '🔇' : '🔊';
    b.setAttribute('aria-label', state.muted ? 'Unmute' : 'Mute');
    b.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
    b.classList.toggle('sa-muted', state.muted);
  }

  function dockBtn(action, emoji, label, opts) {
    const o = opts || {};
    const cost = o.cost != null ? `<span class="sa-cost${o.free ? ' sa-cost-free' : ''}">${esc(o.cost)}</span>` : '';
    const cls = ['sa-dock-btn'];
    if (o.primary) cls.push('sa-dock-primary');
    if (o.broke) cls.push('sa-dock-broke');
    if (o.disabled) cls.push('sa-dock-off');
    return `<button type="button" class="${cls.join(' ')}" data-sa-action="${action}" aria-label="${esc(o.aria || label)}"${o.disabled ? ' aria-disabled="true"' : ''}>
        <span class="sa-dock-emoji" aria-hidden="true">${emoji}</span><span class="sa-dock-label">${esc(label)}</span>${cost}
      </button>`;
  }

  function renderDock() {
    const dock = ui.els.dock;
    if (!dock) return;
    const h = ui.hud || {};
    let html = '';
    if (ui.game === 'tilejam') {
      const freeUndo = Number(h.freeUndo) > 0;
      const undoCost = freeUndo ? 0 : (Number(h.undoCost) || COSTS.undo);
      const shuffleCost = Number(h.shuffleCost) || COSTS.shuffle;
      const magnetCost = Number(h.magnetCost) || COSTS.magnet;
      html += dockBtn('undo', '↩', 'Undo', {
        cost: freeUndo ? 'Free' : `฿${undoCost}`, free: freeUndo,
        broke: !freeUndo && state.baht < undoCost, disabled: h.canUndo === false,
        aria: freeUndo ? 'Undo (free)' : `Undo for ${undoCost} baht`,
      });
      html += dockBtn('shuffle', '🔀', 'Shuffle', { cost: `฿${shuffleCost}`, broke: state.baht < shuffleCost, aria: `Shuffle for ${shuffleCost} baht` });
      html += dockBtn('magnet', '🧲', 'Magnet', { cost: `฿${magnetCost}`, broke: state.baht < magnetCost, aria: `Magnet for ${magnetCost} baht` });
      html += dockBtn('restart', '↻', 'Restart', { aria: 'Restart level' });
    } else if (ui.game === 'tuktuk') {
      const over = h.phase === 'over' || h.phase === 'gameover';
      html += dockBtn('replay', '🔊', 'Replay Thai', { primary: true, disabled: state.muted, aria: 'Replay Thai callout' });
      html += dockBtn('pause', ui.paused ? '▶' : '⏸', ui.paused ? 'Resume' : 'Pause', { disabled: over, aria: ui.paused ? 'Resume' : 'Pause' });
      html += dockBtn('restart', '↻', 'Restart', { aria: 'Restart run' });
    } else if (ui.game === 'suika') {
      html += dockBtn('shake', '🌪️', 'Shake Cup', { cost: `฿${COSTS.shake}`, broke: state.baht < COSTS.shake, primary: true, aria: `Shake cup for ${COSTS.shake} baht` });
      html += dockBtn('restart', '↻', 'Restart', { aria: 'Restart cup' });
    }
    dock.setAttribute('data-sa-count', ui.game === 'tilejam' ? '4' : ui.game === 'tuktuk' ? '3' : '2');
    dock.innerHTML = `<div class="sa-dock-inner">${html}</div>`;
  }

  function toast(text, kind) {
    const t = ui.els.toast;
    if (!t) return;
    t.textContent = text;
    t.className = `sa-toast sa-toast-on${kind ? ` sa-toast-${kind}` : ''}`;
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => {
      ui.toastTimer = null;
      if (ui.els.toast) ui.els.toast.className = 'sa-toast';
    }, 1900);
  }

  // ------------------------------------------------------------------------
  // Game lifecycle
  // ------------------------------------------------------------------------
  function destroyActive() {
    ui.session += 1; // invalidates any late callbacks from the old controller
    if (ui.ctrl) {
      try { ui.ctrl.destroy(); } catch { /* ignore */ }
    }
    ui.ctrl = null;
    if (ui.canvas && ui.canvas.parentNode) ui.canvas.parentNode.removeChild(ui.canvas);
    ui.canvas = null;
    ui.hud = {};
    ui.paused = false;
    stopThaiAudio();
  }

  function makeCallbacks(gameId, session) {
    const live = () => ui.open && session === ui.session && ui.game === gameId;
    const cb = {
      onHudUpdate(h) {
        if (!live() || !h || typeof h !== 'object') return;
        ui.hud = h;
        if (Number(h.bahtDelta) > 0) creditBaht(h.bahtDelta); // the ONLY baht credit path
        const score = Math.floor(Number(h.score) || 0);
        if (score > state.best[gameId]) state.best[gameId] = score;
        scheduleDockRender();
      },
      onLevelClear(info) {
        if (!live() || !info) return;
        const score = Number(info.score) || 0;
        const earned = Number(info.bahtEarned) || 0; // informational only — already credited via bahtDelta
        if (score > 0 || earned > 0) {
          const lvl = Math.max(1, Number(info.level) || 1);
          award(Math.min(60, 15 + lvl * 5));
          toast(`🎉 Level ${lvl} clear! +฿${earned} earned · tap for next`, 'good');
        }
        save();
      },
      onGameOver(info) {
        if (!live() || !info) return;
        const score = Math.floor(Number(info.score) || 0);
        const earned = Number(info.bahtEarned) || 0; // informational only — do NOT credit again
        state.plays[gameId] += 1;
        if (score > state.best[gameId]) state.best[gameId] = score;
        if (score > 0 || earned > 0) {
          award(Math.min(40, 5 + Math.round(Math.sqrt(Math.max(0, score)) / 2)));
        }
        save({ immediate: true });
        scheduleDockRender();
      },
      spendBaht(cost) { return live() ? spendBaht(cost) : false; },
      getBaht,
      playThaiAudio(url) { if (live()) playThaiAudio(url); },
      playSfx(name, arg) { if (live()) playSfx(name, arg); },
    };
    if (gameId === 'tuktuk') cb.hideCanvasHud = false;
    return cb;
  }

  let dockRaf = 0;
  let lastDockSig = '';
  function scheduleDockRender() {
    if (dockRaf) return;
    dockRaf = requestAnimationFrame(() => {
      dockRaf = 0;
      if (!ui.open) return;
      const h = ui.hud || {};
      const sig = [ui.game, state.baht, state.muted, ui.paused, h.freeUndo, h.undoCost, h.canUndo, h.phase].join('|');
      if (sig === lastDockSig) return;
      lastDockSig = sig;
      renderDock();
    });
  }

  function mountGame(gameId) {
    destroyActive();
    ui.game = gameId;
    if (state.lastGame !== gameId) {
      state.lastGame = gameId;
      save();
    }
    renderTabs();
    lastDockSig = '';
    renderDock();
    const stage = ui.els.stage;
    stage.innerHTML = '';
    const mod = window[GAMES[gameId].global];
    if (!mod || typeof mod.mount !== 'function') {
      stage.innerHTML = `<div class="sa-loading"><span class="sa-loading-orb">${GAMES[gameId].emoji}</span><span>Loading ${esc(GAMES[gameId].title)}…</span></div>`;
      setTimeout(() => { if (ui.open && ui.game === gameId && !ui.ctrl) mountGame(gameId); }, 600);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.className = 'sa-canvas';
    canvas.setAttribute('aria-label', `${GAMES[gameId].title} game board`);
    canvas.setAttribute('role', 'img');
    stage.appendChild(canvas);
    ui.canvas = canvas;
    const session = ui.session;
    try {
      ui.ctrl = mod.mount(canvas, makeCallbacks(gameId, session));
    } catch (err) {
      ui.ctrl = null;
      if (window.console) console.warn('[ShowerArcade] mount failed', err);
      stage.innerHTML = `<div class="sa-loading"><span class="sa-loading-orb">⚠️</span><span>Could not start ${esc(GAMES[gameId].title)}.</span></div>`;
      return;
    }
    applyMute();
    requestAnimationFrame(() => {
      if (ui.ctrl && session === ui.session && typeof ui.ctrl.resize === 'function') {
        try { ui.ctrl.resize(); } catch { /* ignore */ }
      }
    });
  }

  function onAction(action) {
    const c = ui.ctrl;
    switch (action) {
      case 'close':
        close();
        return;
      case 'mute':
        state.muted = !state.muted;
        save();
        renderMute();
        applyMute();
        lastDockSig = '';
        renderDock();
        return;
      default:
        break;
    }
    if (!c) return;
    try {
      if (ui.game === 'tilejam') {
        if (action === 'undo' || action === 'shuffle' || action === 'magnet') c.usePowerUp(action);
        else if (action === 'restart') c.restart();
      } else if (ui.game === 'tuktuk') {
        if (action === 'replay') {
          if (state.muted) toast('🔇 Unmute to hear the Thai callout');
          else if (typeof c.replayCallout === 'function') c.replayCallout();
        } else if (action === 'pause') {
          ui.paused = !ui.paused;
          c.setPaused(ui.paused);
          lastDockSig = '';
          renderDock();
        } else if (action === 'restart') {
          if (ui.paused) { ui.paused = false; c.setPaused(false); }
          c.restart();
          lastDockSig = '';
          renderDock();
        }
      } else if (ui.game === 'suika') {
        if (action === 'shake') {
          if (typeof c.useShake === 'function') c.useShake();
        } else if (action === 'restart') {
          c.restart();
        }
      }
    } catch (err) {
      if (window.console) console.warn('[ShowerArcade] action failed', action, err);
    }
  }

  function onRootClick(e) {
    const tab = e.target.closest('[data-sa-game]');
    if (tab && ui.root.contains(tab)) {
      const id = tab.getAttribute('data-sa-game');
      tab.blur();
      if (id !== ui.game || !ui.ctrl) mountGame(id);
      return;
    }
    const btn = e.target.closest('[data-sa-action]');
    if (btn && ui.root.contains(btn)) {
      btn.blur(); // keep Space/Enter routed to the Canvas games, never re-clicking a dock button
      onAction(btn.getAttribute('data-sa-action'));
    }
  }

  function onKey(e) {
    if (!ui.open) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  // ------------------------------------------------------------------------
  // Public API
  // ------------------------------------------------------------------------
  function resolveGame(gameOrOpts) {
    let id = null;
    if (typeof gameOrOpts === 'string') id = gameOrOpts;
    else if (gameOrOpts && typeof gameOrOpts === 'object') id = gameOrOpts.game || gameOrOpts.mode || null;
    if (id === 'tile-jam' || id === 'tile') id = 'tilejam';
    if (id === 'tuk-tuk' || id === 'tuktukrush') id = 'tuktuk';
    return GAME_IDS.includes(id) ? id : (GAME_IDS.includes(ui.game) ? ui.game : state.lastGame);
  }

  function open(gameOrOpts) {
    const gameId = resolveGame(gameOrOpts);
    getOverlay();
    if (!ui.built || !ui.root.querySelector('.sa-top')) buildShell();
    if (!ui.open) {
      ui.prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.classList.add('sa-lock');
      if (!ui.keyBound) {
        document.addEventListener('keydown', onKey, true);
        ui.keyBound = true;
      }
      try {
        const br = bridge();
        if (br && typeof br.stopAudio === 'function') br.stopAudio();
      } catch {
        // ignore
      }
      ui.overlay.classList.remove('hidden');
      ui.open = true;
      renderWallet(false);
      renderMute();
      mountGame(gameId);
      return;
    }
    if (gameId !== ui.game || !ui.ctrl) mountGame(gameId);
  }

  function close() {
    if (!ui.open) return;
    destroyActive();
    ui.open = false;
    if (ui.toastTimer) { clearTimeout(ui.toastTimer); ui.toastTimer = null; }
    if (ui.els.toast) ui.els.toast.className = 'sa-toast';
    if (ui.els.stage) ui.els.stage.innerHTML = '';
    if (ui.overlay) ui.overlay.classList.add('hidden');
    document.body.style.overflow = ui.prevOverflow || '';
    document.documentElement.classList.remove('sa-lock');
    if (ui.keyBound) {
      document.removeEventListener('keydown', onKey, true);
      ui.keyBound = false;
    }
    save({ immediate: true }); // emits khrapflow:connect-state for settings.connect sync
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
      game: ui.game,
      mode: ui.game,
      baht: state.baht,
      muted: state.muted,
      best: { ...state.best },
      plays: { ...state.plays },
      totalEarned: state.totalEarned,
      totalSpent: state.totalSpent,
      hud: ui.open ? { ...ui.hud } : null,
    };
  }

  const api = {
    open,
    close,
    isOpen,
    getStats,
    exportState,
    mergeRemoteState,
    spendBaht,
    getBaht,
    GAMES: GAME_IDS.slice(),
    STORAGE_KEY,
  };
  // Read-only QA hook (Playwright visual QA drives the active Canvas controller through this).
  Object.defineProperty(api, '_debug', {
    enumerable: false,
    value: Object.freeze({ controller: () => ui.ctrl, game: () => ui.game, hud: () => ({ ...ui.hud }) }),
  });
  window.KhrapFlowArcade = api;
  window.KhrapFlowConnect = api; // backward compatibility with app.js settings.connect sync
})();
