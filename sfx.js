/* ==========================================================================
   KhrapFlow — Pure Web Audio Micro-SFX & Tactile Haptics Engine
   - Zero external audio assets; 100% offline-capable
   - Dedicated AudioContext isolated from drill audioEl, VAD, and OLED Sleep
   - Graceful no-op before user gesture or when disabled in Settings
   ========================================================================== */

'use strict';

(() => {
  const PREFS_KEY = 'khrapflow_prefs_v1';
  let ctx = null;
  let enabled = true;
  let hapticsEnabled = true;

  // Hydrate initial toggles from shared KhrapFlow preferences if available
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (typeof p.sfxEnabled === 'boolean') enabled = p.sfxEnabled;
      if (typeof p.hapticsEnabled === 'boolean') hapticsEnabled = p.hapticsEnabled;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }

  function ensureContext() {
    if (!enabled) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function vibrate(pattern) {
    if (!hapticsEnabled) return;
    try {
      if (navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore on browsers without Vibration API support
    }
  }

  function playNote(ac, {
    freq = 440,
    endFreq = null,
    type = 'sine',
    startOffset = 0,
    duration = 0.14,
    gainPeak = 0.08,
    attack = 0.008,
  }) {
    try {
      const now = ac.currentTime + startOffset;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore scheduling failures before gesture unlock
    }
  }

  // Soft tactile woodblock tap
  function playTap() {
    vibrate(6);
    const ac = ensureContext();
    if (!ac) return;
    playNote(ac, {
      freq: 440,
      endFreq: 270,
      type: 'triangle',
      duration: 0.042,
      gainPeak: 0.05,
      attack: 0.004,
    });
  }

  // Ascending pentatonic pass chime — climbs in pitch with active combo!
  const PENTATONIC_PASS = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  function playPass(combo = 1) {
    const step = Math.max(0, Math.min(PENTATONIC_PASS.length - 1, Math.floor(Number(combo) || 1) - 1));
    vibrate(step >= 4 ? [12, 24, 14] : 12);
    const ac = ensureContext();
    if (!ac) return;
    const base = PENTATONIC_PASS[step];
    playNote(ac, { freq: base, type: 'triangle', startOffset: 0, duration: 0.13, gainPeak: 0.085 });
    playNote(ac, { freq: base * 1.25, type: 'sine', startOffset: 0.065, duration: 0.18, gainPeak: 0.075 });
  }

  // Warm soft low wooden thud on miss (never a harsh buzzer)
  function playMiss() {
    vibrate([22]);
    const ac = ensureContext();
    if (!ac) return;
    playNote(ac, {
      freq: 235,
      endFreq: 172,
      type: 'sine',
      startOffset: 0,
      duration: 0.19,
      gainPeak: 0.08,
      attack: 0.01,
    });
    playNote(ac, {
      freq: 175,
      endFreq: 145,
      type: 'triangle',
      startOffset: 0.08,
      duration: 0.18,
      gainPeak: 0.045,
      attack: 0.01,
    });
  }

  // Clear crisp chime cue (for Speed-Ramp "Echo now!" & call mission check-offs)
  function playToneChime() {
    vibrate(10);
    const ac = ensureContext();
    if (!ac) return;
    playNote(ac, { freq: 783.99, type: 'sine', startOffset: 0, duration: 0.18, gainPeak: 0.075 });
    playNote(ac, { freq: 1174.66, type: 'sine', startOffset: 0.04, duration: 0.22, gainPeak: 0.04 });
  }

  // Golden 3-note arpeggio for milestones (combo 3/5/10, mission goal check, Mystery Phrase, stamp unlock)
  function playMilestone() {
    vibrate([14, 34, 22]);
    const ac = ensureContext();
    if (!ac) return;
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((f, idx) => {
      playNote(ac, {
        freq: f,
        type: idx === notes.length - 1 ? 'sine' : 'triangle',
        startOffset: idx * 0.065,
        duration: 0.24,
        gainPeak: 0.075,
      });
    });
  }

  // Celebratory Daily Ring completion sparkle
  function playRingClose() {
    vibrate([16, 36, 24, 36, 32]);
    const ac = ensureContext();
    if (!ac) return;
    const chord = [523.25, 659.25, 783.99, 1174.66, 1567.98];
    chord.forEach((f, idx) => {
      playNote(ac, {
        freq: f,
        type: 'sine',
        startOffset: idx * 0.055,
        duration: 0.34,
        gainPeak: 0.07,
      });
    });
  }

  // Uplifting victory fanfare on Sprint Complete / Blitz PB
  function playSprintWin() {
    vibrate([16, 35, 16, 35, 42]);
    const ac = ensureContext();
    if (!ac) return;
    const fanfare = [
      { f: 523.25, t: 0.0, d: 0.16 },
      { f: 659.25, t: 0.08, d: 0.16 },
      { f: 783.99, t: 0.16, d: 0.18 },
      { f: 1046.5, t: 0.25, d: 0.36 },
      { f: 1318.51, t: 0.31, d: 0.38 },
    ];
    fanfare.forEach((n) => {
      playNote(ac, {
        freq: n.f,
        type: 'triangle',
        startOffset: n.t,
        duration: n.d,
        gainPeak: 0.078,
      });
    });
  }

  // Soft countdown tick for final 10 seconds of 60s Blitz
  function playCountdownTick(urgent = false) {
    if (urgent) vibrate(8);
    const ac = ensureContext();
    if (!ac) return;
    playNote(ac, {
      freq: urgent ? 840 : 540,
      endFreq: urgent ? 680 : 480,
      type: 'sine',
      duration: 0.045,
      gainPeak: urgent ? 0.055 : 0.035,
      attack: 0.004,
    });
  }

  function setEnabled(val) {
    enabled = Boolean(val);
  }

  function isEnabled() {
    return enabled;
  }

  function setHaptics(val) {
    hapticsEnabled = Boolean(val);
  }

  function isHapticsEnabled() {
    return hapticsEnabled;
  }

  window.KhrapFlowSFX = {
    playTap,
    playPass,
    playMiss,
    playToneChime,
    playMilestone,
    playRingClose,
    playSprintWin,
    playCountdownTick,
    vibrate,
    setEnabled,
    isEnabled,
    setHaptics,
    isHapticsEnabled,
  };
})();
