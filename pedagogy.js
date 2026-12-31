/* ==========================================================================
   KhrapFlow — Pedagogy & Learning Experience Engine
   - 5-Tone Melody Ribbon (3-line pitch staff + audio playhead + Web Audio pitch glide)
   - Interactive Lego Blocks (literal breakdown, Bangkok tips, mnemonics, cross-links,
     optional Gemini Fast AI Deep Memory Hook with full offline fallback)
   - 3-Step Speed-Ramp Shadowing Loop (0.8x Slow -> 1.0x Natural -> Echo Challenge)
   - Progressive Blur / Peek Scaffolding + Stage 2/3 "Peek 1st Block"
   - Smart Troublemaker Engine + 5-Tone Mastery Strip (storage: khrapflow_pedagogy_v1)
   - Adaptive Minimal-Pair Duel (10-round ear training weighted to weak tones)
   - Lego Sentence Builder Micro-Drill (word-order mastery for covered phrases)
   Zero secrets. Strictly male Bangkok Thai (ผม / ครับ). 100% offline-first.
   ========================================================================== */

'use strict';

(() => {
  const PEDAGOGY_KEY = 'khrapflow_pedagogy_v1';
  const GEMINI_SIDECAR_MODELS = ['gemini-helium', 'gemini-flash-latest', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const TONE_ORDER = ['mid', 'low', 'falling', 'high', 'rising'];
  const FEMALE_LEAK_RE = /(?:ค่ะ|คะ|นะคะ|ดิฉัน|หนู)/;
  const ASCII_IN_THAI_RE = /[A-Za-z0-9]/;

  function sanitizeRomanization(str) {
    if (window.__khrapflowBridge && typeof window.__khrapflowBridge.sanitizeRomanization === 'function') {
      return window.__khrapflowBridge.sanitizeRomanization(str);
    }
    if (!str) return '';
    let s = String(str).normalize('NFD');
    s = s.replace(/\u02D0/g, '');
    s = s.replace(/([\u0254\u0186])([\u0300\u0301\u0302\u030C]?)[\u0254\u0186]?([\u0300\u0301\u0302\u030C]?)([iy])/gi, (_, ch, t1, t2, end) => {
      const base = ch === '\u0186' ? 'O' : 'o';
      return `${base}${t1 || t2 || ''}${end}`;
    });
    s = s.replace(/([\u0254\u0186])([\u0300\u0301\u0302\u030C]?)[\u0254\u0186]?([\u0300\u0301\u0302\u030C]?)/g, (_, ch, t1, t2) => {
      const base = ch === '\u0186' ? 'A' : 'a';
      return `${base}${t1 || t2 || ''}w`;
    });
    s = s.replace(/([\u025B\u0190])([\u0300\u0301\u0302\u030C]?)[\u025B\u0190]?([\u0300\u0301\u0302\u030C]?)o/gi, (_, ch, t1, t2) => {
      const base = ch === '\u0190' ? 'A' : 'a';
      return `${base}${t1 || t2 || ''}ew`;
    });
    s = s.replace(/([\u025B\u0190])([\u0300\u0301\u0302\u030C]?)[\u025B\u0190]?([\u0300\u0301\u0302\u030C]?)/g, (_, ch, t1, t2) => {
      const base = ch === '\u0190' ? 'A' : 'a';
      return `${base}${t1 || t2 || ''}e`;
    });
    s = s.replace(/[\u026F\u0289\u0268]([\u0300\u0301\u0302\u030C]?)[\u026F\u0289\u0268]?([\u0300\u0301\u0302\u030C]?)a/gi, (_, t1, t2) => `e${t1 || t2 || ''}ua`);
    s = s.replace(/[\u026F\u0289\u0268]([\u0300\u0301\u0302\u030C]?)[\u026F\u0289\u0268]?([\u0300\u0301\u0302\u030C]?)/gi, (_, t1, t2) => `u${t1 || t2 || ''}e`);
    s = s.replace(/[\u0259\u0264]([\u0300\u0301\u0302\u030C]?)[\u0259\u0264]?([\u0300\u0301\u0302\u030C]?)/gi, (_, t1, t2) => `o${t1 || t2 || ''}e`);
    s = s
      .replace(/\u014A/g, 'Ng')
      .replace(/\u014B/g, 'ng')
      .replace(/\u0294/g, '')
      .replace(/\u019D/g, 'Y')
      .replace(/\u0272/g, 'y')
      .replace(/t\u0361?\u0255/g, 'ch')
      .replace(/\u0255/g, 'ch')
      .replace(/\u02B0/g, 'h');
    return s.normalize('NFC');
  }

  function getData() {
    return window.KhrapFlowPedagogyData || {
      TONE_PROFILES: {},
      LEGO_DICT: {},
      GLOSS_ALIGNMENT_OVERRIDES: {},
      TONE_CLIP_INDEX: {},
      MINIMAL_PAIR_DUELS: [],
      BUILDER_SAFE_DISTRACTORS: [],
      lookupLegoEntry: () => null,
    };
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeTone(tone) {
    const t = String(tone || 'mid').toLowerCase().trim();
    return TONE_ORDER.includes(t) ? t : 'mid';
  }

  function isSafeMaleThai(thaiStr) {
    if (!thaiStr) return false;
    const s = String(thaiStr).trim();
    if (!s) return false;
    return !FEMALE_LEAK_RE.test(s) && !ASCII_IN_THAI_RE.test(s);
  }

  // ========================================================================
  // 1. Persistence (khrapflow_pedagogy_v1 — zero impact on progress/Firestore)
  // ========================================================================

  function createDefaultState() {
    const toneStats = {};
    TONE_ORDER.forEach((t) => {
      toneStats[t] = { correct: 0, total: 0, confusedWith: {} };
    });
    return {
      version: 1,
      toneStats,
      phraseIssues: {},
      mnemonicsCache: {},
      duelStats: { sessions: 0, bestScore: 0, totalCorrect: 0, totalPlayed: 0 },
      builderStats: { solved: 0, perfect: 0 },
    };
  }

  function loadState() {
    const def = createDefaultState();
    try {
      const raw = localStorage.getItem(PEDAGOGY_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      const out = {
        ...def,
        ...parsed,
        toneStats: { ...def.toneStats },
        phraseIssues: (parsed.phraseIssues && typeof parsed.phraseIssues === 'object') ? parsed.phraseIssues : {},
        mnemonicsCache: (parsed.mnemonicsCache && typeof parsed.mnemonicsCache === 'object') ? parsed.mnemonicsCache : {},
        duelStats: { ...def.duelStats, ...(parsed.duelStats || {}) },
        builderStats: { ...def.builderStats, ...(parsed.builderStats || {}) },
      };
      TONE_ORDER.forEach((t) => {
        const src = parsed.toneStats && parsed.toneStats[t];
        if (src && typeof src === 'object') {
          out.toneStats[t] = {
            correct: Math.max(0, Number(src.correct) || 0),
            total: Math.max(0, Number(src.total) || 0),
            confusedWith: (src.confusedWith && typeof src.confusedWith === 'object') ? { ...src.confusedWith } : {},
          };
        }
      });
      return out;
    } catch {
      return def;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(PEDAGOGY_KEY, JSON.stringify(state));
    } catch {
      // Ignore private browsing / quota errors
    }
  }

  function exportState() {
    return loadState();
  }

  function mergeRemoteState(remote) {
    if (!remote || typeof remote !== 'object') return loadState();
    const local = loadState();
    TONE_ORDER.forEach((t) => {
      const ls = local.toneStats[t];
      const rs = remote.toneStats && remote.toneStats[t];
      if (!rs) return;
      if ((Number(rs.total) || 0) > ls.total) {
        local.toneStats[t] = {
          correct: Math.max(0, Number(rs.correct) || 0),
          total: Math.max(0, Number(rs.total) || 0),
          confusedWith: { ...(rs.confusedWith || {}) },
        };
      }
    });
    if (remote.mnemonicsCache && typeof remote.mnemonicsCache === 'object') {
      local.mnemonicsCache = { ...remote.mnemonicsCache, ...local.mnemonicsCache };
    }
    if (remote.duelStats && typeof remote.duelStats === 'object') {
      local.duelStats.bestScore = Math.max(local.duelStats.bestScore, Number(remote.duelStats.bestScore) || 0);
      local.duelStats.sessions = Math.max(local.duelStats.sessions, Number(remote.duelStats.sessions) || 0);
    }
    saveState(local);
    return local;
  }

  // ========================================================================
  // 2. Web Audio Pure Pitch-Contour Glide Synthesizer (Male F0: 110–185 Hz)
  //    Pure musical tone contour — zero speech synthesis, independent context
  // ========================================================================

  let synthCtx = null;
  let sweepToken = 0;

  function ensureSynthCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      if (!synthCtx || synthCtx.state === 'closed') {
        synthCtx = new AC();
      }
      if (synthCtx.state === 'suspended') {
        synthCtx.resume().catch(() => {});
      }
      return synthCtx;
    } catch {
      return null;
    }
  }

  function playToneGlide(toneKey, durationSec = 0.27) {
    const ctx = ensureSynthCtx();
    if (!ctx) return;
    const t = normalizeTone(toneKey);
    const profiles = getData().TONE_PROFILES;
    const prof = profiles[t] || { f0Points: [136, 134, 132] };
    const pts = Array.isArray(prof.f0Points) && prof.f0Points.length >= 2 ? prof.f0Points : [136, 134, 132];

    try {
      const now = ctx.currentTime + 0.01;
      const dur = Math.max(0.14, Math.min(0.6, Number(durationSec) || 0.27));

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(680, now);

      const scheduleCurve = (param, mult) => {
        param.setValueAtTime(pts[0] * mult, now);
        if (pts.length === 3) {
          param.exponentialRampToValueAtTime(Math.max(60, pts[1] * mult), now + dur * 0.44);
          param.exponentialRampToValueAtTime(Math.max(60, pts[2] * mult), now + dur);
        } else {
          param.exponentialRampToValueAtTime(Math.max(60, pts[pts.length - 1] * mult), now + dur);
        }
      };

      scheduleCurve(osc1.frequency, 1.0);
      scheduleCurve(osc2.frequency, 2.0);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.18, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
      gain.gain.setValueAtTime(0.15, now + Math.max(0.04, dur - 0.05));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc1.connect(lpf);
      osc2.connect(g2);
      g2.connect(lpf);
      lpf.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.02);
      osc2.stop(now + dur + 0.02);
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  function playPhraseMelodySweep(syllables, containerEl = null) {
    if (!Array.isArray(syllables) || syllables.length === 0) return;
    const myToken = ++sweepToken;
    let idx = 0;
    const step = () => {
      if (myToken !== sweepToken) return;
      if (idx >= syllables.length) {
        if (containerEl) {
          containerEl.querySelectorAll('.ped-syl-cell.is-playing').forEach((el) => el.classList.remove('is-playing'));
        }
        return;
      }
      const syl = syllables[idx];
      if (containerEl) {
        containerEl.querySelectorAll('.ped-syl-cell').forEach((el) => {
          el.classList.toggle('is-playing', Number(el.dataset.sylIdx) === idx);
        });
      }
      playToneGlide(syl && syl.tone, 0.24);
      idx += 1;
      setTimeout(step, 265);
    };
    step();
  }

  function playSoftEchoChime() {
    if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playToneChime === 'function') {
      try {
        window.KhrapFlowSFX.playToneChime();
        return;
      } catch {
        // Fallback to built-in soft chime
      }
    }
    const ctx = ensureSynthCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + 0.01;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {}
  }

  // ========================================================================
  // 3. 5-Tone Melody Ribbon (3-Line Staff SVG + Audio-Synced Playhead)
  // ========================================================================

  function renderToneStaffSvg(toneKey, width = 44, height = 28) {
    const t = normalizeTone(toneKey);
    const profiles = getData().TONE_PROFILES;
    const p = profiles[t] || {
      svgPath: 'M 4 14 L 40 14',
      startDot: [4, 14],
      endDot: [40, 14],
    };
    return `<svg class="ped-tone-svg" viewBox="0 0 44 28" width="${width}" height="${height}" fill="none" aria-hidden="true">
      <line x1="2" y1="6" x2="42" y2="6" class="ped-staff-line"/>
      <line x1="2" y1="14" x2="42" y2="14" class="ped-staff-line ped-staff-mid"/>
      <line x1="2" y1="22" x2="42" y2="22" class="ped-staff-line"/>
      <path d="${p.svgPath}" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${p.startDot[0]}" cy="${p.startDot[1]}" r="2.2" fill="currentColor" opacity="0.72"/>
      <circle cx="${p.endDot[0]}" cy="${p.endDot[1]}" r="2.6" fill="currentColor"/>
    </svg>`;
  }

  function matchAiSyllable(aiSyllables, sylText, idx) {
    if (!Array.isArray(aiSyllables) || aiSyllables.length === 0) return null;
    if (aiSyllables[idx] && aiSyllables[idx].text) {
      const aNorm = String(aiSyllables[idx].text).toLowerCase().trim();
      const sNorm = String(sylText || '').toLowerCase().trim();
      if (aNorm === sNorm || aiSyllables.length === idx + 1) return aiSyllables[idx];
    }
    const target = String(sylText || '').toLowerCase().trim();
    const byText = aiSyllables.find((a) => a && String(a.text || '').toLowerCase().trim() === target);
    return byText || aiSyllables[idx] || null;
  }

  /**
   * Renders the upgraded 5-Tone Melody Ribbon.
   * Accepts either a full `phrase` object OR a raw `syllables` array (drop-in for renderSyllableStrip).
   */
  function renderMelodyRibbon(phraseOrSyllables, opts = {}) {
    const isPhraseObj = phraseOrSyllables && !Array.isArray(phraseOrSyllables) && typeof phraseOrSyllables === 'object';
    const syllables = isPhraseObj
      ? (phraseOrSyllables.syllables || [])
      : (Array.isArray(phraseOrSyllables) ? phraseOrSyllables : []);
    if (!syllables.length) return '';

    const profiles = getData().TONE_PROFILES;
    const aiSyllables = Array.isArray(opts.aiSyllables) ? opts.aiSyllables : null;
    const blurred = Boolean(opts.blurred);
    const compact = Boolean(opts.compact);
    const phraseId = opts.phraseId || (isPhraseObj ? phraseOrSyllables.id : '') || '';
    const activeIndex = Number.isInteger(opts.activeIndex) ? opts.activeIndex : -1;

    const cellsHtml = syllables.map((s, idx) => {
      const t = normalizeTone(s.tone);
      const prof = profiles[t] || { label: t, shortLabel: t, mark: '─', pitchCue: '' };
      const aiMatch = matchAiSyllable(aiSyllables, s.text, idx);
      const aiStatusCls = aiMatch ? (aiMatch.status === 'fix' ? 'ai-fix' : 'ai-ok') : '';
      const aiBadge = aiMatch
        ? `<span class="ped-ai-dot ${aiMatch.status === 'fix' ? 'fix' : 'ok'}" title="${esc(aiMatch.note || '')}">${aiMatch.status === 'fix' ? '!' : '✓'}</span>`
        : '';
      const aiNoteAttr = aiMatch && aiMatch.note ? ` data-ai-note="${esc(aiMatch.note)}"` : '';
      const textCls = blurred ? 'ped-syl-text is-blurred' : 'ped-syl-text';

      return `<button type="button"
        class="ped-syl-cell tone-${t} ${aiStatusCls} ${idx === activeIndex ? 'is-playing' : ''}"
        data-syllable-tone="${t}"
        data-syl-idx="${idx}"
        data-syl-text="${esc(s.text)}"${aiNoteAttr}
        title="${esc(s.text)} — ${esc(prof.label)} tone: ${esc(prof.pitchCue)}"
        aria-label="${esc(s.text)}, ${esc(prof.label)} tone. Tap to hear pitch contour">
        ${aiBadge}
        <span class="${textCls}">${esc(s.text)}</span>
        ${renderToneStaffSvg(t, compact ? 36 : 44, compact ? 22 : 28)}
        <span class="ped-syl-meta">${esc(prof.mark)} ${esc(prof.shortLabel)}</span>
      </button>`;
    }).join('');

    if (compact) {
      return `<div class="ped-melody-ribbon is-compact" data-ped-ribbon="true" data-phrase-id="${esc(phraseId)}" aria-label="5-tone melody ribbon">
        <div class="ped-ribbon-track">${cellsHtml}</div>
      </div>`;
    }

    const encodedSyls = esc(JSON.stringify(syllables.map((s) => ({ text: s.text, tone: normalizeTone(s.tone) }))));
    return `<div class="ped-melody-ribbon" data-ped-ribbon="true" data-phrase-id="${esc(phraseId)}" data-syllables-json="${encodedSyls}" aria-label="5-tone pitch contour melody ribbon">
      <div class="ped-ribbon-head">
        <span class="ped-ribbon-title">🎵 5-Tone Melody <span class="ped-ribbon-sub">· tap any syllable for pitch</span></span>
        <button type="button" class="ped-hum-btn" data-hum-melody="true" title="Hear pure 5-tone pitch melody">Hum Melody</button>
      </div>
      <div class="ped-ribbon-staff-wrap">
        <div class="ped-staff-legend" aria-hidden="true"><span>H</span><span>M</span><span>L</span></div>
        <div class="ped-ribbon-track">${cellsHtml}</div>
      </div>
    </div>`;
  }

  const activePlayheadCleanups = new WeakMap();

  /**
   * Syncs active syllable highlight inside a melody ribbon with an HTMLAudioElement.
   */
  function syncRibbonPlayhead(containerEl, audioEl) {
    if (!containerEl || !audioEl) return () => {};
    const prev = activePlayheadCleanups.get(audioEl);
    if (typeof prev === 'function') prev();

    const clearHighlights = () => {
      containerEl.querySelectorAll('.ped-syl-cell.is-playing').forEach((el) => el.classList.remove('is-playing'));
    };

    const onTimeUpdate = () => {
      const cells = containerEl.querySelectorAll('.ped-syl-cell');
      if (!cells.length) return;
      const dur = audioEl.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      // Leave slight leading/trailing silence padding (8% start, 8% end) for natural speech alignment
      const frac = Math.max(0, Math.min(0.999, (audioEl.currentTime - dur * 0.05) / (dur * 0.88)));
      const activeIdx = Math.min(cells.length - 1, Math.floor(frac * cells.length));
      cells.forEach((el, i) => el.classList.toggle('is-playing', i === activeIdx));
    };

    const detach = () => {
      audioEl.removeEventListener('timeupdate', onTimeUpdate);
      audioEl.removeEventListener('ended', clearHighlights);
      audioEl.removeEventListener('pause', clearHighlights);
      clearHighlights();
    };

    audioEl.addEventListener('timeupdate', onTimeUpdate);
    audioEl.addEventListener('ended', clearHighlights);
    audioEl.addEventListener('pause', clearHighlights);
    activePlayheadCleanups.set(audioEl, detach);
    return detach;
  }

  // ========================================================================
  // 4. Interactive "Lego Blocks" Word Breakdown + Bangkok Street Tips + Mnemonics
  // ========================================================================

  function parsePhraseBlocks(phrase) {
    if (!phrase || typeof phrase !== 'object') return [];
    const data = getData();
    const syllables = Array.isArray(phrase.syllables) ? phrase.syllables : [];
    const override = phrase.id && data.GLOSS_ALIGNMENT_OVERRIDES[phrase.id];

    const rawBlocks = [];
    if (Array.isArray(override) && override.length > 0) {
      let sCursor = 0;
      for (const spec of override) {
        const count = Math.max(1, Number(spec.sylCount) || 1);
        const slice = syllables.slice(sCursor, sCursor + count);
        sCursor += count;
        rawBlocks.push({
          rom: spec.rom,
          gloss: spec.gloss,
          thai: isSafeMaleThai(spec.thai) ? spec.thai : '',
          syllables: slice,
        });
      }
    } else {
      const romWords = String(phrase.romanization || '').trim().split(/\s+/).filter(Boolean);
      const glossParts = String(phrase.literal_gloss || '').split('·').map((g) => g.trim()).filter(Boolean);

      let sCursor = 0;
      for (let i = 0; i < romWords.length; i += 1) {
        const rom = romWords[i];
        const expectedSyls = Math.max(1, rom.split('-').filter(Boolean).length);
        const remainingWords = romWords.length - i - 1;
        const maxTake = Math.max(1, syllables.length - sCursor - remainingWords);
        const take = i === romWords.length - 1
          ? Math.max(0, syllables.length - sCursor)
          : Math.min(expectedSyls, maxTake);
        const slice = syllables.slice(sCursor, sCursor + take);
        sCursor += take;

        let gloss = glossParts[i] || '';
        if (!gloss && i === romWords.length - 1 && glossParts.length > romWords.length) {
          gloss = glossParts.slice(i).join(' ');
        }
        rawBlocks.push({ rom, gloss, thai: '', syllables: slice });
      }
    }

    return rawBlocks.map((blk, idx) => {
      const dict = data.lookupLegoEntry(blk.rom);
      const primaryTone = (blk.syllables && blk.syllables[0])
        ? normalizeTone(blk.syllables[0].tone)
        : 'mid';
      const tones = (blk.syllables && blk.syllables.length)
        ? blk.syllables.map((s) => normalizeTone(s.tone))
        : [primaryTone];
      const safeThai = (blk.thai && isSafeMaleThai(blk.thai))
        ? blk.thai
        : (dict && isSafeMaleThai(dict.thai) ? dict.thai : '');

      return {
        index: idx,
        rom: blk.rom,
        gloss: blk.gloss || (dict ? dict.gloss : ''),
        thai: safeThai,
        role: dict ? dict.role : (blk.gloss && blk.gloss.startsWith('[') ? 'polite' : 'word'),
        why: dict ? dict.why : '',
        street_tip: dict ? dict.street_tip : '',
        mnemonic: dict ? dict.mnemonic : '',
        slot_pattern: dict ? dict.slot_pattern : '',
        hasDictEntry: Boolean(dict),
        primaryTone,
        tones,
        syllables: blk.syllables || [],
      };
    });
  }

  function findCrossLinkedPhrases(romWord, currentPhraseId, phraseMap, cardProgressMap) {
    if (!romWord || !phraseMap) return [];
    const target = String(romWord).toLowerCase().trim();
    if (!target || target === 'khráp') {
      // khráp appears in all 180 phrases — surface 3 diverse covered/core examples instead of scanning all
      const sample = [];
      for (const p of phraseMap.values()) {
        if (p.id === currentPhraseId) continue;
        const cov = Boolean(cardProgressMap && cardProgressMap[p.id] && cardProgressMap[p.id].covered);
        if (cov || sample.length < 3) sample.push({ phrase: p, covered: cov });
        if (sample.length >= 6) break;
      }
      return sample.sort((a, b) => Number(b.covered) - Number(a.covered)).slice(0, 3);
    }

    const matches = [];
    for (const p of phraseMap.values()) {
      if (!p || p.id === currentPhraseId) continue;
      const words = String(p.romanization || '').toLowerCase().split(/\s+/);
      if (words.includes(target)) {
        const covered = Boolean(cardProgressMap && cardProgressMap[p.id] && cardProgressMap[p.id].covered);
        matches.push({ phrase: p, covered });
      }
    }
    matches.sort((a, b) => Number(b.covered) - Number(a.covered));
    return matches;
  }

  function renderLegoBlockDrawer(block, phrase, opts = {}) {
    if (!block) return '';
    const phraseMap = opts.phraseMap || null;
    const cardProgressMap = opts.cardProgressMap || null;
    const profiles = getData().TONE_PROFILES;
    const toneBadges = block.tones.map((t) => {
      const p = profiles[t] || { label: t, mark: '─' };
      return `<button type="button" class="ped-mini-tone-pill tone-${t}" data-syllable-tone="${t}" title="Hear ${esc(p.label)} pitch">${esc(p.mark)} ${esc(p.label)}</button>`;
    }).join('');

    const allMatches = findCrossLinkedPhrases(block.rom, phrase.id, phraseMap, cardProgressMap);
    const totalMatches = block.rom.toLowerCase() === 'khráp'
      ? Math.max(0, (phraseMap ? phraseMap.size - 1 : 179))
      : allMatches.length;
    const topMatches = allMatches.slice(0, 3);

    const crossLinksHtml = topMatches.length > 0 ? `
      <div class="ped-crosslinks">
        <div class="ped-crosslinks-head">Also appears in <strong>${totalMatches}</strong> phrase${totalMatches === 1 ? '' : 's'}</div>
        <div class="ped-crosslinks-list">
          ${topMatches.map(({ phrase: mp, covered }) => {
            const audioUrl = mp.is_custom ? '' : `./audio/${mp.id}_nat.mp3`;
            return `<div class="ped-crosslink-row">
              <span class="ped-crosslink-dot ${covered ? 'covered' : ''}" title="${covered ? 'Covered' : 'Upcoming'}"></span>
              <div class="ped-crosslink-text">
                <span class="ped-crosslink-rom">${esc(mp.romanization)}</span>
                <span class="ped-crosslink-en">${esc(mp.english)}</span>
              </div>
              ${audioUrl ? `<button type="button" class="ped-crosslink-play" data-ped-quick-audio="${esc(audioUrl)}" data-ped-quick-thai="${esc(mp.thai)}" aria-label="Play ${esc(mp.english)}">▶</button>` : ''}
            </div>`;
          }).join('')}
        </div>
      </div>
    ` : '';

    return `<div class="ped-lego-drawer" data-lego-drawer="${block.index}">
      <div class="ped-drawer-top">
        <div class="ped-drawer-word-row">
          <span class="ped-drawer-rom">${esc(block.rom)}</span>
          ${block.thai ? `<span class="ped-drawer-thai" lang="th">${esc(block.thai)}</span>` : ''}
          <span class="ped-drawer-gloss">= ${esc(block.gloss || 'meaning')}</span>
        </div>
        <div class="ped-drawer-tones">${toneBadges}</div>
      </div>

      ${block.why ? `<div class="ped-drawer-line"><span class="ped-drawer-tag">Why Thai says it</span><span>${esc(block.why)}</span></div>` : ''}
      ${block.street_tip ? `<div class="ped-drawer-line"><span class="ped-drawer-tag tag-street">Bangkok Street</span><span>${esc(block.street_tip)}</span></div>` : ''}
      ${block.mnemonic ? `<div class="ped-drawer-line"><span class="ped-drawer-tag tag-hook">Memory Hook</span><span>${esc(block.mnemonic)}</span></div>` : ''}
      ${block.slot_pattern ? `<div class="ped-drawer-pattern"><span>Pattern:</span> <code>${esc(block.slot_pattern)}</code></div>` : ''}
      ${!block.hasDictEntry ? `<div class="ped-drawer-line"><span class="ped-drawer-tag">Chunk</span><span>Part of <strong>${esc(phrase.english)}</strong> — tap its tone pill above to lock in the melody.</span></div>` : ''}
      ${crossLinksHtml}
    </div>`;
  }

  /**
   * Renders interactive Lego Blocks word-by-word breakdown + Bangkok Street Tip + Deep Memory Hook.
   */
  function renderLegoBlocks(phrase, opts = {}) {
    if (!phrase || typeof phrase !== 'object') return '';
    const blocks = parsePhraseBlocks(phrase);
    if (!blocks.length) return '';

    const blurred = Boolean(opts.blurred);
    const showThai = Boolean(opts.showThai);
    const revealedSet = opts.revealedBlocks instanceof Set ? opts.revealedBlocks : new Set();
    const activeIdx = Number.isInteger(opts.activeBlockIdx) ? opts.activeBlockIdx : -1;
    const state = loadState();
    const cachedHook = phrase.id ? state.mnemonicsCache[phrase.id] : null;
    const loadingHook = Boolean(opts.loadingHook);

    const blocksHtml = blocks.map((blk) => {
      const isPeeked = !blurred || revealedSet.has(blk.index);
      const isSelected = blk.index === activeIdx;
      const barSegs = blk.tones.map((t) => `<span class="ped-tone-bar-seg tone-${t}"></span>`).join('');
      return `<button type="button"
        class="ped-lego-block ${isSelected ? 'active' : ''} ${blk.hasDictEntry ? 'has-insight' : ''} ${!isPeeked ? 'is-blurred-block' : ''}"
        data-lego-idx="${blk.index}"
        ${!isPeeked ? `data-peek-block="${blk.index}"` : ''}
        aria-expanded="${isSelected ? 'true' : 'false'}">
        <span class="ped-lego-tonebar" aria-hidden="true">${barSegs}</span>
        <span class="ped-lego-rom ${!isPeeked ? 'is-blurred' : ''}">${esc(blk.rom)}</span>
        ${showThai && blk.thai ? `<span class="ped-lego-thai" lang="th">${esc(blk.thai)}</span>` : ''}
        <span class="ped-lego-gloss">${esc(blk.gloss || '·')}</span>
      </button>`;
    }).join('');

    const activeBlock = activeIdx >= 0 && activeIdx < blocks.length ? blocks[activeIdx] : null;
    const drawerHtml = activeBlock ? renderLegoBlockDrawer(activeBlock, phrase, opts) : '';

    const hookBoxHtml = cachedHook
      ? `<div class="ped-deep-hook-box">
          <div class="ped-deep-hook-title">🧠 Sticky Memory Hook ${cachedHook.source === 'gemini' ? '<span class="ped-ai-tag">Gemini AI</span>' : '<span class="ped-ai-tag offline">Offline</span>'}</div>
          <p class="ped-deep-hook-text">${esc(cachedHook.memory_hook)}</p>
          ${cachedHook.word_order_why ? `<p class="ped-deep-hook-sub"><strong>Word order:</strong> ${esc(cachedHook.word_order_why)}</p>` : ''}
        </div>`
      : '';

    return `<div class="ped-lego-section" data-ped-lego-section="true" data-phrase-id="${esc(phrase.id || '')}">
      <div class="ped-lego-header">
        <span class="ped-lego-label">🧱 Lego Blocks <span class="ped-ribbon-sub">· ${blurred ? 'tap a block to peek & inspect' : 'tap any chunk to see why'}</span></span>
        <button type="button" class="ped-hook-trigger" data-ped-deep-hook="${esc(phrase.id || '')}" ${loadingHook ? 'disabled' : ''}>
          ${loadingHook ? '✨ Thinking…' : (cachedHook ? '✨ Refresh Hook' : '✨ Memory Hook')}
        </button>
      </div>
      <div class="ped-lego-grid">${blocksHtml}</div>
      ${drawerHtml}
      ${hookBoxHtml}
      ${phrase.usage_tip ? `<div class="ped-street-tip">
        <span class="ped-street-tip-lbl">🇹🇭 Bangkok Street Tip</span>
        <span class="ped-street-tip-txt">${esc(phrase.usage_tip)}</span>
      </div>` : ''}
    </div>`;
  }

  const DEEP_HOOK_SCHEMA = {
    type: 'object',
    properties: {
      memory_hook: { type: 'string' },
      word_order_why: { type: 'string' },
      bangkok_nuance: { type: 'string' },
    },
    required: ['memory_hook', 'word_order_why'],
  };

  function buildOfflineMnemonic(phrase) {
    const blocks = parsePhraseBlocks(phrase);
    const dictBlocks = blocks.filter((b) => b.hasDictEntry);
    const firstMnemonic = dictBlocks.find((b) => b.mnemonic);
    const orderText = blocks.map((b) => `${b.rom} (${b.gloss || '?'})`).join(' + ');
    const hook = firstMnemonic
      ? `${firstMnemonic.mnemonic} Then stack: ${blocks.map((b) => b.rom).join(' → ')}.`
      : `Hear the 5-tone melody first (${blocks.map((b) => `${b.rom}[${b.primaryTone}]`).join(' · ')}), then ride the rhythm into khráp!`;
    return {
      memory_hook: hook,
      word_order_why: orderText,
      bangkok_nuance: phrase.usage_tip || '',
      source: 'offline',
      createdAt: new Date().toISOString(),
    };
  }

  async function fetchGeminiDeepMnemonic(phrase, geminiBridgeFn = null) {
    if (!phrase || !phrase.id) return null;
    const state = loadState();
    const callFn = geminiBridgeFn || (window.__khrapflowBridge && window.__khrapflowBridge.callGeminiInteractionJson);
    const hasKey = Boolean(
      (window.__khrapflowBridge && typeof window.__khrapflowBridge.getGeminiKey === 'function' && window.__khrapflowBridge.getGeminiKey())
      || (typeof localStorage !== 'undefined' && localStorage.getItem('khrapflow_gemini_key'))
    );

    if (!callFn || !hasKey) {
      const offline = buildOfflineMnemonic(phrase);
      state.mnemonicsCache[phrase.id] = offline;
      saveState(state);
      return offline;
    }

    try {
      const prompt = [
        'Create a ultra-sticky, concise memory hook and Thai word-order explanation for a MALE learner of spoken Bangkok Thai.',
        `Phrase: "${phrase.romanization}" (${phrase.thai}) = "${phrase.english}"`,
        `Literal chunks: ${phrase.literal_gloss || ''}`,
        'STRICT RULES:',
        '1. Strictly male Bangkok Thai (ผม/ครับ) ONLY — zero female particles (ค่ะ, คะ, นะคะ, ดิฉัน, หนู).',
        '2. memory_hook: 1-2 punchy sentences (max 32 words) combining sound/imagery + tone shape so it sticks effortlessly.',
        '3. word_order_why: 1 short sentence (max 24 words) explaining why Thai orders these chunks this way.',
        '4. bangkok_nuance: 1 short practical Bangkok street tip (max 20 words).',
        '5. ROMANIZATION FORMAT: NEVER use IPA/Paiboon phonetic symbols (no open-o, epsilon, schwa, engma, glottal stop, or barred vowels). Use ONLY plain English letters a-z with standard tone accents (à á â ǎ), e.g. nói, nòi, khǎw, láew, ngoen, choen.',
      ].join('\n');

      const res = await callFn({
        models: GEMINI_SIDECAR_MODELS,
        input: [{ type: 'text', text: prompt }],
        schema: DEEP_HOOK_SCHEMA,
        thinkingLevel: 'low',
        temperature: 0.35,
      });

      if (res && res.memory_hook && !FEMALE_LEAK_RE.test(res.memory_hook + (res.word_order_why || ''))) {
        const entry = {
          memory_hook: sanitizeRomanization(String(res.memory_hook).trim()),
          word_order_why: sanitizeRomanization(String(res.word_order_why || '').trim()),
          bangkok_nuance: sanitizeRomanization(String(res.bangkok_nuance || '').trim()),
          source: 'gemini',
          createdAt: new Date().toISOString(),
        };
        state.mnemonicsCache[phrase.id] = entry;
        saveState(state);
        return entry;
      }
    } catch {
      // Graceful offline fallback
    }

    const fallback = buildOfflineMnemonic(phrase);
    state.mnemonicsCache[phrase.id] = fallback;
    saveState(state);
    return fallback;
  }

  // ========================================================================
  // 5. 3-Step Speed-Ramp Shadowing Loop (Slow 0.8x -> Natural 1.0x -> Echo)
  // ========================================================================

  let rampToken = 0;
  let rampTimer = null;
  let rampActive = false;
  let currentRampStep = 0; // 0 = idle, 1 = Slow, 2 = Natural, 3 = Echo

  function stopSpeedRampLoop() {
    rampToken += 1;
    rampActive = false;
    currentRampStep = 0;
    if (rampTimer) {
      clearTimeout(rampTimer);
      rampTimer = null;
    }
  }

  function isSpeedRampActive() {
    return rampActive;
  }

  function getSpeedRampStep() {
    return currentRampStep;
  }

  function renderSpeedRampStepper(step = currentRampStep) {
    if (!step) return '';
    const steps = [
      { id: 1, label: '1/3 🐢 Slow' },
      { id: 2, label: '2/3 ⚡ Natural' },
      { id: 3, label: '3/3 🎙️ Echo!' },
    ];
    return `<div class="ped-ramp-stepper" data-ped-ramp-stepper="true" aria-live="polite">
      ${steps.map((s) => `<span class="ped-ramp-step ${s.id === step ? 'active' : (s.id < step ? 'done' : '')}">${s.label}</span>`).join('')}
      <button type="button" class="ped-ramp-stop" data-stop-ramp="true" aria-label="Stop speed ramp">⏹</button>
    </div>`;
  }

  /**
   * Runs 0.8x Slow -> 420ms breath -> 1.0x Natural -> Soft Chime -> Echo Challenge.
   */
  function startSpeedRampLoop({
    slowUrl = '',
    natUrl = '',
    thai = '',
    triggerEl = null,
    playFn = null,
    onStep = null,
    onEchoReady = null,
    onComplete = null,
  } = {}) {
    stopSpeedRampLoop();
    const play = playFn || (window.__khrapflowBridge && window.__khrapflowBridge.playAudioUrl);
    if (typeof play !== 'function') return;

    const myToken = ++rampToken;
    rampActive = true;
    currentRampStep = 1;
    if (typeof onStep === 'function') onStep(1, '1/3 🐢 Slow (0.8×) — lock onto the tones');

    const firstUrl = slowUrl || natUrl;
    const secondUrl = natUrl || slowUrl;

    play(firstUrl, triggerEl, () => {
      if (myToken !== rampToken) return;
      rampTimer = setTimeout(() => {
        if (myToken !== rampToken) return;
        currentRampStep = 2;
        if (typeof onStep === 'function') onStep(2, '2/3 ⚡ Natural (1.0×) — feel Bangkok flow');

        play(secondUrl, triggerEl, () => {
          if (myToken !== rampToken) return;
          rampTimer = setTimeout(() => {
            if (myToken !== rampToken) return;
            currentRampStep = 3;
            playSoftEchoChime();
            if (typeof onStep === 'function') onStep(3, '3/3 🎙️ Your turn — echo aloud now!');
            if (typeof onEchoReady === 'function') {
              onEchoReady();
              rampActive = false;
              currentRampStep = 0;
              return;
            }
            // Fallback silent echo beat if no recorder callback provided
            rampTimer = setTimeout(() => {
              if (myToken !== rampToken) return;
              rampActive = false;
              currentRampStep = 0;
              if (typeof onComplete === 'function') onComplete();
            }, 2600);
          }, 320);
        }, thai, 0.96);
      }, 420);
    }, thai, 0.78);
  }

  // ========================================================================
  // 6. Progressive Blur / Peek Scaffolding & Speed Pill Helpers
  // ========================================================================

  const SPEED_STEPS = [0.75, 0.9, 1.0];

  function nextPlaybackSpeed(current) {
    const cur = Number(current) || 1.0;
    const idx = SPEED_STEPS.findIndex((s) => Math.abs(s - cur) < 0.04);
    if (idx < 0 || idx === SPEED_STEPS.length - 1) return SPEED_STEPS[0];
    return SPEED_STEPS[idx + 1];
  }

  function renderScaffoldControls({
    blurMode = 'off',
    playbackSpeed = 1.0,
    showBuilderBtn = false,
    builderActive = false,
  } = {}) {
    const modes = [
      { id: 'off', label: 'Clear' },
      { id: 'rom', label: 'Blur Rom' },
      { id: 'en', label: 'Blur En' },
    ];
    const speedLabel = `${Number(playbackSpeed || 1).toFixed(2).replace(/\.00$/, '.0').replace(/(\.\d)0$/, '$1')}×`;

    return `<div class="ped-scaffold-bar" aria-label="Learning scaffold controls">
      <div class="ped-blur-group" role="group" aria-label="Blur and peek mode">
        ${modes.map((m) => `<button type="button" class="ped-chip-btn ${blurMode === m.id ? 'active' : ''}" data-blur-mode="${m.id}">${m.label}</button>`).join('')}
      </div>
      <div class="ped-scaffold-right">
        <button type="button" class="ped-chip-btn ped-speed-chip" data-speed-rate="${esc(playbackSpeed)}" title="Cycle audio playback speed (0.75× / 0.9× / 1.0×)">⏱ ${speedLabel}</button>
        ${showBuilderBtn ? `<button type="button" class="ped-chip-btn ped-builder-chip ${builderActive ? 'active' : ''}" data-toggle-builder="true" title="Practice Thai word order with Lego Builder">🧩 Build</button>` : ''}
      </div>
    </div>`;
  }

  function renderStagePeekHint(phrase, { peekedFirst = false } = {}) {
    const blocks = parsePhraseBlocks(phrase);
    if (!blocks.length) return '';
    const first = blocks[0];
    if (peekedFirst) {
      return `<div class="ped-peek-first-box">
        <span class="ped-peek-first-tag">1st Block Peek</span>
        <span class="ped-peek-first-rom tone-${first.primaryTone}">${esc(first.rom)}…</span>
        ${first.gloss ? `<span class="ped-peek-first-gloss">(${esc(first.gloss)})</span>` : ''}
        <button type="button" class="ped-mini-tone-pill tone-${first.primaryTone}" data-syllable-tone="${first.primaryTone}" aria-label="Hear first block tone">🎵</button>
      </div>`;
    }
    return `<button type="button" class="ped-peek-first-btn" data-peek-first-block="true">👁 Peek 1st Block (hint)</button>`;
  }

  // ========================================================================
  // 7. Smart Troublemaker Engine & 5-Tone Mastery Strip
  // ========================================================================

  function recordToneOutcome({ expectedTone, heardTone = null, correct = true, phraseId = null, note = '' } = {}) {
    const exp = normalizeTone(expectedTone);
    const state = loadState();
    const stat = state.toneStats[exp] || { correct: 0, total: 0, confusedWith: {} };
    stat.total += 1;
    if (correct) {
      stat.correct += 1;
    } else if (heardTone) {
      const h = normalizeTone(heardTone);
      if (h !== exp || String(heardTone).toLowerCase() === 'unclear') {
        const key = TONE_ORDER.includes(String(heardTone).toLowerCase()) ? h : 'unclear';
        stat.confusedWith[key] = (Number(stat.confusedWith[key]) || 0) + 1;
      }
    }
    state.toneStats[exp] = stat;

    if (phraseId && !correct) {
      const prev = state.phraseIssues[phraseId] || { fixCount: 0, lastFixTones: [], lastFixNote: '', updatedAt: '' };
      prev.fixCount += 1;
      if (!prev.lastFixTones.includes(exp)) {
        prev.lastFixTones = [exp, ...prev.lastFixTones].slice(0, 3);
      }
      if (note) prev.lastFixNote = String(note).slice(0, 120);
      prev.updatedAt = new Date().toISOString();
      state.phraseIssues[phraseId] = prev;
    }

    saveState(state);
    return state;
  }

  function recordAiCoachSyllables(phrase, aiResult) {
    if (!phrase || !aiResult || !Array.isArray(aiResult.syllables)) return;
    const expectedSyls = Array.isArray(phrase.syllables) ? phrase.syllables : [];
    aiResult.syllables.forEach((s, idx) => {
      if (!s) return;
      const target = expectedSyls[idx] || expectedSyls.find((e) => e && String(e.text).toLowerCase() === String(s.text || '').toLowerCase());
      if (!target) return;
      recordToneOutcome({
        expectedTone: target.tone,
        heardTone: null,
        correct: s.status !== 'fix',
        phraseId: phrase.id,
        note: s.note || '',
      });
    });
  }

  function getToneMasterySummary() {
    const state = loadState();
    return TONE_ORDER.map((t) => {
      const s = state.toneStats[t] || { correct: 0, total: 0, confusedWith: {} };
      const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : null;
      // Laplace-smoothed score for sorting weakest first
      const smoothed = (s.correct + 1.5) / (s.total + 3.0);
      let topConfusion = null;
      let maxConf = 0;
      for (const [k, cnt] of Object.entries(s.confusedWith || {})) {
        if (cnt > maxConf) {
          maxConf = cnt;
          topConfusion = k;
        }
      }
      return {
        tone: t,
        correct: s.correct,
        total: s.total,
        pct,
        smoothed,
        topConfusion,
      };
    });
  }

  function getWeakestTones() {
    const list = getToneMasterySummary();
    return list.sort((a, b) => a.smoothed - b.smoothed);
  }

  function computeTroublemakerScore(phrase, cardProg) {
    if (!phrase) return 0;
    const prog = cardProg || {};
    let score = 0;

    score += (Number(prog.lapses) || 0) * 35;
    if (prog.last_rating === 'again') score += 32;
    else if (prog.last_rating === 'hard') score += 16;

    const aiScore = prog.last_ai_tone_score;
    if (aiScore !== null && aiScore !== undefined && Number.isFinite(Number(aiScore)) && Number(aiScore) < 8) {
      score += (10 - Number(aiScore)) * 6;
    }

    const avgMs = Number(prog.avg_response_ms) || Number(prog.last_response_ms) || 0;
    if (avgMs > 5500) {
      score += Math.min(20, Math.round((avgMs - 5000) / 300));
    }

    const state = loadState();
    const issue = state.phraseIssues[phrase.id];
    if (issue) {
      score += Math.min(28, (Number(issue.fixCount) || 0) * 7);
    }

    // Bonus if phrase contains one of learner's weakest tones (accuracy < 72%)
    const weakSet = new Set(
      getToneMasterySummary()
        .filter((x) => x.total >= 2 && x.pct !== null && x.pct < 72)
        .map((x) => x.tone)
    );
    if (weakSet.size > 0 && Array.isArray(phrase.syllables)) {
      const hits = phrase.syllables.filter((s) => weakSet.has(normalizeTone(s.tone))).length;
      score += Math.min(18, hits * 5);
    }

    return Math.round(score);
  }

  function getTroublemakerReason(phrase, cardProg) {
    if (!phrase) return '';
    const prog = cardProg || {};
    const state = loadState();
    const issue = state.phraseIssues[phrase.id];
    const parts = [];

    if (issue && Array.isArray(issue.lastFixTones) && issue.lastFixTones.length > 0) {
      const t = issue.lastFixTones[0];
      parts.push(`${t.charAt(0).toUpperCase() + t.slice(1)} tone drift`);
    }
    if (prog.last_ai_tone_score !== null && prog.last_ai_tone_score !== undefined && Number(prog.last_ai_tone_score) < 7) {
      parts.push(`AI tone ${prog.last_ai_tone_score}/10`);
    }
    if ((Number(prog.lapses) || 0) > 0) {
      const l = Number(prog.lapses);
      parts.push(`${l} lapse${l === 1 ? '' : 's'}`);
    }
    const avgMs = Number(prog.avg_response_ms) || 0;
    if (avgMs > 6500 && parts.length < 2) {
      parts.push(`Slow recall ${(avgMs / 1000).toFixed(1)}s`);
    }
    if (parts.length === 0) {
      if (prog.last_rating === 'again') parts.push('Missed last sprint');
      else if (prog.last_rating === 'hard') parts.push('Marked hard');
    }
    return parts.slice(0, 2).join(' · ');
  }

  function renderTroublemakerBadge(phrase, cardProg) {
    const reason = getTroublemakerReason(phrase, cardProg);
    if (!reason) return '';
    return `<div class="ped-trouble-badge" title="Why this phrase was prioritized for reinforcement">
      <span>🎯 Troublemaker:</span>
      <strong>${esc(reason)}</strong>
    </div>`;
  }

  function renderToneMasteryBar() {
    const summary = getToneMasterySummary();
    const profiles = getData().TONE_PROFILES;
    const practiced = summary.filter((s) => s.total > 0);
    const weakest = practiced.length > 0
      ? [...practiced].sort((a, b) => a.smoothed - b.smoothed)[0]
      : null;

    const focusChip = weakest && weakest.pct !== null && weakest.pct < 85
      ? `<span class="ped-mastery-focus tone-${weakest.tone}">Focus: ${esc((profiles[weakest.tone] || {}).label || weakest.tone)} (${weakest.pct}%)</span>`
      : `<span class="ped-mastery-focus">${practiced.length > 0 ? 'Balanced 5-Tone Ear' : 'Test your ear to track tones'}</span>`;

    const barsHtml = summary.map((s) => {
      const prof = profiles[s.tone] || { label: s.tone, mark: '─' };
      const pctText = s.pct !== null ? `${s.pct}%` : '—';
      const width = s.pct !== null ? Math.max(8, s.pct) : 0;
      const confHint = s.topConfusion && s.topConfusion !== 'unclear' ? `Often confused with ${s.topConfusion}` : `${s.correct}/${s.total} right`;
      return `<button type="button" class="ped-tm-col tone-${s.tone}" data-syllable-tone="${s.tone}" title="${esc(prof.label)}: ${esc(confHint)}">
        <div class="ped-tm-top">
          <span class="ped-tm-mark">${esc(prof.mark)}</span>
          <span class="ped-tm-name">${esc(prof.shortLabel || prof.label)}</span>
        </div>
        <div class="ped-tm-track"><div class="ped-tm-fill" style="width:${width}%"></div></div>
        <span class="ped-tm-pct">${pctText}</span>
      </button>`;
    }).join('');

    return `<div class="ped-tone-mastery" aria-label="5-tone accuracy mastery">
      <div class="ped-tm-head">
        <span class="ped-tm-title">5-Tone Ear Mastery</span>
        ${focusChip}
      </div>
      <div class="ped-tm-grid">${barsHtml}</div>
    </div>`;
  }

  // ========================================================================
  // 8. Adaptive Minimal-Pair Duel (10-Round Ear Training Mini-Game)
  // ========================================================================

  const duelState = {
    active: false,
    round: 0,
    totalRounds: 10,
    score: 0,
    streak: 0,
    bestStreak: 0,
    currentDuel: null,
    targetItem: null,
    answered: false,
    chosenId: null,
    lastDuelId: null,
    autoTimer: null,
    container: null,
    playClipFn: null,
  };

  function clearDuelTimer() {
    if (duelState.autoTimer) {
      clearTimeout(duelState.autoTimer);
      duelState.autoTimer = null;
    }
  }

  function pickAdaptiveDuel() {
    const data = getData();
    const duels = data.MINIMAL_PAIR_DUELS || [];
    if (!duels.length) return null;

    const weakestTones = getWeakestTones().slice(0, 2).map((x) => x.tone);
    const nonRepeat = duels.filter((d) => d.id !== duelState.lastDuelId);
    const pool = nonRepeat.length ? nonRepeat : duels;

    // 65% adaptive bias toward duels training the learner's weakest 2 tones
    const weakPool = pool.filter((d) => Array.isArray(d.tones) && d.tones.some((t) => weakestTones.includes(t)));
    const useWeak = weakPool.length > 0 && Math.random() < 0.65;
    const chosenPool = useWeak ? weakPool : pool;
    return chosenPool[Math.floor(Math.random() * chosenPool.length)];
  }

  function playDuelAudioItem(item, triggerEl = null, onEnded = null) {
    if (!item) return;
    if (typeof duelState.playClipFn === 'function') {
      duelState.playClipFn(item, triggerEl, onEnded);
      return;
    }
    if (window.__khrapflowBridge && typeof window.__khrapflowBridge.playAudioUrl === 'function') {
      window.__khrapflowBridge.playAudioUrl(item.audio, triggerEl, onEnded, item.thai, 0.92);
      return;
    }
    // Standalone fallback
    const a = new Audio(item.audio);
    if (triggerEl) triggerEl.classList.add('playing');
    a.onended = () => {
      if (triggerEl) triggerEl.classList.remove('playing');
      if (typeof onEnded === 'function') onEnded();
    };
    a.onerror = () => {
      if (triggerEl) triggerEl.classList.remove('playing');
      if (typeof onEnded === 'function') onEnded();
    };
    a.play().catch(() => {
      if (triggerEl) triggerEl.classList.remove('playing');
    });
  }

  function nextDuelRound() {
    clearDuelTimer();
    const data = getData();
    if (duelState.round >= duelState.totalRounds) {
      finishMinimalPairDuel();
      return;
    }
    const duel = pickAdaptiveDuel();
    if (!duel) return;

    const items = duel.itemIds.map((id) => data.TONE_CLIP_INDEX[id]).filter(Boolean);
    if (items.length < 2) return;

    const target = items[Math.floor(Math.random() * items.length)];
    duelState.currentDuel = { ...duel, items };
    duelState.lastDuelId = duel.id;
    duelState.targetItem = target;
    duelState.answered = false;
    duelState.chosenId = null;
    duelState.round += 1;

    paintMinimalPairDuel();

    setTimeout(() => {
      if (!duelState.active || duelState.targetItem !== target) return;
      const orb = duelState.container && duelState.container.querySelector('#btn-ped-duel-play');
      playDuelAudioItem(target, orb);
    }, 150);
  }

  function finishMinimalPairDuel() {
    clearDuelTimer();
    duelState.active = false;
    const state = loadState();
    state.duelStats.sessions += 1;
    state.duelStats.totalCorrect += duelState.score;
    state.duelStats.totalPlayed += duelState.totalRounds;
    const isNewBest = duelState.score > state.duelStats.bestScore;
    if (isNewBest) state.duelStats.bestScore = duelState.score;
    saveState(state);

    const xpEarned = Math.max(10, Math.round(10 + duelState.score * 2));
    if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.awardBonusXp === 'function') {
      try {
        window.KhrapFlowGamify.awardBonusXp(xpEarned, 'Tone Duel');
      } catch {}
    }
    if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playSprintWin === 'function') {
      try {
        window.KhrapFlowSFX.playSprintWin();
      } catch {}
    }

    if (!duelState.container) return;
    const acc = Math.round((duelState.score / Math.max(1, duelState.totalRounds)) * 100);
    const weakest = getWeakestTones()[0];
    duelState.container.innerHTML = `
      ${renderToneMasteryBar()}
      <div class="ped-duel-summary">
        <div class="ped-duel-trophy" aria-hidden="true">${acc >= 80 ? '🏆' : '🎯'}</div>
        <h3>Minimal-Pair Duel Complete!</h3>
        <p class="ped-duel-sub">${acc >= 80 ? 'Razor-sharp Bangkok ears!' : 'Every A/B contrast rewires your tonal ear.'}</p>
        <div class="ped-duel-metrics">
          <div class="ped-duel-metric"><strong>${duelState.score}/${duelState.totalRounds}</strong><span>Accuracy (${acc}%)</span></div>
          <div class="ped-duel-metric"><strong>🔥 ${duelState.bestStreak}</strong><span>Best Streak</span></div>
          <div class="ped-duel-metric"><strong>+${xpEarned} XP</strong><span>${isNewBest ? 'New Best!' : `PB ${state.duelStats.bestScore}/10`}</span></div>
        </div>
        ${weakest && weakest.total > 0 ? `<p class="ped-duel-focus-note">Next focus: <strong>${esc(weakest.tone.toUpperCase())}</strong> tone (${weakest.pct ?? 0}% accuracy)</p>` : ''}
        <button type="button" class="btn-primary btn-full" data-ped-duel-restart="true">⚡ Play Another 10-Round Duel</button>
      </div>
    `;
  }

  function handleDuelChoice(itemId) {
    if (!duelState.active || duelState.answered || !duelState.targetItem || !duelState.currentDuel) return;
    const chosen = duelState.currentDuel.items.find((it) => it.id === itemId);
    if (!chosen) return;

    const target = duelState.targetItem;
    const isCorrect = chosen.id === target.id;
    duelState.answered = true;
    duelState.chosenId = chosen.id;

    recordToneOutcome({
      expectedTone: target.tone,
      heardTone: isCorrect ? target.tone : chosen.tone,
      correct: isCorrect,
    });

    if (isCorrect) {
      duelState.score += 1;
      duelState.streak += 1;
      if (duelState.streak > duelState.bestStreak) duelState.bestStreak = duelState.streak;
      if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playPass === 'function') {
        try { window.KhrapFlowSFX.playPass(duelState.streak); } catch {}
      }
      paintMinimalPairDuel();
      duelState.autoTimer = setTimeout(() => {
        if (duelState.active) nextDuelRound();
      }, 950);
    } else {
      duelState.streak = 0;
      if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playMiss === 'function') {
        try { window.KhrapFlowSFX.playMiss(); } catch {}
      }
      paintMinimalPairDuel();
      // Auto A/B replay: play what you picked -> pause -> play what actually played!
      duelState.autoTimer = setTimeout(() => {
        if (!duelState.active || duelState.targetItem !== target) return;
        playDuelAudioItem(chosen, null, () => {
          setTimeout(() => {
            if (duelState.active && duelState.targetItem === target) {
              playDuelAudioItem(target, duelState.container && duelState.container.querySelector('#btn-ped-duel-play'));
            }
          }, 340);
        });
      }, 240);
    }
  }

  function paintMinimalPairDuel() {
    if (!duelState.container || !duelState.currentDuel || !duelState.targetItem) return;
    const duel = duelState.currentDuel;
    const target = duelState.targetItem;
    const isRight = duelState.answered && duelState.chosenId === target.id;
    const chosenItem = duel.items.find((it) => it.id === duelState.chosenId);
    const profiles = getData().TONE_PROFILES;

    const cardsHtml = duel.items.map((it) => {
      const prof = profiles[it.tone] || { label: it.tone, mark: '─' };
      let cls = `ped-duel-choice tone-${it.tone}`;
      if (duelState.answered) {
        if (it.id === target.id) cls += ' is-correct';
        else if (it.id === duelState.chosenId) cls += ' is-wrong';
        else cls += ' is-dimmed';
      }
      return `<button type="button" class="${cls}" data-ped-duel-choice="${esc(it.id)}" ${duelState.answered ? 'disabled' : ''}>
        <div class="ped-duel-choice-svg">${renderToneStaffSvg(it.tone, 42, 26)}</div>
        <div class="ped-duel-choice-body">
          <span class="ped-duel-choice-rom">${esc(it.rom)} <span class="ped-duel-choice-thai" lang="th">${esc(it.thai)}</span></span>
          <span class="ped-duel-choice-en">${esc(it.en)}</span>
        </div>
        <span class="ped-duel-tone-tag tone-${it.tone}">${esc(prof.mark)} ${esc(prof.label)}</span>
      </button>`;
    }).join('');

    const abCompareHtml = duelState.answered && !isRight && chosenItem ? `
      <div class="ped-duel-feedback">
        <p class="ped-duel-tip">💡 ${esc(duel.tip)}</p>
        <div class="ped-duel-ab-row">
          <button type="button" class="speed-btn" data-ped-duel-ab="true">🔁 Hear ${esc(chosenItem.rom)} vs ${esc(target.rom)}</button>
          <button type="button" class="btn-primary" data-ped-duel-next="true">Next Round →</button>
        </div>
      </div>
    ` : (duelState.answered && isRight ? `
      <div class="ped-duel-feedback is-ok">✅ Spot on! <strong>${esc(target.rom)}</strong> (${esc(target.tone)} tone — “${esc(target.en)}”)</div>
    ` : '');

    duelState.container.innerHTML = `
      ${renderToneMasteryBar()}
      <div class="ped-duel-card">
        <div class="ped-duel-head">
          <span class="ped-duel-round">Round ${duelState.round} / ${duelState.totalRounds}</span>
          <span class="ped-duel-title">${esc(duel.title)}</span>
          <span class="ped-duel-streak">🔥 ${duelState.streak}</span>
        </div>
        <div class="ped-duel-audio-row">
          <button type="button" id="btn-ped-duel-play" class="audio-orb ped-duel-orb" data-ped-duel-replay="true" aria-label="Play minimal pair clip">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
            </svg>
          </button>
          <p class="ped-duel-prompt">${duelState.answered ? (isRight ? 'Clean ear reflex!' : `Target was ${target.rom} (${target.tone})`) : 'Tap the exact word & tone you heard'}</p>
        </div>
        <div class="ped-duel-choices">${cardsHtml}</div>
        ${abCompareHtml}
      </div>
    `;
  }

  function renderMinimalPairDuel(containerEl, opts = {}) {
    if (!containerEl) return;
    clearDuelTimer();
    duelState.container = containerEl;
    duelState.playClipFn = typeof opts.playToneClipFn === 'function' ? opts.playToneClipFn : null;
    duelState.active = true;
    duelState.round = 0;
    duelState.totalRounds = Math.max(5, Math.min(15, Number(opts.rounds) || 10));
    duelState.score = 0;
    duelState.streak = 0;
    duelState.bestStreak = 0;
    duelState.lastDuelId = null;

    if (!containerEl.dataset.pedDuelBound) {
      containerEl.dataset.pedDuelBound = '1';
      containerEl.addEventListener('click', (e) => {
        const sylBtn = e.target.closest('[data-syllable-tone]');
        if (sylBtn) {
          playToneGlide(sylBtn.dataset.syllableTone);
          return;
        }
        if (e.target.closest('[data-ped-duel-restart]')) {
          renderMinimalPairDuel(containerEl, opts);
          return;
        }
        if (e.target.closest('[data-ped-duel-replay]')) {
          if (duelState.targetItem) {
            playDuelAudioItem(duelState.targetItem, e.target.closest('[data-ped-duel-replay]'));
          }
          return;
        }
        if (e.target.closest('[data-ped-duel-ab]')) {
          const chosen = duelState.currentDuel && duelState.currentDuel.items.find((it) => it.id === duelState.chosenId);
          const target = duelState.targetItem;
          if (chosen && target) {
            playDuelAudioItem(chosen, null, () => {
              setTimeout(() => playDuelAudioItem(target), 350);
            });
          }
          return;
        }
        if (e.target.closest('[data-ped-duel-next]')) {
          nextDuelRound();
          return;
        }
        const choiceBtn = e.target.closest('[data-ped-duel-choice]');
        if (choiceBtn && !choiceBtn.disabled) {
          handleDuelChoice(choiceBtn.dataset.pedDuelChoice);
        }
      });
    }

    nextDuelRound();
  }

  function stopMinimalPairDuel() {
    clearDuelTimer();
    duelState.active = false;
  }

  // ========================================================================
  // 9. Lego Sentence Builder Micro-Drill (Thai Word-Order Active Assembly)
  // ========================================================================

  function shuffle(arr) {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function pickMaleDistractorBlock(targetBlocks, modulePhrases = []) {
    const usedRoms = new Set(targetBlocks.map((b) => b.rom.toLowerCase()));
    // Try pulling a real block from a sibling phrase in the same module (strictly male-safe!)
    const candidates = [];
    for (const p of modulePhrases || []) {
      if (!p || !isSafeMaleThai(p.thai)) continue;
      const blks = parsePhraseBlocks(p);
      for (const b of blks) {
        const key = b.rom.toLowerCase();
        if (!usedRoms.has(key) && key !== 'khráp' && !FEMALE_LEAK_RE.test(b.thai || '')) {
          candidates.push(b);
        }
      }
    }
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      return { rom: pick.rom, gloss: pick.gloss, thai: pick.thai, primaryTone: pick.primaryTone, isDistractor: true };
    }
    const fallbacks = (getData().BUILDER_SAFE_DISTRACTORS || []).filter((d) => !usedRoms.has(d.rom.toLowerCase()));
    const fb = fallbacks[Math.floor(Math.random() * fallbacks.length)] || { rom: 'kàwn', gloss: 'first', thai: 'ก่อน', tone: 'low' };
    return { rom: fb.rom, gloss: fb.gloss, thai: fb.thai, primaryTone: fb.tone || 'mid', isDistractor: true };
  }

  /**
   * Renders an interactive Lego Sentence Builder micro-drill inside `containerEl`.
   */
  function renderSentenceBuilder(containerEl, phrase, opts = {}) {
    if (!containerEl || !phrase) return;
    const targetBlocks = parsePhraseBlocks(phrase);
    if (targetBlocks.length < 2) {
      containerEl.innerHTML = `<div class="ped-builder-card"><p class="ped-builder-note">This short phrase is already 1 solid chunk — echo it directly!</p></div>`;
      return;
    }

    const distractor = opts.includeDistractor !== false
      ? pickMaleDistractorBlock(targetBlocks, opts.modulePhrases || [])
      : null;

    const bankItems = shuffle([
      ...targetBlocks.map((b, i) => ({
        uid: `t_${i}`,
        rom: b.rom,
        gloss: b.gloss,
        thai: b.thai,
        primaryTone: b.primaryTone,
        isDistractor: false,
      })),
      ...(distractor ? [{ uid: 'd_0', ...distractor }] : []),
    ]);

    const bState = {
      placedUids: [],
      solved: false,
      attempts: 0,
      usedHint: false,
      errorShake: false,
    };

    const paint = () => {
      const placedObjs = bState.placedUids.map((uid) => bankItems.find((x) => x.uid === uid)).filter(Boolean);
      const placedSet = new Set(bState.placedUids);

      const slotsHtml = placedObjs.length > 0
        ? placedObjs.map((it, idx) => `<button type="button" class="ped-b-chip placed tone-${it.primaryTone}" data-b-remove="${idx}" ${bState.solved ? 'disabled' : ''}>
            <span class="ped-b-rom">${esc(it.rom)}</span>
            <span class="ped-b-gloss">${esc(it.gloss || '')}</span>
          </button>`).join('')
        : `<span class="ped-b-placeholder">Tap Lego blocks below in Thai word order…</span>`;

      const bankHtml = bankItems.map((it) => {
        const used = placedSet.has(it.uid);
        return `<button type="button" class="ped-b-chip bank tone-${it.primaryTone} ${used ? 'is-used' : ''}" data-b-pick="${esc(it.uid)}" ${used || bState.solved ? 'disabled' : ''}>
          <span class="ped-b-rom">${esc(it.rom)}</span>
          <span class="ped-b-gloss">${esc(it.gloss || '')}</span>
        </button>`;
      }).join('');

      containerEl.innerHTML = `<div class="ped-builder-card ${bState.solved ? 'is-solved' : ''}">
        <div class="ped-builder-head">
          <span class="ped-builder-eyebrow">🧩 Lego Word-Order Builder</span>
          <span class="ped-builder-count">${bState.placedUids.length} / ${targetBlocks.length}</span>
        </div>
        <p class="ped-builder-prompt">Build: <strong>“${esc(phrase.english)}”</strong></p>
        <div class="ped-builder-tray ${bState.errorShake ? 'is-shake' : ''}">${slotsHtml}</div>
        ${bState.solved ? `
          <div class="ped-builder-win">
            <span>✅ Natural Bangkok word order!</span>
            <span class="ped-builder-win-rom">${esc(phrase.romanization)}</span>
          </div>
        ` : `
          <div class="ped-builder-bank">${bankHtml}</div>
          <div class="ped-builder-actions">
            <button type="button" class="ped-chip-btn" data-b-clear="true" ${bState.placedUids.length === 0 ? 'disabled' : ''}>Reset</button>
            <button type="button" class="ped-chip-btn" data-b-hint="true">💡 Next Block</button>
            <button type="button" class="btn-primary ped-b-check" data-b-check="true" ${bState.placedUids.length !== targetBlocks.length ? 'disabled' : ''}>Check Order</button>
          </div>
        `}
      </div>`;
    };

    const checkSolution = () => {
      bState.attempts += 1;
      const placedRoms = bState.placedUids
        .map((uid) => bankItems.find((x) => x.uid === uid))
        .filter(Boolean)
        .map((x) => x.rom.toLowerCase());
      const expectedRoms = targetBlocks.map((b) => b.rom.toLowerCase());
      const isMatch = placedRoms.length === expectedRoms.length && placedRoms.every((r, i) => r === expectedRoms[i]);

      if (isMatch) {
        bState.solved = true;
        bState.errorShake = false;
        const st = loadState();
        st.builderStats.solved += 1;
        if (bState.attempts === 1 && !bState.usedHint) st.builderStats.perfect += 1;
        saveState(st);

        if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playPass === 'function') {
          try { window.KhrapFlowSFX.playPass(2); } catch {}
        }
        if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.awardBonusXp === 'function') {
          try { window.KhrapFlowGamify.awardBonusXp(10, 'Lego Builder'); } catch {}
        }
        const audioUrl = phrase.is_custom ? '' : `./audio/${phrase.id}_nat.mp3`;
        const playFn = opts.playAudioFn || (window.__khrapflowBridge && window.__khrapflowBridge.playAudioUrl);
        if (typeof playFn === 'function') {
          playFn(audioUrl, null, null, phrase.thai, 0.94);
        }
        paint();
        if (typeof opts.onComplete === 'function') {
          opts.onComplete({ perfect: bState.attempts === 1 && !bState.usedHint, attempts: bState.attempts });
        }
      } else {
        bState.errorShake = true;
        if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playMiss === 'function') {
          try { window.KhrapFlowSFX.playMiss(); } catch {}
        }
        paint();
        setTimeout(() => {
          bState.errorShake = false;
          const tray = containerEl.querySelector('.ped-builder-tray');
          if (tray) tray.classList.remove('is-shake');
        }, 420);
      }
    };

    const onClick = (e) => {
      if (bState.solved) return;
      const pick = e.target.closest('[data-b-pick]');
      if (pick && !pick.disabled) {
        const uid = pick.dataset.bPick;
        const item = bankItems.find((x) => x.uid === uid);
        if (item && bState.placedUids.length < targetBlocks.length) {
          bState.placedUids.push(uid);
          playToneGlide(item.primaryTone, 0.2);
          if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playTap === 'function') {
            try { window.KhrapFlowSFX.playTap(); } catch {}
          }
          paint();
        }
        return;
      }
      const rem = e.target.closest('[data-b-remove]');
      if (rem && !rem.disabled) {
        const idx = Number(rem.dataset.bRemove);
        if (idx >= 0 && idx < bState.placedUids.length) {
          bState.placedUids.splice(idx, 1);
          paint();
        }
        return;
      }
      if (e.target.closest('[data-b-clear]')) {
        bState.placedUids = [];
        paint();
        return;
      }
      if (e.target.closest('[data-b-hint]')) {
        bState.usedHint = true;
        // Trim any incorrect prefix first, then place the next right block
        const cleanPrefix = [];
        for (let i = 0; i < bState.placedUids.length; i += 1) {
          const item = bankItems.find((x) => x.uid === bState.placedUids[i]);
          if (item && item.rom.toLowerCase() === targetBlocks[i].rom.toLowerCase()) {
            cleanPrefix.push(bState.placedUids[i]);
          } else {
            break;
          }
        }
        const nextIdx = cleanPrefix.length;
        if (nextIdx < targetBlocks.length) {
          const wantRom = targetBlocks[nextIdx].rom.toLowerCase();
          const match = bankItems.find((x) => !cleanPrefix.includes(x.uid) && x.rom.toLowerCase() === wantRom);
          if (match) {
            cleanPrefix.push(match.uid);
            playToneGlide(match.primaryTone, 0.22);
          }
        }
        bState.placedUids = cleanPrefix;
        paint();
        return;
      }
      if (e.target.closest('[data-b-check]')) {
        checkSolution();
      }
    };

    if (containerEl._pedBuilderHandler) {
      containerEl.removeEventListener('click', containerEl._pedBuilderHandler);
    }
    containerEl._pedBuilderHandler = onClick;
    containerEl.addEventListener('click', onClick);
    paint();
  }

  // ========================================================================
  // 10. Unified Event Delegation Helper for Integrator (`app.js`)
  // ========================================================================

  /**
   * Handles pedagogy widget taps inside `#session-stage` or any card container.
   * Returns `true` if the click was handled by KhrapFlowPedagogy, `false` otherwise.
   *
   * Supported context callbacks:
   * - `phrase`, `cardState`, `phraseMap`, `cardProgressMap`, `audioEl`
   * - `onReRender()`
   * - `onBlurModeChange(mode)`
   * - `onSpeedChange(rate)`
   * - `onToggleBuilder()`
   * - `onPeekFirstBlock()`
   * - `onPlayQuickAudio(url, btn, thai)`
   * - `callGeminiInteractionJson(opts)`
   */
  function handleInteraction(event, ctx = {}) {
    const target = event && event.target;
    if (!target || typeof target.closest !== 'function') return false;
    const isRec = Boolean(ctx.isRecording);
    const guardRec = (muteMs = 550) => {
      if (isRec && typeof ctx.onUiHintDuringRec === 'function') {
        ctx.onUiHintDuringRec(muteMs);
      }
    };

    // 1. Tap individual syllable pill -> play pitch contour glide
    const sylBtn = target.closest('[data-syllable-tone]');
    if (sylBtn) {
      if (isRec) guardRec(650);
      playToneGlide(sylBtn.dataset.syllableTone, 0.27);
      sylBtn.classList.add('is-pulsing');
      setTimeout(() => sylBtn.classList.remove('is-pulsing'), 300);
      return true;
    }

    // 2. Tap "Hum Melody" -> sweep full phrase tone melody
    const humBtn = target.closest('[data-hum-melody]');
    if (humBtn) {
      const ribbon = humBtn.closest('[data-ped-ribbon]');
      let syls = (ctx.phrase && ctx.phrase.syllables) || [];
      if (!syls.length && ribbon && ribbon.dataset.syllablesJson) {
        try { syls = JSON.parse(ribbon.dataset.syllablesJson); } catch {}
      }
      if (isRec) guardRec(Math.max(900, (syls.length || 3) * 320 + 450));
      playPhraseMelodySweep(syls, ribbon);
      return true;
    }

    // 3. Stop Speed-Ramp stepper
    if (target.closest('[data-stop-ramp]')) {
      stopSpeedRampLoop();
      if (window.__khrapflowBridge && typeof window.__khrapflowBridge.stopAudio === 'function') {
        window.__khrapflowBridge.stopAudio();
      }
      if (typeof ctx.onReRender === 'function') ctx.onReRender();
      return true;
    }

    // 4. Tap Lego Block -> Peek if blurred, toggle inline insight drawer
    const legoBtn = target.closest('[data-lego-idx], [data-peek-block]');
    if (legoBtn) {
      if (isRec) guardRec(550);
      const idx = Number(legoBtn.dataset.legoIdx ?? legoBtn.dataset.peekBlock);
      const cs = ctx.cardState;
      if (cs) {
        if (!(cs.revealedBlocks instanceof Set)) cs.revealedBlocks = new Set();
        const wasBlurred = legoBtn.hasAttribute('data-peek-block');
        if (wasBlurred) {
          cs.revealedBlocks.add(idx);
          cs.activeLegoIdx = idx;
        } else {
          cs.activeLegoIdx = cs.activeLegoIdx === idx ? -1 : idx;
        }
      }
      if (!isRec && ctx.phrase) {
        const blocks = parsePhraseBlocks(ctx.phrase);
        if (blocks[idx]) playToneGlide(blocks[idx].primaryTone, 0.22);
      }
      if (typeof ctx.onReRender === 'function') ctx.onReRender();
      return true;
    }

    // 5. Tap "✨ Memory Hook" -> fetch & cache Gemini Fast AI (or offline) hook
    const hookBtn = target.closest('[data-ped-deep-hook]');
    if (hookBtn && ctx.phrase) {
      if (isRec) guardRec(550);
      const cs = ctx.cardState;
      if (cs) cs.loadingDeepHook = true;
      if (typeof ctx.onReRender === 'function') ctx.onReRender();
      fetchGeminiDeepMnemonic(ctx.phrase, ctx.callGeminiInteractionJson).finally(() => {
        if (cs) cs.loadingDeepHook = false;
        if (typeof ctx.onReRender === 'function') ctx.onReRender();
      });
      return true;
    }

    // 6. Tap cross-linked phrase quick audio
    const quickAudioBtn = target.closest('[data-ped-quick-audio]');
    if (quickAudioBtn) {
      const url = quickAudioBtn.dataset.pedQuickAudio || '';
      const thai = quickAudioBtn.dataset.pedQuickThai || '';
      if (typeof ctx.onPlayQuickAudio === 'function') {
        ctx.onPlayQuickAudio(url, quickAudioBtn, thai);
      } else if (window.__khrapflowBridge && typeof window.__khrapflowBridge.playAudioUrl === 'function') {
        window.__khrapflowBridge.playAudioUrl(url, quickAudioBtn, null, thai, 0.94);
      }
      return true;
    }

    // 7. Progressive Stage 2/3 "Peek 1st Block" (counts as hint for zero-hint Sleep Pass 2 gate)
    if (target.closest('[data-peek-first-block]')) {
      if (isRec) guardRec(550);
      if (ctx.cardState) ctx.cardState.peekedFirstBlock = true;
      if (!isRec && ctx.phrase) {
        const blks = parsePhraseBlocks(ctx.phrase);
        if (blks[0]) playToneGlide(blks[0].primaryTone, 0.24);
      }
      if (typeof ctx.onPeekFirstBlock === 'function') ctx.onPeekFirstBlock();
      else if (typeof ctx.onReRender === 'function') ctx.onReRender();
      return true;
    }

    // 8. Blur Mode chip (`Clear | Blur Rom | Blur En`)
    const blurBtn = target.closest('[data-blur-mode]');
    if (blurBtn) {
      if (isRec) guardRec(550);
      const mode = blurBtn.dataset.blurMode || 'off';
      if (ctx.cardState) ctx.cardState.revealedBlocks = new Set();
      if (typeof ctx.onBlurModeChange === 'function') ctx.onBlurModeChange(mode);
      return true;
    }

    // 9. Audio Speed cycle chip (`0.75x / 0.9x / 1.0x`)
    const speedBtn = target.closest('[data-speed-rate]');
    if (speedBtn) {
      if (isRec) guardRec(550);
      const next = nextPlaybackSpeed(speedBtn.dataset.speedRate);
      if (typeof ctx.onSpeedChange === 'function') ctx.onSpeedChange(next);
      return true;
    }

    // 10. Toggle inline Lego Sentence Builder
    if (target.closest('[data-toggle-builder]')) {
      if (isRec) guardRec(550);
      if (typeof ctx.onToggleBuilder === 'function') ctx.onToggleBuilder();
      return true;
    }

    return false;
  }

  // Public API
  window.KhrapFlowPedagogy = {
    STORAGE_KEY: PEDAGOGY_KEY,
    // 5-Tone Melody Ribbon & Pitch Glide
    renderToneStaffSvg,
    renderMelodyRibbon,
    syncRibbonPlayhead,
    playToneGlide,
    playPhraseMelodySweep,
    // Interactive Lego Blocks & Memory Hooks
    parsePhraseBlocks,
    renderLegoBlocks,
    fetchGeminiDeepMnemonic,
    // Speed-Ramp Shadowing Loop
    startSpeedRampLoop,
    stopSpeedRampLoop,
    isSpeedRampActive,
    getSpeedRampStep,
    renderSpeedRampStepper,
    nextPlaybackSpeed,
    // Progressive Blur / Peek Scaffolding
    renderScaffoldControls,
    renderStagePeekHint,
    // Smart Troublemaker Engine & 5-Tone Mastery
    recordToneOutcome,
    recordAiCoachSyllables,
    computeTroublemakerScore,
    getTroublemakerReason,
    renderTroublemakerBadge,
    getToneMasterySummary,
    getWeakestTones,
    renderToneMasteryBar,
    // Adaptive Minimal-Pair Duel
    renderMinimalPairDuel,
    stopMinimalPairDuel,
    // Lego Sentence Builder
    renderSentenceBuilder,
    // Unified DOM Delegation & Sync
    handleInteraction,
    exportState,
    mergeRemoteState,
  };
})();
