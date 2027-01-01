/* ==========================================================================
   KhrapFlow — Standalone Offline-Capable Conversational Male Thai PWA
   - Strictly relative paths (./) for GitHub Pages subpath & local LAN hosting
   - Auto-fallback Standalone localStorage FSRS engine (zero server required)
   - Live Web Audio API Covered-Only OLED Sleep Player (gapless rain + ducking)
   - 3-Tier Speech Judge (Mic VAD + Free th-TH + Auto Gemini AI Tone Coach)
   - Custom Trip Pack generator (Gemini 4 Neon / Gemini Fast AI -> localStorage) + JSON backup
   Zero external CDN dependencies. Zero hardcoded API keys.
   ========================================================================== */

'use strict';

(() => {
  const PREFS_KEY = 'khrapflow_prefs_v1';
  const PROGRESS_KEY = 'khrapflow_progress_v1';
  const CUSTOM_MISSIONS_KEY = 'khrapflow_custom_missions_v1';
  const TONE_GYM_KEY = 'khrapflow_tone_gym_v1';
  const GEMINI_KEY_STORAGE = 'khrapflow_gemini_key';
  const GIST_TOKEN_STORAGE = 'khrapflow_gist_token';
  const GIST_ID_STORAGE = 'khrapflow_gist_id';
  const GIST_LAST_SYNC_STORAGE = 'khrapflow_gist_last_sync';
  const GIST_FILENAME = 'khrapflow_progress.json';
  const GITHUB_GISTS_API = 'https://api.github.com/gists';

  // Verified live Gemini Interactions API models (stable v1/interactions)
  const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1/interactions';
  const GEMINI_TONE_MODELS = ['gemini-helium', 'gemini-flash-latest', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const GEMINI_PACK_MODELS = ['gemini-4-neon', 'gemini-helium', 'gemini-flash-latest', 'gemini-4-hydrogen'];
  // Flagship native Bangkok Thai TTS (Gemini 3.8 Flash TTS) & 6-speaker Bangkok ensemble
  const GEMINI_TTS_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';
  const GEMINI_TTS_MODELS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
  const GEMINI_THAI_MALE_VOICE = 'th-th-storyteller-1';
  const GEMINI_THAI_FEMALE_VOICE = 'th-th-podcaster-1';
  const GEMINI_THAI_MALE_VARIANTS = ['th-th-storyteller-1', 'voice_z12vtofk5tle', 'voice_uu377vrjs4t0'];
  const GEMINI_THAI_FEMALE_VARIANTS = ['voice_fh998sydwfnf', 'voice_zhhqrd1gu1za', 'th-th-podcaster-1'];
  const AUDIO_REPLY_VARIANTS = 2;          // 100% built: v1 Bright Bangkok Male, v2 28yo Conversational Male
  const AUDIO_FEMALE_PROMPT_VARIANTS = 3;  // 100% built: v1 27yo Bright, v2 34yo Polished, v3 Mature Host
  const AUDIO_MALE_PROMPT_VARIANTS = 1;    // Top up to 3 after daily TTS quota resets via --include-variants
  const AUDIO_SPEAKER_VARIANTS = AUDIO_REPLY_VARIANTS;
  const AUDIO_ASSET_VERSION = 'g38v5';
  let lastReplyVariant = 0;
  const lastQuickVariantByUrl = new Map();
  // Verified live Gemini 4 Live full-duplex WebSocket spec (#59)
  const GEMINI_LIVE_MODEL = 'models/gemini-4-live';
  const GEMINI_LIVE_WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

  const LIVE_SCENARIOS = [
    {
      id: 'cafe_coach',
      icon: '☕',
      title: 'Beginner Café Coach',
      badge: 'Day-1 Friendly',
      desc: 'Warm Bangkok barista who speaks short, slow Thai using your covered phrases and gives gentle hints if you pause.',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Friendly Bangkok Café Barista (female, uses ค่ะ / คะ)',
      setting: 'a cozy Sukhumvit specialty coffee shop in Bangkok',
    },
    {
      id: 'grab_driver',
      icon: '🚕',
      title: 'Grab / Taxi Driver',
      badge: 'Travel',
      desc: 'Pickup confirmation, directions, expressway, traffic small talk, and smooth drop-offs.',
      voiceName: GEMINI_THAI_MALE_VOICE,
      partnerGender: 'male',
      partnerRole: 'Friendly Bangkok Grab Driver (male, uses ครับ)',
      setting: 'picking up the user near BTS Asok heading through Bangkok traffic',
    },
    {
      id: 'hotel_checkin',
      icon: '🏨',
      title: 'Bangkok Hotel Check-In',
      badge: 'Travel',
      desc: 'Check-in, Wi-Fi password, breakfast times, luggage, and polite late checkout requests.',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Polite Bangkok Hotel Receptionist (female, uses ค่ะ / คะ)',
      setting: 'a boutique hotel lobby desk in Bangkok',
    },
    {
      id: 'street_food',
      icon: '🍜',
      title: 'Street Food & Restaurant',
      badge: 'Food',
      desc: 'Ordering dishes, spice level, ice, water, complimenting the food, and asking for the bill.',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Warm Bangkok Street Food / Restaurant Vendor (female, uses ค่ะ / คะ)',
      setting: 'a lively neighborhood Thai restaurant in Ari, Bangkok',
    },
    {
      id: 'business_host',
      icon: '💼',
      title: 'Bangkok Business Host',
      badge: 'Business',
      desc: 'Warm Thai partner introductions, business cards, swapping LINE, and client dinner small talk.',
      voiceName: GEMINI_THAI_MALE_VOICE,
      partnerGender: 'male',
      partnerRole: 'Gracious Thai Business Partner / Host (male, uses ครับ)',
      setting: 'meeting a Thai business counterpart at a Silom office / client dinner in Bangkok',
    },
  ];

  const DEFAULT_PREFS = {
    autoPlay: true,
    autoRecord: true,
    autoAdvance: true,
    showThai: false,
    pauseTimer: true,
    slowNew: false,
    audioOnly: false,
    uploadGdrive: false,
    playerMode: 'video',
    sleepTimer: 'full', // 'full' | '15' | '30' | 'loop'
    rainVol: 48,        // 0..100
    oledDim: 72,        // 20..100
    sleepAutoFill: true, // Top up to min 12 phrases from next chapter (covered always first!)
    sfxEnabled: true,
    hapticsEnabled: true,
    dailyGoal: 10,
    blurMode: 'off',
    playbackSpeed: 1.0,
  };

  const TONE_META = {
    mid:     { label: 'mid',     mark: '─', path: 'M 3 11 L 29 11' },
    low:     { label: 'low',     mark: '╲', path: 'M 3 13 Q 15 17 29 17' },
    falling: { label: 'falling', mark: '⌃', path: 'M 3 10 Q 13 2 20 10 L 29 18' },
    high:    { label: 'high',    mark: '╱', path: 'M 3 14 Q 16 10 29 4' },
    rising:  { label: 'rising',  mark: '⌄', path: 'M 3 12 Q 13 19 20 12 L 29 4' },
  };

  const TONE_GYM_SETS = [
    {
      id: 'khaa_ladder',
      label: '5-Tone Ladder (khaa)',
      desc: 'All 5 Thai tones on the exact same base syllable — play all 5 in order to feel the pitch staircase.',
    },
    {
      id: 'mai_set',
      label: 'mai (ไม่ / ไหม)',
      desc: 'The #1 cause of Bangkok confusion: low new vs falling no/not vs high question-particle tone vs rising.',
    },
    {
      id: 'pairs',
      label: 'Meaning Pairs',
      desc: 'High-value words where one tone shift flips the meaning: come / horse / dog & far / near.',
    },
    {
      id: 'anchors',
      label: 'Daily Anchors',
      desc: 'The 4 male polite & survival words that show up in 80% of your Bangkok sentences.',
    },
  ];

  const TONE_GYM_ITEMS = [
    // Set 1: 5-Tone Ladder (khaa)
    { id: 'tg_01', setId: 'khaa_ladder', thai: 'คา',   rom: 'khaa',  tone: 'mid',     en: 'stuck / thatch', cue: 'Hold completely flat in the middle of your voice.', audio: './audio/tones/tg_01.mp3' },
    { id: 'tg_02', setId: 'khaa_ladder', thai: 'ข่า',  rom: 'khàa',  tone: 'low',     en: 'galangal',       cue: 'Start low and drop gently — stay calm & low.',      audio: './audio/tones/tg_02.mp3' },
    { id: 'tg_03', setId: 'khaa_ladder', thai: 'ค่า',  rom: 'khâa',  tone: 'falling', en: 'price / fee',    cue: 'Start HIGH, then drop sharply like a firm "No!".',   audio: './audio/tones/tg_03.mp3' },
    { id: 'tg_04', setId: 'khaa_ladder', thai: 'ค้า',  rom: 'kháa',  tone: 'high',    en: 'trade / sell',   cue: 'Start mid-high and push sharply UP.',                audio: './audio/tones/tg_04.mp3' },
    { id: 'tg_05', setId: 'khaa_ladder', thai: 'ขา',   rom: 'khǎa',  tone: 'rising',  en: 'leg',            cue: 'Dip LOW first, then swoop UP like asking "huh?".',  audio: './audio/tones/tg_05.mp3' },
    // Set 2: mai Set
    { id: 'tg_06', setId: 'mai_set',     thai: 'ใหม่', rom: 'mài',   tone: 'low',     en: 'new',            cue: 'Low, grounded, no rise at the end.',                 audio: './audio/tones/tg_06.mp3' },
    { id: 'tg_07', setId: 'mai_set',     thai: 'ไม่',  rom: 'mâi',   tone: 'falling', en: 'no / not',       cue: 'Peak high then drop cleanly (mâi pen rai!).',        audio: './audio/tones/tg_07.mp3' },
    { id: 'tg_08', setId: 'mai_set',     thai: 'ไม้',  rom: 'mái',   tone: 'high',    en: 'wood / ? tone',  cue: 'Crisp high push — exact tone of spoken ไหม mái!',    audio: './audio/tones/tg_08.mp3' },
    { id: 'tg_09', setId: 'mai_set',     thai: 'ไหม',  rom: 'mǎi',   tone: 'rising',  en: 'silk (rising)',  cue: 'Dip low before swooping up to the top.',             audio: './audio/tones/tg_09.mp3' },
    // Set 3: Meaning Pairs
    { id: 'tg_10', setId: 'pairs',       thai: 'มา',   rom: 'maa',   tone: 'mid',     en: 'come',           cue: 'Smooth level mid tone — no bend.',                   audio: './audio/tones/tg_10.mp3' },
    { id: 'tg_11', setId: 'pairs',       thai: 'ม้า',  rom: 'máa',   tone: 'high',    en: 'horse',          cue: 'Bright high pitch climbing upward.',                 audio: './audio/tones/tg_11.mp3' },
    { id: 'tg_12', setId: 'pairs',       thai: 'หมา',  rom: 'mǎa',   tone: 'rising',  en: 'dog',            cue: 'Dip down first, then lift high at the end.',         audio: './audio/tones/tg_12.mp3' },
    { id: 'tg_13', setId: 'pairs',       thai: 'ไกล',  rom: 'klai',  tone: 'mid',     en: 'far',            cue: 'Steady flat mid tone — essential for Grab!',         audio: './audio/tones/tg_13.mp3' },
    { id: 'tg_14', setId: 'pairs',       thai: 'ใกล้', rom: 'klâi',  tone: 'falling', en: 'near / close',   cue: 'Start high then drop sharply — opposite of klai!',   audio: './audio/tones/tg_14.mp3' },
    // Set 4: Daily Anchors
    { id: 'tg_15', setId: 'anchors',     thai: 'ครับ', rom: 'khráp', tone: 'high',    en: 'male polite',    cue: 'Short crisp high tone ending on closed lips (-p).',  audio: './audio/tones/tg_15.mp3' },
    { id: 'tg_16', setId: 'anchors',     thai: 'ใช่',  rom: 'châi',  tone: 'falling', en: 'yes / right',    cue: 'High start → decisive fall down.',                   audio: './audio/tones/tg_16.mp3' },
    { id: 'tg_17', setId: 'anchors',     thai: 'ได้',  rom: 'dâi',   tone: 'falling', en: 'can / sure',     cue: 'High start → crisp fall (dâi khráp!).',              audio: './audio/tones/tg_17.mp3' },
    { id: 'tg_18', setId: 'anchors',     thai: 'ขอ',   rom: 'khǎw',  tone: 'rising',  en: 'may I have…',    cue: 'Low dip → smooth upward scoop to open requests.',    audio: './audio/tones/tg_18.mp3' },
  ];

  const TONE_GYM_COACH_SCHEMA = {
    type: 'object',
    properties: {
      speech_detected: { type: 'boolean' },
      heard_tone: { type: 'string', enum: ['mid', 'low', 'falling', 'high', 'rising', 'unclear'] },
      score_10: { type: 'integer' },
      pitch_tip: { type: 'string' },
    },
    required: ['speech_detected', 'heard_tone', 'score_10', 'pitch_tip'],
  };

  const toneGym = {
    open: false,
    mode: 'ladder', // 'ladder' | 'quiz'
    setId: 'khaa_ladder',
    activeItemId: 'tg_01',
    playingAll: false,
    playAllToken: 0,
    recordingItemId: null,
    loadingItemId: null,
    recStream: null,
    recRecorder: null,
    recTimer: null,
    feedbackById: {},
    quizItem: null,
    quizAnswered: false,
    quizChosen: null,
    quizCorrect: 0,
    quizTotal: 0,
    quizStreak: 0,
    quizTimer: null,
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

  // ---- Private GitHub Gist Cloud Sync State ----
  let gistSyncState = 'local'; // 'local' | 'syncing' | 'synced' | 'offline'
  let gistSyncError = '';
  let gistPushDebounceTimer = null;
  let gistDirty = false;
  let gistSyncInFlight = false;

  // ---- Live Bangkok Roleplay (Gemini 4 Live Full-Duplex) State ----
  const liveCall = {
    open: false,
    active: false,
    scenarioId: 'cafe_coach',
    ws: null,
    setupDone: false,
    muted: false,
    micStream: null,
    micCtx: null,
    micNode: null,
    micSource: null,
    playCtx: null,
    nextPlayTime: 0,
    activeSources: new Set(),
    startedAt: 0,
    timerInterval: null,
    currentUserBubble: null,
    currentLocalBubble: null,
  };

  // ---- Local Server Nightly Polling (server mode only) ----
  let nightlyPollTimer = null;

  // ---- Drill Audio & Timers ----
  const audioEl = new Audio();
  audioEl.preload = 'auto';
  let activeAudioBtn = null;
  let shadowTimer = null;
  let shadowActive = false;
  let recallInterval = null;

  // ---- Tier 1: Voice Recorder (MediaRecorder) + Web Audio VAD Silence Gate ----
  let mediaRecorder = null;
  let mediaStream = null;
  let recChunks = [];
  let recTimerInterval = null;
  let recStartTs = 0;
  let isRecording = false;
  let isStartingRecording = false;
  let recStartToken = 0;
  let recAutoMode = false;
  let recMaxSec = 6.0;
  let recAudioCtx = null;
  let recAnalyser = null;
  let recMicSource = null;
  let recPcmBuf = null;
  let recAnalyzerActive = false;
  let recHadSpeech = false;
  let recSpeechFrames = 0;
  let recNoiseFloor = 0.006;
  let recLastSpeechTs = 0;
  let recPeakRms = 0;
  let recVadIgnoreUntilTs = 0;
  let autoRecTimer = null;
  let autoRecToken = 0;
  let autoAdvanceTimer = null;
  let autoAdvanceToken = 0;
  let autoRecordBlockedSession = false;
  const userVoiceAudio = new Audio();

  // ---- Tier 2: Web Speech Recognition (th-TH) ----
  let recognition = null;
  let micListening = false;

  // ---- Live OLED Sleep Player State (Lock-Screen-Safe Native HTMLAudio) ----
  const sleepCtx = {
    active: false,
    paused: false,
    runToken: 0,
    rainEl: null,
    voiceEl: null,
    silentWavUrl: null,
    rainIsSilent: false,
    rainFadeInterval: null,
    abortVoiceResolve: null,
    prefetchedUrls: new Set(),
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
    syncStatusChip: $('#sync-status-chip'),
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
    btnOpenToneGym: $('#btn-open-tone-gym'),
    btnOpenLiveCall: $('#btn-open-live-call'),
    btnOpenSongStudio: $('#btn-open-song-studio'),
    btnStartBlitz: $('#btn-start-blitz'),
    btnOpenKhrapConnect: $('#btn-open-khrap-connect'),
    toneGymOverlay: $('#tone-gym-overlay'),
    btnCloseToneGym: $('#btn-close-tone-gym'),
    toneGymMasteredPill: $('#tone-gym-mastered-pill'),
    toneGymStage: $('#tone-gym-stage'),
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
    btnMissionsSongStudio: $('#btn-missions-song-studio'),
    btnMissionsLiveCall: $('#btn-missions-live-call'),
    btnOpenCustomPack: $('#btn-open-custom-pack'),

    // Sleep Tab
    btnSleepRainBed: $('#btn-sleep-rain-bed'),
    btnSleepLofiBeats: $('#btn-sleep-lofi-beats'),
    sleepRainPreviewBadge: $('#sleep-rain-preview-badge'),
    sleepLofiPreviewBadge: $('#sleep-lofi-preview-badge'),
    sleepLofiPreviewSub: $('#sleep-lofi-preview-sub'),
    sleepPolicyTitle: $('#sleep-policy-title'),
    sleepPolicyDesc: $('#sleep-policy-desc'),
    optSleepAutofill: $('#opt-sleep-autofill'),
    sleepEmptyState: $('#sleep-empty-state'),
    sleepReadyContent: $('#sleep-ready-content'),
    btnSleepStartDrill: $('#btn-sleep-start-drill'),
    sleepPhraseCount: $('#sleep-phrase-count'),
    sleepEstDuration: $('#sleep-est-duration'),
    sleepMasteryNote: $('#sleep-mastery-note'),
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
    prefAutoRecord: $('#pref-autorecord'),
    prefAutoAdvance: $('#pref-autoadvance'),
    prefShowThai: $('#pref-show-thai'),
    prefPauseTimer: $('#pref-pause-timer'),
    prefSlowNew: $('#pref-slow-new'),
    prefSfx: $('#pref-sfx'),
    prefHaptics: $('#pref-haptics'),
    prefDailyGoal: $('#pref-daily-goal'),
    cloudSyncCard: $('#cloud-sync-card'),
    gistSyncStatus: $('#gist-sync-status'),
    inputGistToken: $('#input-gist-token'),
    btnToggleGistVis: $('#btn-toggle-gist-vis'),
    inputGistId: $('#input-gist-id'),
    btnCopyGistId: $('#btn-copy-gist-id'),
    gistSyncMeta: $('#gist-sync-meta'),
    btnGistConnect: $('#btn-gist-connect'),
    btnGistSyncNow: $('#btn-gist-sync-now'),
    btnCopyGistLink: $('#btn-copy-gist-link'),
    btnCopySetupLink: $('#btn-copy-setup-link'),
    setupLinkNote: $('#setup-link-note'),
    btnGistDisconnect: $('#btn-gist-disconnect'),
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
    btnSessionAutoRec: $('#btn-session-autorec'),
    btnSessionAutoAdvance: $('#btn-session-autoadvance'),
    sessionProgressFill: $('#session-progress-fill'),
    sessionCounter: $('#session-counter'),
    sessionStage: $('#session-stage'),

    // Live Bangkok Roleplay Overlay
    liveCallOverlay: $('#live-call-overlay'),
    liveCallHeaderTitle: $('#live-call-header-title'),
    liveCallStatusPill: $('#live-call-status-pill'),
    liveCallTimer: $('#live-call-timer'),
    btnCloseLiveCall: $('#btn-close-live-call'),
    liveSetupView: $('#live-setup-view'),
    liveNoKeyBanner: $('#live-nokey-banner'),
    btnLiveGotoSettings: $('#btn-live-goto-settings'),
    liveLevelNote: $('#live-level-note'),
    liveScenariosGrid: $('#live-scenarios-grid'),
    liveSetupLifelines: $('#live-setup-lifelines'),
    btnStartLiveCall: $('#btn-start-live-call'),
    liveActiveView: $('#live-active-view'),
    liveTranscript: $('#live-transcript'),
    liveMeterBars: $('#live-meter-bars'),
    liveMeterCaption: $('#live-meter-caption'),
    liveActiveLifelines: $('#live-active-lifelines'),
    btnLiveMute: $('#btn-live-mute'),
    liveMuteIcon: $('#live-mute-icon'),
    liveMuteLabel: $('#live-mute-label'),
    btnLiveSlower: $('#btn-live-slower'),
    btnLiveEnd: $('#btn-live-end'),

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

  function getGistToken() {
    try {
      return (localStorage.getItem(GIST_TOKEN_STORAGE) || '').trim();
    } catch {
      return '';
    }
  }

  function setGistToken(token) {
    try {
      const cleaned = String(token || '').trim();
      if (cleaned) localStorage.setItem(GIST_TOKEN_STORAGE, cleaned);
      else localStorage.removeItem(GIST_TOKEN_STORAGE);
    } catch {
      // Ignore
    }
  }

  function getGistId() {
    try {
      return (localStorage.getItem(GIST_ID_STORAGE) || '').trim();
    } catch {
      return '';
    }
  }

  function setGistId(id) {
    try {
      const cleaned = String(id || '').trim();
      if (cleaned) localStorage.setItem(GIST_ID_STORAGE, cleaned);
      else localStorage.removeItem(GIST_ID_STORAGE);
    } catch {
      // Ignore
    }
  }

  function getGistLastSync() {
    try {
      return (localStorage.getItem(GIST_LAST_SYNC_STORAGE) || '').trim();
    } catch {
      return '';
    }
  }

  function setGistLastSync(iso) {
    try {
      if (iso) localStorage.setItem(GIST_LAST_SYNC_STORAGE, iso);
      else localStorage.removeItem(GIST_LAST_SYNC_STORAGE);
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

  function showToast(message, type = 'info', durationMs = 3000) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    dom.toastRegion.appendChild(el);
    const ms = Math.max(1200, Number(durationMs) || 3000);
    setTimeout(() => {
      el.style.transition = 'opacity 0.35s ease';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 360);
    }, Math.max(800, ms - 360));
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
    let rel = url;
    if (!rel.startsWith('./') && !rel.startsWith('../')) {
      rel = rel.startsWith('/') ? `.${rel}` : `./${rel}`;
    }
    if (/^\.\/audio\//i.test(rel) && !rel.includes('?')) {
      return `${rel}?v=${AUDIO_ASSET_VERSION}`;
    }
    return rel;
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

  function renderSyllableStrip(phraseOrSyllables, opts = {}) {
    if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderMelodyRibbon === 'function') {
      return window.KhrapFlowPedagogy.renderMelodyRibbon(phraseOrSyllables, opts);
    }
    const syllables = Array.isArray(phraseOrSyllables)
      ? phraseOrSyllables
      : (phraseOrSyllables && Array.isArray(phraseOrSyllables.syllables) ? phraseOrSyllables.syllables : []);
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

  function renderToneSilhouette(syllables) {
    if (!Array.isArray(syllables) || syllables.length === 0) return '';
    return `<div class="tone-strip" aria-label="5-tone contour silhouette">
      ${syllables
        .map((s) => {
          const t = normalizeTone(s.tone);
          const meta = TONE_META[t];
          return `<div class="syllable-pill silhouette-pill tone-${t}" title="${meta.label} tone">
            ${renderToneSvg(t, 28, 16)}
            <span class="syllable-tone-meta">${meta.mark}</span>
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
      daily_counts: {},
    });
    if (!data.cards || typeof data.cards !== 'object') data.cards = {};
    if (!data.daily_counts || typeof data.daily_counts !== 'object') data.daily_counts = {};
    return data;
  }

  function saveStandaloneProgress(prog) {
    saveJsonStorage(PROGRESS_KEY, prog);
  }

  function isCardWeak(prog) {
    if (!prog || !prog.covered) return false;
    return prog.last_rating === 'again' || prog.last_rating === 'hard' || (prog.lapses || 0) > 0;
  }

  function isCardMasteredForConversation(prog) {
    if (!prog || !prog.covered) return false;
    if (isCardWeak(prog)) return false;
    if (prog.last_rating !== 'good' && prog.last_rating !== 'easy') return false;
    if (prog.clean_recap_streak !== undefined && prog.clean_recap_streak !== null) {
      return (Number(prog.clean_recap_streak) || 0) >= 1;
    }
    // Backward-compat fallback for pre-existing legacy cards never reviewed since this gate
    return (
      (Number(prog.reps) || 0) >= 3 &&
      (Number(prog.lapses) || 0) === 0 &&
      (Number(prog.hint_count) || 0) === 0
    );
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
    let masteredDialogueCount = 0;
    for (const p of phrases) {
      const prog = cards[p.id];
      if (prog && prog.covered && p.dialogue_prompt && isCardMasteredForConversation(prog)) {
        masteredDialogueCount += 1;
      }
    }

    // Estimate duration for Pass 1 (covered + weak 2nd) + Pass 2 (mastered dialogues only) + Pass 3 + 3m rain tail
    const pass1Count = totalSleepPhrases + (weakBucket.length > 0 ? weakBucket.length : 0);
    const estMinutes = totalSleepPhrases > 0
      ? Math.max(4, Math.round((pass1Count * 12 + masteredDialogueCount * 12 + totalSleepPhrases * 10 + 180) / 60))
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
        mastered_dialogue_count: masteredDialogueCount,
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

  // ========================================================================
  // Smart Automatic Recall Rating Engine (Zero Manual Self-Judging Friction)
  // ========================================================================

  function computeAutoRating(m, drillType) {
    const responseMs = Math.max(100, Math.round(Number(m.responseMs) || 0));
    const sec = (responseMs / 1000).toFixed(1);
    const replays = Number(m.replays) || 0;
    const usedSlow = Boolean(m.usedSlow);
    const hintUsed = Boolean(m.hintUsed);
    const wrongTaps = Number(m.wrongTaps) || 0;
    const forgotClicked = Boolean(m.forgotClicked);
    const voiceDetected = Boolean(m.voiceDetected);
    const stageNum = Number(m.stage) || 2;
    const speechVerdict = m.speechVerdict || null;
    const aiToneScore = (m.aiToneScore !== null && m.aiToneScore !== undefined && Number.isFinite(Number(m.aiToneScore)))
      ? Math.max(0, Math.min(10, Math.round(Number(m.aiToneScore))))
      : null;

    if (drillType === 'listen_tap' && stageNum > 1) {
      if (wrongTaps > 0) {
        return { rating: 'again', reason: 'Missed first tap', autoRated: true };
      }
      if (responseMs <= 3500 && replays === 0 && !usedSlow && !hintUsed) {
        return { rating: 'easy', reason: `Fast ear reflex (${sec}s)`, autoRated: true };
      }
      if (responseMs <= 7500 && replays <= 1 && !usedSlow && !hintUsed) {
        return { rating: 'good', reason: `Solid recall (${sec}s)`, autoRated: true };
      }
      const extraNote = usedSlow ? 'used slow' : (replays > 1 ? `${replays} replays` : 'extra time');
      return { rating: 'hard', reason: `Needed ${extraNote} (${sec}s)`, autoRated: true };
    }

    // Stage 1 · Learn & Echo (brand-new phrase echoed right after native prompt; cap at 'good' so Stage 2 still tests cold tomorrow)
    if (stageNum === 1) {
      if (aiToneScore !== null) {
        if (aiToneScore >= 7) {
          return { rating: 'good', reason: `Gemini AI tone ${aiToneScore}/10 · clean echo`, autoRated: true };
        }
        if (aiToneScore >= 5) {
          return { rating: 'hard', reason: `Gemini AI tone ${aiToneScore}/10 · watch tones`, autoRated: true };
        }
        return { rating: 'again', reason: `Gemini AI tone ${aiToneScore}/10 — retry echo`, autoRated: true };
      }
      if (speechVerdict) {
        if (speechVerdict === 'pass') return { rating: 'good', reason: 'th-TH echo matched', autoRated: true };
        if (speechVerdict === 'close') return { rating: 'hard', reason: 'th-TH echo close', autoRated: true };
        return { rating: 'again', reason: 'th-TH echo retry', autoRated: true };
      }
      if (voiceDetected) {
        return { rating: 'good', reason: 'Voice echo recorded (add Gemini key for AI tone score)', autoRated: true };
      }
      return { rating: 'good', reason: 'Manual self-check (off-mic)', autoRated: false };
    }

    // Stage 2 & Stage 3: dialogue_reply & speak_recall
    if (forgotClicked) {
      return { rating: 'again', reason: 'Needed answer reveal', autoRated: true };
    }

    if (aiToneScore !== null) {
      if (aiToneScore >= 9 && !hintUsed && replays === 0) {
        return { rating: 'easy', reason: `Gemini AI tone ${aiToneScore}/10 (${sec}s)`, autoRated: true };
      }
      if (aiToneScore >= 7 && !hintUsed) {
        return { rating: 'good', reason: `Gemini AI tone ${aiToneScore}/10`, autoRated: true };
      }
      if (aiToneScore >= 5 || (aiToneScore >= 4 && hintUsed)) {
        return { rating: 'hard', reason: `Gemini AI tone ${aiToneScore}/10${hintUsed ? ', used hint' : ''}`, autoRated: true };
      }
      return { rating: 'again', reason: `Gemini AI tone ${aiToneScore}/10 — retry`, autoRated: true };
    }

    if (speechVerdict) {
      if (speechVerdict === 'pass' && !hintUsed && responseMs <= 6500 && replays === 0) {
        return { rating: 'easy', reason: `th-TH pass (${sec}s)`, autoRated: true };
      }
      if (speechVerdict === 'pass') {
        return { rating: 'good', reason: `th-TH pass (${sec}s)`, autoRated: true };
      }
      if (speechVerdict === 'close') {
        return { rating: 'hard', reason: `th-TH close (${sec}s)`, autoRated: true };
      }
      return { rating: 'again', reason: `th-TH retry (${sec}s)`, autoRated: true };
    }

    // No speech judge ran: never grant unearned 'easy' or claim 'Auto-rated' if mic detected zero voice
    if (!voiceDetected) {
      if (hintUsed || replays > 1) {
        const note = hintUsed ? 'used hint' : `${replays} replays`;
        return { rating: 'hard', reason: `Self-checked (${note}, off-mic)`, autoRated: false };
      }
      return { rating: 'good', reason: 'Self-checked (off-mic)', autoRated: false };
    }

    if (responseMs <= 4500 && !hintUsed && replays === 0 && !usedSlow) {
      return { rating: 'easy', reason: `Fast recall (${sec}s, voice recorded)`, autoRated: true };
    }
    if (responseMs <= 9000 && !hintUsed && replays <= 1) {
      return { rating: 'good', reason: `${sec}s, voice recorded`, autoRated: true };
    }
    const hardNote = hintUsed ? 'used hint' : (replays > 1 ? `${replays} replays` : 'extra recall time');
    return { rating: 'hard', reason: `${sec}s, ${hardNote}`, autoRated: true };
  }

  function applyStandaloneReview(phraseId, rating, drillType, spokeAloud, telemetry = {}, baseCardSnapshot = null, isOverride = false) {
    const prog = loadStandaloneProgress();
    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = localDateKey(now);

    // Update daily streak (with Streak Freeze protection via KhrapFlowGamify)
    if (prog.last_active_date !== todayKey) {
      const freezeRes = window.KhrapFlowGamify && typeof window.KhrapFlowGamify.tryConsumeStreakFreeze === 'function'
        ? window.KhrapFlowGamify.tryConsumeStreakFreeze(prog, todayKey)
        : null;
      if (freezeRes && freezeRes.preserved) {
        prog.streak_days = freezeRes.newStreak;
      } else if (prog.last_active_date) {
        const prev = new Date(`${prog.last_active_date}T00:00:00`);
        const curr = new Date(`${todayKey}T00:00:00`);
        const diffDays = Math.round((curr - prev) / 86400000);
        prog.streak_days = diffDays === 1 ? (prog.streak_days || 0) + 1 : 1;
      } else {
        prog.streak_days = 1;
      }
      prog.last_active_date = todayKey;
    }

    if (!prog.daily_counts || typeof prog.daily_counts !== 'object') prog.daily_counts = {};
    if (!isOverride) {
      prog.daily_counts[todayKey] = (Number(prog.daily_counts[todayKey]) || 0) + 1;
    }
    if (!Array.isArray(prog.activity_dates)) {
      prog.activity_dates = Object.keys(prog.daily_counts).filter((k) => (Number(prog.daily_counts[k]) || 0) > 0).sort();
    }
    if (!prog.activity_dates.includes(todayKey)) {
      prog.activity_dates = [...prog.activity_dates, todayKey].sort();
    }

    const baseSource = isOverride && baseCardSnapshot !== undefined
      ? baseCardSnapshot
      : prog.cards[phraseId];

    const existing = baseSource || {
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
      last_response_ms: null,
      avg_response_ms: null,
      hint_count: 0,
      replay_count: 0,
      auto_rated: true,
      last_auto_reason: '',
      last_ai_tone_score: null,
      clean_recap_streak: 0,
      last_recap_clean: false,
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
      dueMs = now.getTime() + 10 * 60 * 1000;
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
      reps += 1;
      intervalDays = reps === 1 ? 1 : (reps === 2 ? 3 : Number((intervalDays * ease).toFixed(1)));
      dueMs = now.getTime() + intervalDays * 86400000;
    }

    const respMs = Number.isFinite(Number(telemetry.last_response_ms))
      ? Math.max(0, Math.round(Number(telemetry.last_response_ms)))
      : (existing.last_response_ms ?? null);

    let avgRespMs = existing.avg_response_ms ?? null;
    if (respMs !== null) {
      const priorReviews = Math.max(0, (existing.reps || 0) + (existing.lapses || 0));
      if (avgRespMs !== null && Number.isFinite(Number(avgRespMs)) && priorReviews > 0) {
        avgRespMs = Math.round(((Number(avgRespMs) * priorReviews) + respMs) / (priorReviews + 1));
      } else {
        avgRespMs = respMs;
      }
    }

    const hintDelta = telemetry.hint_used ? 1 : (Number(telemetry.hint_count_delta) || 0);
    const replayDelta = Math.max(0, Number(telemetry.replay_count_delta) || 0);
    const aiScore = (telemetry.last_ai_tone_score !== undefined && telemetry.last_ai_tone_score !== null)
      ? Number(telemetry.last_ai_tone_score)
      : (existing.last_ai_tone_score ?? null);

    // Strict Zero-Hint Mastery Gate for Sleep Pass 2 Conversations:
    // Stage 1 (Learn & Echo) NEVER unlocks conversations.
    // Stage 2/3 cold recap unlocks ONLY with 'good'/'easy' and ZERO hints/peeks/wrong taps/forgot/slow crutch.
    const priorReps = existing.covered ? (Number(existing.reps) || 0) : 0;
    const effectiveStage = Number.isFinite(Number(telemetry.stage)) && Number(telemetry.stage) >= 1
      ? Number(telemetry.stage)
      : ((!existing.covered || priorReps === 0) ? 1 : (priorReps <= 2 ? 2 : 3));
    const priorCleanStreak = Math.max(0, Number(existing.clean_recap_streak) || 0);
    let cleanRecapStreak = 0;
    let lastRecapClean = false;
    if (effectiveStage >= 2) {
      const isCleanRecap =
        (rating === 'good' || rating === 'easy') &&
        !Boolean(telemetry.hint_used) &&
        !Boolean(telemetry.peeked_first_block) &&
        !Boolean(telemetry.forgot_clicked) &&
        (Number(telemetry.wrong_taps) || 0) === 0 &&
        !Boolean(telemetry.used_slow);
      if (isCleanRecap) {
        cleanRecapStreak = priorCleanStreak + 1;
        lastRecapClean = true;
      }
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
      last_response_ms: respMs,
      avg_response_ms: avgRespMs,
      hint_count: (existing.hint_count || 0) + hintDelta,
      replay_count: (existing.replay_count || 0) + replayDelta,
      auto_rated: telemetry.auto_rated !== undefined ? Boolean(telemetry.auto_rated) : true,
      last_auto_reason: String(telemetry.last_auto_reason || ''),
      last_ai_tone_score: aiScore,
      clean_recap_streak: cleanRecapStreak,
      last_recap_clean: lastRecapClean,
    };

    prog.cards[phraseId] = updated;
    saveStandaloneProgress(prog);

    const curriculum = appState.curriculum;
    const computed = computeStandaloneStatsAndPreview(curriculum, prog);
    return {
      card_progress: updated,
      daily_counts: { ...(prog.daily_counts || {}) },
      streak_days: Number(prog.streak_days) || 0,
      last_active_date: prog.last_active_date || todayKey,
      activity_dates: Array.isArray(prog.activity_dates) ? [...prog.activity_dates] : [todayKey],
      stats: computed.stats,
      nightly_preview: computed.nightly_preview,
    };
  }

  // ========================================================================
  // Automatic Private GitHub Gist Cloud Sync (Phone <-> PC <-> Antigravity)
  // ========================================================================

  function computeStreakFromDates(dailyCounts, fallbackStreak = 0) {
    const keys = Object.keys(dailyCounts || {}).filter((k) => (Number(dailyCounts[k]) || 0) > 0).sort();
    if (keys.length === 0) return fallbackStreak || 0;
    const today = localDateKey();
    const yesterday = localDateKey(new Date(Date.now() - 86400000));
    const latest = keys[keys.length - 1];
    if (latest !== today && latest !== yesterday) return 0;

    let streak = 1;
    for (let i = keys.length - 1; i > 0; i -= 1) {
      const a = new Date(`${keys[i]}T00:00:00`);
      const b = new Date(`${keys[i - 1]}T00:00:00`);
      const diff = Math.round((a - b) / 86400000);
      if (diff === 1) streak += 1;
      else break;
    }
    return Math.max(streak, latest === today ? (fallbackStreak || 0) : streak);
  }

  function parseIsoMs(iso) {
    if (!iso) return 0;
    const ms = new Date(iso).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }

  function mergeProgressData(localProg, remoteProg, localCustom, remoteCustom) {
    const lCards = (localProg && localProg.cards) || {};
    const rCards = (remoteProg && remoteProg.cards) || {};
    const mergedCards = {};
    const allIds = new Set([...Object.keys(lCards), ...Object.keys(rCards)]);
    let localHadNewer = false;

    for (const id of allIds) {
      const a = lCards[id];
      const b = rCards[id];
      if (a && !b) {
        mergedCards[id] = { ...a };
        localHadNewer = true;
      } else if (!a && b) {
        mergedCards[id] = { ...b };
      } else if (a && b) {
        const ta = parseIsoMs(a.last_reviewed_at || a.covered_at);
        const tb = parseIsoMs(b.last_reviewed_at || b.covered_at);
        let winner = a;
        let loser = b;
        if (tb > ta) {
          winner = b;
          loser = a;
        } else if (ta > tb) {
          localHadNewer = true;
        } else {
          // Tie-break by max reps -> max lapses -> max spoke_count
          const scoreA = (a.reps || 0) * 1000 + (a.lapses || 0) * 10 + (a.spoke_count || 0);
          const scoreB = (b.reps || 0) * 1000 + (b.lapses || 0) * 10 + (b.spoke_count || 0);
          if (scoreB > scoreA) {
            winner = b;
            loser = a;
          } else if (scoreA > scoreB) {
            localHadNewer = true;
          }
        }
        const earliestCovered = (a.covered_at && b.covered_at)
          ? (parseIsoMs(a.covered_at) <= parseIsoMs(b.covered_at) ? a.covered_at : b.covered_at)
          : (a.covered_at || b.covered_at || null);
        const mergedCard = {
          ...loser,
          ...winner,
          covered: Boolean(a.covered || b.covered),
          covered_at: earliestCovered,
          hint_count: Math.max(Number(a.hint_count) || 0, Number(b.hint_count) || 0),
          replay_count: Math.max(Number(a.replay_count) || 0, Number(b.replay_count) || 0),
        };
        if (winner.clean_recap_streak !== undefined && winner.clean_recap_streak !== null) {
          mergedCard.clean_recap_streak = Math.max(0, Number(winner.clean_recap_streak) || 0);
          mergedCard.last_recap_clean = Boolean(winner.last_recap_clean);
        } else if (loser.clean_recap_streak !== undefined && loser.clean_recap_streak !== null) {
          mergedCard.clean_recap_streak = Math.max(0, Number(loser.clean_recap_streak) || 0);
          mergedCard.last_recap_clean = Boolean(loser.last_recap_clean);
        }
        mergedCards[id] = mergedCard;
      }
    }

    const lDaily = (localProg && localProg.daily_counts) || {};
    const rDaily = (remoteProg && remoteProg.daily_counts) || {};
    const mergedDaily = { ...rDaily };
    for (const [k, v] of Object.entries(lDaily)) {
      const lv = Number(v) || 0;
      const rv = Number(mergedDaily[k]) || 0;
      if (lv > rv) localHadNewer = true;
      mergedDaily[k] = Math.max(lv, rv);
    }

    const dates = [localProg && localProg.last_active_date, remoteProg && remoteProg.last_active_date, ...Object.keys(mergedDaily)].filter(Boolean).sort();
    const lastActive = dates.length > 0 ? dates[dates.length - 1] : null;
    const streakDays = computeStreakFromDates(
      mergedDaily,
      Math.max(Number(localProg && localProg.streak_days) || 0, Number(remoteProg && remoteProg.streak_days) || 0)
    );

    // Merge custom missions by id
    const modById = new Map();
    const phrById = new Map();
    const rMods = (remoteCustom && remoteCustom.modules) || [];
    const lMods = (localCustom && localCustom.modules) || [];
    rMods.forEach((m) => { if (m && m.id) modById.set(m.id, m); });
    lMods.forEach((m) => {
      if (m && m.id) {
        if (!modById.has(m.id)) localHadNewer = true;
        modById.set(m.id, m);
      }
    });
    const rPhrs = (remoteCustom && remoteCustom.phrases) || [];
    const lPhrs = (localCustom && localCustom.phrases) || [];
    rPhrs.forEach((p) => { if (p && p.id) phrById.set(p.id, p); });
    lPhrs.forEach((p) => {
      if (p && p.id) {
        if (!phrById.has(p.id)) localHadNewer = true;
        phrById.set(p.id, p);
      }
    });

    return {
      progress: {
        cards: mergedCards,
        streak_days: streakDays,
        last_active_date: lastActive,
        daily_counts: mergedDaily,
      },
      customMissions: {
        modules: Array.from(modById.values()),
        phrases: Array.from(phrById.values()),
      },
      localHadNewer,
    };
  }

  function buildGistPayload() {
    const prog = backendMode === 'server' && appState && appState.progress
      ? appState.progress
      : loadStandaloneProgress();
    return {
      version: 1,
      app: 'KhrapFlow',
      updated_at: new Date().toISOString(),
      cards: prog.cards || {},
      streak_days: prog.streak_days || (appState && appState.stats && appState.stats.streak_days) || 0,
      last_active_date: prog.last_active_date || localDateKey(),
      daily_counts: prog.daily_counts || {},
      custom_missions: loadCustomMissions(),
      settings: {
        autoPlay: Boolean(prefs.autoPlay),
        autoRecord: Boolean(prefs.autoRecord),
        autoAdvance: Boolean(prefs.autoAdvance),
        showThai: Boolean(prefs.showThai),
        pauseTimer: Boolean(prefs.pauseTimer),
        startSlow: Boolean(prefs.slowNew),
        sleepAutoFill: Boolean(prefs.sleepAutoFill),
        sleepRainVol: Number(prefs.rainVol) || 48,
        sleepDim: Number(prefs.oledDim) || 72,
        sfxEnabled: Boolean(prefs.sfxEnabled),
        hapticsEnabled: Boolean(prefs.hapticsEnabled),
        dailyGoal: Number(prefs.dailyGoal) || 10,
        blurMode: prefs.blurMode || 'off',
        playbackSpeed: Number(prefs.playbackSpeed) || 1.0,
        ...(window.KhrapFlowGamify && typeof window.KhrapFlowGamify.exportState === 'function'
          ? { gamify: window.KhrapFlowGamify.exportState() }
          : {}),
        ...(window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.exportState === 'function'
          ? { pedagogy: window.KhrapFlowPedagogy.exportState() }
          : {}),
        ...(arcadeApi() && typeof arcadeApi().exportState === 'function'
          ? { connect: arcadeApi().exportState() }
          : {}),
      },
    };
  }

  function gistHeaders(token) {
    return {
      'Accept': 'application/vnd.github+json',
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  function updateSyncStatusUI() {
    const fb = window.KhrapFlowFirebase ? window.KhrapFlowFirebase.getStatus() : null;
    const fbSignedIn = Boolean(fb && fb.signedIn);
    const token = getGistToken();
    const gistId = getGistId();
    const connected = Boolean(token && gistId);
    const lastSync = getGistLastSync();

    // Header chip (prioritize Google Firebase Sync when signed in)
    dom.syncStatusChip.classList.remove('sync-local', 'sync-synced', 'sync-syncing', 'sync-offline');
    if (fbSignedIn) {
      if (fb.state === 'syncing') {
        dom.syncStatusChip.classList.add('sync-syncing');
        dom.syncStatusChip.textContent = 'G · Syncing…';
      } else if (fb.state === 'offline' || fb.state === 'error') {
        dom.syncStatusChip.classList.add('sync-offline');
        dom.syncStatusChip.textContent = fb.state === 'offline' ? 'G · Offline' : 'G · Retry';
      } else {
        dom.syncStatusChip.classList.add('sync-synced');
        dom.syncStatusChip.textContent = 'G · Synced';
      }
    } else if (!connected && gistSyncState !== 'syncing') {
      dom.syncStatusChip.classList.add('sync-local');
      dom.syncStatusChip.textContent = 'Sign in';
    } else if (gistSyncState === 'syncing') {
      dom.syncStatusChip.classList.add('sync-syncing');
      dom.syncStatusChip.textContent = '☁️ Syncing…';
    } else if (gistSyncState === 'offline') {
      dom.syncStatusChip.classList.add('sync-offline');
      dom.syncStatusChip.textContent = '☁️ Offline';
    } else {
      dom.syncStatusChip.classList.add('sync-synced');
      dom.syncStatusChip.textContent = '☁️ Synced';
    }

    // Settings Cloud Sync card
    if (dom.gistSyncStatus) {
      dom.gistSyncStatus.classList.toggle('configured', connected && gistSyncState !== 'offline');
      if (gistSyncState === 'syncing') dom.gistSyncStatus.textContent = 'Syncing…';
      else if (connected && gistSyncState === 'offline') dom.gistSyncStatus.textContent = 'Offline';
      else if (connected) dom.gistSyncStatus.textContent = 'Connected';
      else if (gistId) dom.gistSyncStatus.textContent = 'Gist ID set — add token';
      else dom.gistSyncStatus.textContent = 'Local only';
    }

    const hasAnyKey = Boolean(token || getGeminiKey());
    if (dom.btnCopyGistId) dom.btnCopyGistId.classList.toggle('hidden', !gistId);
    if (dom.btnCopyGistLink) dom.btnCopyGistLink.classList.toggle('hidden', !gistId);
    if (dom.btnCopySetupLink) dom.btnCopySetupLink.classList.toggle('hidden', !hasAnyKey);
    if (dom.setupLinkNote) dom.setupLinkNote.classList.toggle('hidden', !hasAnyKey);
    if (dom.btnGistSyncNow) dom.btnGistSyncNow.classList.toggle('hidden', !connected);
    if (dom.btnGistDisconnect) dom.btnGistDisconnect.classList.toggle('hidden', !token && !gistId);

    if (dom.gistSyncMeta) {
      if (gistSyncError) {
        dom.gistSyncMeta.textContent = gistSyncError;
        dom.gistSyncMeta.classList.add('error');
        dom.gistSyncMeta.classList.remove('hidden');
      } else if (connected && lastSync) {
        dom.gistSyncMeta.textContent = `Private Gist ${gistId.slice(0, 10)}… · Last synced ${formatDateTime(lastSync)}`;
        dom.gistSyncMeta.classList.remove('error');
        dom.gistSyncMeta.classList.remove('hidden');
      } else {
        dom.gistSyncMeta.classList.add('hidden');
      }
    }
  }

  function encodeBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function decodeBase64Url(b64u) {
    const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function copyOneTapPhoneSetupLink() {
    const payload = {
      gistToken: getGistToken(),
      gistId: getGistId(),
      geminiKey: getGeminiKey(),
    };
    if (!payload.gistToken && !payload.geminiKey) {
      showToast('Save your GitHub Gist token or Gemini key first.', 'info');
      return;
    }
    const encoded = encodeBase64Url(JSON.stringify(payload));
    const shareUrl = `${location.origin}${location.pathname}#setup=${encoded}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('1-tap phone setup link copied! Send only to yourself.', 'success');
    } catch {
      showToast('Could not copy automatically — check browser clipboard permissions.', 'info');
    }
  }

  function parseGistHashOnLoad() {
    const hash = String(location.hash || '').trim();
    if (!hash) return false;

    // 1-Tap Private Phone Setup (#setup=<base64url>): decode into localStorage & scrub URL IMMEDIATELY!
    if (hash.startsWith('#setup=')) {
      const encoded = hash.slice('#setup='.length).trim();
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {}
      try {
        const parsed = JSON.parse(decodeBase64Url(encoded));
        if (parsed && typeof parsed === 'object') {
          if (parsed.gistToken) setGistToken(parsed.gistToken);
          if (parsed.gistId) setGistId(parsed.gistId);
          if (parsed.geminiKey) setGeminiKey(parsed.geminiKey);
          showToast('Phone setup imported & syncing…', 'success');
          return true;
        }
      } catch {
        showToast('Could not decode phone setup link.', 'error');
      }
      return false;
    }

    // Non-secret Gist ID convenience (#gist=<id>)
    const m = hash.match(/^#?gist=([a-fA-F0-9]{8,64})$/);
    if (!m) return false;
    const incomingId = m[1];
    if (incomingId && incomingId !== getGistId()) {
      setGistId(incomingId);
      if (dom.inputGistId) dom.inputGistId.value = incomingId;
      if (!getGistToken()) {
        showToast('Gist ID loaded — paste your gist-only token in Settings to sync.', 'info');
      }
    }
    return false;
  }

  async function gistPush(useKeepalive = false) {
    const token = getGistToken();
    const gistId = getGistId();
    if (!token || !gistId) return false;

    gistSyncState = 'syncing';
    gistSyncError = '';
    updateSyncStatusUI();

    try {
      const payload = buildGistPayload();
      const res = await fetch(`${GITHUB_GISTS_API}/${encodeURIComponent(gistId)}`, {
        method: 'PATCH',
        headers: gistHeaders(token),
        keepalive: Boolean(useKeepalive),
        body: JSON.stringify({
          files: {
            [GIST_FILENAME]: {
              content: JSON.stringify(payload, null, 2),
            },
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`GitHub Gist push failed (${res.status})`);
      }
      gistDirty = false;
      gistSyncState = 'synced';
      setGistLastSync(new Date().toISOString());
      updateSyncStatusUI();
      return true;
    } catch (err) {
      gistSyncState = 'offline';
      gistSyncError = err.message || 'Sync push failed (offline). Will retry on next drill.';
      updateSyncStatusUI();
      return false;
    }
  }

  async function gistPullAndMerge(pushBackIfNewer = true) {
    const token = getGistToken();
    const gistId = getGistId();
    if (!token || !gistId || gistSyncInFlight) return false;

    gistSyncInFlight = true;
    gistSyncState = 'syncing';
    gistSyncError = '';
    updateSyncStatusUI();

    try {
      const res = await fetch(`${GITHUB_GISTS_API}/${encodeURIComponent(gistId)}`, {
        method: 'GET',
        headers: gistHeaders(token),
      });
      if (!res.ok) {
        throw new Error(`Could not fetch Gist (${res.status}). Check token gist scope & Gist ID.`);
      }
      const data = await res.json();
      const fileObj = data && data.files && (data.files[GIST_FILENAME] || Object.values(data.files)[0]);
      let remoteParsed = null;
      if (fileObj && fileObj.content) {
        try {
          remoteParsed = JSON.parse(fileObj.content);
        } catch {
          remoteParsed = null;
        }
      }

      if (remoteParsed && typeof remoteParsed === 'object') {
        const remoteProg = (remoteParsed.progress && remoteParsed.progress.cards)
          ? remoteParsed.progress
          : remoteParsed;
        const localProg = loadStandaloneProgress();
        const localCustom = loadCustomMissions();
        const remoteCustom = remoteParsed.custom_missions || { modules: [], phrases: [] };

        const { progress, customMissions, localHadNewer } = mergeProgressData(
          localProg,
          remoteProg,
          localCustom,
          remoteCustom
        );
        saveStandaloneProgress(progress);
        saveCustomMissions(customMissions);

        // Sync non-secret preferences across PC & phone when present in Gist
        if (remoteParsed.settings && typeof remoteParsed.settings === 'object') {
          const rs = remoteParsed.settings;
          if (typeof rs.autoPlay === 'boolean') prefs.autoPlay = rs.autoPlay;
          if (typeof rs.autoRecord === 'boolean') prefs.autoRecord = rs.autoRecord;
          if (typeof rs.autoAdvance === 'boolean') prefs.autoAdvance = rs.autoAdvance;
          if (typeof rs.showThai === 'boolean') prefs.showThai = rs.showThai;
          if (typeof rs.pauseTimer === 'boolean') prefs.pauseTimer = rs.pauseTimer;
          if (typeof rs.startSlow === 'boolean') prefs.slowNew = rs.startSlow;
          if (typeof rs.sleepAutoFill === 'boolean') prefs.sleepAutoFill = rs.sleepAutoFill;
          if (Number.isFinite(Number(rs.sleepRainVol))) prefs.rainVol = Number(rs.sleepRainVol);
          if (Number.isFinite(Number(rs.sleepDim))) prefs.oledDim = Number(rs.sleepDim);
          if (typeof rs.sfxEnabled === 'boolean') prefs.sfxEnabled = rs.sfxEnabled;
          if (typeof rs.hapticsEnabled === 'boolean') prefs.hapticsEnabled = rs.hapticsEnabled;
          if (Number.isFinite(Number(rs.dailyGoal))) prefs.dailyGoal = Number(rs.dailyGoal);
          if (typeof rs.blurMode === 'string') prefs.blurMode = rs.blurMode;
          if (Number.isFinite(Number(rs.playbackSpeed))) prefs.playbackSpeed = Number(rs.playbackSpeed);
          if (rs.gamify && window.KhrapFlowGamify && typeof window.KhrapFlowGamify.mergeRemoteState === 'function') {
            window.KhrapFlowGamify.mergeRemoteState(rs.gamify);
          }
          if (rs.pedagogy && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.mergeRemoteState === 'function') {
            window.KhrapFlowPedagogy.mergeRemoteState(rs.pedagogy);
          }
          if (rs.connect && arcadeApi() && typeof arcadeApi().mergeRemoteState === 'function') {
            arcadeApi().mergeRemoteState(rs.connect);
          }
          savePrefs();
        }

        await refreshState(true);

        if (pushBackIfNewer && localHadNewer) {
          gistSyncInFlight = false;
          return await gistPush(false);
        }
      } else if (pushBackIfNewer) {
        gistSyncInFlight = false;
        return await gistPush(false);
      }

      gistDirty = false;
      gistSyncState = 'synced';
      setGistLastSync(new Date().toISOString());
      updateSyncStatusUI();
      return true;
    } catch (err) {
      gistSyncState = 'offline';
      gistSyncError = err.message || 'Cloud sync offline.';
      updateSyncStatusUI();
      return false;
    } finally {
      gistSyncInFlight = false;
    }
  }

  async function gistConnectOrSync() {
    const token = (dom.inputGistToken.value || '').trim();
    const enteredId = (dom.inputGistId.value || '').trim();
    if (!token) {
      showToast('Paste a GitHub token with gist scope first.', 'error');
      return;
    }

    setGistToken(token);
    if (enteredId) setGistId(enteredId);

    gistSyncState = 'syncing';
    gistSyncError = '';
    updateSyncStatusUI();

    try {
      if (!enteredId) {
        // Auto-create a private secret Gist (public: false)
        const payload = buildGistPayload();
        const res = await fetch(GITHUB_GISTS_API, {
          method: 'POST',
          headers: gistHeaders(token),
          body: JSON.stringify({
            description: 'KhrapFlow Conversational Thai Progress (Private Sync)',
            public: false,
            files: {
              [GIST_FILENAME]: {
                content: JSON.stringify(payload, null, 2),
              },
            },
          }),
        });
        if (!res.ok) {
          throw new Error(`Could not create private Gist (${res.status}). Ensure token has "gist" scope.`);
        }
        const created = await res.json();
        if (!created || !created.id) {
          throw new Error('GitHub returned no Gist ID.');
        }
        setGistId(created.id);
        dom.inputGistId.value = created.id;
        gistDirty = false;
        gistSyncState = 'synced';
        setGistLastSync(new Date().toISOString());
        updateSyncStatusUI();
        showToast('Private secret Gist created & synced!', 'success');
      } else {
        const ok = await gistPullAndMerge(true);
        if (ok) {
          await gistPush(false);
          showToast('Cloud sync connected & merged!', 'success');
        }
      }
    } catch (err) {
      gistSyncState = 'offline';
      gistSyncError = err.message || 'Gist connection failed.';
      updateSyncStatusUI();
      showToast(gistSyncError, 'error');
    }
  }

  function gistDisconnect() {
    if (gistPushDebounceTimer) {
      clearTimeout(gistPushDebounceTimer);
      gistPushDebounceTimer = null;
    }
    setGistToken('');
    setGistId('');
    setGistLastSync('');
    gistDirty = false;
    gistSyncState = 'local';
    gistSyncError = '';
    dom.inputGistToken.value = '';
    dom.inputGistId.value = '';
    updateSyncStatusUI();
    showToast('Cloud sync disconnected. Local progress stays safe.', 'info');
  }

  function scheduleGistAutoPush() {
    if (window.KhrapFlowFirebase && typeof window.KhrapFlowFirebase.schedulePush === 'function') {
      window.KhrapFlowFirebase.schedulePush();
    }
    if (!getGistToken() || !getGistId()) return;
    gistDirty = true;
    if (gistPushDebounceTimer) clearTimeout(gistPushDebounceTimer);
    gistPushDebounceTimer = setTimeout(() => {
      gistPushDebounceTimer = null;
      if (gistDirty) gistPush(false);
    }, 1500);
  }

  function flushGistPush(useKeepalive = false) {
    if (window.KhrapFlowFirebase && typeof window.KhrapFlowFirebase.flushPush === 'function') {
      window.KhrapFlowFirebase.flushPush();
    }
    if (gistPushDebounceTimer) {
      clearTimeout(gistPushDebounceTimer);
      gistPushDebounceTimer = null;
    }
    if (gistDirty && getGistToken() && getGistId()) {
      gistPush(useKeepalive);
    }
  }

  function applyVariantToAudioUrl(url, variantNum = 1) {
    if (!url) return url;
    const [pathPart, queryPart] = String(url).split('?');
    const baseClean = pathPart.replace(/_v[23]\.mp3$/i, '.mp3');
    const v = Number(variantNum) || 1;
    const withVar = (v >= 2 && v <= 3 && /_(slow|nat|prompt)\.mp3$/i.test(baseClean))
      ? baseClean.replace(/\.mp3$/i, `_v${v}.mp3`)
      : baseClean;
    return normalizeRelativeUrl(queryPart ? `${withVar}?${queryPart}` : withVar);
  }

  function stripVariantFromAudioUrl(url) {
    if (!url) return '';
    const [pathPart] = String(url).split('?');
    const stripped = pathPart.replace(/_v[23]\.mp3$/i, '.mp3');
    return stripped !== pathPart ? normalizeRelativeUrl(stripped) : '';
  }

  function pickRandomVariant(excludeVariant = 0, maxVariants = AUDIO_REPLY_VARIANTS) {
    const cap = Math.max(1, Number(maxVariants) || 1);
    const all = [];
    for (let i = 1; i <= cap; i += 1) all.push(i);
    const pool = all.filter((v) => v !== excludeVariant);
    const src = pool.length > 0 ? pool : all;
    return src[Math.floor(Math.random() * src.length)];
  }

  function assignCardVoiceVariants(card, forcedReplyVar = null, forcedPromptVar = null) {
    if (!card) return { replyVariant: 1, promptVariant: 1 };
    if (card.audio && !card._baseAudio) {
      card._baseAudio = { ...card.audio };
    }
    const replyVariant = forcedReplyVar || (Math.random() < 0.82 ? pickRandomVariant(lastReplyVariant, AUDIO_REPLY_VARIANTS) : pickRandomVariant(0, AUDIO_REPLY_VARIANTS));
    lastReplyVariant = replyVariant;

    const dp = card.phrase && card.phrase.dialogue_prompt;
    const isMaleLocal = Boolean(dp && dp.speaker_gender === 'male');
    const promptMax = isMaleLocal ? AUDIO_MALE_PROMPT_VARIANTS : AUDIO_FEMALE_PROMPT_VARIANTS;
    const promptVariant = forcedPromptVar || (isMaleLocal ? pickRandomVariant(replyVariant, promptMax) : pickRandomVariant(0, promptMax));

    if (card._baseAudio && !card._baseAudio.is_custom) {
      card.audio = {
        ...card._baseAudio,
        slow_url: applyVariantToAudioUrl(card._baseAudio.slow_url, replyVariant),
        natural_url: applyVariantToAudioUrl(card._baseAudio.natural_url, replyVariant),
        prompt_url: card._baseAudio.prompt_url ? applyVariantToAudioUrl(card._baseAudio.prompt_url, promptVariant) : null,
      };
    }
    return { replyVariant, promptVariant };
  }

  function cycleCardVoiceVariant() {
    if (!cardState || !cardState.card) return;
    const nextVar = ((Number(cardState.voiceVariant) || 1) % AUDIO_SPEAKER_VARIANTS) + 1;
    const { replyVariant, promptVariant } = assignCardVoiceVariants(cardState.card, nextVar, null);
    cardState.voiceVariant = replyVariant;
    cardState.promptVariant = promptVariant;
    renderCurrentCard();
    const a = cardState.card.audio || {};
    playUrl(a.natural_url || a.slow_url, $('#btn-cycle-voice') || $('#btn-play-natural'), null, cardState.card.phrase.thai, 0.94);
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
      const weakPool = phrases.filter((p) => isCardWeak(cardsMap[p.id]));
      if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.computeTroublemakerScore === 'function') {
        weakPool.sort((a, b) =>
          window.KhrapFlowPedagogy.computeTroublemakerScore(b, cardsMap[b.id]) -
          window.KhrapFlowPedagogy.computeTroublemakerScore(a, cardsMap[a.id])
        );
      }
      selected = weakPool.slice(0, limit);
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

  const customTtsBlobCache = new Map();
  let customTtsReqToken = 0;

  function sanitizeRomanization(str) {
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

  function playRawBlobUrl(blobUrl, triggerEl = null, onEnded = null, onStarted = null) {
    if (triggerEl) {
      activeAudioBtn = triggerEl;
      triggerEl.classList.remove('loading');
      triggerEl.classList.add('playing');
    }
    audioEl.src = blobUrl;
    audioEl.playbackRate = 1.0;
    audioEl.onended = () => {
      clearPlayingIndicator();
      if (typeof onEnded === 'function') onEnded({ ok: true });
    };
    audioEl.onerror = () => {
      clearPlayingIndicator();
      if (typeof onEnded === 'function') onEnded({ ok: false, reason: 'Audio playback error — tap again.' });
    };
    if (typeof onStarted === 'function') onStarted();
    const p = audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        clearPlayingIndicator();
        if (typeof onEnded === 'function') onEnded({ ok: false, reason: 'Browser blocked audio playback — tap again.' });
      });
    }
  }

  async function speakNativeGeminiOrBrowserThai(text, rate = 0.92, triggerEl = null, onEnded = null, onStarted = null) {
    stopAudio();
    if (!text) {
      const res = { ok: false, reason: 'No Thai text to speak.' };
      if (typeof onEnded === 'function') onEnded(res);
      return res;
    }

    const apiKey = getGeminiKey();
    let lastTtsErr = '';
    if (apiKey) {
      const myToken = ++customTtsReqToken;
      const isFemale = /(?:ค่ะ|คะ|นะคะ|ดิฉัน|หนู)/.test(text);
      // Always use universal prebuilt th-TH voices so live TTS works reliably on ANY user Gemini API key
      const voice = isFemale ? GEMINI_THAI_FEMALE_VOICE : GEMINI_THAI_MALE_VOICE;
      const isSlow = rate <= 0.85;
      const cacheKey = `${voice}|${isSlow ? 'slow' : 'nat'}|${text}`;

      if (customTtsBlobCache.has(cacheKey)) {
        playRawBlobUrl(customTtsBlobCache.get(cacheKey), triggerEl, onEnded, onStarted);
        return { ok: true };
      }

      if (triggerEl) {
        activeAudioBtn = triggerEl;
        triggerEl.classList.add('loading');
      }

      const style = isSlow
        ? 'Clear, unhurried, slightly slower everyday Bangkok Thai for a language learner, articulating each syllable and tone cleanly at a calm steady pace'
        : 'Natural, warm, friendly everyday Bangkok Thai conversation';

      for (let mIdx = 0; mIdx < GEMINI_TTS_MODELS.length; mIdx += 1) {
        const ttsModel = GEMINI_TTS_MODELS[mIdx];
        try {
          const res = await fetch(`${GEMINI_TTS_INTERACTIONS_URL}?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: ttsModel,
              input: [{
                type: 'user_input',
                content: [{
                  type: 'text',
                  text,
                  annotations: [{ type: 'speech_metadata', style }],
                }],
              }],
              response_format: { type: 'audio' },
              generation_config: { speech_config: [{ voice }] },
              store: false,
            }),
          });
          if (myToken !== customTtsReqToken) {
            return { ok: false, cancelled: true };
          }
          if (res.ok) {
            const data = await res.json();
            if (myToken !== customTtsReqToken) {
              return { ok: false, cancelled: true };
            }
            let b64 = '';
            let audioMime = 'audio/wav';
            if (data && Array.isArray(data.steps)) {
              for (const step of data.steps) {
                if (step && step.type === 'model_output' && Array.isArray(step.content)) {
                  for (const item of step.content) {
                    if (item && item.type === 'audio' && item.data) {
                      b64 = item.data;
                      if (item.mime_type) audioMime = item.mime_type;
                    }
                  }
                }
              }
            }
            if (!b64 && data && Array.isArray(data.outputs)) {
              for (const out of data.outputs) {
                if (out && out.type === 'audio' && out.data) {
                  b64 = out.data;
                  if (out.mime_type) audioMime = out.mime_type;
                }
              }
            }
            if (b64) {
              const bin = atob(b64);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
              const blobUrl = URL.createObjectURL(new Blob([bytes], { type: audioMime }));
              customTtsBlobCache.set(cacheKey, blobUrl);
              playRawBlobUrl(blobUrl, triggerEl, onEnded, onStarted);
              return { ok: true };
            }
            lastTtsErr = `${ttsModel} returned empty audio`;
          } else {
            lastTtsErr = `TTS HTTP ${res.status}`;
            if (![403, 404, 429, 500, 503].includes(res.status)) break;
          }
        } catch (err) {
          if (myToken !== customTtsReqToken) {
            return { ok: false, cancelled: true };
          }
          lastTtsErr = (err && err.message) || 'network error';
        }
      }
      if (triggerEl) triggerEl.classList.remove('loading');
      clearPlayingIndicator();
    }

    // Offline / no-key fallback: only speak if a genuine th-TH OS voice is installed (never read Thai with an English voice!)
    if ('speechSynthesis' in window) {
      try {
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const thaiVoice = voices.find((v) => /^th(-|_|$)/i.test(v.lang || ''));
        if (thaiVoice) {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'th-TH';
          utter.voice = thaiVoice;
          utter.rate = rate;
          if (triggerEl) {
            activeAudioBtn = triggerEl;
            triggerEl.classList.remove('loading');
            triggerEl.classList.add('playing');
          }
          if (typeof onStarted === 'function') onStarted();
          utter.onend = () => {
            clearPlayingIndicator();
            if (typeof onEnded === 'function') onEnded({ ok: true });
          };
          utter.onerror = () => {
            clearPlayingIndicator();
            if (typeof onEnded === 'function') onEnded({ ok: false, reason: 'Thai speech synthesis error.' });
          };
          window.speechSynthesis.speak(utter);
          return { ok: true };
        }
      } catch {
        clearPlayingIndicator();
      }
    }

    clearPlayingIndicator();
    const reason = !apiKey
      ? 'Add your Gemini key in Settings for live Thai Whisper audio.'
      : `Could not play Thai audio (${lastTtsErr || 'check Gemini key or connection'}).`;
    const failRes = { ok: false, reason };
    if (typeof onEnded === 'function') onEnded(failRes);
    return failRes;
  }

  function stopAudio(opts = {}) {
    const stopRamp = opts.stopRamp !== false;
    customTtsReqToken += 1;
    shadowActive = false;
    if (shadowTimer) {
      clearTimeout(shadowTimer);
      shadowTimer = null;
    }
    if (stopRamp) {
      if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.stopSpeedRampLoop === 'function') {
        window.KhrapFlowPedagogy.stopSpeedRampLoop();
      }
      if (cardState && cardState.rampStep) {
        cardState.rampStep = 0;
      }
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

  function playUrl(url, triggerEl = null, onEnded = null, fallbackThaiText = null, fallbackRate = 0.92, onBlocked = null, opts = {}) {
    if (!url) {
      if (fallbackThaiText) {
        speakNativeGeminiOrBrowserThai(fallbackThaiText, fallbackRate, triggerEl, onEnded);
      }
      return;
    }
    const resolved = normalizeRelativeUrl(url);
    stopAudio({ stopRamp: !opts.keepRamp });
    if (triggerEl) {
      activeAudioBtn = triggerEl;
      triggerEl.classList.add('playing');
    }
    audioEl.src = resolved;
    audioEl.playbackRate = Number(prefs.playbackSpeed) || 1.0;
    audioEl.onended = () => {
      clearPlayingIndicator();
      if (typeof onEnded === 'function') onEnded();
    };
    audioEl.onerror = () => {
      const baseFallbackUrl = stripVariantFromAudioUrl(resolved);
      if (baseFallbackUrl && audioEl.src && !audioEl.dataset.retriedBase) {
        audioEl.dataset.retriedBase = '1';
        audioEl.src = baseFallbackUrl;
        audioEl.playbackRate = Number(prefs.playbackSpeed) || 1.0;
        const rp = audioEl.play();
        if (rp && typeof rp.catch === 'function') {
          rp.catch(() => {
            clearPlayingIndicator();
            if (typeof onBlocked === 'function') onBlocked();
          });
        }
        return;
      }
      delete audioEl.dataset.retriedBase;
      clearPlayingIndicator();
      if (fallbackThaiText) {
        speakNativeGeminiOrBrowserThai(fallbackThaiText, fallbackRate, triggerEl, onEnded);
      }
    };
    delete audioEl.dataset.retriedBase;
    const p = audioEl.play();
    if (dom.sessionStage && session && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.syncRibbonPlayhead === 'function') {
      window.KhrapFlowPedagogy.syncRibbonPlayhead(dom.sessionStage, audioEl);
    }
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        clearPlayingIndicator();
        if (typeof onBlocked === 'function') onBlocked();
        else if (typeof onEnded === 'function') onEnded({ ok: false, reason: 'Audio playback blocked — tap again.' });
      });
    }
  }

  function startShadowLoop(slowUrl, naturalUrl, triggerEl, fallbackThai = null) {
    if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.startSpeedRampLoop === 'function') {
      stopAudio();
      window.KhrapFlowPedagogy.startSpeedRampLoop({
        slowUrl: slowUrl || '',
        natUrl: naturalUrl || '',
        thai: fallbackThai || '',
        triggerEl,
        playFn: (u, el, cb, th, r) => playUrl(u, el, cb, th, r, null, { keepRamp: true }),
        onStep: (step) => {
          if (cardState) {
            cardState.rampStep = step;
            renderCurrentCard();
          }
        },
        onEchoReady: () => {
          if (cardState) {
            cardState.rampStep = 0;
            renderCurrentCard();
          }
          if (prefs.autoRecord && !autoRecordBlockedSession) {
            startVoiceRecording({ auto: true, promptLabel: '🎙️ Echo aloud now…' });
          }
        },
        onComplete: () => {
          if (cardState) {
            cardState.rampStep = 0;
            renderCurrentCard();
          }
        },
      });
      return;
    }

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

  function warmMicAudioContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      if (!recAudioCtx || recAudioCtx.state === 'closed') {
        recAudioCtx = new AudioCtx();
      }
      if (recAudioCtx.state === 'suspended' && typeof recAudioCtx.resume === 'function') {
        recAudioCtx.resume().catch(() => {});
      }
      return recAudioCtx;
    } catch {
      return null;
    }
  }

  function stopMicAnalyzer() {
    if (recMicSource) {
      try { recMicSource.disconnect(); } catch {}
      recMicSource = null;
    }
    recAnalyser = null;
    recPcmBuf = null;
  }

  function startMicAnalyzer(stream) {
    stopMicAnalyzer();
    recAnalyzerActive = false;
    recHadSpeech = false;
    recSpeechFrames = 0;
    recNoiseFloor = 0.005;
    recLastSpeechTs = 0;
    recPeakRms = 0;
    recVadIgnoreUntilTs = 0;

    if (!stream) return;
    const ctx = warmMicAudioContext();
    if (!ctx) return;
    try {
      recMicSource = ctx.createMediaStreamSource(stream);
      recAnalyser = ctx.createAnalyser();
      recAnalyser.fftSize = 1024;
      recAnalyser.smoothingTimeConstant = 0.2;
      recMicSource.connect(recAnalyser);
      recPcmBuf = new Float32Array(recAnalyser.fftSize);
    } catch {
      stopMicAnalyzer();
    }
  }

  function guardRecordingForUiHint(muteMs = 550) {
    if (!isRecording) return;
    const now = Date.now();
    recVadIgnoreUntilTs = Math.max(recVadIgnoreUntilTs, now + Math.max(250, Number(muteMs) || 550));
    if (!recHadSpeech || (recSpeechFrames <= 2 && now - recLastSpeechTs < 400)) {
      recHadSpeech = false;
      recSpeechFrames = 0;
      recLastSpeechTs = 0;
      recStartTs = now;
      if (cardState && cardState.autoRecState === 'hearing') {
        cardState.autoRecState = 'listening';
      }
    }
  }

  function sampleMicVoiceActivity() {
    if (Date.now() < recVadIgnoreUntilTs) return false;
    if (recAudioCtx && recAudioCtx.state === 'suspended') {
      recAudioCtx.resume().catch(() => {});
    }
    if (!recAnalyser || !recPcmBuf || !recAudioCtx || recAudioCtx.state !== 'running') {
      return false;
    }
    try {
      recAnalyser.getFloatTimeDomainData(recPcmBuf);
    } catch {
      return false;
    }
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < recPcmBuf.length; i += 1) {
      const v = recPcmBuf[i];
      const av = Math.abs(v);
      if (av > peak) peak = av;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / recPcmBuf.length);
    if (peak > 0.00005) recAnalyzerActive = true;
    if (rms > recPeakRms) recPeakRms = rms;

    const speechThresh = Math.max(0.0085, recNoiseFloor * 2.2);
    const peakThresh = Math.max(0.055, recNoiseFloor * 4.0);
    const isSpeech = rms >= speechThresh || peak >= peakThresh;
    if (isSpeech) {
      recSpeechFrames += 1;
      recLastSpeechTs = Date.now();
      if (recSpeechFrames >= 2 || peak >= Math.max(0.08, recNoiseFloor * 5.0)) {
        recHadSpeech = true;
      }
    } else if (rms > 0.0001 && rms < 0.018) {
      // Gently adapt ambient noise floor during pre-speech and post-speech quiet troughs so AC/fan hum never blocks the 1.05s auto-stop
      const alpha = recHadSpeech ? 0.08 : 0.15;
      recNoiseFloor = Math.max(0.0025, Math.min(0.016, recNoiseFloor * (1 - alpha) + rms * alpha));
    }
    return isSpeech;
  }

  function stopRecording(discard = false) {
    if (discard) {
      recStartToken += 1;
      isStartingRecording = false;
    }
    if (recTimerInterval) {
      clearInterval(recTimerInterval);
      recTimerInterval = null;
    }
    if (!discard) {
      // Capture final frame before disconnecting analyzer so early taps never lose short utterances
      sampleMicVoiceActivity();
    }
    stopMicAnalyzer();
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

  function cancelAutoRecord() {
    autoRecToken += 1;
    recStartToken += 1;
    isStartingRecording = false;
    if (autoRecTimer) {
      clearTimeout(autoRecTimer);
      autoRecTimer = null;
    }
  }

  function cancelAutoAdvance() {
    autoAdvanceToken += 1;
    if (autoAdvanceTimer) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
    if (cardState) {
      cardState.autoAdvancing = false;
      cardState.autoAdvanceHasTip = false;
    }
  }

  function isPassingGradeForAutoAdvance(cs, ratingInfo) {
    if (!cs || !ratingInfo || cs.overridden || cs.forgotClicked) return false;
    if (cs.aiToneScore !== null && cs.aiToneScore !== undefined) {
      // Allow 6+/10 across Stage 1, 2, and 3 (6–8/10 with tone tips gets a 2.2s glance + Stay & Read Tip; <6/10 hard-holds for retry)
      return Number(cs.aiToneScore) >= 6;
    }
    if (cs.speechVerdict) {
      return cs.speechVerdict === 'pass';
    }
    if (cs.drillType === 'listen_tap' && cs.stage > 1) {
      return Boolean(cs.listenCorrect && cs.wrongTaps === 0);
    }
    if (cs.voiceDetected) {
      return ratingInfo.rating === 'good' || ratingInfo.rating === 'easy';
    }
    return false;
  }

  function scheduleAutoAdvanceOnPass(cs, ratingInfo, delayMs = 450) {
    cancelAutoAdvance();
    if (!session || !cs || cardState !== cs) return false;

    const hasAiScore = cs.aiToneScore !== null && cs.aiToneScore !== undefined;
    const aiScoreNum = hasAiScore ? Number(cs.aiToneScore) : null;

    if (!prefs.autoAdvance) {
      if (hasAiScore && aiScoreNum < 6) {
        cs.autoRecLabel = `🎯 Tone ${aiScoreNum}/10 — check tips & retry or tap Next →`;
      } else {
        cs.autoRecLabel = '⏸ Auto-Next OFF — tap Next Card →';
      }
      return false;
    }

    if (!isPassingGradeForAutoAdvance(cs, ratingInfo)) {
      if (hasAiScore && aiScoreNum < 6) {
        cs.autoRecLabel = `🎯 Tone ${aiScoreNum}/10 — check tips & retry or tap Next →`;
      } else if (cs.forgotClicked) {
        cs.autoRecLabel = '👀 Review phrase & tap Next Card →';
      } else if (cs.drillType === 'listen_tap' && cs.stage > 1 && (!cs.listenCorrect || cs.wrongTaps > 0)) {
        cs.autoRecLabel = '👂 Review the meaning & tap Next Card →';
      } else if (cs.voiceDetected) {
        cs.autoRecLabel = '🎯 Check tips & retry or tap Next Card →';
      }
      return false;
    }

    const myToken = autoAdvanceToken;
    const isLast = session.index >= session.cards.length - 1;
    const fixSyllables = (cs.aiCoachResult && Array.isArray(cs.aiCoachResult.syllables))
      ? cs.aiCoachResult.syllables.filter((s) => s && s.status === 'fix')
      : [];
    // Clean pass (9-10/10 or zero syllable fixes on 7-8) -> instant zip; 6-8/10 with a tone tip -> snappy 2.2s glance + 5.4s lingering subtitle toast!
    const hasMinorToneTip = Boolean(hasAiScore && (aiScoreNum < 7 || (aiScoreNum < 9 && fixSyllables.length > 0)));
    const effectiveDelayMs = hasMinorToneTip ? 2200 : delayMs;

    const scoreBadge = hasAiScore
      ? `${aiScoreNum}/10`
      : (ratingInfo.rating === 'easy' ? 'Easy' : 'Pass');
    const firstFix = fixSyllables[0];
    const quickFixText = firstFix
      ? `${firstFix.text}${firstFix.note ? ` (${firstFix.note})` : ''}`
      : ((cs.aiCoachResult && cs.aiCoachResult.overall_tip) ? String(cs.aiCoachResult.overall_tip).slice(0, 64) : '');

    cs.autoAdvancing = true;
    cs.autoAdvanceHasTip = hasMinorToneTip;
    cs.autoRecState = 'passed';
    if (hasMinorToneTip) {
      const verdictWord = (hasAiScore && aiScoreNum < 7) ? 'Close' : 'Pass';
      const watchPart = quickFixText ? ` · Watch: ${quickFixText}` : '';
      cs.autoRecLabel = isLast
        ? `✅ ${scoreBadge} ${verdictWord}${watchPart} · Finishing…`
        : `✅ ${scoreBadge} ${verdictWord}${watchPart} · Next in 2s`;
      showToast(`✓ ${scoreBadge} ${verdictWord}${watchPart}`, 'success', 5400);
    } else {
      cs.autoRecLabel = isLast
        ? `✅ ${scoreBadge} Clean! · Finishing sprint…`
        : `✅ ${scoreBadge} Clean! · Next card…`;
      showToast(
        isLast ? `✓ ${scoreBadge} Clean! · Sprint complete!` : `✓ ${scoreBadge} Clean! · Next →`,
        'success',
        2400
      );
    }

    autoAdvanceTimer = setTimeout(() => {
      autoAdvanceTimer = null;
      if (myToken !== autoAdvanceToken || !session || cardState !== cs) return;
      cs.autoAdvancing = false;
      cs.autoAdvanceHasTip = false;
      advanceToNextCard();
    }, effectiveDelayMs);

    return true;
  }

  function computeSmartRecMaxSec(cs = cardState) {
    const sylCount = (cs && cs.card && cs.card.phrase && Array.isArray(cs.card.phrase.syllables))
      ? cs.card.phrase.syllables.length
      : 6;
    // Generous beginner headroom: 8.5s for short phrases up to 13.0s for long 10+ syllable phrases
    return Math.min(13.0, Math.max(8.5, Math.round((5.5 + sylCount * 0.65) * 2) / 2));
  }

  function scheduleAutoRecordAfterMs(delayMs, promptLabel, maxSec = null) {
    cancelAutoRecord();
    if (!prefs.autoRecord || autoRecordBlockedSession || !session || !cardState) return;
    const myToken = autoRecToken;
    const targetCard = cardState;
    const resolvedMaxSec = Number.isFinite(Number(maxSec)) && Number(maxSec) > 0
      ? Number(maxSec)
      : computeSmartRecMaxSec(targetCard);
    targetCard.autoRecLabel = promptLabel;

    autoRecTimer = setTimeout(() => {
      autoRecTimer = null;
      if (myToken !== autoRecToken || !session || cardState !== targetCard) return;
      if (!prefs.autoRecord || autoRecordBlockedSession || isRecording || isStartingRecording) return;
      if (targetCard.stage !== 1 && targetCard.revealed) return;
      startVoiceRecording({ auto: true, maxSec: resolvedMaxSec, promptLabel });
    }, delayMs);
  }

  function syncSessionAutoRecChip() {
    if (!dom.btnSessionAutoRec) return;
    const on = Boolean(prefs.autoRecord && !autoRecordBlockedSession);
    dom.btnSessionAutoRec.classList.toggle('active', on);
    dom.btnSessionAutoRec.textContent = on ? '🎙️ Auto-Rec ON' : '🎙️ Auto-Rec OFF';
  }

  function syncSessionAutoAdvanceChip() {
    if (!dom.btnSessionAutoAdvance) return;
    const on = Boolean(prefs.autoAdvance);
    dom.btnSessionAutoAdvance.classList.toggle('active', on);
    dom.btnSessionAutoAdvance.textContent = on ? '⏭ Auto-Next ON' : '⏭ Auto-Next OFF';
  }

  function openSongStudio(songIdOrOpts = null) {
    if (window.KhrapFlowSongStudio && typeof window.KhrapFlowSongStudio.open === 'function') {
      stopAudio();
      window.KhrapFlowSongStudio.open(songIdOrOpts);
    } else {
      showToast('Song Studio is loading — try again in a moment.', 'info');
    }
  }

  // 🎮 Shower Arcade (shower-arcade.js) — window.KhrapFlowArcade, aliased as window.KhrapFlowConnect
  function arcadeApi() {
    return window.KhrapFlowArcade || window.KhrapFlowConnect || null;
  }

  function isArcadeOpen() {
    const api = arcadeApi();
    return Boolean(api && typeof api.isOpen === 'function' && api.isOpen());
  }

  function openKhrapConnect(gameOrOpts = null) {
    const api = arcadeApi();
    if (api && typeof api.open === 'function') {
      stopAudio();
      api.open(gameOrOpts || undefined);
    } else {
      showToast('Shower Arcade is loading — try again in a moment.', 'info');
    }
  }

  function getSleepBeatsTimerMinutes() {
    if (prefs.sleepTimer === '15') return 15;
    if (prefs.sleepTimer === '30') return 30;
    if (prefs.sleepTimer === 'loop') return 0;
    return 20;
  }

  async function toggleVoiceRecording() {
    if (!cardState) return;
    warmMicAudioContext();
    cancelAutoAdvance();
    cancelAutoRecord();
    if (isRecording) {
      // Treat manual stop as ready for automatic speech & tone evaluation
      recAutoMode = true;
      stopRecording(false);
      return;
    }
    if (isStartingRecording) return;
    await startVoiceRecording({ auto: true, maxSec: computeSmartRecMaxSec(cardState), promptLabel: '🎙️ Speak aloud now…' });
  }

  async function startVoiceRecording({ auto = false, maxSec = null, promptLabel = 'Recording...' } = {}) {
    if (!cardState) return;
    if (isRecording || isStartingRecording) return;
    const initialMaxSec = Number.isFinite(Number(maxSec)) && Number(maxSec) > 0
      ? Number(maxSec)
      : computeSmartRecMaxSec(cardState);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      if (auto) {
        if (!autoRecordBlockedSession) {
          autoRecordBlockedSession = true;
          syncSessionAutoRecChip();
    syncSessionAutoAdvanceChip();
          showToast('Mic unavailable — Auto-Rec paused for this session.', 'info');
        }
        cardState.autoRecLabel = 'Auto-Rec unavailable — tap Done / Check when ready';
      } else {
        cardState.speechStatus = { text: 'Voice recorder unavailable in this browser — speak aloud & tap Check.', verdict: null };
      }
      renderCurrentCard();
      return;
    }

    cancelAutoAdvance();
    stopAudio();
    stopMic();
    cardState.aiCoachResult = null;
    cardState.aiCoachError = null;
    cardState.autoRecState = 'listening';
    recAutoMode = Boolean(auto);
    recMaxSec = initialMaxSec;
    const targetCard = cardState;
    const myStartToken = ++recStartToken;
    isStartingRecording = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (myStartToken !== recStartToken || !session || cardState !== targetCard) {
        isStartingRecording = false;
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStream = stream;
      isStartingRecording = false;
      startMicAnalyzer(mediaStream);
      const mimeType = pickSupportedRecorderMime();
      recChunks = [];
      mediaRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
      };

      mediaRecorder.onstop = () => {
        // Snapshot VAD metrics before cleaning up analyzer & stream
        const analyzerRan = recAnalyzerActive;
        const detectedVoice = recHadSpeech;
        stopMicAnalyzer();
        if (mediaStream) {
          mediaStream.getTracks().forEach((t) => t.stop());
          mediaStream = null;
        }
        isRecording = false;
        isStartingRecording = false;
        const wasAuto = recAutoMode;
        recAutoMode = false;
        if (recTimerInterval) {
          clearInterval(recTimerInterval);
          recTimerInterval = null;
        }
        if (!cardState || cardState !== targetCard) {
          return;
        }

        let blob = null;
        const durNum = Math.min(recMaxSec, Math.max(0.3, (Date.now() - recStartTs) / 1000));
        const durSec = durNum.toFixed(1);
        if (recChunks.length > 0) {
          if (cardState.recordingUrl) {
            try { URL.revokeObjectURL(cardState.recordingUrl); } catch {}
          }
          const finalMime = (mediaRecorder && mediaRecorder.mimeType) || mimeType || 'audio/webm';
          blob = new Blob(recChunks, { type: finalMime });
          cardState.recordingBlob = blob;
          cardState.recordingUrl = URL.createObjectURL(blob);
        }

        // If Web Audio Analyser ran cleanly and detected zero vocal energy, block silent auto-pass ($0 API spend!)
        // If an exotic mobile WebView could not run AnalyserNode (!analyzerRan), fall back to Gemini's speech_detected check when key exists.
        const hasUsableBlob = Boolean(blob && blob.size > 500);
        const passedVoiceGate = hasUsableBlob && (detectedVoice || (!analyzerRan && Boolean(getGeminiKey())));

        if (!passedVoiceGate) {
          cardState.voiceDetected = false;
          cardState.spokeAloud = false;
          cardState.autoRecState = 'silent';
          if (cardState.stage === 1) {
            cardState.autoRecLabel = '🔇 No voice detected — tap 🎙️ Record & echo aloud';
            cardState.speechStatus = {
              text: 'No speech detected in mic — tap 🎙️ Record to echo aloud.',
              verdict: { cls: 'retry', label: 'No Voice' },
            };
          } else {
            cardState.autoRecLabel = '🔇 No voice detected — tap 🎙️ Record to speak, or Forgot / Need Hint';
            cardState.speechStatus = {
              text: 'No speech detected — tap 🎙️ Record to answer aloud, or tap Forgot / Need Hint.',
              verdict: { cls: 'retry', label: 'No Voice' },
            };
          }
          renderCurrentCard();
          return;
        }

        // Real voice detected! Lock responseMs before any network roundtrip to Gemini 4
        cardState.voiceDetected = true;
        cardState.spokeAloud = true;
        cardState.autoRecState = 'heard';
        if (cardState.responseMs === null) {
          cardState.responseMs = Math.max(100, Date.now() - cardState.startedAt);
        }

        // Primary path: automatically evaluate pronunciation & 5 tones with Gemini AI Tone Coach whenever key is configured
        if (getGeminiKey()) {
          cardState.autoRecLabel = '✨ Gemini AI Tone Coach checking your tones…';
          cardState.speechStatus = { text: `Heard ${durSec}s — analyzing Bangkok tones with Gemini AI…`, verdict: null };
          renderCurrentCard();
          runAiToneCoach({ autoTriggered: true });
          return;
        }

        // Zero-key / offline fallback (still protected by local Web Audio RMS voice gate so silence never passes!)
        cardState.speechStatus = {
          text: `Recorded ${durSec}s — tap Native → Me or add Gemini key in Settings for AI tone scoring`,
          verdict: { cls: 'pass', label: 'Voice Heard' },
        };
        cardState.autoRecLabel = `Recorded ${durSec}s — tap Native → Me to compare`;

        if (wasAuto) {
          if (cardState.stage === 1) {
            completeStage1Echo();
            return;
          }
          if (cardState.stage > 1 && !cardState.revealed) {
            handleRevealAndAutoRate(false);
            return;
          }
          if (cardState.stage > 1 && cardState.revealed) {
            recomputeAutoRatingInPlace();
            return;
          }
        }
        renderCurrentCard();
      };

      isRecording = true;
      recStartTs = Date.now();
      let currentMaxSec = initialMaxSec;
      const hardMaxSec = initialMaxSec + 4.0;
      cardState.autoRecLabel = `${promptLabel} ${currentMaxSec.toFixed(1)}s`;
      cardState.speechStatus = { text: `${promptLabel} 0.0s / ${currentMaxSec.toFixed(1)}s (tap Stop)`, verdict: null };
      mediaRecorder.start();
      renderCurrentCard();

      recTimerInterval = setInterval(() => {
        const nowTs = Date.now();
        const elapsed = (nowTs - recStartTs) / 1000;
        sampleMicVoiceActivity();

        // Never cut off a learner mid-sentence: if speech was just heard near the cap, extend up to +4s automatically
        if (recHadSpeech && recLastSpeechTs > 0 && (nowTs - recLastSpeechTs) < 1200 && elapsed >= currentMaxSec - 0.6 && currentMaxSec < hardMaxSec) {
          currentMaxSec = Math.min(hardMaxSec, currentMaxSec + 2.0);
          recMaxSec = currentMaxSec;
        }
        const rem = Math.max(0, currentMaxSec - elapsed);

        const livePrefix = recHadSpeech ? '🟢 Hearing you…' : promptLabel;
        if (cardState) {
          cardState.autoRecState = recHadSpeech ? 'hearing' : 'listening';
          cardState.autoRecLabel = `${livePrefix} ${rem.toFixed(1)}s left`;
        }
        const statusEl = $('#speech-status-line');
        const bannerEl = $('#autorec-banner');
        if (statusEl) {
          statusEl.textContent = `${livePrefix} ${Math.min(currentMaxSec, elapsed).toFixed(1)}s / ${currentMaxSec.toFixed(1)}s (tap Stop when done)`;
        }
        if (bannerEl) {
          bannerEl.textContent = `${livePrefix} ${rem.toFixed(1)}s left`;
          bannerEl.classList.toggle('hearing', recHadSpeech);
        }

        // Crisp speech-end auto-stop: generous 8.5-13s ceiling, stops crisply after 1.05s of trailing quiet
        if (recAutoMode && recHadSpeech && elapsed >= 1.2 && recLastSpeechTs > 0 && (nowTs - recLastSpeechTs) >= 1050) {
          stopRecording(false);
          return;
        }
        if (elapsed >= currentMaxSec) {
          stopRecording(false);
        }
      }, 50);
    } catch {
      isStartingRecording = false;
      stopRecording(true);
      recAutoMode = false;
      if (auto) {
        if (!autoRecordBlockedSession) {
          autoRecordBlockedSession = true;
          syncSessionAutoRecChip();
    syncSessionAutoAdvanceChip();
          showToast('Mic permission unavailable — Auto-Rec paused for this session.', 'info');
        }
        cardState.autoRecLabel = 'Mic unavailable — speak aloud & tap Check';
      } else {
        cardState.speechStatus = { text: 'Microphone permission denied — speak aloud & tap Check.', verdict: null };
      }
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
        cardState.speechVerdict = verdict;
        stopMic();
        if (!cardState.revealed) {
          handleRevealAndAutoRate(false);
        } else {
          recomputeAutoRatingInPlace();
        }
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

  // ---- Tier 3: Automatic Gemini AI Tone Coach (v1/interactions) ----
  const TONE_COACH_SCHEMA = {
    type: 'object',
    properties: {
      speech_detected: { type: 'boolean' },
      target_attempted: { type: 'boolean' },
      heard_thai: { type: 'string' },
      score_10: { type: 'integer' },
      verdict: { type: 'string' },
      syllables: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            status: { type: 'string', enum: ['ok', 'fix'] },
            note: { type: 'string' },
          },
          required: ['text', 'status', 'note'],
        },
      },
      overall_tip: { type: 'string' },
    },
    required: ['speech_detected', 'target_attempted', 'heard_thai', 'score_10', 'verdict', 'syllables', 'overall_tip'],
  };

  const CUSTOM_PACK_SCHEMA = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      icon: { type: 'string' },
      phrases: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            english: { type: 'string' },
            thai: { type: 'string' },
            romanization: { type: 'string' },
            syllables: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  tone: { type: 'string', enum: ['mid', 'low', 'falling', 'high', 'rising'] },
                },
                required: ['text', 'tone'],
              },
            },
            literal_gloss: { type: 'string' },
            usage_tip: { type: 'string' },
            distractors_en: { type: 'array', items: { type: 'string' } },
            dialogue_prompt: {
              type: 'object',
              nullable: true,
              properties: {
                speaker_gender: { type: 'string', enum: ['female', 'male'] },
                role: { type: 'string' },
                thai: { type: 'string' },
                romanization: { type: 'string' },
                english: { type: 'string' },
              },
            },
          },
          required: ['english', 'thai', 'romanization', 'syllables', 'literal_gloss', 'usage_tip', 'distractors_en'],
        },
      },
    },
    required: ['title', 'subtitle', 'icon', 'phrases'],
  };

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

  function extractJsonFromInteractionResponse(data) {
    let text = '';
    if (data && Array.isArray(data.steps)) {
      for (let i = data.steps.length - 1; i >= 0; i -= 1) {
        const step = data.steps[i];
        if (step && step.type === 'model_output' && Array.isArray(step.content)) {
          text = step.content
            .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
            .map((c) => c.text)
            .join('')
            .trim();
          if (text) break;
        }
      }
    }
    if (!text && data && typeof data.output_text === 'string') {
      text = data.output_text.trim();
    }
    if (!text) throw new Error('Empty Gemini 4 response');
    const cleaned = text.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '').trim();
    return JSON.parse(cleaned);
  }

  async function callGeminiInteractionJson({
    models = GEMINI_TONE_MODELS,
    input,
    schema,
    thinkingLevel = 'low',
    temperature = 0.2,
  }) {
    const apiKey = getGeminiKey();
    if (!apiKey) {
      throw new Error('NO_KEY');
    }

    const url = `${GEMINI_INTERACTIONS_URL}?key=${encodeURIComponent(apiKey)}`;
    let lastErr = null;

    for (let idx = 0; idx < models.length; idx += 1) {
      const model = models[idx];
      const payload = {
        model,
        input,
        generation_config: {
          thinking_level: thinkingLevel,
          temperature,
        },
        response_format: schema
          ? { type: 'text', mime_type: 'application/json', schema }
          : { type: 'text', mime_type: 'application/json' },
        store: false,
      };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const json = await res.json();
        return extractJsonFromInteractionResponse(json);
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
      // Allow fallback from paid-only models (e.g. gemini-4-neon on Free Tier -> 403/429) or transient 404/500/503
      const retryable = [403, 404, 429, 500, 503].includes(res.status);
      if (!retryable || idx === models.length - 1) {
        throw lastErr;
      }
    }
    throw lastErr || new Error('Gemini 4 request failed');
  }

  async function runAiToneCoach({ autoTriggered = false } = {}) {
    if (!cardState) return;
    const targetCard = cardState;
    const apiKey = getGeminiKey();
    if (!apiKey) {
      if (!autoTriggered) {
        showToast('Add your personal Gemini key in Settings to use AI Tone Coach.', 'info');
        targetCard.aiCoachError = 'No Gemini key saved yet. Open Settings → AI Tone Coach to add your device-only key.';
        renderCurrentCard();
      }
      return;
    }
    if (!targetCard.recordingBlob) {
      if (!autoTriggered) {
        showToast('Tap 🎙️ Record first (1–6s), then tap ✨ AI Tone Coach.', 'info');
        targetCard.aiCoachError = 'Record your voice first (🎙️ Record), then tap ✨ AI Tone Coach.';
        renderCurrentCard();
      }
      return;
    }

    targetCard.aiCoachLoading = true;
    targetCard.aiCoachError = null;
    targetCard.aiCoachResult = null;
    renderCurrentCard();

    try {
      const p = targetCard.card.phrase;
      const base64Audio = await blobToBase64(targetCard.recordingBlob);
      const mimeType = cleanAudioMime(targetCard.recordingBlob.type);
      const expectedSyllables = (p.syllables || []).map((s) => `${s.text}(${s.tone})`).join(' ');

      const prompt = [
        'You are an expert Bangkok Thai pronunciation and 5-tone coach for a male learner.',
        `Target phrase: Thai="${p.thai}", Romanization="${p.romanization}", English="${p.english}".`,
        `Expected 5-tone syllable targets: ${expectedSyllables}.`,
        'CRITICAL HONESTY RULES:',
        '1. If the audio contains ONLY silence, room noise, clicks, coughs, sighs, or unintelligible mumbles, set speech_detected=false, target_attempted=false, heard_thai="", score_10=0, verdict="No Speech Heard", syllables=[], and ask them to speak clearly into the mic in overall_tip. NEVER hallucinate target words in silent or noisy clips.',
        '2. If the learner spoke unrelated non-Thai words or a completely different phrase, set speech_detected=true, target_attempted=false, score_10=1 or 2, verdict="Wrong Phrase", and note what was heard.',
        '3. Otherwise set speech_detected=true, target_attempted=true, and strictly grade every target syllable for Bangkok Thai tone contour, vowel length, and male politeness (khráp) on a 1-10 scale (9-10 = natural Bangkok tones, 7-8 = understandable with minor drift, 5-6 = noticeable tone error, 1-4 = major tone/word errors).',
        '4. ROMANIZATION FORMAT: NEVER use IPA/Paiboon phonetic symbols (no open-o, epsilon, schwa, engma, glottal stop, or barred vowels). Use ONLY plain English letters a-z with standard tone accents (à á â ǎ), e.g. nói, nòi, khǎw, láew, ngoen, choen.',
      ].join('\n');

      const result = await callGeminiInteractionJson({
        models: GEMINI_TONE_MODELS,
        input: [
          { type: 'audio', mime_type: mimeType, data: base64Audio },
          { type: 'text', text: prompt },
        ],
        schema: TONE_COACH_SCHEMA,
        thinkingLevel: 'low',
        temperature: 0.2,
      });

      if (!cardState || cardState !== targetCard) return;
      if (result) {
        if (result.overall_tip) result.overall_tip = sanitizeRomanization(result.overall_tip);
        if (Array.isArray(result.syllables)) {
          result.syllables = result.syllables.map((s) => ({
            ...s,
            text: sanitizeRomanization(s && s.text),
            note: sanitizeRomanization(s && s.note),
          }));
        }
      }
      targetCard.aiCoachLoading = false;
      targetCard.aiCoachResult = result;

      const rawScore = Number(result && result.score_10);
      const speechDetected = Boolean(result && result.speech_detected !== false && Number.isFinite(rawScore) && rawScore > 0);
      const targetAttempted = Boolean(speechDetected && result.target_attempted !== false);

      if (speechDetected && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.recordAiCoachSyllables === 'function') {
        window.KhrapFlowPedagogy.recordAiCoachSyllables(p, result);
      }

      if (!speechDetected) {
        targetCard.voiceDetected = false;
        targetCard.spokeAloud = false;
        targetCard.aiToneScore = null;
        targetCard.autoRecState = 'silent';
        targetCard.autoRecLabel = '🔇 No clear Thai speech heard — tap 🎙️ Record & speak aloud';
        targetCard.speechStatus = {
          text: (result && result.overall_tip) || 'No clear voice heard — tap 🎙️ Record to speak again.',
          verdict: { cls: 'retry', label: 'No Voice' },
        };
        renderCurrentCard();
        return;
      }

      const clampedScore = Math.max(1, Math.min(10, Math.round(rawScore)));
      const effectiveScore = targetAttempted ? clampedScore : Math.min(clampedScore, 2);
      targetCard.aiToneScore = effectiveScore;
      targetCard.voiceDetected = true;
      targetCard.spokeAloud = true;
      targetCard.autoRecState = 'heard';

      const pillCls = effectiveScore >= 7 ? 'pass' : (effectiveScore >= 5 ? 'close' : 'retry');
      const pillLabel = effectiveScore >= 7 ? 'Pass' : (effectiveScore >= 5 ? 'Close' : 'Retry');
      const heardNote = (isThaiVisibleOnCard() && result.heard_thai) ? ` (“${result.heard_thai}”)` : '';
      targetCard.speechStatus = {
        text: `Gemini AI score ${effectiveScore}/10${heardNote}`,
        verdict: { cls: pillCls, label: pillLabel },
      };

      if (targetCard.stage === 1) {
        if (!targetCard.loggedReview && effectiveScore < 5) {
          targetCard.autoRecLabel = `🎯 Tone ${effectiveScore}/10 — check tips below & tap 🎙️ Retry Echo`;
          renderCurrentCard();
          return;
        }
        targetCard.autoRecLabel = `✨ Gemini AI Tone Score: ${effectiveScore}/10`;
        completeStage1Echo();
        return;
      }

      targetCard.autoRecLabel = `✨ Gemini AI Tone Score: ${effectiveScore}/10`;
      if (!targetCard.revealed) {
        handleRevealAndAutoRate(false);
        return;
      }
      recomputeAutoRatingInPlace();
    } catch (err) {
      if (!cardState || cardState !== targetCard) return;
      targetCard.aiCoachLoading = false;
      targetCard.aiCoachError = err.message === 'NO_KEY'
        ? 'Add your personal Gemini key in Settings first.'
        : `Gemini AI Tone Coach unavailable (${err.message})`;

      if (autoTriggered && targetCard.voiceDetected) {
        targetCard.autoRecLabel = '🎙️ Voice recorded (AI Tone Coach temporarily unavailable)';
        if (targetCard.stage === 1) {
          completeStage1Echo();
          return;
        }
        if (targetCard.stage > 1 && !targetCard.revealed) {
          handleRevealAndAutoRate(false);
          return;
        }
      }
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
    dom.customPackStatus.textContent = 'Generating 8 male spoken Bangkok Thai phrases with Gemini AI...';

    const prompt = [
      'Create a custom spoken Bangkok Thai phrase pack for a MALE learner traveling for leisure/business in Thailand.',
      `Scenario: "${topic}"`,
      `Track: "${track}"`,
      'STRICT RULES:',
      '1. Exactly 8 high-frequency natural spoken Bangkok Thai phrases.',
      '2. Every user reply phrase.thai MUST be male speech ending naturally in ครับ — ZERO female particles (ค่ะ, คะ, ดิฉัน, หนู).',
      '3. ZERO ASCII Latin letters or Arabic digits inside any Thai script field (transliterate loanwords into Thai script).',
      '4. Every syllables array MUST match romanization syllable-for-syllable with accurate spoken Bangkok tones ("mid"|"low"|"falling"|"high"|"rising").',
      '5. ROMANIZATION FORMAT: NEVER use IPA/Paiboon phonetic symbols (no open-o, epsilon, schwa, engma, glottal stop, or barred vowels). Use ONLY plain English letters a-z with standard tone accents (à á â ǎ), e.g. nói, nòi, khǎw, láew, ngoen, choen.',
      '6. Include realistic dialogue_prompt (local female/male speaker) on at least 4 of the 8 phrases.',
      'Return strict JSON ONLY:',
      '{"title": "<short 3-5 word mission title>", "subtitle": "<short 1-line subtitle>", "icon": "<single relevant emoji>", "phrases": [{"english": "...", "thai": "...", "romanization": "...", "syllables": [{"text": "...", "tone": "mid"|"low"|"falling"|"high"|"rising"}], "literal_gloss": "word · word · [polite-m]", "usage_tip": "...", "distractors_en": ["...", "...", "..."], "dialogue_prompt": null | {"speaker_gender": "female"|"male", "role": "...", "thai": "...", "romanization": "...", "english": "..."}}]}',
    ].join('\n');

    try {
      const pack = await callGeminiInteractionJson({
        models: GEMINI_PACK_MODELS,
        input: [{ type: 'text', text: prompt }],
        schema: CUSTOM_PACK_SCHEMA,
        thinkingLevel: 'medium',
        temperature: 0.35,
      });
      if (!pack || !Array.isArray(pack.phrases) || pack.phrases.length === 0) {
        throw new Error('Gemini returned no phrases.');
      }

      const packId = `custom_${Date.now().toString(36)}`;
      const existingCustom = loadCustomMissions();
      const nextOrder = 100 + existingCustom.modules.length + 1;

      const cleanPhrases = pack.phrases
        .filter((p) => p && p.english && p.thai && p.romanization)
        .filter((p) => !/(?:ค่ะ|คะ|นะคะ|ดิฉัน|หนู)/.test(p.thai))
        .slice(0, 10)
        .map((p, idx) => ({
          id: `${packId}_p${String(idx + 1).padStart(2, '0')}`,
          module_id: packId,
          track,
          difficulty: 2,
          english: String(p.english).trim(),
          thai: String(p.thai).trim(),
          romanization: sanitizeRomanization(String(p.romanization).trim()),
          syllables: Array.isArray(p.syllables) ? p.syllables.map((s) => ({
            text: sanitizeRomanization(String(s.text || '').trim()),
            tone: normalizeTone(s.tone),
          })) : [],
          literal_gloss: sanitizeRomanization(String(p.literal_gloss || '').trim()),
          usage_tip: sanitizeRomanization(String(p.usage_tip || '').trim()),
          distractors_en: Array.isArray(p.distractors_en) ? p.distractors_en.slice(0, 3).map(String) : [],
          dialogue_prompt: p.dialogue_prompt && p.dialogue_prompt.thai ? {
            speaker_gender: p.dialogue_prompt.speaker_gender === 'male' ? 'male' : 'female',
            role: String(p.dialogue_prompt.role || 'Bangkok Local'),
            thai: String(p.dialogue_prompt.thai).trim(),
            romanization: sanitizeRomanization(String(p.dialogue_prompt.romanization || '').trim()),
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
  // Live OLED Sleep Player (Unified Single AudioContext — Steady Uninterrupted Rain!)
  // ========================================================================

  const SLEEP_MIN_TOPUP_PHRASES = 12;

  function getEffectiveSleepPlan() {
    if (!appState) {
      return {
        weak: [],
        today: [],
        review: [],
        preview: [],
        uniqueCovered: [],
        masteredIds: new Set(),
        masteredCount: 0,
        masteredDialogue: [],
        masteredDialogueCount: 0,
        coveredCount: 0,
        previewCount: 0,
        totalCount: 0,
        estimatedMinutes: 0,
      };
    }
    const buckets = (appState.nightly_preview && appState.nightly_preview.buckets) || {};
    const cards = (appState.progress && appState.progress.cards) || {};

    const resolveCoveredOnly = (arr) => {
      const out = [];
      for (const raw of arr || []) {
        const id = typeof raw === 'string' ? raw : (raw && (raw.id || raw.phrase_id));
        if (!id) continue;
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

    const seen = new Set();
    const uniqueCovered = [];
    for (const p of [...weak, ...today, ...review]) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        uniqueCovered.push(p);
      }
    }

    // Strict Zero-Hint Mastery Gate for Pass 2 Conversations:
    // ONLY non-weak covered phrases passing isCardMasteredForConversation enter Pass 2 (NEVER preview/weak/hinted).
    const masteredIds = new Set();
    const masteredDialogue = [];
    for (const p of uniqueCovered) {
      if (isCardMasteredForConversation(cards[p.id])) {
        masteredIds.add(p.id);
        if (p.dialogue_prompt) masteredDialogue.push(p);
      }
    }

    // Optional Auto-fill from next chapter (min 12 phrases, default ON; covered phrases ALWAYS first!)
    const preview = [];
    if (prefs.sleepAutoFill && uniqueCovered.length < SLEEP_MIN_TOPUP_PHRASES) {
      const modules = [...((appState.curriculum && appState.curriculum.modules) || [])].sort((a, b) => a.order - b.order);
      const allPhrases = (appState.curriculum && appState.curriculum.phrases) || [];
      const need = SLEEP_MIN_TOPUP_PHRASES - uniqueCovered.length;

      for (const mod of modules) {
        if (preview.length >= need) break;
        const modPhrases = allPhrases.filter((p) => p.module_id === mod.id);
        for (const p of modPhrases) {
          if (preview.length >= need) break;
          if (!seen.has(p.id) && !(cards[p.id] && cards[p.id].covered)) {
            seen.add(p.id);
            preview.push(p);
          }
        }
      }
    }

    const totalCount = uniqueCovered.length + preview.length;
    const pass1Count = totalCount + (weak.length > 0 ? weak.length : 0);
    const estMinutes = totalCount > 0
      ? Math.max(4, Math.round((pass1Count * 12 + masteredDialogue.length * 12 + totalCount * 10 + 180) / 60))
      : 0;

    return {
      weak,
      today,
      review,
      preview,
      uniqueCovered,
      masteredIds,
      masteredCount: masteredIds.size,
      masteredDialogue,
      masteredDialogueCount: masteredDialogue.length,
      coveredCount: uniqueCovered.length,
      previewCount: preview.length,
      totalCount,
      estimatedMinutes: estMinutes,
    };
  }

  function buildCoveredSleepSequence() {
    const plan = getEffectiveSleepPlan();
    if (plan.totalCount === 0) return [];

    const seq = [];
    const allOrdered = [...plan.uniqueCovered, ...plan.preview];

    // Pass 1: Covered phrases FIRST (Weak -> Today -> Review + Weak 2nd pass), then Next Chapter Preview
    const pass1Covered = plan.weak.length > 0
      ? [...plan.weak, ...plan.today, ...plan.review, ...plan.weak]
      : [...plan.today, ...plan.review];

    for (const phrase of pass1Covered) {
      seq.push({ pass: 1, passTitle: 'Pass 1 · Covered Consolidation', kind: 'standard', isPreview: false, phrase });
    }
    for (const phrase of plan.preview) {
      seq.push({ pass: 1, passTitle: 'Pass 1 · Next Chapter Preview', kind: 'standard', isPreview: true, phrase });
    }

    // Pass 2: 2-Turn Bangkok Dialogues (STRICTLY zero-hint mastered covered phrases only — never preview/weak/hinted)
    for (const phrase of plan.masteredDialogue) {
      seq.push({
        pass: 2,
        passTitle: 'Pass 2 · 2-Turn Bangkok Dialogues',
        kind: 'dialogue',
        isPreview: false,
        phrase,
      });
    }

    // Pass 3: Whisper-Calm Recall (covered first, then preview)
    for (const phrase of allOrdered) {
      const isPreview = plan.preview.some((x) => x.id === phrase.id);
      seq.push({
        pass: 3,
        passTitle: isPreview ? 'Pass 3 · Next Chapter Whisper' : 'Pass 3 · Whisper-Calm Recall',
        kind: 'whisper',
        isPreview,
        phrase,
      });
    }

    return seq;
  }

  function getSilentKeepaliveWavUrl() {
    if (sleepCtx.silentWavUrl) return sleepCtx.silentWavUrl;
    // 1-second silent 8kHz mono 16-bit PCM WAV keeps iOS/Android background MediaSession alive even when rain is muted
    const sampleRate = 8000;
    const numSamples = sampleRate;
    const dataBytes = numSamples * 2;
    const buf = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(buf);
    const writeStr = (off, s) => {
      for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);
    sleepCtx.silentWavUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    return sleepCtx.silentWavUrl;
  }

  function ensureSleepAudioElements() {
    if (!sleepCtx.rainEl) {
      const r = new Audio();
      r.loop = true;
      r.preload = 'auto';
      r.playsInline = true;
      try { r.setAttribute('playsinline', ''); } catch {}
      sleepCtx.rainEl = r;
    }
    if (!sleepCtx.voiceEl) {
      const v = new Audio();
      v.loop = false;
      v.preload = 'auto';
      v.playsInline = true;
      v.volume = 0.96;
      try { v.setAttribute('playsinline', ''); } catch {}
      sleepCtx.voiceEl = v;
    }
    return { rainEl: sleepCtx.rainEl, voiceEl: sleepCtx.voiceEl };
  }

  function getBaseRainGain() {
    const pct = Math.max(0, Math.min(100, Number(prefs.rainVol) || 0));
    return Math.max(0, Math.min(1, (pct / 100) * 0.42));
  }

  function stopSleepRainRamp() {
    if (sleepCtx.rainFadeInterval) {
      clearInterval(sleepCtx.rainFadeInterval);
      sleepCtx.rainFadeInterval = null;
    }
  }

  function rampRainVolume(fromVol, toVol, durationMs) {
    stopSleepRainRamp();
    const rainEl = sleepCtx.rainEl;
    if (!rainEl) return;
    const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    const startV = clamp(fromVol);
    const endV = clamp(toVol);
    try { rainEl.volume = startV; } catch {}
    if (durationMs <= 50 || Math.abs(endV - startV) < 0.005) {
      try { rainEl.volume = endV; } catch {}
      return;
    }
    const startTs = Date.now();
    sleepCtx.rainFadeInterval = setInterval(() => {
      if (!sleepCtx.active || !sleepCtx.rainEl) {
        stopSleepRainRamp();
        return;
      }
      const t = Math.min(1, (Date.now() - startTs) / durationMs);
      try { sleepCtx.rainEl.volume = clamp(startV + (endV - startV) * t); } catch {}
      if (t >= 1) stopSleepRainRamp();
    }, 60);
  }

  function applySleepRainVolume({ fadeInMs = 0 } = {}) {
    if (!sleepCtx.active || !sleepCtx.rainEl || sleepCtx.inFadeTail) return;
    const rainEl = sleepCtx.rainEl;
    const targetVol = getBaseRainGain();
    const rainUrl = normalizeRelativeUrl('./audio/rain_loop.mp3');

    if (targetVol <= 0.001) {
      stopSleepRainRamp();
      const silentUrl = getSilentKeepaliveWavUrl();
      if (!sleepCtx.rainIsSilent || rainEl.src !== silentUrl) {
        sleepCtx.rainIsSilent = true;
        rainEl.src = silentUrl;
        try { rainEl.volume = 0.01; } catch {}
        if (!sleepCtx.paused) {
          const p = rainEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
      return;
    }

    const needsRainSrc = sleepCtx.rainIsSilent || !rainEl.src || !rainEl.src.includes('rain_loop.mp3');
    if (needsRainSrc) {
      sleepCtx.rainIsSilent = false;
      rainEl.src = rainUrl;
      rainEl.loop = true;
      if (fadeInMs > 0) {
        try { rainEl.volume = 0.01; } catch {}
      } else {
        try { rainEl.volume = targetVol; } catch {}
      }
      if (!sleepCtx.paused) {
        const p = rainEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      if (fadeInMs > 0) rampRainVolume(0.01, targetVol, fadeInMs);
    } else if (fadeInMs > 0) {
      rampRainVolume(rainEl.volume, targetVol, fadeInMs);
    } else {
      stopSleepRainRamp();
      try { rainEl.volume = targetVol; } catch {}
    }
  }

  function prefetchSleepItem(item, itemIdx = 0) {
    if (!item || !item.phrase || item.phrase.is_custom) return;
    const p = item.phrase;
    const vNum = ((itemIdx + (Number(item.pass) || 1)) % AUDIO_REPLY_VARIANTS) + 1;
    const pMax = (p.dialogue_prompt && p.dialogue_prompt.speaker_gender === 'male') ? AUDIO_MALE_PROMPT_VARIANTS : AUDIO_FEMALE_PROMPT_VARIANTS;
    const pVar = ((itemIdx + (Number(item.pass) || 1)) % pMax) + 1;
    const urls = [
      `./audio/en/${p.id}_en.mp3`,
      applyVariantToAudioUrl(`./audio/${p.id}_slow.mp3`, vNum),
      applyVariantToAudioUrl(`./audio/${p.id}_nat.mp3`, vNum),
    ];
    if (p.dialogue_prompt) urls.push(applyVariantToAudioUrl(`./audio/${p.id}_prompt.mp3`, pVar));
    urls.forEach((raw) => {
      const resolved = normalizeRelativeUrl(raw);
      if (sleepCtx.prefetchedUrls.has(resolved)) return;
      sleepCtx.prefetchedUrls.add(resolved);
      if (sleepCtx.prefetchedUrls.size > 120) {
        const oldest = sleepCtx.prefetchedUrls.values().next().value;
        sleepCtx.prefetchedUrls.delete(oldest);
      }
      fetch(resolved).catch(() => {});
    });
  }

  function startSleepRainBed() {
    ensureSleepAudioElements();
    applySleepRainVolume({ fadeInMs: 1200 });
  }

  function sleepDelay(ms, token) {
    return new Promise((resolve) => {
      let elapsed = 0;
      let lastTs = Date.now();
      const check = () => {
        if (!sleepCtx.active || sleepCtx.runToken !== token) {
          resolve(false);
          return;
        }
        const now = Date.now();
        if (sleepCtx.paused) {
          lastTs = now;
          setTimeout(check, 200);
          return;
        }
        elapsed += Math.max(0, now - lastTs);
        lastTs = now;
        if (elapsed >= ms) {
          resolve(true);
        } else {
          setTimeout(check, Math.min(200, ms - elapsed));
        }
      };
      setTimeout(check, Math.min(200, ms));
    });
  }

  async function playSleepVoiceClip(relUrl, token, fallbackText = null, fallbackLang = 'th-TH') {
    if (!sleepCtx.active || sleepCtx.runToken !== token) return false;
    while (sleepCtx.paused && sleepCtx.active && sleepCtx.runToken === token) {
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!sleepCtx.active || sleepCtx.runToken !== token) return false;

    const { voiceEl } = ensureSleepAudioElements();
    if (relUrl && voiceEl) {
      const resolvedUrl = normalizeRelativeUrl(relUrl);
      return new Promise((resolve) => {
        let settled = false;
        let retriedBase = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          voiceEl.onended = null;
          voiceEl.onerror = null;
          if (sleepCtx.abortVoiceResolve === abortFn) sleepCtx.abortVoiceResolve = null;
          resolve(ok);
        };
        const abortFn = () => finish(false);
        sleepCtx.abortVoiceResolve = abortFn;

        const playSrc = (srcUrl) => {
          if (settled || !sleepCtx.active || sleepCtx.runToken !== token) {
            finish(false);
            return;
          }
          voiceEl.onended = () => finish(sleepCtx.active && sleepCtx.runToken === token);
          voiceEl.onerror = () => {
            if (!retriedBase) {
              const baseUrl = stripVariantFromAudioUrl(srcUrl);
              if (baseUrl && baseUrl !== srcUrl) {
                retriedBase = true;
                playSrc(baseUrl);
                return;
              }
            }
            // Don't stall the overnight loop if a single clip fails to load
            finish(sleepCtx.active && sleepCtx.runToken === token);
          };
          voiceEl.src = srcUrl;
          try { voiceEl.currentTime = 0; } catch {}
          const p = voiceEl.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              if (!settled && sleepCtx.active && sleepCtx.runToken === token && !sleepCtx.paused) {
                finish(true);
              }
            });
          }
        };

        playSrc(resolvedUrl);
      });
    }

    // Fallback ONLY for custom Gemini phrases that have no MP3 file
    if (!relUrl && fallbackText && 'speechSynthesis' in window) {
      return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(fallbackText);
        u.lang = fallbackLang;
        u.rate = fallbackLang === 'th-TH' ? 0.85 : 0.88;
        u.onend = () => resolve(sleepCtx.active && sleepCtx.runToken === token);
        u.onerror = () => resolve(true);
        try {
          window.speechSynthesis.speak(u);
        } catch {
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

  function setMediaSessionPlaybackState(state) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }

  function bindMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    const trySet = (action, handler) => {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch {}
    };
    trySet('play', () => {
      if (!sleepCtx.active) return;
      if (sleepCtx.paused) {
        toggleSleepPause();
      } else {
        if (sleepCtx.rainEl && sleepCtx.rainEl.paused) sleepCtx.rainEl.play().catch(() => {});
        if (sleepCtx.voiceEl && sleepCtx.voiceEl.paused && sleepCtx.voiceEl.src && !sleepCtx.voiceEl.ended) {
          sleepCtx.voiceEl.play().catch(() => {});
        }
        setMediaSessionPlaybackState('playing');
      }
    });
    trySet('pause', () => { if (sleepCtx.active && !sleepCtx.paused) toggleSleepPause(); });
    trySet('stop', () => { if (sleepCtx.active) stopLiveSleepSession(); });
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
      const nextItem = sleepCtx.items[sleepCtx.itemIndex + 1];
      if (nextItem) prefetchSleepItem(nextItem, sleepCtx.itemIndex + 1);
      const p = item.phrase;
      const isCustom = Boolean(p.is_custom);
      const sleepVar = ((sleepCtx.itemIndex + (Number(item.pass) || 1)) % AUDIO_REPLY_VARIANTS) + 1;
      const sleepPromptMax = (p.dialogue_prompt && p.dialogue_prompt.speaker_gender === 'male') ? AUDIO_MALE_PROMPT_VARIANTS : AUDIO_FEMALE_PROMPT_VARIANTS;
      const sleepPromptVar = ((sleepCtx.itemIndex + (Number(item.pass) || 1)) % sleepPromptMax) + 1;
      const enUrl = isCustom ? null : `./audio/en/${p.id}_en.mp3`;
      const slowUrl = isCustom ? null : applyVariantToAudioUrl(`./audio/${p.id}_slow.mp3`, sleepVar);
      const natUrl = isCustom ? null : applyVariantToAudioUrl(`./audio/${p.id}_nat.mp3`, sleepVar);
      const promptUrl = (!isCustom && p.dialogue_prompt) ? applyVariantToAudioUrl(`./audio/${p.id}_prompt.mp3`, sleepPromptVar) : null;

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

    if (sleepCtx.rainEl && !sleepCtx.rainIsSilent) {
      const startVol = Number(sleepCtx.rainEl.volume) || getBaseRainGain();
      rampRainVolume(startVol, 0, Math.max(1000, fadeSeconds * 1000));
    }

    const ok = await sleepDelay(fadeSeconds * 1000, token);
    if (ok && sleepCtx.active && sleepCtx.runToken === token) {
      stopLiveSleepSession();
      showToast('Bedtime sleep session finished. Goodnight!', 'success');
    }
  }

  async function startLiveSleepSession() {
    const plan = getEffectiveSleepPlan();
    const seq = buildCoveredSleepSequence();
    if (seq.length === 0) {
      showToast('0 covered phrases — complete your first drill or turn on Auto-fill!', 'info');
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

    // Synchronously unlock BOTH native <audio> elements inside the user tap so iOS/Android keep playing when screen locks!
    const { voiceEl } = ensureSleepAudioElements();
    voiceEl.src = getSilentKeepaliveWavUrl();
    const unlockVoice = voiceEl.play();
    if (unlockVoice && typeof unlockVoice.catch === 'function') unlockVoice.catch(() => {});
    startSleepRainBed();
    setMediaSessionPlaybackState('playing');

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
    const covLabel = plan.previewCount > 0
      ? `${plan.coveredCount} covered + ${plan.previewCount} preview`
      : `${plan.coveredCount} covered`;
    dom.oledCoveredBadge.textContent = plan.masteredDialogueCount > 0
      ? `${covLabel} · 💬 ${plan.masteredDialogueCount} Pass 2`
      : `${covLabel} · Pass 2 locked`;
    applySleepTimerSelection(prefs.sleepTimer);

    updateOledVisuals(seq[0], 'Starting warm rain...');
    bindMediaSessionHandlers();
    requestSleepWakeLock();

    if (sleepCtx.timerInterval) clearInterval(sleepCtx.timerInterval);
    sleepCtx.timerInterval = setInterval(updateOledTimerText, 1000);
    updateOledTimerText();

    prefetchSleepItem(seq[0]);
    if (seq[1]) prefetchSleepItem(seq[1]);
    // Brief calm lead-in while rain fades in, then begin Pass 1
    if (await sleepDelay(550, token)) {
      if (sleepCtx.active && sleepCtx.runToken === token) {
        runSleepSequenceLoop(token);
      }
    }
  }

  function stopSleepActiveVoice() {
    if (sleepCtx.voiceEl) {
      try {
        sleepCtx.voiceEl.onended = null;
        sleepCtx.voiceEl.onerror = null;
        sleepCtx.voiceEl.pause();
        sleepCtx.voiceEl.currentTime = 0;
      } catch {}
    }
    if (typeof sleepCtx.abortVoiceResolve === 'function') {
      const fn = sleepCtx.abortVoiceResolve;
      sleepCtx.abortVoiceResolve = null;
      fn();
    }
    stopBrowserTts();
  }

  function toggleSleepPause() {
    if (!sleepCtx.active) return;
    sleepCtx.paused = !sleepCtx.paused;
    dom.iconOledPause.classList.toggle('hidden', sleepCtx.paused);
    dom.iconOledPlay.classList.toggle('hidden', !sleepCtx.paused);

    if (sleepCtx.paused) {
      stopSleepRainRamp();
      if (sleepCtx.rainEl) {
        try { sleepCtx.rainEl.pause(); } catch {}
      }
      if (sleepCtx.voiceEl && !sleepCtx.voiceEl.paused) {
        try { sleepCtx.voiceEl.pause(); } catch {}
      }
      setMediaSessionPlaybackState('paused');
      dom.oledCueStage.textContent = 'Paused';
    } else {
      if (sleepCtx.rainEl) {
        const rp = sleepCtx.rainEl.play();
        if (rp && typeof rp.catch === 'function') rp.catch(() => {});
      }
      if (sleepCtx.voiceEl && sleepCtx.voiceEl.src && !sleepCtx.voiceEl.ended && sleepCtx.voiceEl.currentTime > 0) {
        const vp = sleepCtx.voiceEl.play();
        if (vp && typeof vp.catch === 'function') vp.catch(() => {});
      }
      setMediaSessionPlaybackState('playing');
    }
  }

  function jumpSleepItem(delta) {
    if (!sleepCtx.active || sleepCtx.items.length === 0) return;
    stopSleepActiveVoice();
    sleepCtx.inFadeTail = false;
    sleepCtx.paused = false;
    dom.iconOledPause.classList.remove('hidden');
    dom.iconOledPlay.classList.add('hidden');
    applySleepRainVolume();
    if (sleepCtx.rainEl && sleepCtx.rainEl.paused) {
      const rp = sleepCtx.rainEl.play();
      if (rp && typeof rp.catch === 'function') rp.catch(() => {});
    }
    setMediaSessionPlaybackState('playing');
    sleepCtx.itemIndex = Math.max(0, Math.min(sleepCtx.items.length - 1, sleepCtx.itemIndex + delta));
    sleepCtx.runToken += 1;
    runSleepSequenceLoop(sleepCtx.runToken);
  }

  function stopLiveSleepSession() {
    sleepCtx.active = false;
    sleepCtx.paused = false;
    sleepCtx.inFadeTail = false;
    sleepCtx.runToken += 1;
    stopSleepRainRamp();
    if (sleepCtx.timerInterval) {
      clearInterval(sleepCtx.timerInterval);
      sleepCtx.timerInterval = null;
    }
    stopSleepActiveVoice();
    if (sleepCtx.rainEl) {
      try {
        sleepCtx.rainEl.pause();
        sleepCtx.rainEl.currentTime = 0;
      } catch {}
    }
    setMediaSessionPlaybackState('none');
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

    if (tabName === 'sleep') {
      if (appState) renderSleepTab();
      if (backendMode === 'server') checkNightlyStatusOnce();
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
    if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.renderAll === 'function') {
      window.KhrapFlowGamify.renderAll(appState);
    }
  }

  function renderHeader() {
    const stats = appState.stats || {};
    const streak = stats.streak_days || 0;
    dom.streakBadge.textContent = streak > 0 ? `${streak}d streak` : 'Day 1';
    dom.streakBadge.classList.toggle('active-streak', streak > 0);

    const plan = getEffectiveSleepPlan();
    const ready = plan.totalCount > 0;
    dom.desktopSleepDot.classList.toggle('hidden', !ready);
    dom.mobileSleepDot.classList.toggle('hidden', !ready);
    updateSyncStatusUI();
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

    const sleepPlan = getEffectiveSleepPlan();
    if (sleepPlan.totalCount > 0) {
      dom.kpiSleepStatus.textContent = `${sleepPlan.totalCount} ready`;
      dom.kpiSleepStatus.classList.add('ready');
      dom.kpiSleepSub.textContent = sleepPlan.previewCount > 0
        ? `${sleepPlan.coveredCount} cov + ${sleepPlan.previewCount} next`
        : `~${Math.max(1, sleepPlan.estimatedMinutes)} min tonight`;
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
    const plan = getEffectiveSleepPlan();
    const isReady = plan.totalCount > 0;

    // Night Mode / Bed Selector live preview badges
    if (dom.sleepRainPreviewBadge) {
      dom.sleepRainPreviewBadge.textContent = isReady
        ? `${plan.totalCount} phrases · OLED`
        : 'OLED Rain';
    }
    if (dom.sleepLofiPreviewBadge || dom.sleepLofiPreviewSub) {
      const revSummary = (window.KhrapFlowSongStudio && typeof window.KhrapFlowSongStudio.getRevisionMixSummary === 'function')
        ? window.KhrapFlowSongStudio.getRevisionMixSummary()
        : null;
      if (revSummary) {
        if (dom.sleepLofiPreviewBadge) {
          if (revSummary.isStarterFallback) {
            dom.sleepLofiPreviewBadge.textContent = `${revSummary.count || 8} Starter · Lo-Fi`;
          } else {
            const parts = [];
            if (revSummary.dueCount > 0) parts.push(`${revSummary.dueCount} due`);
            if (revSummary.weakCount > 0) parts.push(`${revSummary.weakCount} weak`);
            dom.sleepLofiPreviewBadge.textContent = parts.length > 0
              ? `${revSummary.count} phrases · ${parts.join(' · ')}`
              : `${revSummary.count} covered · Lo-Fi`;
          }
        }
        if (dom.sleepLofiPreviewSub) {
          dom.sleepLofiPreviewSub.textContent = revSummary.isStarterFallback
            ? 'Core Bangkok starter preview · OLED dark Lo-Fi 96 BPM · EN cue + Call & Echo'
            : `My Revision Mix (${revSummary.coveredCount} covered) · OLED dark Lo-Fi 96 BPM · 12s fade-out`;
        }
      }
    }

    // Auto-fill toggle & honest policy banner
    if (dom.optSleepAutofill) dom.optSleepAutofill.checked = Boolean(prefs.sleepAutoFill);
    if (dom.sleepPolicyTitle && dom.sleepPolicyDesc) {
      if (prefs.sleepAutoFill) {
        dom.sleepPolicyTitle.textContent = 'Covered-First Sleep Queue — Auto-fills to 12 from next chapter';
        dom.sleepPolicyDesc.textContent = 'Your covered lessons always play first (Weak 2× → Today → Review). Gently tops up to 12 phrases from your next mission while you’re getting started (toggleable).';
      } else {
        dom.sleepPolicyTitle.textContent = 'Covered-Only Guarantee — 0 unlearned spoilers';
        dom.sleepPolicyDesc.textContent = 'Strict mode: only phrases you have actively drilled enter tonight’s sleep queue. Turn on Auto-fill below to preview your next chapter.';
      }
    }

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

      dom.sleepPhraseCount.textContent = String(plan.totalCount);
      const labelEl = dom.sleepPhraseCount.nextElementSibling;
      if (labelEl) {
        labelEl.textContent = plan.previewCount > 0
          ? `phrases queued (${plan.coveredCount} covered + ${plan.previewCount} next chapter)`
          : 'covered phrases queued';
      }
      const mins = Math.max(1, Math.round(plan.estimatedMinutes || 0));
      dom.sleepEstDuration.textContent = `~${mins} min recap`;

      if (dom.sleepMasteryNote) {
        if (plan.masteredDialogueCount > 0) {
          dom.sleepMasteryNote.classList.add('is-unlocked');
          dom.sleepMasteryNote.textContent = `💬 Pass 2 Conversations: ${plan.masteredDialogueCount} mastered (zero-hint recap)`;
        } else {
          dom.sleepMasteryNote.classList.remove('is-unlocked');
          dom.sleepMasteryNote.textContent = '💬 Pass 2 Conversations unlock once you complete a recap with zero hints';
        }
      }

      const masteredDialogueIdSet = new Set((plan.masteredDialogue || []).map((x) => x.id));
      const sections = [
        { key: 'weak', title: 'Weak Spots · 2× Graduated Recall', items: plan.weak, cls: 'bucket-weak' },
        { key: 'today', title: 'Learned Today', items: plan.today, cls: 'bucket-today' },
        { key: 'review', title: 'Review Maintenance', items: plan.review, cls: 'bucket-review' },
        { key: 'preview', title: 'Next Chapter Preview', items: plan.preview, cls: 'bucket-preview' },
      ].filter((s) => s.items.length > 0);

      dom.sleepBucketsContainer.innerHTML = sections
        .map((sec) => {
          const rows = sec.items
            .map(resolveBucketItem)
            .filter(Boolean)
            .map((p) => {
              const quickAudio = p.is_custom ? '' : `./audio/${p.id}_nat.mp3`;
              const inPass2 = sec.key !== 'preview' && masteredDialogueIdSet.has(p.id);
              const isMasteredNoDlg = sec.key !== 'preview' && !inPass2 && plan.masteredIds && plan.masteredIds.has(p.id);
              const masteredTagHtml = inPass2
                ? '<span class="bucket-mastered-tag" title="Mastered via zero-hint recap — included in Pass 2 Conversations tonight">💬 Mastered</span>'
                : (isMasteredNoDlg
                  ? '<span class="bucket-mastered-tag is-plain" title="Mastered via zero-hint recap">✓ Mastered</span>'
                  : '');
              return `<div class="bucket-item">
                <div>
                  <div class="bucket-item-rom"><span>${esc(p.romanization)}</span>${masteredTagHtml}</div>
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
    if (dom.prefAutoRecord) dom.prefAutoRecord.checked = Boolean(prefs.autoRecord);
    if (dom.prefAutoAdvance) dom.prefAutoAdvance.checked = Boolean(prefs.autoAdvance);
    dom.prefShowThai.checked = Boolean(prefs.showThai);
    dom.prefPauseTimer.checked = Boolean(prefs.pauseTimer);
    dom.prefSlowNew.checked = Boolean(prefs.slowNew);
    if (dom.prefSfx) dom.prefSfx.checked = prefs.sfxEnabled !== false;
    if (dom.prefHaptics) dom.prefHaptics.checked = prefs.hapticsEnabled !== false;
    if (dom.prefDailyGoal) dom.prefDailyGoal.value = String(Number(prefs.dailyGoal) || 10);
    if (window.KhrapFlowSFX) {
      if (typeof window.KhrapFlowSFX.setEnabled === 'function') window.KhrapFlowSFX.setEnabled(prefs.sfxEnabled !== false);
      if (typeof window.KhrapFlowSFX.setHaptics === 'function') window.KhrapFlowSFX.setHaptics(prefs.hapticsEnabled !== false);
    }
    syncSessionAutoRecChip();
    syncSessionAutoAdvanceChip();

    const isServer = backendMode === 'server';
    dom.runtimeModeBadge.textContent = isServer ? 'Local Server Connected' : 'Standalone Offline PWA';
    dom.runtimeModeBadge.classList.toggle('server-mode', isServer);

    const savedKey = getGeminiKey();
    dom.inputGeminiKey.value = savedKey;
    dom.geminiKeyStatus.textContent = savedKey ? 'Saved on device' : 'Not set';
    dom.geminiKeyStatus.classList.toggle('configured', Boolean(savedKey));

    if (dom.inputGistToken && document.activeElement !== dom.inputGistToken) {
      dom.inputGistToken.value = getGistToken();
    }
    if (dom.inputGistId && document.activeElement !== dom.inputGistId) {
      dom.inputGistId.value = getGistId();
    }
    updateSyncStatusUI();
  }

  // ========================================================================
  // Drill Session Engine
  // ========================================================================

  async function startSession(mode, moduleId = null, limit = 12) {
    stopAudio();
    warmMicAudioContext();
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
      syncSessionAutoRecChip();
      syncSessionAutoAdvanceChip();
      if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.onSessionStart === 'function') {
        window.KhrapFlowGamify.onSessionStart();
      }
      loadCurrentCard();
    } catch (err) {
      showToast(err.message || 'Could not start session.', 'error');
    }
  }

  function getCardStage(priorCard) {
    const reps = (priorCard && priorCard.covered) ? (Number(priorCard.reps) || 0) : 0;
    if (!priorCard || !priorCard.covered || reps === 0) return 1;
    if (reps <= 2) return 2;
    return 3;
  }

  function closeSession(openTab = null) {
    cancelAutoAdvance();
    cancelAutoRecord();
    cleanupCardRecording();
    stopAudio();
    stopRecallTimer();
    stopMic();
    flushGistPush(false);
    session = null;
    cardState = null;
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
    cancelAutoAdvance();
    cancelAutoRecord();
    cleanupCardRecording();
    stopAudio();
    stopRecallTimer();
    stopMic();
    syncSessionAutoRecChip();
    syncSessionAutoAdvanceChip();

    if (!session) return;
    const total = session.cards.length;
    if (session.index >= total) {
      flushGistPush(false);
      renderSessionSummary();
      return;
    }

    const card = session.cards[session.index];
    const drillType = card.drill_type || 'listen_tap';
    const priorCard = getCardProgress(card.phrase.id);
    const stage = getCardStage(priorCard);
    const isStage1 = stage === 1;
    const { replyVariant, promptVariant } = assignCardVoiceVariants(card);

    cardState = {
      card,
      drillType,
      stage, // 1 = Learn & Echo (reps 0), 2 = Guided Recall (reps 1-2), 3 = Real Reflex (reps >= 3)
      voiceVariant: replyVariant,
      promptVariant,
      choices: drillType === 'listen_tap' ? buildChoicesForCard(card) : [],
      selectedIndex: null,
      listenCorrect: null,
      revealed: isStage1, // Stage 1 teaches upfront — never tests cold!
      showDialogueEnHint: isStage1,
      showPhoneticsHint: false,
      showStage3LocalText: false,
      spokeAloud: false,
      voiceDetected: false,
      autoRecState: 'idle',
      localThaiOverride: null,
      recallPct: 0,
      recallText: 'Speak aloud · 3s',
      recordingBlob: null,
      recordingUrl: null,
      autoRecLabel: prefs.autoRecord && !autoRecordBlockedSession
        ? (isStage1 ? '🎧 Listening Slow → Natural, then Auto-Rec…' : '🎙️ Auto-Rec armed after prompt')
        : '',
      speechStatus: {
        text: getGeminiKey()
          ? '✨ Gemini AI Tone Coach ready · speak after prompt'
          : '🎙️ Mic silence gate active · add Gemini key in Settings for AI 5-tone scoring',
        verdict: null,
      },
      aiCoachLoading: false,
      aiCoachResult: null,
      aiCoachError: null,
      // Auto-Rating Telemetry
      startedAt: Date.now(),
      responseMs: null,
      replays: 0,
      usedSlow: false,
      hintUsed: false,
      wrongTaps: 0,
      forgotClicked: false,
      speechVerdict: null,
      aiToneScore: null,
      autoRating: null, // { rating, reason, autoRated }
      overridden: null, // 'again' | 'hard' | null
      loggedReview: false,
      autoAdvancing: false,
      baseCardSnapshot: priorCard ? { ...priorCard } : null,
      // Pedagogy Interactive Scaffolding State
      revealedBlocks: new Set(),
      activeLegoIdx: -1,
      loadingDeepHook: false,
      peekedFirstBlock: false,
      showBuilder: false,
      rampStep: 0,
    };

    const pct = Math.round((session.index / total) * 100);
    dom.sessionProgressFill.style.width = `${pct}%`;
    dom.sessionCounter.textContent = `${session.index + 1} / ${total}`;

    renderCurrentCard();
    autoPlayPromptAudio();
    if (!isStage1 && (drillType === 'dialogue_reply' || drillType === 'speak_recall')) {
      startRecallTimer();
    }
  }

  function autoPlayPromptAudio() {
    if (!cardState) return;
    const { card, drillType, stage } = cardState;
    const audio = card.audio || {};
    const targetCard = cardState;
    const handleAutoplayBlocked = () => {
      if (cardState !== targetCard || !session || isRecording) return;
      targetCard.autoRecLabel = 'Tap 🔊 to play or 🎙️ Record to speak';
      renderCurrentCard();
    };

    // STAGE 1 · LEARN & ECHO: Auto-play Slow (-18%) -> 380ms beat -> Natural (-8%) -> 120ms -> Auto-Record!
    if (stage === 1) {
      const slowUrl = audio.slow_url;
      const natUrl = audio.natural_url;
      const triggerEchoAutoRec = () => {
        if (cardState !== targetCard || !session) return;
        scheduleAutoRecordAfterMs(120, '🎙️ Echo aloud now…');
      };

      if (!prefs.autoPlay || (!slowUrl && !natUrl)) {
        scheduleAutoRecordAfterMs(400, '🎙️ Echo aloud now…');
        return;
      }

      const slowBtn = $('#btn-play-slow');
      const natBtn = $('#btn-play-natural');
      if (slowUrl && natUrl) {
        playUrl(slowUrl, slowBtn, () => {
          if (cardState !== targetCard || !session) return;
          shadowTimer = setTimeout(() => {
            if (cardState !== targetCard || !session) return;
            playUrl(natUrl, natBtn, triggerEchoAutoRec, card.phrase.thai, 0.94, handleAutoplayBlocked);
          }, 380);
        }, card.phrase.thai, 0.78, handleAutoplayBlocked);
      } else {
        playUrl(natUrl || slowUrl, natBtn || slowBtn, triggerEchoAutoRec, card.phrase.thai, 0.92, handleAutoplayBlocked);
      }
      return;
    }

    // STAGE 2 & STAGE 3
    if (drillType === 'listen_tap') {
      if (!prefs.autoPlay) return;
      const url = (card.is_new && prefs.slowNew && audio.slow_url) ? audio.slow_url : (audio.natural_url || audio.slow_url);
      const orb = $('#btn-audio-orb');
      if (url) playUrl(url, orb, null, card.phrase.thai, 0.92);
      return;
    }

    const recPrompt = stage === 2 ? '🎙️ Your turn…' : '🎙️ Reply now…';
    if (drillType === 'dialogue_reply') {
      const url = audio.prompt_url;
      const btn = $('#btn-play-prompt');
      const dpThai = card.phrase.dialogue_prompt ? card.phrase.dialogue_prompt.thai : null;
      if (prefs.autoPlay && url) {
        playUrl(url, btn, () => {
          if (cardState === targetCard && !targetCard.revealed) {
            scheduleAutoRecordAfterMs(120, recPrompt);
          }
        }, dpThai, 0.94, handleAutoplayBlocked);
      } else {
        scheduleAutoRecordAfterMs(450, recPrompt);
      }
    } else {
      // speak_recall: give learner a brief moment to read the situation/silhouette, then auto-record
      scheduleAutoRecordAfterMs(stage === 2 ? 600 : 450, recPrompt);
    }
  }

  function isThaiVisibleOnCard() {
    if (cardState && cardState.localThaiOverride !== null) return cardState.localThaiOverride;
    return Boolean(prefs.showThai);
  }

  function renderSpeechJudgePanel({ hidePrimaryRecord = false } = {}) {
    const hasRec = Boolean(cardState.recordingUrl);
    const st = cardState.speechStatus || { text: '', verdict: null };
    const verdictHtml = st.verdict
      ? `<span class="verdict-pill verdict-${esc(st.verdict.cls)}">${esc(st.verdict.label)}</span>`
      : '';

    let aiBlock = '';
    if (cardState.aiCoachLoading) {
      aiBlock = `<div class="ai-coach-card"><div class="ai-coach-head"><span class="ai-coach-verdict">✨ Analyzing 5 tones with Gemini AI Tone Coach...</span></div></div>`;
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

    const primaryRecordBtn = !hidePrimaryRecord
      ? `<button type="button" id="btn-record-voice" class="rec-btn ${isRecording ? 'recording' : ''}">
          <span>${isRecording ? '⏹ Stop' : '🎙️ Record'}</span>
        </button>`
      : '';

    const secondaryToolsButtons = `
      <button type="button" id="btn-mic-check" class="rec-btn ${micListening ? 'recording' : ''}">
        <span>🗣️ Free th-TH Check</span>
      </button>
      <button type="button" id="btn-ai-tone-coach" class="rec-btn ai-coach-btn" ${cardState.aiCoachLoading ? 'disabled' : ''}>
        <span>✨ AI Tone Coach</span>
      </button>
    `;

    const controlsHtml = hasRec
      ? `<div class="speech-tier-row">
          ${primaryRecordBtn}
          <button type="button" id="btn-play-my-voice" class="rec-btn">▶ My Voice</button>
          <button type="button" id="btn-ab-compare" class="rec-btn ab-btn">🔁 Native → Me</button>
          ${secondaryToolsButtons}
        </div>`
      : `${primaryRecordBtn ? `<div class="speech-tier-row">${primaryRecordBtn}</div>` : ''}
        <details class="speech-tools-details">
          <summary class="speech-tools-summary">▸ More speech tools (th-TH Check · AI Tone Coach)</summary>
          <div class="speech-tier-row">${secondaryToolsButtons}</div>
        </details>`;

    return `<div class="speech-judge-panel" aria-label="3-tier speech coaching">
      ${controlsHtml}
      <div id="speech-status-line" class="speech-status-line">${verdictHtml}<span>${esc(st.text)}</span></div>
      ${aiBlock}
    </div>`;
  }

  function renderPedagogyBlocksHtml(p, showThai) {
    if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderLegoBlocks === 'function') {
      return window.KhrapFlowPedagogy.renderLegoBlocks(p, {
        phraseMap,
        cardProgressMap: (appState && appState.progress && appState.progress.cards) || {},
        blurred: prefs.blurMode === 'rom',
        showThai,
        revealedBlocks: cardState ? cardState.revealedBlocks : new Set(),
        activeBlockIdx: (cardState && cardState.activeLegoIdx !== undefined) ? cardState.activeLegoIdx : -1,
        loadingHook: Boolean(cardState && cardState.loadingDeepHook),
      });
    }
    return `<div class="gloss-tip-grid">
      ${p.literal_gloss ? `<div class="info-strip">
        <span class="info-strip-label">Literal Chunks</span>
        <span class="info-strip-text">${esc(p.literal_gloss)}</span>
      </div>` : ''}
      ${p.usage_tip ? `<div class="info-strip tip-strip">
        <span class="info-strip-label">Bangkok Tip</span>
        <span class="info-strip-text">${esc(p.usage_tip)}</span>
      </div>` : ''}
    </div>`;
  }

  function renderRevealPanel(card) {
    const p = card.phrase;
    const audio = card.audio || {};
    const showThai = isThaiVisibleOnCard();
    const ar = cardState.autoRating || { rating: 'good', reason: 'Logged', autoRated: true };
    const ratingCap = ar.rating.charAt(0).toUpperCase() + ar.rating.slice(1);
    const badgePrefix = ar.autoRated ? '⚡ Auto-rated:' : '✓ Updated:';
    const isLastCard = session && session.index >= session.cards.length - 1;
    const blurRomCls = prefs.blurMode === 'rom' ? ' is-blurred' : '';
    const blurEnCls = prefs.blurMode === 'en' ? ' is-blurred' : '';

    const vNum = Number(cardState.voiceVariant) || 1;
    const audioRow = cardState.drillType !== 'listen_tap'
      ? `<div class="speed-row">
          <button type="button" class="speed-btn" id="btn-play-slow" data-audio-url="${esc(audio.slow_url || '')}" data-audio-rate="0.78">🐢 Slow</button>
          <button type="button" class="speed-btn" id="btn-play-natural" data-audio-url="${esc(audio.natural_url || '')}" data-audio-rate="0.94">⚡ Natural</button>
          <button type="button" class="speed-btn" id="btn-shadow-loop">🔁 Shadow Loop</button>
          <button type="button" class="speed-btn" id="btn-cycle-voice" title="Switch Bangkok native speaker (V)">🎲 Voice ${vNum}/${AUDIO_SPEAKER_VARIANTS}</button>
        </div>`
      : '';

    const rampHtml = (cardState.rampStep > 0 && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderSpeedRampStepper === 'function')
      ? window.KhrapFlowPedagogy.renderSpeedRampStepper(cardState.rampStep)
      : '';

    const spokeToggle = cardState.drillType !== 'listen_tap'
      ? `<button type="button" id="btn-toggle-spoke" class="spoke-check-pill ${cardState.spokeAloud ? 'checked' : ''}">
          <span>${cardState.spokeAloud ? '✓' : '○'}</span>
          <span>Spoke aloud</span>
        </button>`
      : '';

    return `<div class="reveal-panel">
      ${audioRow}
      ${rampHtml}
      <div class="reveal-phonetics">
        <p class="reveal-romanization${blurRomCls}">${esc(p.romanization)}</p>
        <p class="reveal-english${blurEnCls}">${esc(p.english)}</p>
      </div>

      ${renderSyllableStrip(p, { aiSyllables: cardState.aiCoachResult && cardState.aiCoachResult.syllables, blurred: prefs.blurMode === 'rom', phraseId: p.id })}

      ${cardState.drillType !== 'listen_tap' ? renderSpeechJudgePanel() : ''}

      ${renderPedagogyBlocksHtml(p, showThai)}

      ${cardState.showBuilder ? '<div id="ped-builder-slot"></div>' : ''}

      <div class="thai-script-footer">
        <button type="button" id="btn-card-thai-toggle" class="thai-script-toggle">
          ${showThai ? 'Hide Thai script' : 'Show Thai script'}
        </button>
        ${spokeToggle}
        ${showThai ? `<div class="thai-script-box" lang="th">${esc(p.thai)}</div>` : ''}
      </div>

      <div class="auto-rate-panel">
        <div class="auto-rate-badge rate-${esc(ar.rating)}" id="auto-rate-badge" data-auto-rating="${esc(ar.rating)}">
          <span class="auto-rate-main">${badgePrefix} <strong>${esc(ratingCap)}</strong></span>
          <span class="auto-rate-reason">${esc(ar.reason)}</span>
        </div>

        ${cardState.autoAdvancing && cardState.autoAdvanceHasTip
          ? `<div class="speak-action-row">
              <button type="button" id="btn-pause-autoadvance" class="btn-forgot">⏸ Stay &amp; Read Tip</button>
              <button type="button" id="btn-next-card" class="btn-primary">${isLastCard ? '✓ Pass · Finish →' : '✓ Next in 2s →'}</button>
            </div>`
          : `<button type="button" id="btn-next-card" class="btn-primary btn-next-card">
              ${cardState.autoAdvancing
                ? (isLastCard ? '✓ Clean · Finishing sprint…' : '✓ Clean · Next card…')
                : (isLastCard ? 'Finish Sprint →' : 'Next Card →')}
            </button>`}

        <div class="honest-check-row" aria-label="Optional honest-check override">
          <button type="button" class="honest-pill ${cardState.overridden === 'again' ? 'active-miss' : ''}" data-honest-override="again">Actually missed</button>
          <button type="button" class="honest-pill ${cardState.overridden === 'hard' ? 'active-hard' : ''}" data-honest-override="hard">Felt hard</button>
        </div>
      </div>
    </div>`;
  }

  function renderAutoRecIndicator() {
    if (!cardState || (!prefs.autoRecord && !isRecording && !cardState.autoRecLabel)) return '';
    if (!cardState.autoRecLabel && !isRecording) return '';
    const text = isRecording ? (cardState.autoRecLabel || '🎙️ Recording…') : cardState.autoRecLabel;
    const stateCls = isRecording
      ? (cardState.autoRecState === 'hearing' ? 'recording hearing' : 'recording')
      : (cardState.autoRecState === 'silent'
        ? 'silent'
        : (cardState.autoRecState === 'passed' ? 'passed' : ''));
    return `<div id="autorec-banner" class="autorec-banner ${stateCls}">${esc(text)}</div>`;
  }

  function renderCurrentCard() {
    const { card, drillType, stage, revealed } = cardState;
    const p = card.phrase;
    const audio = card.audio || {};
    const mod = moduleMap.get(p.module_id);
    const showThai = isThaiVisibleOnCard();
    const isLastCard = session && session.index >= session.cards.length - 1;

    const stageMeta = stage === 1
      ? { cls: 'stage-1', label: 'STAGE 1 · LEARN & ECHO' }
      : (stage === 2
        ? { cls: 'stage-2', label: 'STAGE 2 · GUIDED RECALL' }
        : { cls: 'stage-3', label: 'STAGE 3 · REAL REFLEX' });

    let badgeLabel = 'EAR REFLEX';
    let badgeCls = 'drill-listen';
    if (stage === 1) {
      badgeLabel = 'FIRST ECHO';
      badgeCls = 'drill-speak';
    } else if (drillType === 'dialogue_reply') {
      badgeLabel = '2-TURN DIALOGUE';
      badgeCls = 'drill-dialogue';
    } else if (drillType === 'speak_recall') {
      badgeLabel = 'SPEAK & SHADOW';
      badgeCls = 'drill-speak';
    }

    let bodyHtml = '';
    const cardProg = getCardProgress(p.id);
    const troublemakerHtml = ((session && session.mode === 'weak') || isCardWeak(cardProg))
      && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderTroublemakerBadge === 'function'
      ? window.KhrapFlowPedagogy.renderTroublemakerBadge(p, cardProg)
      : '';
    const scaffoldControlsHtml = (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderScaffoldControls === 'function')
      ? window.KhrapFlowPedagogy.renderScaffoldControls({
          blurMode: prefs.blurMode || 'off',
          playbackSpeed: Number(prefs.playbackSpeed) || 1.0,
          showBuilderBtn: stage >= 2 || revealed,
          builderActive: Boolean(cardState.showBuilder),
        })
      : '';
    const stage1RampHtml = (stage === 1 && cardState.rampStep > 0 && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderSpeedRampStepper === 'function')
      ? window.KhrapFlowPedagogy.renderSpeedRampStepper(cardState.rampStep)
      : '';
    const stagePeekHintHtml = (!revealed && stage >= 2 && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderStagePeekHint === 'function')
      ? window.KhrapFlowPedagogy.renderStagePeekHint(p, { peekedFirst: Boolean(cardState.peekedFirstBlock) })
      : '';
    const blurRomCls = prefs.blurMode === 'rom' ? ' is-blurred' : '';
    const blurEnCls = prefs.blurMode === 'en' ? ' is-blurred' : '';

    // ---- STAGE 1: LEARN & ECHO (Brand-New Phrase — Never Test Cold!) ----
    if (stage === 1) {
      const ar = cardState.autoRating;
      let unloggedStage1Cta = '';
      if (isRecording) {
        unloggedStage1Cta = `<button type="button" id="btn-stage1-stop" class="btn-primary btn-full">⏹ Done Speaking — Check Tones →</button>`;
      } else if (cardState.aiCoachLoading) {
        unloggedStage1Cta = `<button type="button" class="btn-primary btn-full" disabled>✨ Gemini AI Tone Coach checking tones…</button>`;
      } else if (cardState.aiToneScore !== null && cardState.aiToneScore < 5) {
        unloggedStage1Cta = `<div class="speak-action-row">
          <button type="button" id="btn-record-voice-cta" class="btn-primary">🎙️ Retry Echo</button>
          <button type="button" id="btn-stage1-done" class="btn-forgot">Log Needs Retry →</button>
        </div>`;
      } else {
        unloggedStage1Cta = `<div class="speak-action-row">
          <button type="button" id="btn-record-voice-cta" class="btn-primary">🎙️ Record &amp; Echo Aloud</button>
          <button type="button" id="btn-stage1-done" class="btn-forgot">Skip mic (off-mic) →</button>
        </div>`;
      }

      const nextLabel = cardState.autoAdvancing
        ? (cardState.autoAdvanceHasTip
          ? (isLastCard ? '✓ Pass · Finishing (tap to jump) →' : '✓ Pass · Next in 2s (tap to skip) →')
          : (isLastCard ? '✓ Clean · Finishing sprint…' : '✓ Clean · Next card…'))
        : (isLastCard ? 'Finish Sprint →' : 'Next Card →');
      const canRetryForPass = !cardState.autoAdvancing && cardState.aiToneScore !== null && cardState.aiToneScore < 7;
      const bottomActionHtml = cardState.loggedReview && ar
        ? `<div class="auto-rate-panel">
            <div class="auto-rate-badge rate-${esc(ar.rating)}" id="auto-rate-badge" data-auto-rating="${esc(ar.rating)}">
              <span class="auto-rate-main">${ar.autoRated ? '⚡ Auto-rated:' : '✓ Self-checked:'} <strong>${esc(ar.rating.charAt(0).toUpperCase() + ar.rating.slice(1))}</strong></span>
              <span class="auto-rate-reason">${esc(ar.reason)}</span>
            </div>
            ${cardState.autoAdvancing && cardState.autoAdvanceHasTip
              ? `<div class="speak-action-row">
                  <button type="button" id="btn-pause-autoadvance" class="btn-forgot">⏸ Stay &amp; Read Tip</button>
                  <button type="button" id="btn-next-card" class="btn-primary">${nextLabel}</button>
                </div>`
              : (canRetryForPass
                ? `<div class="speak-action-row">
                    <button type="button" id="btn-record-voice-cta" class="btn-forgot">🎙️ Retry for Pass</button>
                    <button type="button" id="btn-next-card" class="btn-primary">${nextLabel}</button>
                  </div>`
                : `<button type="button" id="btn-next-card" class="btn-primary btn-next-card">${nextLabel}</button>`)}
            <div class="honest-check-row" aria-label="Optional honest-check override">
              <button type="button" class="honest-pill ${cardState.overridden === 'again' ? 'active-miss' : ''}" data-honest-override="again">Actually missed</button>
              <button type="button" class="honest-pill ${cardState.overridden === 'hard' ? 'active-hard' : ''}" data-honest-override="hard">Felt hard</button>
            </div>
          </div>`
        : unloggedStage1Cta;

      bodyHtml = `
        <div class="speed-row">
          <button type="button" class="speed-btn" id="btn-play-slow" data-audio-url="${esc(audio.slow_url || '')}" data-audio-rate="0.78">🐢 Slow</button>
          <button type="button" class="speed-btn" id="btn-play-natural" data-audio-url="${esc(audio.natural_url || '')}" data-audio-rate="0.94">⚡ Natural</button>
          <button type="button" class="speed-btn" id="btn-shadow-loop">🔁 Shadow Loop</button>
          <button type="button" class="speed-btn" id="btn-cycle-voice" title="Switch Bangkok native speaker (V)">🎲 Voice ${Number(cardState.voiceVariant) || 1}/${AUDIO_SPEAKER_VARIANTS}</button>
        </div>

        ${stage1RampHtml}

        <div class="reveal-phonetics">
          <p class="reveal-romanization${blurRomCls}">${esc(p.romanization)}</p>
          <p class="reveal-english${blurEnCls}">${esc(p.english)}</p>
        </div>

        ${renderSyllableStrip(p, { aiSyllables: cardState.aiCoachResult && cardState.aiCoachResult.syllables, blurred: prefs.blurMode === 'rom', phraseId: p.id })}
        ${renderAutoRecIndicator()}
        ${renderSpeechJudgePanel({ hidePrimaryRecord: !cardState.loggedReview })}

        ${renderPedagogyBlocksHtml(p, showThai)}

        ${cardState.showBuilder ? '<div id="ped-builder-slot"></div>' : ''}

        <div class="thai-script-footer">
          <button type="button" id="btn-card-thai-toggle" class="thai-script-toggle">
            ${showThai ? 'Hide Thai script' : 'Show Thai script'}
          </button>
          <button type="button" id="btn-toggle-spoke" class="spoke-check-pill ${cardState.spokeAloud ? 'checked' : ''}">
            <span>${cardState.spokeAloud ? '✓' : '○'}</span>
            <span>Spoke aloud</span>
          </button>
          ${showThai ? `<div class="thai-script-box" lang="th">${esc(p.thai)}</div>` : ''}
        </div>

        ${bottomActionHtml}
      `;
    }

    // ---- STAGE 2 & 3: LISTEN & TAP ----
    else if (drillType === 'listen_tap') {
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
            <button type="button" class="speed-btn" id="btn-cycle-voice" title="Switch Bangkok native speaker (V)">🎲 Voice ${Number(cardState.voiceVariant) || 1}/${AUDIO_SPEAKER_VARIANTS}</button>
          </div>
        </div>

        <div class="choices-grid">${choicesHtml}</div>
        ${revealed ? renderRevealPanel(card) : ''}
      `;
    }

    // ---- STAGE 2 & 3: 2-TURN DIALOGUE REPLY ----
    else if (drillType === 'dialogue_reply') {
      const dp = p.dialogue_prompt || {
        speaker_gender: 'female',
        role: 'Bangkok Local',
        romanization: '',
        english: '',
        thai: '',
      };
      const genderLabel = dp.speaker_gender === 'male' ? 'Male local' : 'Female local';
      const hideLocalText = stage === 3 && !revealed && !cardState.showStage3LocalText;

      const stage2ScaffoldHtml = (!revealed && stage === 2) ? `
        <div class="tone-silhouette-wrap" data-stage2-silhouette="true">
          <span class="tone-silhouette-label">Tone Melody Cue (text hidden)</span>
          ${renderToneSilhouette(p.syllables)}
          ${cardState.showPhoneticsHint
            ? `<div class="phonetics-hint-box">${esc(p.romanization)}</div>`
            : `<button type="button" id="btn-show-phonetics-hint" class="local-hint-btn">Show Phonetics Hint</button>`}
        </div>
      ` : '';

      bodyHtml = `
        <div class="local-bubble">
          <div class="local-bubble-top">
            <span class="local-speaker-label">💬 Local says · ${esc(dp.role || 'Local')} (${genderLabel})</span>
            <button type="button" id="btn-play-prompt" class="speed-btn" data-audio-url="${esc(audio.prompt_url || '')}" data-audio-thai="${esc(dp.thai || '')}">
              🔊 Replay Local
            </button>
          </div>
          ${hideLocalText
            ? `<button type="button" id="btn-toggle-stage3-transcript" class="local-hint-btn">Show local transcript (hint)</button>`
            : `${dp.romanization ? `<p class="local-rom">${esc(dp.romanization)}</p>` : ''}
               ${showThai && dp.thai ? `<p class="local-thai" lang="th">${esc(dp.thai)}</p>` : ''}
               <button type="button" id="btn-toggle-dialogue-hint" class="local-hint-btn">
                 ${cardState.showDialogueEnHint ? 'Hide English meaning' : 'Show English hint'}
               </button>
               ${cardState.showDialogueEnHint && dp.english ? `<p class="local-en-hint">“${esc(dp.english)}”</p>` : ''}`}
        </div>

        <div class="speak-prompt-box">
          <div class="speak-prompt-eyebrow">Your Male Reply (phǒm / khráp)</div>
          <p class="speak-prompt-english">${esc(p.english)}</p>
        </div>

        ${stage2ScaffoldHtml}
        ${stagePeekHintHtml}
        ${!revealed && cardState.showBuilder ? '<div id="ped-builder-slot"></div>' : ''}

        ${!revealed ? `
          ${prefs.pauseTimer ? `<div class="recall-beat">
            <div class="recall-beat-header">
              <span id="recall-beat-text">${esc(cardState.recallText || 'Speak aloud · 3s')}</span>
              <span>Pimsleur recall</span>
            </div>
            <div class="recall-beat-track"><div id="recall-beat-fill" class="recall-beat-fill" style="width:${Math.round(cardState.recallPct || 0)}%"></div></div>
          </div>` : ''}

          ${renderAutoRecIndicator()}
          ${renderSpeechJudgePanel()}

          <div class="speak-action-row">
            <button type="button" id="btn-reveal-answer" class="btn-primary">I said it — Check</button>
            <button type="button" id="btn-forgot-answer" class="btn-forgot">Forgot / Need Hint</button>
          </div>
        ` : renderRevealPanel(card)}
      `;
    }

    // ---- STAGE 2 & 3: SPEAK & SHADOW RECALL ----
    else {
      const stage2ScaffoldHtml = (!revealed && stage === 2) ? `
        <div class="tone-silhouette-wrap" data-stage2-silhouette="true">
          <span class="tone-silhouette-label">Tone Melody Cue (text hidden)</span>
          ${renderToneSilhouette(p.syllables)}
          ${cardState.showPhoneticsHint
            ? `<div class="phonetics-hint-box">${esc(p.romanization)}</div>`
            : `<button type="button" id="btn-show-phonetics-hint" class="local-hint-btn">Show Phonetics Hint</button>`}
        </div>
      ` : '';

      bodyHtml = `
        <div class="speak-prompt-box">
          <div class="speak-prompt-eyebrow">Say aloud in male Bangkok Thai</div>
          <p class="speak-prompt-english">${esc(p.english)}</p>
        </div>

        ${stage2ScaffoldHtml}
        ${stagePeekHintHtml}
        ${!revealed && cardState.showBuilder ? '<div id="ped-builder-slot"></div>' : ''}

        ${!revealed ? `
          ${prefs.pauseTimer ? `<div class="recall-beat">
            <div class="recall-beat-header">
              <span id="recall-beat-text">${esc(cardState.recallText || 'Speak aloud · 3s')}</span>
              <span>Pimsleur recall</span>
            </div>
            <div class="recall-beat-track"><div id="recall-beat-fill" class="recall-beat-fill" style="width:${Math.round(cardState.recallPct || 0)}%"></div></div>
          </div>` : ''}

          ${renderAutoRecIndicator()}
          ${renderSpeechJudgePanel()}

          <div class="speak-action-row">
            <button type="button" id="btn-reveal-answer" class="btn-primary">I said it — Check</button>
            <button type="button" id="btn-forgot-answer" class="btn-forgot">Forgot / Need Hint</button>
          </div>
        ` : renderRevealPanel(card)}
      `;
    }

    dom.sessionStage.innerHTML = `
      <div class="drill-card" data-drill-type="${esc(drillType)}" data-stage="${stage}" data-thai-visible="${showThai ? 'true' : 'false'}">
        <div class="drill-badges">
          <div class="drill-badge-left">
            <span class="stage-pill ${stageMeta.cls}">${stageMeta.label}</span>
            <span class="drill-type-pill ${badgeCls}">${badgeLabel}</span>
            ${card.is_new ? '<span class="badge-new">NEW</span>' : ''}
          </div>
          ${mod ? `<span class="badge-role">${esc(mod.icon || '')} ${esc(mod.title)}</span>` : ''}
        </div>
        ${troublemakerHtml}
        ${scaffoldControlsHtml}
        ${bodyHtml}
      </div>
    `;

    if (cardState.showBuilder && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderSentenceBuilder === 'function') {
      const builderSlot = $('#ped-builder-slot', dom.sessionStage);
      if (builderSlot) {
        const modulePhrases = ((appState && appState.curriculum && appState.curriculum.phrases) || [])
          .filter((x) => x.module_id === p.module_id);
        window.KhrapFlowPedagogy.renderSentenceBuilder(builderSlot, p, {
          modulePhrases,
          playAudioFn: playUrl,
        });
      }
    }
  }

  function completeStage1Echo({ manualOffMic = false, advanceAfter = false } = {}) {
    if (!cardState || cardState.stage !== 1) return;
    if (isRecording) {
      recAutoMode = true;
      stopRecording(false);
      return;
    }
    if (cardState.aiCoachLoading) return;
    cancelAutoRecord();
    if (cardState.responseMs === null) {
      cardState.responseMs = Math.max(100, Date.now() - cardState.startedAt);
    }
    if (manualOffMic && !cardState.voiceDetected && cardState.aiToneScore === null && !cardState.speechVerdict) {
      cardState.spokeAloud = true;
    }

    const wasAlreadyLogged = Boolean(cardState.loggedReview);
    const ratingInfo = cardState.overridden
      ? cardState.autoRating
      : computeAutoRating(cardState, cardState.drillType);
    cardState.autoRating = ratingInfo;
    cardState.revealed = true;
    // Mark logged BEFORE rendering so Next Card appears immediately on the first attempt!
    cardState.loggedReview = true;
    commitCardReview(ratingInfo, wasAlreadyLogged);

    if (advanceAfter) {
      advanceToNextCard();
      return;
    }

    scheduleAutoAdvanceOnPass(cardState, ratingInfo, 420);
    renderCurrentCard();
  }

  function handleSelectChoice(idx) {
    if (!cardState || cardState.revealed) return;
    const chosen = cardState.choices[idx];
    if (chosen === undefined) return;
    cardState.responseMs = Math.max(100, Date.now() - cardState.startedAt);
    cardState.selectedIndex = idx;
    cardState.listenCorrect = chosen === cardState.card.phrase.english;
    cardState.wrongTaps = cardState.listenCorrect ? 0 : 1;
    cardState.revealed = true;
    cardState.loggedReview = true;
    cardState.autoRating = computeAutoRating(cardState, 'listen_tap');
    commitCardReview(cardState.autoRating, false);
    scheduleAutoAdvanceOnPass(cardState, cardState.autoRating, 650);
    renderCurrentCard();
  }

  function handleRevealAndAutoRate(forgot = false) {
    if (!cardState || cardState.revealed) return;
    // If learner taps "I said it — Check" while still recording, stop recording so Gemini 4 grades their captured audio
    if (!forgot && isRecording) {
      recAutoMode = true;
      stopRecording(false);
      return;
    }
    if (!forgot && cardState.aiCoachLoading) return;
    cancelAutoRecord();
    stopRecallTimer();
    stopMic();
    if (isRecording) stopRecording(true);

    if (cardState.responseMs === null) {
      cardState.responseMs = Math.max(100, Date.now() - cardState.startedAt);
    }
    cardState.forgotClicked = Boolean(forgot);
    if (forgot) {
      cardState.spokeAloud = false;
      cardState.voiceDetected = false;
    }
    cardState.revealed = true;
    cardState.loggedReview = true;
    cardState.autoRating = computeAutoRating(cardState, cardState.drillType);
    commitCardReview(cardState.autoRating, false);

    const willAutoAdvance = !forgot && scheduleAutoAdvanceOnPass(cardState, cardState.autoRating, 450);
    renderCurrentCard();

    // Only auto-play reference audio when staying on the card (miss / close / auto-advance off)
    if (!willAutoAdvance && prefs.autoPlay) {
      const audio = cardState.card.audio || {};
      const url = (cardState.card.is_new && prefs.slowNew && audio.slow_url)
        ? audio.slow_url
        : (audio.natural_url || audio.slow_url);
      const btn = url === audio.slow_url ? $('#btn-play-slow') : $('#btn-play-natural');
      playUrl(url, btn, null, cardState.card.phrase.thai, 0.94);
    }
  }

  function recomputeAutoRatingInPlace() {
    if (!cardState || !cardState.revealed) return;
    if (cardState.overridden) {
      renderCurrentCard();
      return;
    }
    const wasLogged = Boolean(cardState.loggedReview);
    cardState.autoRating = computeAutoRating(cardState, cardState.drillType);
    cardState.loggedReview = true;
    commitCardReview(cardState.autoRating, wasLogged);
    scheduleAutoAdvanceOnPass(cardState, cardState.autoRating, 450);
    renderCurrentCard();
  }

  function overrideCardRating(rating) {
    if (!cardState || !cardState.revealed) return;
    cancelAutoAdvance();
    cardState.overridden = rating;
    const reason = rating === 'again' ? 'Honest check: missed' : 'Honest check: felt hard';
    cardState.autoRating = { rating, reason, autoRated: false };
    cardState.loggedReview = true;
    renderCurrentCard();
    commitCardReview(cardState.autoRating, true);
  }

  async function commitCardReview(ratingInfo, isOverride = false) {
    if (!session || !cardState || !ratingInfo) return;
    const targetSession = session;
    const cardIdx = targetSession.index;
    const cs = cardState;
    const { card, drillType, spokeAloud } = cs;
    const phraseId = card.phrase.id;
    const isCustom = Boolean(card.phrase.is_custom);

    // Record session summary entry synchronously so immediate auto-advance on the last card always has exact counts & tone tips
    cs.loggedReview = true;
    const aiRes = cs.aiCoachResult || null;
    const fixSyllables = (aiRes && Array.isArray(aiRes.syllables))
      ? aiRes.syllables
          .filter((s) => s && s.status === 'fix')
          .map((s) => ({ text: String(s.text || '').trim(), note: String(s.note || '').trim() }))
      : [];
    const entry = {
      session_card_idx: cardIdx,
      phrase_id: phraseId,
      romanization: card.phrase.romanization || '',
      english: card.phrase.english || '',
      thai: card.phrase.thai || '',
      natural_url: (card.audio && (card.audio.natural_url || card.audio.slow_url)) || '',
      rating: ratingInfo.rating,
      spoke_aloud: Boolean(spokeAloud),
      response_ms: cs.responseMs,
      ai_score: cs.aiToneScore,
      fix_syllables: fixSyllables,
      overall_tip: (aiRes && aiRes.overall_tip) ? String(aiRes.overall_tip).trim() : '',
    };
    const existingIdx = targetSession.results.findIndex((r) => r.session_card_idx === cardIdx);
    if (existingIdx >= 0) targetSession.results[existingIdx] = entry;
    else targetSession.results.push(entry);

    const telemetry = {
      stage: Number(cs.stage) || 1,
      last_response_ms: cs.responseMs,
      hint_used: Boolean(cs.hintUsed),
      peeked_first_block: Boolean(cs.peekedFirstBlock),
      forgot_clicked: Boolean(cs.forgotClicked),
      wrong_taps: Number(cs.wrongTaps) || 0,
      used_slow: Boolean(cs.usedSlow),
      replay_count_delta: cs.replays,
      auto_rated: Boolean(ratingInfo.autoRated),
      last_auto_reason: ratingInfo.reason,
      last_ai_tone_score: cs.aiToneScore,
    };

    try {
      let resp;
      if (backendMode === 'server' && !isCustom) {
        resp = await apiJson('./api/review', {
          method: 'POST',
          body: JSON.stringify({
            phrase_id: phraseId,
            rating: ratingInfo.rating,
            drill_type: drillType,
            spoke_aloud: Boolean(spokeAloud),
            stage: telemetry.stage,
            last_response_ms: telemetry.last_response_ms,
            hint_used: telemetry.hint_used,
            hint_count: telemetry.hint_used ? 1 : 0,
            peeked_first_block: telemetry.peeked_first_block,
            forgot_clicked: telemetry.forgot_clicked,
            wrong_taps: telemetry.wrong_taps,
            used_slow: telemetry.used_slow,
            replay_count: telemetry.replay_count_delta,
            auto_rated: telemetry.auto_rated,
            last_auto_reason: telemetry.last_auto_reason,
            last_ai_tone_score: telemetry.last_ai_tone_score,
          }),
        });
      } else {
        resp = applyStandaloneReview(
          phraseId,
          ratingInfo.rating,
          drillType,
          Boolean(spokeAloud),
          telemetry,
          cs.baseCardSnapshot,
          isOverride
        );
      }

      if (appState && resp) {
        if (!appState.progress) appState.progress = { cards: {} };
        if (!appState.progress.cards) appState.progress.cards = {};
        if (resp.card_progress) {
          appState.progress.cards[phraseId] = resp.card_progress;
        }
        const todayKey = localDateKey(new Date());
        if (resp.daily_counts && typeof resp.daily_counts === 'object') {
          appState.progress.daily_counts = { ...resp.daily_counts };
        } else {
          if (!appState.progress.daily_counts || typeof appState.progress.daily_counts !== 'object') {
            appState.progress.daily_counts = {};
          }
          if (!isOverride) {
            appState.progress.daily_counts[todayKey] = (Number(appState.progress.daily_counts[todayKey]) || 0) + 1;
          }
        }
        if (Number.isFinite(Number(resp.streak_days))) {
          appState.progress.streak_days = Number(resp.streak_days);
        } else if (resp.stats && Number.isFinite(Number(resp.stats.streak_days))) {
          appState.progress.streak_days = Number(resp.stats.streak_days);
        }
        appState.progress.last_active_date = resp.last_active_date || todayKey;
        if (Array.isArray(resp.activity_dates)) {
          appState.progress.activity_dates = [...resp.activity_dates];
        } else {
          const prevDates = Array.isArray(appState.progress.activity_dates) ? appState.progress.activity_dates : [];
          if (!prevDates.includes(todayKey)) appState.progress.activity_dates = [...prevDates, todayKey].sort();
        }
        if (resp.stats) appState.stats = resp.stats;
        if (resp.nightly_preview) appState.nightly_preview = resp.nightly_preview;
      }

      if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.onCardResult === 'function') {
        window.KhrapFlowGamify.onCardResult(entry, ratingInfo, isOverride);
      }

      scheduleGistAutoPush();
    } catch (err) {
      showToast(err.message || 'Could not save review.', 'error');
    }
  }

  function advanceToNextCard() {
    if (!session || !cardState) return;
    if (isRecording) {
      recAutoMode = true;
      stopRecording(false);
      return;
    }
    if (cardState.aiCoachLoading) return;
    if (cardState.stage === 1 && !cardState.loggedReview) {
      completeStage1Echo({ manualOffMic: true, advanceAfter: true });
      return;
    }
    if (!cardState.revealed) return;
    cancelAutoAdvance();
    cancelAutoRecord();
    cleanupCardRecording();
    stopAudio();
    stopRecallTimer();
    stopMic();
    session.index += 1;
    loadCurrentCard();
  }

  function renderSessionSummary() {
    dom.sessionProgressFill.style.width = '100%';
    const total = session.results.length;
    dom.sessionCounter.textContent = `${total} / ${total}`;

    const solid = session.results.filter((r) => r.rating === 'good' || r.rating === 'easy').length;
    const spoken = session.results.filter((r) => r.spoke_aloud).length;
    const ratePct = total > 0 ? Math.round((solid / total) * 100) : 100;
    const sleepPlan = getEffectiveSleepPlan();

    const aiGradedCount = session.results.filter((r) => r.ai_score !== null && r.ai_score !== undefined).length;
    const watchItems = session.results
      .filter((r) => (r.fix_syllables && r.fix_syllables.length > 0) || (r.ai_score !== null && r.ai_score !== undefined && r.ai_score < 8) || r.rating === 'again' || r.rating === 'hard')
      .sort((a, b) => {
        const sa = (a.ai_score !== null && a.ai_score !== undefined) ? a.ai_score : (a.rating === 'again' ? 2 : 6);
        const sb = (b.ai_score !== null && b.ai_score !== undefined) ? b.ai_score : (b.rating === 'again' ? 2 : 6);
        return sa - sb;
      });

    let toneWatchlistHtml = '';
    if (watchItems.length > 0) {
      const rowsHtml = watchItems.map((item) => {
        const hasScore = item.ai_score !== null && item.ai_score !== undefined;
        const badgeCls = hasScore
          ? (item.ai_score >= 7 ? 'watch-pill-pass' : (item.ai_score >= 5 ? 'watch-pill-close' : 'watch-pill-retry'))
          : (item.rating === 'again' ? 'watch-pill-retry' : 'watch-pill-close');
        const badgeText = hasScore ? `${item.ai_score}/10` : (item.rating === 'again' ? 'Missed' : 'Hard');
        const chipsHtml = (item.fix_syllables && item.fix_syllables.length > 0)
          ? `<div class="ai-coach-syllables">${item.fix_syllables
              .map((s) => `<span class="ai-syl-chip fix"><strong>${esc(s.text)}</strong> ${esc(s.note || '')}</span>`)
              .join('')}</div>`
          : '';
        return `<div class="summary-watch-item">
          <div class="summary-watch-head">
            <div class="summary-watch-phrase">
              <span class="summary-watch-badge ${badgeCls}">${esc(badgeText)}</span>
              <div>
                <div class="summary-watch-rom">${esc(item.romanization)}</div>
                <div class="summary-watch-en">${esc(item.english)}</div>
              </div>
            </div>
            ${item.natural_url ? `<button type="button" class="speed-btn summary-play-btn" data-audio-url="${esc(item.natural_url)}" data-audio-thai="${esc(item.thai || '')}" aria-label="Play native Thai">🔊</button>` : ''}
          </div>
          ${chipsHtml}
          ${item.overall_tip ? `<p class="summary-watch-tip">${esc(item.overall_tip)}</p>` : ''}
        </div>`;
      }).join('');

      toneWatchlistHtml = `<div class="summary-watchlist" id="summary-tone-watchlist">
        <div class="summary-watchlist-head">
          <span>🎯 Tone Watchlist from This Sprint</span>
          <span class="summary-watchlist-count">${watchItems.length} to polish</span>
        </div>
        <div class="summary-watchlist-list">${rowsHtml}</div>
      </div>`;
    } else if (aiGradedCount > 0) {
      toneWatchlistHtml = `<div class="summary-watchlist summary-watchlist-clean" id="summary-tone-watchlist">
        ✨ <strong>Flawless Bangkok tones this sprint</strong> — zero syllable fixes needed!
      </div>`;
    }

    dom.sessionStage.innerHTML = `
      <div class="summary-card">
        <div class="summary-check" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
        </div>
        <h2>Sprint complete.</h2>
        <p>Every phrase was automatically timed, rated, and locked into your FSRS schedule.</p>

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

        ${window.KhrapFlowGamify && typeof window.KhrapFlowGamify.renderSummaryBonusHtml === 'function'
          ? window.KhrapFlowGamify.renderSummaryBonusHtml()
          : ''}

        ${toneWatchlistHtml}

        <div class="summary-sleep-note">
          🌙 <strong>Tonight's Live Sleep Session</strong> now queues <strong>${sleepPlan.totalCount} phrase${sleepPlan.totalCount === 1 ? '' : 's'}</strong> (${sleepPlan.coveredCount} covered${sleepPlan.previewCount > 0 ? ` + ${sleepPlan.previewCount} next chapter` : ''}).
        </div>

        <div class="summary-actions">
          <button type="button" id="btn-summary-sleep" class="btn-primary">Open Tonight's Sleep</button>
          <button type="button" id="btn-summary-done" class="btn-secondary">Back to Home</button>
        </div>
      </div>
    `;

    if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.onSessionComplete === 'function') {
      window.KhrapFlowGamify.onSessionComplete();
    }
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
  // Live Bangkok Roleplay (Gemini 4 Live Full-Duplex Voice)
  // ========================================================================

  function getSelectedLiveScenario() {
    return LIVE_SCENARIOS.find((s) => s.id === liveCall.scenarioId) || LIVE_SCENARIOS[0];
  }

  function getCoveredAndCorePhrases() {
    const phrases = (appState && appState.curriculum && appState.curriculum.phrases) || [];
    const cards = (appState && appState.progress && appState.progress.cards) || {};
    const covered = phrases.filter((p) => Boolean(cards[p.id] && cards[p.id].covered));
    const coreFallback = phrases.filter((p) => p.module_id === 'm01');
    return { covered, coreFallback };
  }

  function getCoveredLifelines() {
    const { covered, coreFallback } = getCoveredAndCorePhrases();
    const out = [];
    const seen = new Set();

    // Always include up to 4 of the user's actual covered phrases first
    for (const p of covered.slice(0, 4)) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push({ rom: p.romanization, en: p.english });
      }
    }

    // Add essential Day-1 survival lifelines if space remains
    const essentials = [
      { id: 'lifeline_slow', rom: 'phûut cháa-cháa nòi khráp', en: 'Speak slowly please' },
      { id: 'lifeline_again', rom: 'ìik thii dâi mái khráp', en: 'One more time please?' },
    ];
    for (const p of coreFallback.slice(0, 4)) {
      if (out.length >= 4) break;
      if (!seen.has(p.id)) {
        seen.add(p.id);
        out.push({ rom: p.romanization, en: p.english });
      }
    }
    for (const e of essentials) {
      if (out.length >= 6) break;
      if (!out.some((x) => x.rom === e.rom)) out.push({ rom: e.rom, en: e.en });
    }
    return out;
  }

  function buildLiveSystemInstruction(scenario) {
    const { covered, coreFallback } = getCoveredAndCorePhrases();
    const activePool = covered.length >= 10
      ? covered.slice(0, 30)
      : [...covered, ...coreFallback.filter((c) => !covered.some((x) => x.id === c.id))].slice(0, 22);

    const phraseList = activePool
      .map((p) => `- ${p.thai} (${p.romanization}) = ${p.english}`)
      .join('\n');

    return [
      `You are roleplaying as a ${scenario.partnerRole} at ${scenario.setting}.`,
      'The user is a MALE learner practicing spoken Bangkok Thai for leisure & business trips in Thailand.',
      `Your persona gender is ${scenario.partnerGender}: speak natural spoken Bangkok Thai matching your persona (${scenario.partnerGender === 'female' ? 'use ค่ะ / คะ naturally' : 'use ครับ naturally'}).`,
      'The user should reply in male Thai (ผม / ครับ).',
      'STRICT CONVERSATION RULES:',
      '1. Keep EVERY turn very short (1 simple spoken Thai sentence at a time, clear and slightly slow) so the learner can respond easily.',
      '2. Stay close to the learner’s covered vocabulary listed below. Do not overwhelm them with long or literary Thai.',
      '3. If the learner makes a noticeable tone or male-politeness mistake (for example using ค่ะ instead of ครับ), give ONE warm 1-sentence English + phonetic coaching tip and then smoothly continue the roleplay.',
      '4. If the learner pauses, says "help", or says "slower" / "พูดช้าๆ หน่อยครับ", repeat your line slower and give a brief English + romanized hint for how they can reply.',
      `Learner currently has ${covered.length} covered phrases. Active vocabulary to prioritize:`,
      phraseList || '- สวัสดีครับ (sà-wàt-dii khráp) = Hello\n- ขอบคุณมากครับ (khàwp-khun mâak khráp) = Thank you very much',
    ].join('\n');
  }

  function renderLifelinesHtml(items) {
    return items
      .map((it) => `<div class="lifeline-chip">
        <span class="lifeline-rom">${esc(it.rom)}</span>
        <span class="lifeline-en">${esc(it.en)}</span>
      </div>`)
      .join('');
  }

  function setLiveStatus(statusKey, label) {
    dom.liveCallStatusPill.className = `live-status-pill status-${statusKey}`;
    dom.liveCallStatusPill.textContent = label;
  }

  function renderLiveSetupView() {
    const hasKey = Boolean(getGeminiKey());
    dom.liveNoKeyBanner.classList.toggle('hidden', hasKey);
    dom.btnStartLiveCall.disabled = !hasKey;

    const { covered } = getCoveredAndCorePhrases();
    dom.liveLevelNote.textContent = covered.length >= 10
      ? `Tuned to your ${covered.length} covered phrases — natural Bangkok pace.`
      : `Day-1 Friendly mode: tuned to your ${covered.length} covered phrase${covered.length === 1 ? '' : 's'} + Mission 1 core male reflexes.`;

    dom.liveScenariosGrid.innerHTML = LIVE_SCENARIOS.map((sc) => {
      const selected = sc.id === liveCall.scenarioId;
      return `<button type="button" class="scenario-card ${selected ? 'selected' : ''}" data-live-scenario="${esc(sc.id)}" role="radio" aria-checked="${selected ? 'true' : 'false'}">
        <span class="scenario-icon" aria-hidden="true">${esc(sc.icon)}</span>
        <div class="scenario-body">
          <div class="scenario-title-row">
            <span class="scenario-title">${esc(sc.title)}</span>
            <span class="scenario-tag">${esc(sc.badge)}</span>
          </div>
          <p class="scenario-desc">${esc(sc.desc)}</p>
        </div>
      </button>`;
    }).join('');

    const lifelinesHtml = renderLifelinesHtml(getCoveredLifelines());
    dom.liveSetupLifelines.innerHTML = lifelinesHtml;
    dom.liveActiveLifelines.innerHTML = lifelinesHtml;
  }

  function openLiveCallSheet(scenarioIdOrOpts = null) {
    stopAudio();
    if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.open === 'function') {
      window.KhrapFlowCallStudio.open(scenarioIdOrOpts);
      return;
    }
    showToast('AI Bangkok Call Studio is still loading — try again in a moment.', 'info');
  }

  function closeLiveCallSheet() {
    if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.close === 'function') {
      window.KhrapFlowCallStudio.close();
      return;
    }
    if (dom.liveCallOverlay) dom.liveCallOverlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function appendLiveSystemMsg(text) {
    const div = document.createElement('div');
    div.className = 'live-msg live-msg-sys';
    div.textContent = text;
    dom.liveTranscript.appendChild(div);
    dom.liveTranscript.scrollTop = dom.liveTranscript.scrollHeight;
  }

  function appendLiveTranscriptChunk(who, chunk) {
    if (!chunk) return;
    const isUser = who === 'user';
    let bubble = isUser ? liveCall.currentUserBubble : liveCall.currentLocalBubble;
    if (!bubble) {
      bubble = document.createElement('div');
      bubble.className = isUser ? 'live-msg live-msg-user' : 'live-msg live-msg-local';
      const label = document.createElement('span');
      label.className = 'live-msg-who';
      label.textContent = isUser ? 'You (phǒm / khráp)' : getSelectedLiveScenario().title;
      const body = document.createElement('span');
      body.className = 'live-msg-text';
      body.textContent = '';
      bubble.appendChild(label);
      bubble.appendChild(body);
      dom.liveTranscript.appendChild(bubble);
      if (isUser) {
        liveCall.currentUserBubble = bubble;
        liveCall.currentLocalBubble = null;
      } else {
        liveCall.currentLocalBubble = bubble;
        liveCall.currentUserBubble = null;
      }
    }
    const textSpan = bubble.querySelector('.live-msg-text');
    if (textSpan) textSpan.textContent += chunk;
    dom.liveTranscript.scrollTop = dom.liveTranscript.scrollHeight;
  }

  function updateLiveMicMeter(rms) {
    if (!dom.liveMeterBars) return;
    dom.liveMeterBars.classList.toggle('muted', liveCall.muted);
    const bars = Array.from(dom.liveMeterBars.children);
    const level = liveCall.muted ? 0 : Math.min(1, rms * 6.5);
    const weights = [0.45, 0.72, 0.92, 1.0, 0.92, 0.72, 0.45];
    bars.forEach((bar, i) => {
      const h = Math.max(4, Math.round(4 + level * 22 * weights[i % weights.length]));
      bar.style.height = `${h}px`;
    });
  }

  function int16BufferToBase64(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToInt16Array(b64) {
    const binary = atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  }

  function ensureLivePlayContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!liveCall.playCtx) {
      try {
        liveCall.playCtx = new AC({ sampleRate: 24000 });
      } catch {
        liveCall.playCtx = new AC();
      }
      liveCall.nextPlayTime = 0;
    }
    if (liveCall.playCtx.state === 'suspended') {
      liveCall.playCtx.resume().catch(() => {});
    }
    return liveCall.playCtx;
  }

  function flushLivePlayback() {
    liveCall.activeSources.forEach((src) => {
      try {
        src.onended = null;
        src.stop();
      } catch {}
    });
    liveCall.activeSources.clear();
    liveCall.nextPlayTime = 0;
  }

  function schedulePcm24kChunk(base64Pcm) {
    const ctx = ensureLivePlayContext();
    if (!ctx || !base64Pcm || !liveCall.active) return;
    try {
      const int16 = base64ToInt16Array(base64Pcm);
      if (int16.length === 0) return;
      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i += 1) {
        float32[i] = int16[i] / 32768;
      }
      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.copyToChannel(float32, 0);

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.015, liveCall.nextPlayTime);
      liveCall.nextPlayTime = startAt + buffer.duration;
      liveCall.activeSources.add(src);
      setLiveStatus('speaking', 'Speaking');

      src.onended = () => {
        liveCall.activeSources.delete(src);
        if (liveCall.active && liveCall.activeSources.size === 0) {
          setLiveStatus(liveCall.muted ? 'muted' : 'listening', liveCall.muted ? 'Muted' : 'Listening');
        }
      };
      src.start(startAt);
    } catch {
      // Ignore malformed audio chunk gracefully
    }
  }

  function sendLivePcm16Chunk(pcmArrayBuffer) {
    if (!liveCall.active || !liveCall.setupDone || liveCall.muted) return;
    if (!liveCall.ws || liveCall.ws.readyState !== WebSocket.OPEN) return;
    try {
      liveCall.ws.send(JSON.stringify({
        realtimeInput: {
          audio: {
            mimeType: 'audio/pcm;rate=16000',
            data: int16BufferToBase64(pcmArrayBuffer),
          },
        },
      }));
    } catch {
      // Ignore send error on closing socket
    }
  }

  async function startLiveMicCapture() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      appendLiveSystemMsg('Microphone unavailable in this browser — connected in listen & hint mode.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (!liveCall.active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const AC = window.AudioContext || window.webkitAudioContext;
      const micCtx = new AC();
      if (micCtx.state === 'suspended') await micCtx.resume().catch(() => {});
      const micSource = micCtx.createMediaStreamSource(stream);

      liveCall.micStream = stream;
      liveCall.micCtx = micCtx;
      liveCall.micSource = micSource;

      // Prefer AudioWorkletNode via inline Blob URL (zero external files) with ScriptProcessorNode fallback
      if (micCtx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        const workletCode = `
          class Pcm16Downsampler extends AudioWorkletProcessor {
            constructor() {
              super();
              this.targetRate = 16000;
              this.ratio = sampleRate / this.targetRate;
              this.phase = 0;
              this.out = new Int16Array(1600);
              this.idx = 0;
              this.sumSq = 0;
            }
            process(inputs) {
              const ch = inputs[0] && inputs[0][0];
              if (!ch) return true;
              while (this.phase < ch.length) {
                const pos = Math.floor(this.phase);
                const frac = this.phase - pos;
                const s0 = ch[pos] || 0;
                const s1 = ch[Math.min(pos + 1, ch.length - 1)] || s0;
                const sample = s0 + (s1 - s0) * frac;
                const clamped = Math.max(-1, Math.min(1, sample));
                this.sumSq += clamped * clamped;
                this.out[this.idx++] = clamped < 0 ? clamped * 32768 : clamped * 32767;
                if (this.idx >= this.out.length) {
                  const rms = Math.sqrt(this.sumSq / this.out.length);
                  const copy = this.out.buffer.slice(0);
                  this.port.postMessage({ pcm: copy, rms }, [copy]);
                  this.idx = 0;
                  this.sumSq = 0;
                }
                this.phase += this.ratio;
              }
              this.phase -= ch.length;
              return true;
            }
          }
          registerProcessor('khrapflow-pcm16', Pcm16Downsampler);
        `;
        const blob = new Blob([workletCode], { type: 'application/javascript' });
        const blobUrl = URL.createObjectURL(blob);
        try {
          await micCtx.audioWorklet.addModule(blobUrl);
          URL.revokeObjectURL(blobUrl);
          if (!liveCall.active) return;
          const workletNode = new AudioWorkletNode(micCtx, 'khrapflow-pcm16');
          workletNode.port.onmessage = (ev) => {
            if (!ev.data) return;
            updateLiveMicMeter(ev.data.rms || 0);
            if (ev.data.pcm) sendLivePcm16Chunk(ev.data.pcm);
          };
          micSource.connect(workletNode);
          liveCall.micNode = workletNode;
          return;
        } catch {
          URL.revokeObjectURL(blobUrl);
        }
      }

      // ScriptProcessorNode fallback
      const proc = micCtx.createScriptProcessor(4096, 1, 1);
      const ratio = micCtx.sampleRate / 16000;
      let phase = 0;
      let out = new Int16Array(1600);
      let idx = 0;
      let sumSq = 0;
      proc.onaudioprocess = (ev) => {
        const ch = ev.inputBuffer.getChannelData(0);
        while (phase < ch.length) {
          const pos = Math.floor(phase);
          const sample = Math.max(-1, Math.min(1, ch[pos] || 0));
          sumSq += sample * sample;
          out[idx] = sample < 0 ? sample * 32768 : sample * 32767;
          idx += 1;
          if (idx >= out.length) {
            updateLiveMicMeter(Math.sqrt(sumSq / out.length));
            sendLivePcm16Chunk(out.buffer.slice(0));
            idx = 0;
            sumSq = 0;
          }
          phase += ratio;
        }
        phase -= ch.length;
      };
      const silentGain = micCtx.createGain();
      silentGain.gain.value = 0;
      micSource.connect(proc);
      proc.connect(silentGain);
      silentGain.connect(micCtx.destination);
      liveCall.micNode = proc;
    } catch {
      appendLiveSystemMsg('Mic permission unavailable — connected in listen & Slower/Hint mode.');
    }
  }

  async function handleLiveServerMessage(ev) {
    if (!liveCall.active) return;
    let msg;
    try {
      // CRITICAL (#59): Gemini Live sends UTF-8 JSON inside binary Blob/ArrayBuffer frames!
      const text = typeof ev.data === 'string'
        ? ev.data
        : (ev.data instanceof Blob ? await ev.data.text() : new TextDecoder().decode(ev.data));
      msg = JSON.parse(text);
    } catch {
      return;
    }

    if (msg.setupComplete) {
      liveCall.setupDone = true;
      setLiveStatus(liveCall.muted ? 'muted' : 'listening', liveCall.muted ? 'Muted' : 'Listening');
      dom.liveMeterCaption.textContent = 'Connected — speak naturally in Thai or interrupt anytime';

      // Kick off the roleplay immediately so the Bangkok local greets the user!
      if (liveCall.ws && liveCall.ws.readyState === WebSocket.OPEN) {
        try {
          liveCall.ws.send(JSON.stringify({
            clientContent: {
              turns: [{
                role: 'user',
                parts: [{ text: 'Start the Bangkok roleplay now with a warm, very short 1-sentence Thai greeting suited to my level.' }],
              }],
              turnComplete: true,
            },
          }));
        } catch {}
      }
      return;
    }

    const sc = msg.serverContent;
    if (!sc) return;

    if (sc.interrupted === true) {
      flushLivePlayback();
      liveCall.currentLocalBubble = null;
      setLiveStatus(liveCall.muted ? 'muted' : 'listening', liveCall.muted ? 'Muted' : 'Listening');
    }

    if (sc.inputTranscription && sc.inputTranscription.text) {
      appendLiveTranscriptChunk('user', sc.inputTranscription.text);
    }

    if (sc.outputTranscription && sc.outputTranscription.text) {
      appendLiveTranscriptChunk('local', sc.outputTranscription.text);
    }

    if (sc.modelTurn && Array.isArray(sc.modelTurn.parts)) {
      for (const part of sc.modelTurn.parts) {
        if (part && part.inlineData && part.inlineData.data) {
          schedulePcm24kChunk(part.inlineData.data);
        }
      }
    }

    if (sc.turnComplete === true) {
      liveCall.currentLocalBubble = null;
      liveCall.currentUserBubble = null;
      if (liveCall.activeSources.size === 0) {
        setLiveStatus(liveCall.muted ? 'muted' : 'listening', liveCall.muted ? 'Muted' : 'Listening');
      }
    }
  }

  async function startLiveVoiceCall() {
    const apiKey = getGeminiKey();
    if (!apiKey) {
      showToast('Add your personal Gemini API key in Settings first.', 'info');
      return;
    }

    const scenario = getSelectedLiveScenario();
    endLiveVoiceCall(false);

    liveCall.active = true;
    liveCall.setupDone = false;
    liveCall.muted = false;
    liveCall.startedAt = Date.now();
    liveCall.currentUserBubble = null;
    liveCall.currentLocalBubble = null;

    dom.liveSetupView.classList.add('hidden');
    dom.liveActiveView.classList.remove('hidden');
    dom.liveCallHeaderTitle.textContent = `${scenario.icon} ${scenario.title}`;
    dom.liveCallTimer.classList.remove('hidden');
    dom.liveCallTimer.textContent = '0:00';
    dom.liveTranscript.innerHTML = '';
    dom.btnLiveMute.classList.remove('active-mute');
    dom.liveMuteIcon.textContent = '🎙️';
    dom.liveMuteLabel.textContent = 'Mute';
    dom.liveActiveLifelines.innerHTML = renderLifelinesHtml(getCoveredLifelines());
    setLiveStatus('connecting', 'Connecting…');
    dom.liveMeterCaption.textContent = 'Connecting to Gemini Live Bangkok voice…';
    appendLiveSystemMsg(`Connecting to ${scenario.title}…`);

    ensureLivePlayContext();

    if (liveCall.timerInterval) clearInterval(liveCall.timerInterval);
    liveCall.timerInterval = setInterval(() => {
      if (!liveCall.active) return;
      dom.liveCallTimer.textContent = formatClock((Date.now() - liveCall.startedAt) / 1000);
    }, 1000);

    const wsUrl = `${GEMINI_LIVE_WS_BASE}?key=${encodeURIComponent(apiKey)}`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
    } catch (err) {
      setLiveStatus('error', 'Error');
      appendLiveSystemMsg(`WebSocket error: ${err.message}`);
      return;
    }
    liveCall.ws = ws;

    ws.onopen = () => {
      if (!liveCall.active || liveCall.ws !== ws) return;
      const setupPayload = {
        setup: {
          model: GEMINI_LIVE_MODEL,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              languageCode: 'th-TH',
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: scenario.voiceName },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: buildLiveSystemInstruction(scenario) }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      };
      try {
        ws.send(JSON.stringify(setupPayload));
      } catch {
        setLiveStatus('error', 'Error');
      }
      startLiveMicCapture();
    };

    ws.onmessage = handleLiveServerMessage;

    ws.onerror = () => {
      if (!liveCall.active || liveCall.ws !== ws) return;
      setLiveStatus('error', 'Error');
      appendLiveSystemMsg('Connection error — verify your Gemini API key and network.');
    };

    ws.onclose = (ev) => {
      if (liveCall.ws !== ws) return;
      if (liveCall.active) {
        const reason = ev && ev.reason ? ` (${ev.reason})` : '';
        appendLiveSystemMsg(`Call ended${reason}.`);
        setLiveStatus('idle', 'Ended');
        liveCall.active = false;
        cleanupLiveMediaOnly();
      }
    };
  }

  function cleanupLiveMediaOnly() {
    if (liveCall.timerInterval) {
      clearInterval(liveCall.timerInterval);
      liveCall.timerInterval = null;
    }
    flushLivePlayback();
    if (liveCall.micNode) {
      try { liveCall.micNode.disconnect(); } catch {}
      liveCall.micNode = null;
    }
    if (liveCall.micSource) {
      try { liveCall.micSource.disconnect(); } catch {}
      liveCall.micSource = null;
    }
    if (liveCall.micStream) {
      liveCall.micStream.getTracks().forEach((t) => t.stop());
      liveCall.micStream = null;
    }
    if (liveCall.micCtx) {
      liveCall.micCtx.close().catch(() => {});
      liveCall.micCtx = null;
    }
    if (liveCall.playCtx) {
      liveCall.playCtx.close().catch(() => {});
      liveCall.playCtx = null;
    }
    updateLiveMicMeter(0);
  }

  function toggleLiveMute() {
    if (!liveCall.active) return;
    liveCall.muted = !liveCall.muted;
    dom.btnLiveMute.classList.toggle('active-mute', liveCall.muted);
    dom.liveMuteIcon.textContent = liveCall.muted ? '🔇' : '🎙️';
    dom.liveMuteLabel.textContent = liveCall.muted ? 'Unmute' : 'Mute';
    updateLiveMicMeter(0);

    if (liveCall.muted) {
      setLiveStatus('muted', 'Muted');
      if (liveCall.ws && liveCall.ws.readyState === WebSocket.OPEN) {
        try {
          liveCall.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
        } catch {}
      }
    } else {
      setLiveStatus(liveCall.activeSources.size > 0 ? 'speaking' : 'listening', liveCall.activeSources.size > 0 ? 'Speaking' : 'Listening');
    }
  }

  function sendLiveSlowerHint() {
    if (!liveCall.active || !liveCall.ws || liveCall.ws.readyState !== WebSocket.OPEN) return;
    flushLivePlayback();
    liveCall.currentLocalBubble = null;
    appendLiveSystemMsg('Asked for slower speech & a quick hint…');
    try {
      liveCall.ws.send(JSON.stringify({
        clientContent: {
          turns: [{
            role: 'user',
            parts: [{ text: 'Please speak slower, repeat what you just said simply, and give me a quick 1-line English and phonetic hint for how I can reply in male Thai (khráp).' }],
          }],
          turnComplete: true,
        },
      }));
    } catch {}
  }

  function endLiveVoiceCall(returnToSetup = true) {
    liveCall.active = false;
    liveCall.setupDone = false;
    const ws = liveCall.ws;
    liveCall.ws = null;
    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {}
    }
    cleanupLiveMediaOnly();
    liveCall.currentUserBubble = null;
    liveCall.currentLocalBubble = null;
    if (returnToSetup && liveCall.open) {
      dom.liveActiveView.classList.add('hidden');
      dom.liveSetupView.classList.remove('hidden');
      dom.liveCallHeaderTitle.textContent = '📞 Live Bangkok Roleplay';
      dom.liveCallTimer.classList.add('hidden');
      setLiveStatus('idle', 'Ready');
      renderLiveSetupView();
    }
  }

  // ========================================================================
  // 5-Tone Gym (Minimal-Pair Pitch Ladder + Gemini 4 Coach + Ear Quiz)
  // ========================================================================

  function loadToneGymMastery() {
    return loadJsonStorage(TONE_GYM_KEY, {});
  }

  function saveToneGymMastery(map) {
    saveJsonStorage(TONE_GYM_KEY, map || {});
  }

  function updateToneGymMasteredBadge() {
    if (!dom.toneGymMasteredPill) return;
    const m = loadToneGymMastery();
    const count = TONE_GYM_ITEMS.filter((it) => Number(m[it.id] && m[it.id].bestScore) >= 7).length;
    dom.toneGymMasteredPill.textContent = `${count} / ${TONE_GYM_ITEMS.length} Mastered`;
    dom.toneGymMasteredPill.classList.toggle('configured', count > 0);
  }

  function stopToneGymPlaybackAndRec() {
    toneGym.playAllToken += 1;
    toneGym.playingAll = false;
    if (toneGym.quizTimer) {
      clearTimeout(toneGym.quizTimer);
      toneGym.quizTimer = null;
    }
    if (toneGym.recTimer) {
      clearInterval(toneGym.recTimer);
      toneGym.recTimer = null;
    }
    if (toneGym.recRecorder && toneGym.recRecorder.state !== 'inactive') {
      try {
        toneGym.recRecorder.onstop = null;
        toneGym.recRecorder.stop();
      } catch {}
    }
    toneGym.recRecorder = null;
    if (toneGym.recStream) {
      toneGym.recStream.getTracks().forEach((t) => t.stop());
      toneGym.recStream = null;
    }
    stopMicAnalyzer();
    toneGym.recordingItemId = null;
    if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.stopMinimalPairDuel === 'function') {
      window.KhrapFlowPedagogy.stopMinimalPairDuel();
    }
    stopAudio();
  }

  function openToneGym() {
    stopAudio();
    warmMicAudioContext();
    toneGym.open = true;
    toneGym.mode = 'ladder';
    if (dom.toneGymOverlay) {
      dom.toneGymOverlay.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    }
    $$('[data-tg-mode]').forEach((b) => {
      const on = b.dataset.tgMode === toneGym.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    updateToneGymMasteredBadge();
    renderToneGym();
  }

  function closeToneGym() {
    stopToneGymPlaybackAndRec();
    toneGym.open = false;
    if (dom.toneGymOverlay) dom.toneGymOverlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function setToneGymMode(mode) {
    if (toneGym.mode === mode) return;
    stopToneGymPlaybackAndRec();
    toneGym.mode = mode;
    $$('[data-tg-mode]').forEach((b) => {
      const on = b.dataset.tgMode === mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (mode === 'quiz') {
      startNextToneQuizRound();
    } else {
      renderToneGym();
    }
  }

  function renderToneContourSvg(toneKey, sizeW = 36, sizeH = 22) {
    const meta = TONE_META[toneKey] || TONE_META.mid;
    return `<svg viewBox="0 0 32 22" width="${sizeW}" height="${sizeH}" fill="none" aria-hidden="true">
      <path d="${meta.path}" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }

  function playToneGymClip(item, triggerEl = null, onEnded = null) {
    if (!item) return;
    playUrl(item.audio, triggerEl, onEnded, item.thai, 0.90);
  }

  function playAllToneGymSet() {
    const items = TONE_GYM_ITEMS.filter((it) => it.setId === toneGym.setId);
    if (items.length === 0) return;
    if (toneGym.playingAll) {
      stopToneGymPlaybackAndRec();
      renderToneGym();
      return;
    }
    stopToneGymPlaybackAndRec();
    toneGym.playingAll = true;
    const myToken = ++toneGym.playAllToken;
    let idx = 0;

    const step = () => {
      if (!toneGym.open || myToken !== toneGym.playAllToken) return;
      if (idx >= items.length) {
        toneGym.playingAll = false;
        renderToneGym();
        return;
      }
      const it = items[idx];
      toneGym.activeItemId = it.id;
      renderToneGym();
      const btn = $(`[data-tg-play="${it.id}"]`, dom.toneGymStage);
      playToneGymClip(it, btn, () => {
        if (!toneGym.open || myToken !== toneGym.playAllToken) return;
        idx += 1;
        setTimeout(step, 520);
      });
    };
    step();
  }

  async function startToneGymSpeakTest(itemId) {
    const item = TONE_GYM_ITEMS.find((it) => it.id === itemId);
    if (!item) return;
    warmMicAudioContext();

    // Tapping Test Me again while recording stops & evaluates immediately
    if (toneGym.recordingItemId === itemId && toneGym.recRecorder && toneGym.recRecorder.state !== 'inactive') {
      sampleMicVoiceActivity();
      try { toneGym.recRecorder.stop(); } catch {}
      return;
    }

    stopToneGymPlaybackAndRec();
    toneGym.activeItemId = itemId;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Mic unavailable in this browser.', 'error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!toneGym.open) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      toneGym.recStream = stream;
      startMicAnalyzer(stream);
      const mimeType = pickSupportedRecorderMime();
      const chunks = [];
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      toneGym.recRecorder = recorder;
      toneGym.recordingItemId = itemId;
      toneGym.feedbackById[itemId] = { state: 'recording', text: `🎙️ Say “${item.rom}” (${item.tone} tone) now…` };
      renderToneGym();

      const startTs = Date.now();
      const maxSec = 3.5;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        const analyzerRan = recAnalyzerActive;
        const detectedVoice = recHadSpeech;
        stopMicAnalyzer();
        if (toneGym.recTimer) {
          clearInterval(toneGym.recTimer);
          toneGym.recTimer = null;
        }
        if (toneGym.recStream) {
          toneGym.recStream.getTracks().forEach((t) => t.stop());
          toneGym.recStream = null;
        }
        toneGym.recRecorder = null;
        toneGym.recordingItemId = null;

        const blob = chunks.length > 0 ? new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }) : null;
        const passedGate = Boolean(blob && blob.size > 400 && (detectedVoice || (!analyzerRan && Boolean(getGeminiKey()))));
        if (!passedGate) {
          toneGym.feedbackById[itemId] = {
            state: 'fix',
            score: null,
            heardTone: 'unclear',
            text: '🔇 No voice heard — tap 🎙️ Test Me and say the syllable clearly.',
          };
          renderToneGym();
          return;
        }

        // Zero-key offline fallback: play Native -> User comparison immediately!
        if (!getGeminiKey()) {
          const userUrl = URL.createObjectURL(blob);
          toneGym.feedbackById[itemId] = {
            state: 'pass',
            score: null,
            heardTone: item.tone,
            text: '🔊 Playing Native → Your Voice (add Gemini key in Settings for AI pitch scoring).',
          };
          renderToneGym();
          playToneGymClip(item, null, () => {
            setTimeout(() => {
              userVoiceAudio.src = userUrl;
              userVoiceAudio.onended = () => { try { URL.revokeObjectURL(userUrl); } catch {} };
              userVoiceAudio.play().catch(() => {});
            }, 300);
          });
          return;
        }

        toneGym.loadingItemId = itemId;
        toneGym.feedbackById[itemId] = { state: 'loading', text: '✨ Gemini AI Tone Coach analyzing your pitch contour…' };
        renderToneGym();

        try {
          const b64 = await blobToBase64(blob);
          const cleanMime = cleanAudioMime(blob.type);
          const prompt = [
            'You are a strict Bangkok Thai 5-tone pitch coach evaluating a single isolated syllable.',
            `Target word: Thai="${item.thai}", Romanization="${item.rom}", Target Tone="${item.tone}", Meaning="${item.en}".`,
            'Rules:',
            '1. If only silence/noise is heard, set speech_detected=false, heard_tone="unclear", score_10=0, and ask them to speak clearly.',
            '2. Identify the actual Thai pitch contour the learner produced ("mid"|"low"|"falling"|"high"|"rising"|"unclear").',
            '3. Score 1-10 strictly on whether their pitch contour matches the target Bangkok Thai tone (8-10 = clean target tone, 7 = passable, 5-6 = drifted toward another tone, 1-4 = wrong tone contour).',
            '4. In pitch_tip, give ONE short physical voice instruction (max 18 words) on how to move their pitch (e.g., "Start higher then drop sharply" or "Hold completely flat without dipping").',
          ].join('\n');

          const res = await callGeminiInteractionJson({
            models: GEMINI_TONE_MODELS,
            input: [
              { type: 'audio', mime_type: cleanMime, data: b64 },
              { type: 'text', text: prompt },
            ],
            schema: TONE_GYM_COACH_SCHEMA,
            thinkingLevel: 'low',
            temperature: 0.2,
          });

          toneGym.loadingItemId = null;
          const sc = Math.max(0, Math.min(10, Math.round(Number(res && res.score_10) || 0)));
          if (!res || res.speech_detected === false || sc === 0) {
            toneGym.feedbackById[itemId] = {
              state: 'fix',
              score: 0,
              heardTone: 'unclear',
              text: (res && res.pitch_tip) || 'No clear Thai syllable heard — try again.',
            };
          } else {
            const passed = sc >= 7;
            if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.recordToneOutcome === 'function') {
              window.KhrapFlowPedagogy.recordToneOutcome({
                expectedTone: item.tone,
                heardTone: res.heard_tone || 'unclear',
                correct: passed,
              });
            }
            toneGym.feedbackById[itemId] = {
              state: passed ? 'pass' : 'fix',
              score: sc,
              heardTone: res.heard_tone || 'unclear',
              text: res.pitch_tip || (passed ? 'Clean Bangkok tone contour!' : 'Compare with native audio and try once more.'),
            };
            const mastery = loadToneGymMastery();
            const prevBest = Number(mastery[itemId] && mastery[itemId].bestScore) || 0;
            if (sc > prevBest) {
              mastery[itemId] = { bestScore: sc, updatedAt: new Date().toISOString() };
              saveToneGymMastery(mastery);
              updateToneGymMasteredBadge();
            }
            if (passed) {
              showToast(`✓ ${item.rom} (${item.tone}) · ${sc}/10!`, 'success', 2600);
            }
          }
        } catch (err) {
          toneGym.loadingItemId = null;
          toneGym.feedbackById[itemId] = {
            state: 'fix',
            score: null,
            heardTone: 'unclear',
            text: `AI pitch check error (${err.message}).`,
          };
        }
        renderToneGym();
      };

      recorder.start();
      toneGym.recTimer = setInterval(() => {
        const nowTs = Date.now();
        const elapsed = (nowTs - startTs) / 1000;
        sampleMicVoiceActivity();
        // Single syllable: crisp 0.85s trailing-silence stop after >=0.65s elapsed
        if (recHadSpeech && elapsed >= 0.65 && recLastSpeechTs > 0 && (nowTs - recLastSpeechTs) >= 850) {
          try { recorder.stop(); } catch {}
          return;
        }
        if (elapsed >= maxSec) {
          try { recorder.stop(); } catch {}
        }
      }, 50);
    } catch {
      stopToneGymPlaybackAndRec();
      showToast('Mic permission denied — tap 🔊 to train by ear.', 'info');
      renderToneGym();
    }
  }

  function startNextToneQuizRound() {
    if (toneGym.quizTimer) {
      clearTimeout(toneGym.quizTimer);
      toneGym.quizTimer = null;
    }
    const prevId = toneGym.quizItem ? toneGym.quizItem.id : null;
    const pool = TONE_GYM_ITEMS.filter((it) => it.id !== prevId);
    const next = pool[Math.floor(Math.random() * pool.length)] || TONE_GYM_ITEMS[0];
    toneGym.quizItem = next;
    toneGym.quizAnswered = false;
    toneGym.quizChosen = null;
    renderToneGym();
    setTimeout(() => {
      if (toneGym.open && toneGym.mode === 'quiz' && toneGym.quizItem === next) {
        const orb = $('#btn-tg-quiz-play', dom.toneGymStage);
        playToneGymClip(next, orb);
      }
    }, 120);
  }

  function handleToneQuizChoice(chosenTone) {
    if (!toneGym.quizItem || toneGym.quizAnswered) return;
    const item = toneGym.quizItem;
    const isRight = chosenTone === item.tone;
    toneGym.quizAnswered = true;
    toneGym.quizChosen = chosenTone;
    toneGym.quizTotal += 1;
    if (isRight) {
      toneGym.quizCorrect += 1;
      toneGym.quizStreak += 1;
    } else {
      toneGym.quizStreak = 0;
    }
    if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.recordToneOutcome === 'function') {
      window.KhrapFlowPedagogy.recordToneOutcome({
        expectedTone: item.tone,
        heardTone: chosenTone,
        correct: isRight,
      });
    }
    renderToneGym();

    if (isRight) {
      toneGym.quizTimer = setTimeout(() => {
        if (toneGym.open && toneGym.mode === 'quiz') startNextToneQuizRound();
      }, 1050);
    } else {
      // Replay the native sound so your ear immediately hears the real tone!
      setTimeout(() => {
        if (toneGym.open && toneGym.mode === 'quiz' && toneGym.quizItem === item) {
          playToneGymClip(item, $('#btn-tg-quiz-play', dom.toneGymStage));
        }
      }, 250);
    }
  }

  function renderToneGym() {
    if (!dom.toneGymStage || !toneGym.open) return;

    if (toneGym.mode === 'duel') {
      if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderMinimalPairDuel === 'function') {
        window.KhrapFlowPedagogy.renderMinimalPairDuel(dom.toneGymStage, { playToneClipFn: playToneGymClip });
      }
      return;
    }

    const masteryBarHtml = (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.renderToneMasteryBar === 'function')
      ? window.KhrapFlowPedagogy.renderToneMasteryBar()
      : '';

    if (toneGym.mode === 'quiz') {
      const item = toneGym.quizItem || TONE_GYM_ITEMS[0];
      const acc = toneGym.quizTotal > 0 ? Math.round((toneGym.quizCorrect / toneGym.quizTotal) * 100) : 0;
      const tonesOrder = ['mid', 'low', 'falling', 'high', 'rising'];
      const choicesHtml = tonesOrder.map((tk) => {
        const meta = TONE_META[tk];
        let cls = `tg-tone-choice tone-${tk}`;
        if (toneGym.quizAnswered) {
          if (tk === item.tone) cls += ' correct';
          else if (tk === toneGym.quizChosen) cls += ' wrong';
          else cls += ' dimmed';
        }
        return `<button type="button" class="${cls}" data-tg-quiz-tone="${tk}" ${toneGym.quizAnswered ? 'disabled' : ''}>
          ${renderToneContourSvg(tk, 34, 22)}
          <span>${meta.label.charAt(0).toUpperCase() + meta.label.slice(1)}</span>
        </button>`;
      }).join('');

      const revealHtml = toneGym.quizAnswered ? `
        <div class="tg-quiz-reveal">
          <div class="tg-word-top" style="justify-content:center;">
            <span class="tg-rom">${esc(item.rom)}</span>
            <span class="tg-thai" lang="th">${esc(item.thai)}</span>
            <span class="tg-en">“${esc(item.en)}”</span>
          </div>
          <div class="tg-cue">${esc(item.cue)}</div>
        </div>
        ${toneGym.quizChosen !== item.tone
          ? `<button type="button" id="btn-tg-quiz-next" class="btn-primary btn-full">Next Sound →</button>`
          : ''}
      ` : '';

      dom.toneGymStage.innerHTML = `
        ${masteryBarHtml}
        <div class="tg-quiz-card">
          <div class="tg-quiz-stats">
            <span>Score: <strong>${toneGym.quizCorrect} / ${toneGym.quizTotal}</strong>${toneGym.quizTotal > 0 ? ` (${acc}%)` : ''}</span>
            <span class="tg-quiz-streak">🔥 Streak: ${toneGym.quizStreak}</span>
          </div>
          <button type="button" id="btn-tg-quiz-play" class="audio-orb" aria-label="Play tone sound">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
              <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>
            </svg>
          </button>
          <p class="audio-prompt-caption">${toneGym.quizAnswered ? (toneGym.quizChosen === item.tone ? '✅ Spot on! Loading next…' : `That was ${item.tone.toUpperCase()} — listen once more!`) : 'Listen & tap which of the 5 Bangkok tones you heard'}</p>
          <div class="tg-quiz-grid">${choicesHtml}</div>
          ${revealHtml}
        </div>
      `;
      return;
    }

    // Mode: Pitch Ladder & Speak
    const mastery = loadToneGymMastery();
    const curSet = TONE_GYM_SETS.find((s) => s.id === toneGym.setId) || TONE_GYM_SETS[0];
    const items = TONE_GYM_ITEMS.filter((it) => it.setId === curSet.id);

    const setChipsHtml = TONE_GYM_SETS.map((s) => `
      <button type="button" class="tg-set-chip ${s.id === curSet.id ? 'active' : ''}" data-tg-set="${esc(s.id)}">${esc(s.label)}</button>
    `).join('');

    const cardsHtml = items.map((it) => {
      const best = Number(mastery[it.id] && mastery[it.id].bestScore) || 0;
      const mastered = best >= 7;
      const isRec = toneGym.recordingItemId === it.id;
      const isLoad = toneGym.loadingItemId === it.id;
      const fb = toneGym.feedbackById[it.id];
      const fbHtml = fb ? `
        <div class="tg-feedback-box ${fb.state === 'pass' ? 'pass' : (fb.state === 'fix' ? 'fix' : '')}">
          ${fb.score !== undefined && fb.score !== null ? `
            <div class="tg-feedback-head">
              <span>${fb.score >= 7 ? '✅' : '🎯'} ${fb.score}/10 · Heard: <strong>${esc(fb.heardTone || '?')}</strong></span>
              <span>Target: ${esc(it.tone)}</span>
            </div>
          ` : ''}
          <div>${esc(fb.text)}</div>
        </div>
      ` : '';

      return `<div class="tg-card ${toneGym.activeItemId === it.id ? 'active' : ''} ${mastered ? 'mastered' : ''}">
        <div class="tg-card-main">
          <div class="tg-card-left" data-tg-play="${esc(it.id)}">
            <div class="tg-contour-box tone-${esc(it.tone)}">
              ${renderToneContourSvg(it.tone, 34, 20)}
              <span class="tg-contour-lbl">${esc(it.tone)}</span>
            </div>
            <div class="tg-word-info">
              <div class="tg-word-top">
                <span class="tg-rom">${esc(it.rom)}</span>
                <span class="tg-thai" lang="th">${esc(it.thai)}</span>
                <span class="tg-en">${esc(it.en)}</span>
                ${mastered ? `<span class="tg-mastered-tag">✓ ${best}/10</span>` : ''}
              </div>
              <div class="tg-cue">${esc(it.cue)}</div>
            </div>
          </div>
          <div class="tg-card-actions">
            <button type="button" class="tg-play-btn" data-tg-play="${esc(it.id)}" aria-label="Play ${esc(it.rom)}">🔊</button>
            <button type="button" class="tg-test-btn ${isRec ? 'recording' : ''}" data-tg-test="${esc(it.id)}" ${isLoad ? 'disabled' : ''}>
              ${isRec ? '⏹ Stop' : (isLoad ? '✨ …' : '🎙️ Test Me')}
            </button>
          </div>
        </div>
        ${fbHtml}
      </div>`;
    }).join('');

    dom.toneGymStage.innerHTML = `
      ${masteryBarHtml}
      <div class="tg-set-chips">${setChipsHtml}</div>
      <div class="tg-ladder-toolbar">
        <p class="tg-set-desc">${esc(curSet.desc)}</p>
        <button type="button" id="btn-tg-play-all" class="speed-btn">${toneGym.playingAll ? '⏹ Stop Ladder' : '▶ Play All in Order'}</button>
      </div>
      <div class="tg-cards-list">${cardsHtml}</div>
    `;
  }

  // ========================================================================
  // Event Binding
  // ========================================================================

  function bindEvents() {
    // Tab navigation
    $$('.nav-btn, .bnav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    // Header Cloud Sync status chip -> jumps to Google Cloud Sync card in Settings
    dom.syncStatusChip.addEventListener('click', () => {
      setTab('settings');
      const target = $('#firebase-sync-card') || dom.cloudSyncCard;
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    // Home actions
    dom.btnStartDaily.addEventListener('click', () => startSession('daily'));
    dom.btnStartWeak.addEventListener('click', () => startSession('weak'));
    dom.btnStartDialogue.addEventListener('click', () => startSession('dialogue'));
    if (dom.btnOpenToneGym) dom.btnOpenToneGym.addEventListener('click', openToneGym);
    if (dom.btnCloseToneGym) dom.btnCloseToneGym.addEventListener('click', closeToneGym);
    $$('[data-tg-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setToneGymMode(btn.dataset.tgMode));
    });
    if (dom.toneGymStage) {
      dom.toneGymStage.addEventListener('click', (e) => {
        const sylToneBtn = e.target.closest('[data-syllable-tone]');
        if (sylToneBtn && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.playToneGlide === 'function') {
          window.KhrapFlowPedagogy.playToneGlide(sylToneBtn.dataset.syllableTone, 0.27);
          return;
        }
        const setBtn = e.target.closest('[data-tg-set]');
        if (setBtn) {
          stopToneGymPlaybackAndRec();
          toneGym.setId = setBtn.dataset.tgSet;
          const first = TONE_GYM_ITEMS.find((it) => it.setId === toneGym.setId);
          if (first) toneGym.activeItemId = first.id;
          renderToneGym();
          return;
        }
        if (e.target.closest('#btn-tg-play-all')) {
          playAllToneGymSet();
          return;
        }
        const testBtn = e.target.closest('[data-tg-test]');
        if (testBtn) {
          startToneGymSpeakTest(testBtn.dataset.tgTest);
          return;
        }
        const playBtn = e.target.closest('[data-tg-play]');
        if (playBtn) {
          const it = TONE_GYM_ITEMS.find((x) => x.id === playBtn.dataset.tgPlay);
          if (it) {
            toneGym.activeItemId = it.id;
            renderToneGym();
            playToneGymClip(it, $(`button[data-tg-play="${it.id}"]`, dom.toneGymStage));
          }
          return;
        }
        if (e.target.closest('#btn-tg-quiz-play')) {
          if (toneGym.quizItem) playToneGymClip(toneGym.quizItem, e.target.closest('#btn-tg-quiz-play'));
          return;
        }
        if (e.target.closest('#btn-tg-quiz-next')) {
          startNextToneQuizRound();
          return;
        }
        const qChoice = e.target.closest('[data-tg-quiz-tone]');
        if (qChoice && !qChoice.disabled) {
          handleToneQuizChoice(qChoice.dataset.tgQuizTone);
        }
      });
    }

    if (dom.btnOpenLiveCall) dom.btnOpenLiveCall.addEventListener('click', () => openLiveCallSheet());
    if (dom.btnMissionsLiveCall) dom.btnMissionsLiveCall.addEventListener('click', () => openLiveCallSheet());
    if (dom.btnOpenSongStudio) dom.btnOpenSongStudio.addEventListener('click', () => openSongStudio());
    if (dom.btnMissionsSongStudio) dom.btnMissionsSongStudio.addEventListener('click', () => openSongStudio());
    if (dom.btnOpenKhrapConnect) dom.btnOpenKhrapConnect.addEventListener('click', () => openKhrapConnect());
    window.addEventListener('khrapflow:connect-state', () => scheduleGistAutoPush());
    window.addEventListener('khrapflow:connect-closed', () => {
      try {
        renderAll();
      } catch {
        // non-fatal: HUD refresh only
      }
    });
    if (dom.btnStartBlitz) {
      dom.btnStartBlitz.addEventListener('click', () => {
        if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.openBlitz === 'function') {
          window.KhrapFlowGamify.openBlitz();
        }
      });
    }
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
        const rawQuick = audioBtn.dataset.quickAudio || '';
        const prevV = lastQuickVariantByUrl.get(rawQuick) || 0;
        const nextV = pickRandomVariant(prevV);
        if (rawQuick) lastQuickVariantByUrl.set(rawQuick, nextV);
        playUrl(rawQuick ? applyVariantToAudioUrl(rawQuick, nextV) : '', audioBtn, null, audioBtn.dataset.quickThai || null, 0.94);
      }
    });

    // Sleep tab actions
    dom.btnSleepStartDrill.addEventListener('click', () => startSession('daily'));
    dom.btnStartLiveSleep.addEventListener('click', startLiveSleepSession);
    if (dom.btnSleepRainBed) {
      dom.btnSleepRainBed.addEventListener('click', () => {
        const plan = getEffectiveSleepPlan();
        if (plan.totalCount > 0) {
          startLiveSleepSession();
        } else if (dom.btnSleepStartDrill) {
          dom.btnSleepStartDrill.scrollIntoView({ behavior: 'smooth', block: 'center' });
          showToast('Complete 1 quick sprint first to unlock Deep Sleep Rain — or try Lo-Fi Revision Beats now!', 'info');
        }
      });
    }
    if (dom.btnSleepLofiBeats) {
      dom.btnSleepLofiBeats.addEventListener('click', () => {
        const timerMinutes = getSleepBeatsTimerMinutes();
        openSongStudio({
          songId: 'revision_mix',
          sleepMode: true,
          beatId: 'lofi_96',
          timerMinutes,
          includeEnCue: true,
        });
      });
    }

    if (dom.optSleepAutofill) {
      dom.optSleepAutofill.addEventListener('change', () => {
        prefs.sleepAutoFill = dom.optSleepAutofill.checked;
        savePrefs();
        renderHeader();
        renderPracticeTab();
        renderSleepTab();
      });
    }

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
        const rawQuick = audioBtn.dataset.quickAudio || '';
        const prevV = lastQuickVariantByUrl.get(rawQuick) || 0;
        const nextV = pickRandomVariant(prevV);
        if (rawQuick) lastQuickVariantByUrl.set(rawQuick, nextV);
        playUrl(rawQuick ? applyVariantToAudioUrl(rawQuick, nextV) : '', audioBtn, null, audioBtn.dataset.quickThai || null, 0.94);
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
      applySleepRainVolume();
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
        if (sleepCtx.rainEl && sleepCtx.rainEl.paused) {
          const rp = sleepCtx.rainEl.play();
          if (rp && typeof rp.catch === 'function') rp.catch(() => {});
        }
      } else if (document.visibilityState === 'hidden') {
        flushGistPush(true);
      }
    });

    window.addEventListener('hashchange', () => {
      const importedSetup = parseGistHashOnLoad();
      syncSettingsInputs();
      if (importedSetup && getGistToken() && getGistId()) {
        gistPullAndMerge(true);
      }
    });

    // Optional legacy Cloud Sync (GitHub Gist) controls (null-safe when hidden/removed)
    if (dom.btnToggleGistVis && dom.inputGistToken) {
      dom.btnToggleGistVis.addEventListener('click', () => {
        const isPwd = dom.inputGistToken.type === 'password';
        dom.inputGistToken.type = isPwd ? 'text' : 'password';
        dom.btnToggleGistVis.textContent = isPwd ? 'Hide' : 'Show';
      });
    }
    if (dom.btnGistConnect) dom.btnGistConnect.addEventListener('click', gistConnectOrSync);
    if (dom.btnGistSyncNow) {
      dom.btnGistSyncNow.addEventListener('click', async () => {
        const ok = await gistPullAndMerge(true);
        if (ok) {
          await gistPush(false);
          showToast('Cloud sync up to date!', 'success');
        }
      });
    }
    if (dom.btnGistDisconnect) dom.btnGistDisconnect.addEventListener('click', gistDisconnect);
    if (dom.btnCopyGistId) {
      dom.btnCopyGistId.addEventListener('click', async () => {
        const id = getGistId() || (dom.inputGistId ? dom.inputGistId.value.trim() : '');
        if (!id) return;
        try {
          await navigator.clipboard.writeText(id);
          showToast('Gist ID copied!', 'success');
        } catch {
          showToast(`Gist ID: ${id}`, 'info');
        }
      });
    }
    if (dom.btnCopyGistLink) {
      dom.btnCopyGistLink.addEventListener('click', async () => {
        const id = getGistId();
        if (!id) return;
        const base = `${location.origin}${location.pathname}`;
        const shareUrl = `${base}#gist=${id}`;
        try {
          await navigator.clipboard.writeText(shareUrl);
          showToast('Phone setup link copied (Gist ID only — zero tokens)!', 'success');
        } catch {
          showToast(shareUrl, 'info');
        }
      });
    }
    if (dom.btnCopySetupLink) {
      dom.btnCopySetupLink.addEventListener('click', copyOneTapPhoneSetupLink);
    }

    // Settings toggles & Gemini API Key
    dom.prefAutoplay.addEventListener('change', () => {
      prefs.autoPlay = dom.prefAutoplay.checked;
      savePrefs();
      scheduleGistAutoPush();
    });
    if (dom.prefAutoRecord) {
      dom.prefAutoRecord.addEventListener('change', () => {
        prefs.autoRecord = dom.prefAutoRecord.checked;
        if (!prefs.autoRecord) cancelAutoRecord();
        else autoRecordBlockedSession = false;
        savePrefs();
        syncSessionAutoRecChip();
    syncSessionAutoAdvanceChip();
        scheduleGistAutoPush();
      });
    }
    if (dom.prefAutoAdvance) {
      dom.prefAutoAdvance.addEventListener('change', () => {
        prefs.autoAdvance = dom.prefAutoAdvance.checked;
        if (!prefs.autoAdvance) cancelAutoAdvance();
        savePrefs();
        syncSessionAutoAdvanceChip();
        scheduleGistAutoPush();
      });
    }
    dom.prefShowThai.addEventListener('change', () => {
      prefs.showThai = dom.prefShowThai.checked;
      savePrefs();
      renderMissionsTab();
      renderSleepTab();
      scheduleGistAutoPush();
    });
    dom.prefPauseTimer.addEventListener('change', () => {
      prefs.pauseTimer = dom.prefPauseTimer.checked;
      savePrefs();
      scheduleGistAutoPush();
    });
    dom.prefSlowNew.addEventListener('change', () => {
      prefs.slowNew = dom.prefSlowNew.checked;
      savePrefs();
      scheduleGistAutoPush();
    });
    if (dom.prefSfx) {
      dom.prefSfx.addEventListener('change', () => {
        prefs.sfxEnabled = dom.prefSfx.checked;
        if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.setEnabled === 'function') {
          window.KhrapFlowSFX.setEnabled(prefs.sfxEnabled);
        }
        savePrefs();
        scheduleGistAutoPush();
      });
    }
    if (dom.prefHaptics) {
      dom.prefHaptics.addEventListener('change', () => {
        prefs.hapticsEnabled = dom.prefHaptics.checked;
        if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.setHaptics === 'function') {
          window.KhrapFlowSFX.setHaptics(prefs.hapticsEnabled);
        }
        savePrefs();
        scheduleGistAutoPush();
      });
    }
    if (dom.prefDailyGoal) {
      dom.prefDailyGoal.addEventListener('change', () => {
        const goal = Number(dom.prefDailyGoal.value) || 10;
        prefs.dailyGoal = goal;
        savePrefs();
        if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.setDailyGoal === 'function') {
          window.KhrapFlowGamify.setDailyGoal(goal);
        }
        scheduleGistAutoPush();
      });
    }

    dom.btnToggleKeyVis.addEventListener('click', () => {
      const isPwd = dom.inputGeminiKey.type === 'password';
      dom.inputGeminiKey.type = isPwd ? 'text' : 'password';
      dom.btnToggleKeyVis.textContent = isPwd ? 'Hide' : 'Show';
    });

    dom.btnSaveGeminiKey.addEventListener('click', () => {
      const val = dom.inputGeminiKey.value.trim();
      setGeminiKey(val);
      syncSettingsInputs();
      if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.refreshKeyState === 'function') {
        window.KhrapFlowCallStudio.refreshKeyState();
      }
      const fbSynced = window.KhrapFlowFirebase && window.KhrapFlowFirebase.getStatus().signedIn;
      if (fbSynced) window.KhrapFlowFirebase.syncGeminiKey(val);
      showToast(
        val
          ? (fbSynced ? 'Gemini key saved & synced to your private Google account.' : 'Gemini key saved locally on this device.')
          : 'Gemini key cleared.',
        'success'
      );
    });

    dom.btnClearGeminiKey.addEventListener('click', () => {
      setGeminiKey('');
      dom.inputGeminiKey.value = '';
      syncSettingsInputs();
      if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.refreshKeyState === 'function') {
        window.KhrapFlowCallStudio.refreshKeyState();
      }
      if (window.KhrapFlowFirebase && window.KhrapFlowFirebase.getStatus().signedIn) {
        window.KhrapFlowFirebase.syncGeminiKey('');
      }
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
    if (dom.btnSessionAutoRec) {
      dom.btnSessionAutoRec.addEventListener('click', () => {
        if (prefs.autoRecord && !autoRecordBlockedSession) {
          prefs.autoRecord = false;
          cancelAutoRecord();
          if (isRecording && recAutoMode) stopRecording(true);
        } else {
          prefs.autoRecord = true;
          autoRecordBlockedSession = false;
        }
        savePrefs();
        syncSettingsInputs();
        showToast(prefs.autoRecord ? 'Auto-Rec ON' : 'Auto-Rec OFF (quiet mode)', 'info');
      });
    }
    if (dom.btnSessionAutoAdvance) {
      dom.btnSessionAutoAdvance.addEventListener('click', () => {
        prefs.autoAdvance = !prefs.autoAdvance;
        if (!prefs.autoAdvance) {
          cancelAutoAdvance();
          if (cardState && cardState.revealed) {
            cardState.autoRecLabel = '⏸ Auto-Next OFF — tap Next Card →';
            renderCurrentCard();
          }
        }
        savePrefs();
        syncSettingsInputs();
        scheduleGistAutoPush();
        showToast(prefs.autoAdvance ? 'Auto-Next ON' : 'Auto-Next OFF', 'info');
      });
    }

    dom.sessionStage.addEventListener('click', (e) => {
      if (window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.handleInteraction === 'function') {
        const handled = window.KhrapFlowPedagogy.handleInteraction(e, {
          phrase: cardState && cardState.card && cardState.card.phrase,
          cardState,
          phraseMap,
          cardProgressMap: (appState && appState.progress && appState.progress.cards) || {},
          isRecording,
          onUiHintDuringRec: guardRecordingForUiHint,
          onPeekFirstBlock: () => {
            guardRecordingForUiHint(550);
            if (cardState) cardState.peekedFirstBlock = true;
            renderCurrentCard();
          },
          onReRender: renderCurrentCard,
          onBlurModeChange: (m) => {
            guardRecordingForUiHint(550);
            prefs.blurMode = m;
            savePrefs();
            renderCurrentCard();
          },
          onSpeedChange: (r) => {
            guardRecordingForUiHint(550);
            prefs.playbackSpeed = r;
            savePrefs();
            renderCurrentCard();
          },
          onToggleBuilder: () => {
            guardRecordingForUiHint(550);
            if (cardState) {
              cardState.showBuilder = !cardState.showBuilder;
              renderCurrentCard();
            }
          },
          onPlayQuickAudio: (u, b, th) => playUrl(u, b, null, th, 0.94),
          callGeminiInteractionJson,
        });
        if (handled) return;
      }

      const target = e.target;

      const choiceBtn = target.closest('[data-choice-idx]');
      if (choiceBtn && !choiceBtn.disabled) {
        handleSelectChoice(Number(choiceBtn.dataset.choiceIdx));
        return;
      }

      if (target.closest('#btn-next-card')) {
        advanceToNextCard();
        return;
      }

      if (target.closest('#btn-pause-autoadvance')) {
        cancelAutoAdvance();
        if (cardState) {
          cardState.autoRecLabel = 'Paused — read tone tips or tap Next Card →';
          renderCurrentCard();
        }
        return;
      }

      if (target.closest('#btn-stage1-stop') || target.closest('#btn-record-voice-cta')) {
        toggleVoiceRecording();
        return;
      }

      if (target.closest('#btn-stage1-done')) {
        completeStage1Echo({ manualOffMic: true, advanceAfter: true });
        return;
      }

      if (target.closest('#btn-show-phonetics-hint')) {
        guardRecordingForUiHint(550);
        if (cardState) {
          cardState.showPhoneticsHint = true;
          cardState.hintUsed = true;
          renderCurrentCard();
        }
        return;
      }

      if (target.closest('#btn-toggle-stage3-transcript')) {
        guardRecordingForUiHint(550);
        if (cardState) {
          cardState.showStage3LocalText = true;
          cardState.hintUsed = true;
          renderCurrentCard();
        }
        return;
      }

      const honestBtn = target.closest('[data-honest-override]');
      if (honestBtn) {
        overrideCardRating(honestBtn.dataset.honestOverride);
        return;
      }

      const audioBtn = target.closest('[data-audio-url]');
      if (audioBtn && !audioBtn.disabled) {
        cancelAutoAdvance();
        if (cardState && !cardState.revealed) {
          cardState.replays += 1;
          if (audioBtn.id === 'btn-play-slow') cardState.usedSlow = true;
        }
        const fallbackThai = audioBtn.dataset.audioThai || (cardState ? cardState.card.phrase.thai : null);
        const rate = Number(audioBtn.dataset.audioRate) || 0.94;
        playUrl(audioBtn.dataset.audioUrl, audioBtn, null, fallbackThai, rate);
        return;
      }

      if (target.closest('#btn-cycle-voice')) {
        cancelAutoAdvance();
        cycleCardVoiceVariant();
        return;
      }

      if (target.closest('#btn-shadow-loop')) {
        cancelAutoAdvance();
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
        cancelAutoAdvance();
        playUserRecording(target.closest('#btn-play-my-voice'));
        return;
      }

      if (target.closest('#btn-ab-compare')) {
        cancelAutoAdvance();
        playNativeThenMe(target.closest('#btn-ab-compare'));
        return;
      }

      if (target.closest('#btn-mic-check')) {
        if (cardState) toggleFreeThaiCheck(cardState.card.phrase);
        return;
      }

      if (target.closest('#btn-ai-tone-coach')) {
        runAiToneCoach({ autoTriggered: false });
        return;
      }

      if (target.closest('#btn-reveal-answer')) {
        handleRevealAndAutoRate(false);
        return;
      }

      if (target.closest('#btn-forgot-answer')) {
        handleRevealAndAutoRate(true);
        return;
      }

      if (target.closest('#btn-toggle-dialogue-hint')) {
        if (cardState) {
          if (!cardState.revealed) cardState.hintUsed = true;
          cardState.showDialogueEnHint = !cardState.showDialogueEnHint;
          renderCurrentCard();
        }
        return;
      }

      if (target.closest('#btn-card-thai-toggle')) {
        if (cardState) {
          if (!cardState.revealed && !isThaiVisibleOnCard()) cardState.hintUsed = true;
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
      if (toneGym.open) {
        if (e.key === 'Escape') closeToneGym();
        return;
      }
      if (window.KhrapFlowSongStudio && typeof window.KhrapFlowSongStudio.isOpen === 'function' && window.KhrapFlowSongStudio.isOpen()) {
        return;
      }
      if (isArcadeOpen()) {
        return; // shower-arcade.js owns Esc while open
      }
      if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.isOpen === 'function' && window.KhrapFlowCallStudio.isOpen()) {
        if (e.key === 'Escape') closeLiveCallSheet();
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
        if (!cardState.revealed && cardState.drillType === 'listen_tap') {
          e.preventDefault();
          handleSelectChoice(Number(key) - 1);
        }
        return;
      }

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        if (isRecording) {
          recAutoMode = true;
          stopRecording(false);
        } else if (cardState.aiCoachLoading) {
          return;
        } else if (cardState.stage === 1 && !cardState.loggedReview) {
          toggleVoiceRecording();
        } else if (cardState.revealed) {
          advanceToNextCard();
        } else if (cardState.drillType === 'dialogue_reply' || cardState.drillType === 'speak_recall') {
          handleRevealAndAutoRate(false);
        } else if (e.code === 'Space') {
          cardState.replays += 1;
          const a = cardState.card.audio || {};
          playUrl(a.natural_url || a.slow_url, $('#btn-play-natural') || $('#btn-audio-orb'), null, cardState.card.phrase.thai, 0.94);
        }
        return;
      }

      if (key === 'r') {
        e.preventDefault();
        if (!cardState.revealed) cardState.replays += 1;
        const a = cardState.card.audio || {};
        if (cardState.drillType === 'dialogue_reply' && !cardState.revealed && a.prompt_url) {
          const dpThai = cardState.card.phrase.dialogue_prompt ? cardState.card.phrase.dialogue_prompt.thai : null;
          playUrl(a.prompt_url, $('#btn-play-prompt'), null, dpThai, 0.94);
        } else {
          playUrl(a.natural_url || a.slow_url, $('#btn-play-natural') || $('#btn-audio-orb'), null, cardState.card.phrase.thai, 0.94);
        }
        return;
      }

      if (key === 'v') {
        e.preventDefault();
        cycleCardVoiceVariant();
        return;
      }

      if (key === 's') {
        e.preventDefault();
        if (!cardState.revealed) {
          cardState.replays += 1;
          cardState.usedSlow = true;
        }
        const a = cardState.card.audio || {};
        playUrl(a.slow_url, $('#btn-play-slow'), null, cardState.card.phrase.thai, 0.78);
        return;
      }

      if (key === 't') {
        e.preventDefault();
        if (!cardState.revealed && !isThaiVisibleOnCard()) cardState.hintUsed = true;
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
      const hadController = Boolean(navigator.serviceWorker.controller);
      let swReloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || swReloading) return;
        const callActive = Boolean(window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.isActive === 'function' && window.KhrapFlowCallStudio.isActive());
        const songActive = Boolean(
          window.KhrapFlowSongStudio
          && ((typeof window.KhrapFlowSongStudio.isOpen === 'function' && window.KhrapFlowSongStudio.isOpen())
            || (typeof window.KhrapFlowSongStudio.isPlaying === 'function' && window.KhrapFlowSongStudio.isPlaying()))
        );
        const connectActive = isArcadeOpen();
        if (session || sleepCtx.active || callActive || songActive || connectActive || toneGym.open) return;
        swReloading = true;
        window.location.reload();
      });
      navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
    }
  }

  async function init() {
    parseGistHashOnLoad();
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

    if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.init === 'function') {
      window.KhrapFlowGamify.init(appState);
    }

    // Automatic startup Cloud Sync pull & smart-merge when configured
    if (getGistToken() && getGistId()) {
      gistPullAndMerge(true);
    } else {
      updateSyncStatusUI();
    }
  }

  // Expose unified bridge for firebase-sync.js, gamify.js, pedagogy.js, and ai-call-studio.js
  window.__khrapflowBridge = {
    buildLocalPayload: () => buildGistPayload(),
    getAppState: () => appState,
    getCurriculum: () => (appState && appState.curriculum) || null,
    getProgress: () => (appState && appState.progress) || loadStandaloneProgress(),
    getCoveredPhrases: () => getCoveredAndCorePhrases().covered,
    getGeminiKey: () => getGeminiKey(),
    setGeminiKey: (keyVal) => {
      setGeminiKey(keyVal || '');
      syncSettingsInputs();
      if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.refreshKeyState === 'function') {
        window.KhrapFlowCallStudio.refreshKeyState();
      }
    },
    applyRemoteGeminiKey: (keyVal) => {
      setGeminiKey(keyVal || '');
      syncSettingsInputs();
      if (window.KhrapFlowCallStudio && typeof window.KhrapFlowCallStudio.refreshKeyState === 'function') {
        window.KhrapFlowCallStudio.refreshKeyState();
      }
    },
    callGeminiInteractionJson: (opts) => callGeminiInteractionJson(opts),
    sanitizeRomanization: (str) => sanitizeRomanization(str),
    playAudioUrl: (url, el = null, cb = null, fallbackThai = null, rate = 0.92) => playUrl(url, el, cb, fallbackThai, rate),
    playUrl: (url, el = null, cb = null, fallbackThai = null, rate = 0.92) => playUrl(url, el, cb, fallbackThai, rate),
    stopAudio: () => stopAudio(),
    applyVariantToAudioUrl: (url, v = 1) => applyVariantToAudioUrl(url, v),
    speakNativeThai: (text, rate = 0.92, el = null, cb = null, onStarted = null) => speakNativeGeminiOrBrowserThai(text, rate, el, cb, onStarted),
    startSession: (mode, moduleId = null, limit = 12) => startSession(mode, moduleId, limit),
    applyStandaloneReview: (phraseId, rating, drillTypeOrMeta = 'speak_recall', spokeAloud = true, telemetry = {}) => {
      let dt = 'speak_recall';
      let spoke = Boolean(spokeAloud);
      let tel = telemetry || {};
      if (drillTypeOrMeta && typeof drillTypeOrMeta === 'object') {
        dt = drillTypeOrMeta.drillType || 'speak_recall';
        spoke = drillTypeOrMeta.spokeAloud !== false;
        tel = {
          ...tel,
          last_auto_reason: drillTypeOrMeta.reason || tel.last_auto_reason || '',
        };
      } else if (typeof drillTypeOrMeta === 'string') {
        dt = drillTypeOrMeta;
      }
      const resp = applyStandaloneReview(phraseId, rating, dt, spoke, tel);
      if (appState && resp) {
        if (!appState.progress) appState.progress = { cards: {} };
        if (!appState.progress.cards) appState.progress.cards = {};
        if (resp.card_progress) {
          appState.progress.cards[phraseId] = resp.card_progress;
        }
        if (resp.daily_counts && typeof resp.daily_counts === 'object') {
          appState.progress.daily_counts = { ...resp.daily_counts };
        }
        if (Number.isFinite(Number(resp.streak_days))) {
          appState.progress.streak_days = Number(resp.streak_days);
        }
        if (resp.last_active_date) {
          appState.progress.last_active_date = resp.last_active_date;
        }
        if (Array.isArray(resp.activity_dates)) {
          appState.progress.activity_dates = [...resp.activity_dates];
        }
        if (resp.stats) appState.stats = resp.stats;
        if (resp.nightly_preview) appState.nightly_preview = resp.nightly_preview;
      }
      scheduleGistAutoPush();
      return resp;
    },
    saveCallPhrasesToDeck: (phrases) => {
      const FEMALE_GUARD = /(?:ค่ะ|คะ|นะคะ|ดิฉัน|หนู)/;
      const ASCII_GUARD = /[A-Za-z0-9]/;
      const valid = [];
      for (const p of phrases || []) {
        const thai = String((p && p.thai) || '').trim();
        const rom = sanitizeRomanization(String((p && p.romanization) || '').trim());
        const en = String((p && p.english) || '').trim();
        if (!thai || !rom || !en) continue;
        if (FEMALE_GUARD.test(thai) || ASCII_GUARD.test(thai)) continue;
        valid.push({
          thai,
          romanization: rom,
          english: en,
          literal_gloss: sanitizeRomanization(String(p.literal_gloss || '').trim()),
          usage_tip: sanitizeRomanization(String(p.usage_tip || 'Saved from AI Bangkok Call Studio').trim()),
          syllables: Array.isArray(p.syllables)
            ? p.syllables.map((s) => ({ text: sanitizeRomanization(String(s.text || '').trim()), tone: normalizeTone(s.tone) }))
            : [],
        });
      }
      if (valid.length === 0) return 0;

      const custom = loadCustomMissions();
      const modId = 'custom_ai_calls';
      if (!custom.modules.some((m) => m.id === modId)) {
        custom.modules.push({
          id: modId,
          order: 99,
          track: 'core',
          title: 'Saved from AI Calls',
          subtitle: 'Phrases you captured during live Bangkok roleplay calls',
          icon: '📞',
          is_custom: true,
        });
      }
      let added = 0;
      for (const p of valid) {
        if (custom.phrases.some((ex) => ex.module_id === modId && ex.thai === p.thai)) continue;
        custom.phrases.push({
          id: `${modId}_${Date.now().toString(36)}_${added}`,
          module_id: modId,
          track: 'core',
          difficulty: 2,
          english: p.english,
          thai: p.thai,
          romanization: p.romanization,
          syllables: p.syllables,
          literal_gloss: p.literal_gloss,
          usage_tip: p.usage_tip,
          distractors_en: ['Thank you very much.', 'It is okay, no problem.', 'Excuse me, please.'],
          dialogue_prompt: null,
          is_custom: true,
        });
        added += 1;
      }
      saveCustomMissions(custom);
      refreshState(true);
      scheduleGistAutoPush();
      return added;
    },
    creditCallActivity: (turns = 1) => {
      const count = Math.max(1, Math.min(20, Math.round(Number(turns) || 1)));
      const prog = loadStandaloneProgress();
      const todayKey = localDateKey(new Date());
      if (prog.last_active_date !== todayKey) {
        const freezeRes = window.KhrapFlowGamify && typeof window.KhrapFlowGamify.tryConsumeStreakFreeze === 'function'
          ? window.KhrapFlowGamify.tryConsumeStreakFreeze(prog, todayKey)
          : null;
        if (freezeRes && freezeRes.preserved) {
          prog.streak_days = freezeRes.newStreak;
        } else if (prog.last_active_date) {
          const prev = new Date(`${prog.last_active_date}T00:00:00`);
          const curr = new Date(`${todayKey}T00:00:00`);
          const diffDays = Math.round((curr - prev) / 86400000);
          prog.streak_days = diffDays === 1 ? (prog.streak_days || 0) + 1 : 1;
        } else {
          prog.streak_days = 1;
        }
        prog.last_active_date = todayKey;
      }
      if (!prog.daily_counts || typeof prog.daily_counts !== 'object') prog.daily_counts = {};
      prog.daily_counts[todayKey] = (Number(prog.daily_counts[todayKey]) || 0) + count;
      saveStandaloneProgress(prog);
      refreshState(true);
      scheduleGistAutoPush();
    },
    refreshState: (silent = true) => refreshState(Boolean(silent)),
    scheduleGistAutoPush: () => scheduleGistAutoPush(),
    openCallStudio: (scenarioIdOrOpts = null) => openLiveCallSheet(scenarioIdOrOpts),
    openSongStudio: (songIdOrOpts = null) => openSongStudio(songIdOrOpts),
    openKhrapConnect: (gameOrOpts = null) => openKhrapConnect(gameOrOpts),
    openShowerArcade: (gameOrOpts = null) => openKhrapConnect(gameOrOpts),
    openSettingsKeyFocus: () => {
      closeLiveCallSheet();
      setTab('settings');
      if (dom.inputGeminiKey) dom.inputGeminiKey.focus();
    },
    applyRemoteState: async (remoteParsed) => {
      if (!remoteParsed || typeof remoteParsed !== 'object') return { localHadNewer: false };
      const remoteProg = (remoteParsed.progress && remoteParsed.progress.cards)
        ? remoteParsed.progress
        : remoteParsed;
      const localProg = loadStandaloneProgress();
      const localCustom = loadCustomMissions();
      const remoteCustom = remoteParsed.custom_missions || { modules: [], phrases: [] };
      const { progress, customMissions, localHadNewer } = mergeProgressData(
        localProg,
        remoteProg,
        localCustom,
        remoteCustom
      );
      saveStandaloneProgress(progress);
      saveCustomMissions(customMissions);
      if (remoteParsed.settings && typeof remoteParsed.settings === 'object') {
        const rs = remoteParsed.settings;
        if (typeof rs.autoPlay === 'boolean') prefs.autoPlay = rs.autoPlay;
        if (typeof rs.autoRecord === 'boolean') prefs.autoRecord = rs.autoRecord;
        if (typeof rs.autoAdvance === 'boolean') prefs.autoAdvance = rs.autoAdvance;
        if (typeof rs.showThai === 'boolean') prefs.showThai = rs.showThai;
        if (typeof rs.pauseTimer === 'boolean') prefs.pauseTimer = rs.pauseTimer;
        if (typeof rs.startSlow === 'boolean') prefs.slowNew = rs.startSlow;
        if (typeof rs.sleepAutoFill === 'boolean') prefs.sleepAutoFill = rs.sleepAutoFill;
        if (Number.isFinite(Number(rs.sleepRainVol))) prefs.rainVol = Number(rs.sleepRainVol);
        if (Number.isFinite(Number(rs.sleepDim))) prefs.oledDim = Number(rs.sleepDim);
        if (typeof rs.sfxEnabled === 'boolean') prefs.sfxEnabled = rs.sfxEnabled;
        if (typeof rs.hapticsEnabled === 'boolean') prefs.hapticsEnabled = rs.hapticsEnabled;
        if (Number.isFinite(Number(rs.dailyGoal))) prefs.dailyGoal = Number(rs.dailyGoal);
        if (typeof rs.blurMode === 'string') prefs.blurMode = rs.blurMode;
        if (Number.isFinite(Number(rs.playbackSpeed))) prefs.playbackSpeed = Number(rs.playbackSpeed);
        if (rs.gamify && window.KhrapFlowGamify && typeof window.KhrapFlowGamify.mergeRemoteState === 'function') {
          window.KhrapFlowGamify.mergeRemoteState(rs.gamify);
        }
        if (rs.pedagogy && window.KhrapFlowPedagogy && typeof window.KhrapFlowPedagogy.mergeRemoteState === 'function') {
          window.KhrapFlowPedagogy.mergeRemoteState(rs.pedagogy);
        }
        if (rs.connect && arcadeApi() && typeof arcadeApi().mergeRemoteState === 'function') {
          arcadeApi().mergeRemoteState(rs.connect);
        }
        savePrefs();
      }
      await refreshState(true);
      return { localHadNewer };
    },
    onFirebaseStatusChange: () => updateSyncStatusUI(),
    showToast: (msg, type) => showToast(msg, type),
  };

  init();
})();
