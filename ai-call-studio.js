/* ==========================================================================
   KhrapFlow — AI Bangkok Call Studio (window.KhrapFlowCallStudio)
   - Full-Duplex Gemini 4 Live (models/gemini-4-live, languageCode: "th-TH",
     prebuilt th-TH voices only)
   - Async Gemini Fast AI sidecar (v1/interactions, thinking_level: "low",
     store: false) for real-time romanization/EN subtitles, contextual male
     Whisper Rescue Chips, mission verification & Post-Call Report Card
   - 100% Offline / No-Key Guided Voice Call Mode across all 8 Bangkok Personas
     using verified local native th-TH Gemini 3.8 Flash TTS clips
   - Zero secrets. Strict male Bangkok Thai (ผม/ครับ) guardrails.
   ========================================================================== */

'use strict';

(() => {
  const GEMINI_LIVE_MODEL = 'models/gemini-4-live';
  const GEMINI_LIVE_WS_BASE =
    'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
  const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1/interactions';
  const GEMINI_SIDECAR_MODELS = ['gemini-helium', 'gemini-flash-latest', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const GEMINI_THAI_MALE_VOICE = 'th-th-storyteller-1';
  const GEMINI_THAI_FEMALE_VOICE = 'th-th-podcaster-1';

  const CALL_HISTORY_KEY = 'khrapflow_call_history_v1';
  const CALL_PREFS_KEY = 'khrapflow_call_prefs_v1';
  const GEMINI_KEY_STORAGE = 'khrapflow_gemini_key';
  const CUSTOM_MISSIONS_KEY = 'khrapflow_custom_missions_v1';

  const FEMALE_PARTICLE_RE = /ค่ะ|คะ|นะคะ|ดิฉัน|หนู/;
  const ASCII_IN_THAI_RE = /[A-Za-z0-9]/;

  const DIFFICULTIES = {
    beginner: {
      id: 'beginner',
      label: '🌱 Guided',
      sub: 'Slow + Hints',
      xpMult: 1.0,
      defaultSubs: 'rom_en',
      autoWhisperMs: 5000,
      promptNote:
        'Speak SLOWLY and very clearly, max 1 short simple Thai sentence per turn, using everyday beginner vocabulary.',
    },
    normal: {
      id: 'normal',
      label: '🚕 Street',
      sub: 'Natural 1.2× XP',
      xpMult: 1.2,
      defaultSubs: 'thai_rom',
      autoWhisperMs: 0,
      promptNote:
        'Speak at natural everyday Bangkok conversational pace (1–2 short sentences per turn) like a friendly local.',
    },
    local: {
      id: 'local',
      label: '⚡ Fast Local',
      sub: 'Rapid 1.5× XP',
      xpMult: 1.5,
      defaultSubs: 'thai_only',
      autoWhisperMs: 0,
      promptNote:
        'Speak at authentic rapid Bangkok local speed with natural spoken particles (นะ, เลย, อะ) while staying clear and fun.',
    },
  };

  const SUBTITLE_MODES = [
    { id: 'rom_en', label: 'Rom + EN' },
    { id: 'thai_rom', label: 'Thai + Rom' },
    { id: 'thai_only', label: 'Thai Only' },
    { id: 'audio_only', label: 'Audio Only' },
  ];

  // 8 Bangkok Personas (strictly prebuilt th-TH voices + verified local curriculum phrase IDs)
  const PERSONAS = [
    {
      id: 'cafe_ploy',
      name: 'Nong Ploy',
      role: 'Café Barista',
      neighborhood: 'Sukhumvit Soi 31',
      badge: 'Day-1 Friendly',
      emoji: '☕',
      avatarGrad: 'linear-gradient(135deg, #F59E0B, #B45309)',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Warm young Bangkok specialty café barista named Nong Ploy (female, uses ค่ะ / คะ naturally)',
      setting: 'a cozy Sukhumvit specialty coffee bar in Bangkok',
      desc: 'Order iced coffee, ask for less sweet (หวานน้อย), dine in or takeaway.',
      objectives: [
        {
          id: 'obj_greet',
          label: 'Greet & order iced coffee',
          matchRe: /สวัสดี|หวัดดี|อเมริกาโน่|กาแฟ|ขอ/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_sweet',
          label: 'Ask for less sweet (หวานน้อย)',
          matchRe: /หวานน้อย|ไม่หวาน|หวาน/,
          guidedStepIdx: 1,
        },
        {
          id: 'obj_wrap',
          label: 'Say dining here or thank her',
          matchRe: /ที่นี่|กลับบ้าน|ขอบคุณ|เท่าไหร่|เท่าไร/,
          guidedStepIdx: 2,
        },
      ],
      rescuePool: [
        { phraseId: 'm04_p08', thai: 'ขออเมริกาโน่เย็นแก้วหนึ่งครับ', rom: 'khǎw à-mee-rí-kaa-nôo yen kâew nùeng khráp', en: 'May I have one iced Americano?' },
        { phraseId: 'm04_p09', thai: 'เอาหวานน้อยครับ', rom: 'ao wǎan nói khráp', en: 'Less sweet, please.' },
        { phraseId: 'm04_p12', thai: 'กินที่นี่ครับ', rom: 'kin thîi-nîi khráp', en: 'Eating / drinking here.' },
        { phraseId: 'm01_p02', thai: 'ขอบคุณมากครับ', rom: 'khàwp-khun mâak khráp', en: 'Thank you very much.' },
      ],
      guidedSteps: [
        { phraseId: 'm04_p08', objectiveId: 'obj_greet' },
        { phraseId: 'm04_p09', objectiveId: 'obj_sweet' },
        { phraseId: 'm04_p12', objectiveId: 'obj_wrap' },
        { phraseId: 'm01_p02', objectiveId: null },
      ],
    },
    {
      id: 'grab_somchai',
      name: "P'Somchai",
      role: 'Grab Driver',
      neighborhood: 'BTS Asok',
      badge: 'Travel',
      emoji: '🚕',
      avatarGrad: 'linear-gradient(135deg, #10B981, #047857)',
      voiceName: GEMINI_THAI_MALE_VOICE,
      partnerGender: 'male',
      partnerRole: "Friendly Bangkok Grab driver named P'Somchai (male, uses ครับ naturally)",
      setting: 'picking up a passenger near BTS Asok and driving through Bangkok traffic',
      desc: 'Confirm pickup spot, expressway choice, traffic small talk, and drop-off.',
      objectives: [
        {
          id: 'obj_pickup',
          label: 'Confirm pickup or destination',
          matchRe: /รออยู่|หน้าตึก|ไปที่นี่|ไป|โรงแรม/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_expressway',
          label: 'Decide on the expressway',
          matchRe: /ทางด่วน|ขึ้น|ไม่ต้อง/,
          guidedStepIdx: 2,
        },
        {
          id: 'obj_dropoff',
          label: 'Tell him where to stop',
          matchRe: /จอด|หน้าโรงแรม|ตรงนี้|ขอบคุณ/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm03_p11', thai: 'ผมรออยู่หน้าตึกครับ', rom: 'phǒm raw yùu nâa tùek khráp', en: "I'm waiting in front of the building." },
        { phraseId: 'm03_p01', thai: 'ไปที่นี่ครับ', rom: 'pai thîi-nîi khráp', en: 'Please go here.' },
        { phraseId: 'm03_p03', thai: 'ขึ้นทางด่วนเลยครับ', rom: 'khûen thaang-dùan loei khráp', en: 'Go ahead and take the expressway.' },
        { phraseId: 'm03_p10', thai: 'จอดหน้าโรงแรมได้เลยครับ', rom: 'jàwt nâa roong-raem dâi loei khráp', en: 'You can drop me off in front of the hotel.' },
      ],
      guidedSteps: [
        { phraseId: 'm03_p11', objectiveId: 'obj_pickup' },
        { phraseId: 'm03_p01', objectiveId: null },
        { phraseId: 'm03_p03', objectiveId: 'obj_expressway' },
        { phraseId: 'm03_p10', objectiveId: 'obj_dropoff' },
      ],
    },
    {
      id: 'streetfood_lek',
      name: 'Auntie Lek',
      role: 'Street Food Stall',
      neighborhood: 'Ari Soi 1',
      badge: 'Food',
      emoji: '🍜',
      avatarGrad: 'linear-gradient(135deg, #F97316, #C2410C)',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Warm, lively Bangkok street food vendor named Auntie Lek (female, uses ค่ะ / คะ naturally)',
      setting: 'a bustling sizzling street-food stall in Ari, Bangkok',
      desc: 'Ask for the menu, choose spice level, order water, and praise the food.',
      objectives: [
        {
          id: 'obj_order',
          label: 'Ask for menu or pick a dish',
          matchRe: /เมนู|เอาอันนี้|สั่ง|ขอ/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_spice',
          label: 'Choose spice level (ไม่เผ็ด)',
          matchRe: /ไม่เผ็ด|เผ็ดน้อย|เผ็ด/,
          guidedStepIdx: 1,
        },
        {
          id: 'obj_praise',
          label: 'Compliment the food (อร่อยมาก)',
          matchRe: /อร่อย|น้ำเปล่า|เก็บเงิน|ขอบคุณ/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm04_p01', thai: 'ขอเมนูหน่อยครับ', rom: 'khǎw mee-nuu nòi khráp', en: 'May I have the menu, please?' },
        { phraseId: 'm04_p03', thai: 'เอาแบบไม่เผ็ดครับ', rom: 'ao bàep mâi phèt khráp', en: 'Make it not spicy, please.' },
        { phraseId: 'm04_p06', thai: 'ขอน้ำเปล่าขวดหนึ่งครับ', rom: 'khǎw náam-plào khùat nùeng khráp', en: 'One bottle of plain water, please.' },
        { phraseId: 'm04_p14', thai: 'อร่อยมากครับ', rom: 'à-ròi mâak khráp', en: "It's delicious!" },
      ],
      guidedSteps: [
        { phraseId: 'm04_p01', objectiveId: 'obj_order' },
        { phraseId: 'm04_p03', objectiveId: 'obj_spice' },
        { phraseId: 'm04_p06', objectiveId: null },
        { phraseId: 'm04_p14', objectiveId: 'obj_praise' },
      ],
    },
    {
      id: 'hotel_mint',
      name: 'Khun Mint',
      role: 'Hotel Front Desk',
      neighborhood: 'Chao Phraya Riverside',
      badge: 'Travel',
      emoji: '🏨',
      avatarGrad: 'linear-gradient(135deg, #8B5CF6, #5B21B6)',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Polite boutique hotel front-desk receptionist named Khun Mint (female, uses ค่ะ / คะ naturally)',
      setting: 'a warm boutique Bangkok hotel lobby desk',
      desc: 'Check in with your reservation, leave luggage, and ask for late check-out.',
      objectives: [
        {
          id: 'obj_checkin',
          label: 'Request check-in politely',
          matchRe: /เช็กอิน|สวัสดี|จองห้อง/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_luggage',
          label: 'Confirm booking or store luggage',
          matchRe: /จองห้อง|ฝากกระเป๋า|กระเป๋า/,
          guidedStepIdx: 2,
        },
        {
          id: 'obj_lateout',
          label: 'Ask for late check-out',
          matchRe: /เช็กเอาต์|ช้าหน่อย|ขอบคุณ/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm02_p06', thai: 'ขอเช็กอินหน่อยครับ', rom: 'khǎw chék-in nòi khráp', en: 'May I check in, please?' },
        { phraseId: 'm02_p07', thai: 'ผมจองห้องไว้แล้วครับ', rom: 'phǒm jawng hâwng wái láew khráp', en: 'I already have a reservation.' },
        { phraseId: 'm02_p11', thai: 'ฝากกระเป๋าไว้ที่นี่ได้ไหมครับ', rom: 'fàak krà-pǎo wái thîi-nîi dâi mái khráp', en: 'Can I leave my luggage here?' },
        { phraseId: 'm02_p13', thai: 'ขอเช็กเอาต์ช้าหน่อยได้ไหมครับ', rom: 'khǎw chék-áo cháa nòi dâi mái khráp', en: 'May I have a late check-out?' },
      ],
      guidedSteps: [
        { phraseId: 'm02_p06', objectiveId: 'obj_checkin' },
        { phraseId: 'm02_p07', objectiveId: null },
        { phraseId: 'm02_p11', objectiveId: 'obj_luggage' },
        { phraseId: 'm02_p13', objectiveId: 'obj_lateout' },
      ],
    },
    {
      id: 'market_bank',
      name: "P'Bank",
      role: 'Night Market Vendor',
      neighborhood: 'Chatuchak / Jodd Fairs',
      badge: 'Shopping',
      emoji: '🛍️',
      avatarGrad: 'linear-gradient(135deg, #EC4899, #9D174D)',
      voiceName: GEMINI_THAI_MALE_VOICE,
      partnerGender: 'male',
      partnerRole: "Cheerful Bangkok night market shop vendor named P'Bank (male, uses ครับ naturally)",
      setting: 'a lively Bangkok night market clothing and souvenir stall',
      desc: 'Ask for other colors, bargain warmly for a discount, and pay by QR scan.',
      objectives: [
        {
          id: 'obj_bargain',
          label: 'Ask politely for a discount',
          matchRe: /ลดหน่อย|ลดได้ไหม|แพง|ซื้อสอง/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_color',
          label: 'Ask about colors or bundle deal',
          matchRe: /สีอื่น|สองอัน|ลองใส่/,
          guidedStepIdx: 2,
        },
        {
          id: 'obj_pay',
          label: 'Pay via QR scan or cash',
          matchRe: /สแกนจ่าย|เงินสด|ไม่ต้องทอน|จ่าย/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm05_p03', thai: 'ลดหน่อยได้ไหมครับ', rom: 'lót nòi dâi mái khráp', en: 'Could you lower the price a little?' },
        { phraseId: 'm05_p05', thai: 'ซื้อสองอันลดได้ไหมครับ', rom: 'súe sǎwng an lót dâi mái khráp', en: 'If I buy two, can you give a discount?' },
        { phraseId: 'm05_p08', thai: 'มีสีอื่นไหมครับ', rom: 'mii sǐi ùen mái khráp', en: 'Do you have other colors?' },
        { phraseId: 'm05_p11', thai: 'สแกนจ่ายได้ไหมครับ', rom: 'sà-kaen jàai dâi mái khráp', en: 'Can I pay by QR scan?' },
      ],
      guidedSteps: [
        { phraseId: 'm05_p03', objectiveId: 'obj_bargain' },
        { phraseId: 'm05_p05', objectiveId: null },
        { phraseId: 'm05_p08', objectiveId: 'obj_color' },
        { phraseId: 'm05_p11', objectiveId: 'obj_pay' },
      ],
    },
    {
      id: 'pharmacy_niran',
      name: 'Khun Niran',
      role: 'Bangkok Pharmacist',
      neighborhood: 'Silom',
      badge: 'Essentials',
      emoji: '🩺',
      avatarGrad: 'linear-gradient(135deg, #06B6D4, #0E7490)',
      voiceName: GEMINI_THAI_MALE_VOICE,
      partnerGender: 'male',
      partnerRole: 'Calm, caring Bangkok pharmacist named Khun Niran (male, uses ครับ naturally)',
      setting: 'a clean modern pharmacy counter in Silom, Bangkok',
      desc: 'Explain a headache or upset stomach, mention allergies, and ask for a receipt.',
      objectives: [
        {
          id: 'obj_symptom',
          label: 'Describe your symptom clearly',
          matchRe: /ปวดหัว|ปวดท้อง|ไม่สบาย|ยา/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_allergy',
          label: 'Mention a food/drug allergy',
          matchRe: /แพ้|ถั่ว|ยา/,
          guidedStepIdx: 2,
        },
        {
          id: 'obj_receipt',
          label: 'Ask for a receipt',
          matchRe: /ใบเสร็จ|ขอบคุณ|เท่าไหร่/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm09_p08', thai: 'ผมปวดหัวครับ', rom: 'phǒm pùat hǔa khráp', en: 'I have a headache.' },
        { phraseId: 'm09_p09', thai: 'ผมปวดท้องครับ', rom: 'phǒm pùat tháwng khráp', en: 'I have an upset stomach.' },
        { phraseId: 'm09_p11', thai: 'ผมแพ้ถั่วลิสงครับ', rom: 'phǒm pháe thùa-lí-sǒng khráp', en: "I'm allergic to peanuts." },
        { phraseId: 'm09_p04', thai: 'ขอใบเสร็จด้วยครับ', rom: 'khǎw bai-sèt dûai khráp', en: 'May I have a receipt, please?' },
      ],
      guidedSteps: [
        { phraseId: 'm09_p08', objectiveId: 'obj_symptom' },
        { phraseId: 'm09_p09', objectiveId: null },
        { phraseId: 'm09_p11', objectiveId: 'obj_allergy' },
        { phraseId: 'm09_p04', objectiveId: 'obj_receipt' },
      ],
    },
    {
      id: 'rooftop_bow',
      name: 'Nong Bow',
      role: 'Thonglor Rooftop Meetup',
      neighborhood: 'Thonglor Soi 10',
      badge: 'Social & Dating',
      emoji: '🍸',
      avatarGrad: 'linear-gradient(135deg, #A855F7, #6D28D9)',
      voiceName: GEMINI_THAI_FEMALE_VOICE,
      partnerGender: 'female',
      partnerRole: 'Warm, witty Bangkok local friend named Nong Bow (female, uses ค่ะ / คะ naturally)',
      setting: 'a breezy rooftop bar in Thonglor overlooking Bangkok lights',
      desc: 'Easygoing social banter, say you are learning Thai, invite for food, swap LINE.',
      objectives: [
        {
          id: 'obj_chat',
          label: 'Break the ice & say you study Thai',
          matchRe: /เป็นยังไง|เรียนภาษาไทย|เมืองไทย|ชอบ/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_invite',
          label: 'Invite to grab a meal together',
          matchRe: /กินข้าวด้วยกัน|กินข้าว|ไปกิน/,
          guidedStepIdx: 2,
        },
        {
          id: 'obj_line',
          label: 'Say you will message on LINE',
          matchRe: /ทักไป|ไลน์|เจอกันใหม่/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm08_p01', thai: 'เป็นยังไงบ้างครับ', rom: 'pen yang-ngai bâang khráp', en: "How's it going?" },
        { phraseId: 'm08_p03', thai: 'ผมกำลังเรียนภาษาไทยครับ', rom: 'phǒm kam-lang rian phaa-sǎa thai khráp', en: "I'm learning Thai." },
        { phraseId: 'm08_p11', thai: 'ไปกินข้าวด้วยกันไหมครับ', rom: 'pai kin-khâao dûai-kan mái khráp', en: 'Want to grab a meal together?' },
        { phraseId: 'm08_p13', thai: 'เดี๋ยวผมทักไปนะครับ', rom: 'dǐao phǒm thák pai ná khráp', en: "I'll message you shortly." },
      ],
      guidedSteps: [
        { phraseId: 'm08_p01', objectiveId: 'obj_chat' },
        { phraseId: 'm08_p03', objectiveId: null },
        { phraseId: 'm08_p11', objectiveId: 'obj_invite' },
        { phraseId: 'm08_p13', objectiveId: 'obj_line' },
      ],
    },
    {
      id: 'business_ton',
      name: 'Khun Ton',
      role: 'Silom Business Host',
      neighborhood: 'Silom / Sathorn',
      badge: 'Business',
      emoji: '💼',
      avatarGrad: 'linear-gradient(135deg, #3B82F6, #1D4ED8)',
      voiceName: GEMINI_THAI_MALE_VOICE,
      partnerGender: 'male',
      partnerRole: 'Gracious Thai business executive named Khun Ton (male, uses ครับ naturally)',
      setting: 'a Silom office reception and client dinner in Bangkok',
      desc: 'Introduce your work, share details on LINE, and lock in tomorrow’s meeting.',
      objectives: [
        {
          id: 'obj_intro',
          label: 'Introduce yourself warmly',
          matchRe: /ยินดีที่ได้รู้จัก|เทคโนโลยี|ทำงาน|กรุงเทพ/,
          guidedStepIdx: 0,
        },
        {
          id: 'obj_followup',
          label: 'Offer to send details on LINE',
          matchRe: /รายละเอียด|ทางไลน์|ไลน์|ส่ง/,
          guidedStepIdx: 2,
        },
        {
          id: 'obj_schedule',
          label: 'Propose meeting tomorrow afternoon',
          matchRe: /พรุ่งนี้|บ่าย|สะดวกไหม/,
          guidedStepIdx: 3,
        },
      ],
      rescuePool: [
        { phraseId: 'm06_p01', thai: 'ยินดีที่ได้รู้จักครับ', rom: 'yin-dii thîi dâi rúu-jàk khráp', en: 'Nice to meet you.' },
        { phraseId: 'm06_p03', thai: 'ผมทำงานด้านเทคโนโลยีครับ', rom: 'phǒm tham-ngaan dâan thék-noo-loo-yii khráp', en: 'I work in technology.' },
        { phraseId: 'm06_p07', thai: 'เดี๋ยวผมส่งรายละเอียดทางไลน์นะครับ', rom: 'dǐao phǒm sòng raai-lá-ìat thaang laai ná khráp', en: "I'll send the details on LINE." },
        { phraseId: 'm06_p13', thai: 'พรุ่งนี้บ่ายสะดวกไหมครับ', rom: 'phrûng-níi bàai sà-dùak mái khráp', en: 'Does tomorrow afternoon work?' },
      ],
      guidedSteps: [
        { phraseId: 'm06_p01', objectiveId: 'obj_intro' },
        { phraseId: 'm06_p03', objectiveId: null },
        { phraseId: 'm06_p07', objectiveId: 'obj_followup' },
        { phraseId: 'm06_p13', objectiveId: 'obj_schedule' },
      ],
    },
  ];

  // ---- JSON Schemas for Gemini Fast AI Sidecar & Report Card ----
  const SIDECAR_SCHEMA = {
    type: 'object',
    properties: {
      local_rom: { type: 'string' },
      local_en: { type: 'string' },
      completed_objective_ids: {
        type: 'array',
        items: { type: 'string' },
      },
      rescue_chips: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            thai: { type: 'string' },
            rom: { type: 'string' },
            en: { type: 'string' },
          },
          required: ['thai', 'rom', 'en'],
        },
      },
    },
    required: ['local_rom', 'local_en', 'completed_objective_ids', 'rescue_chips'],
  };

  const REPORT_SCHEMA = {
    type: 'object',
    properties: {
      overall_score: { type: 'integer' },
      fluency_score: { type: 'integer' },
      politeness_score: { type: 'integer' },
      grade: { type: 'string', enum: ['S', 'A', 'B', 'C'] },
      summary_praise: { type: 'string' },
      tips: { type: 'array', items: { type: 'string' } },
      phrases_learned: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            thai: { type: 'string' },
            romanization: { type: 'string' },
            english: { type: 'string' },
            literal_gloss: { type: 'string' },
            usage_tip: { type: 'string' },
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
          },
          required: ['thai', 'romanization', 'english'],
        },
      },
    },
    required: ['overall_score', 'fluency_score', 'politeness_score', 'grade', 'summary_praise', 'tips', 'phrases_learned'],
  };

  // ---- Persistent Prefs & History Helpers ----
  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function isValidMaleThai(thai) {
    if (!thai || typeof thai !== 'string') return false;
    const t = thai.trim();
    return t.length > 0 && !FEMALE_PARTICLE_RE.test(t) && !ASCII_IN_THAI_RE.test(t);
  }

  function sanitizeMaleThai(thai) {
    if (!thai || typeof thai !== 'string') return '';
    let out = thai
      .replace(/นะคะ/g, 'นะครับ')
      .replace(/ค่ะ/g, 'ครับ')
      .replace(/คะ/g, 'ครับ')
      .replace(/ดิฉัน/g, 'ผม')
      .replace(/หนู/g, 'ผม')
      .replace(/[A-Za-z0-9]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return isValidMaleThai(out) ? out : '';
  }

  function normalizeTone(t) {
    const v = String(t || '').toLowerCase();
    return ['mid', 'low', 'falling', 'high', 'rising'].includes(v) ? v : 'mid';
  }

  function getBridge() {
    return window.__khrapflowBridge || {};
  }

  function getGeminiKey() {
    const b = getBridge();
    if (typeof b.getGeminiKey === 'function') return String(b.getGeminiKey() || '').trim();
    try {
      return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
    } catch {
      return '';
    }
  }

  function setGeminiKey(keyVal) {
    const cleaned = String(keyVal || '').trim();
    const b = getBridge();
    if (typeof b.setGeminiKey === 'function') {
      b.setGeminiKey(cleaned);
    } else {
      try {
        if (cleaned) localStorage.setItem(GEMINI_KEY_STORAGE, cleaned);
        else localStorage.removeItem(GEMINI_KEY_STORAGE);
      } catch {}
    }
    if (window.KhrapFlowFirebase && typeof window.KhrapFlowFirebase.syncGeminiKey === 'function') {
      window.KhrapFlowFirebase.syncGeminiKey(cleaned);
    }
  }

  function showToast(msg, type = 'info') {
    const b = getBridge();
    if (typeof b.showToast === 'function') b.showToast(msg, type);
  }

  function getCurriculumPhrases() {
    const b = getBridge();
    const cur = (typeof b.getCurriculum === 'function' ? b.getCurriculum() : null)
      || (typeof b.getAppState === 'function' && b.getAppState()?.curriculum)
      || null;
    return (cur && Array.isArray(cur.phrases)) ? cur.phrases : [];
  }

  function getPhraseById(id) {
    if (!id) return null;
    return getCurriculumPhrases().find((p) => p.id === id) || null;
  }

  function getCoveredPhrases() {
    const b = getBridge();
    if (typeof b.getCoveredPhrases === 'function') return b.getCoveredPhrases() || [];
    const phrases = getCurriculumPhrases();
    const prog = (typeof b.getProgress === 'function' ? b.getProgress() : null)
      || (typeof b.getAppState === 'function' && b.getAppState()?.progress)
      || { cards: {} };
    const cards = (prog && prog.cards) || {};
    return phrases.filter((p) => Boolean(cards[p.id] && cards[p.id].covered));
  }

  function sanitizeRomanization(str) {
    const b = getBridge();
    if (typeof b.sanitizeRomanization === 'function') return b.sanitizeRomanization(str);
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

  function normalizeThaiMatch(str) {
    return String(str || '').replace(/[\s\u200B-\u200D\uFEFF?!.,'"“”‘’()…\-]+/g, '').trim();
  }

  function findCurriculumPhraseIdByThai(thai) {
    const target = normalizeThaiMatch(thai);
    if (!target) return null;
    const phrases = getCurriculumPhrases();
    for (let i = 0; i < phrases.length; i += 1) {
      const p = phrases[i];
      if (!p || !p.id || p.is_custom) continue;
      if (normalizeThaiMatch(p.thai) === target) return p.id;
    }
    return null;
  }

  async function callSidecarJson(input, schema) {
    const b = getBridge();
    if (typeof b.callGeminiInteractionJson === 'function') {
      return b.callGeminiInteractionJson({
        models: GEMINI_SIDECAR_MODELS,
        input,
        schema,
        thinkingLevel: 'low',
        temperature: 0.2,
      });
    }
    const apiKey = getGeminiKey();
    if (!apiKey) throw new Error('NO_KEY');
    const url = `${GEMINI_INTERACTIONS_URL}?key=${encodeURIComponent(apiKey)}`;
    let lastErr = null;
    for (let i = 0; i < GEMINI_SIDECAR_MODELS.length; i += 1) {
      const model = GEMINI_SIDECAR_MODELS[i];
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          input,
          generation_config: { thinking_level: 'low', temperature: 0.2 },
          response_format: schema
            ? { type: 'text', mime_type: 'application/json', schema }
            : { type: 'text', mime_type: 'application/json' },
          store: false,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        let text = '';
        if (Array.isArray(data?.outputs)) {
          for (const o of data.outputs) {
            if (o && typeof o.text === 'string') text += o.text;
          }
        }
        if (!text && Array.isArray(data?.steps)) {
          for (const st of data.steps) {
            for (const c of st?.content || []) {
              if (c?.type === 'text' && c.text) text += c.text;
            }
          }
        }
        if (!text && typeof data?.output_text === 'string') text = data.output_text;
        const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/, '').trim();
        return JSON.parse(cleaned);
      }
      lastErr = new Error(`HTTP ${res.status}`);
      if (![403, 404, 429, 500, 503].includes(res.status)) throw lastErr;
    }
    throw lastErr || new Error('Gemini Fast AI failed');
  }

  // ---- Studio State ----
  const savedPrefs = loadJson(CALL_PREFS_KEY, {});
  const state = {
    open: false,
    stage: 'setup', // 'setup' | 'ringing' | 'active' | 'report'
    callMode: 'live', // 'live' | 'guided'
    personaId: PERSONAS[0].id,
    difficulty: DIFFICULTIES[savedPrefs.difficulty] ? savedPrefs.difficulty : 'beginner',
    subtitleMode: SUBTITLE_MODES.some((m) => m.id === savedPrefs.subtitleMode) ? savedPrefs.subtitleMode : 'rom_en',
    unlockDrawerOpen: false,

    // Active Call Session
    ws: null,
    setupDone: false,
    muted: false,
    whisperSoftMuted: false,
    speakerOn: true,
    echoGuard: Boolean(savedPrefs.echoGuard ?? /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '')),
    whisperOpen: false,
    statusKey: 'idle',
    statusLabel: 'Ready',
    startedAt: 0,
    elapsedSec: 0,
    timerInterval: null,
    idleCheckInterval: null,
    lastAudioSentAt: 0,
    idleWarningShown: false,
    goAwayBanner: false,
    errorBanner: null,
    ringTimer: null,
    autoWhisperTimer: null,

    // Audio contexts & visualizer
    playCtx: null,
    speakerGain: null,
    playAnalyser: null,
    playAnalyserBuf: null,
    nextPlayTime: 0,
    activeSources: new Set(),
    micStream: null,
    micCtx: null,
    micNode: null,
    micSource: null,
    micSink: null,
    latestMicRms: 0,
    vizRaf: null,

    // Conversation & Objectives
    transcript: [], // [{ id, who: 'local'|'user'|'sys', thai, rom, en, revealed }]
    activeBubbleId: { local: null, user: null },
    completedObjectives: new Set(),
    allClearedBanner: false,
    rescueChips: [],
    sidecarToken: 0,
    whisperUsedCount: 0,

    // Guided Offline Mode
    guidedStepIdx: 0,
    guidedListening: false,
    guidedRecognition: null,
    guidedMatchedCount: 0,
    guidedAudioPlaying: false,

    // Post-Call Report
    reportLoading: false,
    reportData: null,
    reportXpAwarded: 0,
    savedPhraseIds: new Set(),
    lastRenderedStage: null,
  };

  function persistCallPrefs() {
    saveJson(CALL_PREFS_KEY, {
      difficulty: state.difficulty,
      subtitleMode: state.subtitleMode,
      echoGuard: state.echoGuard,
    });
  }

  function getPersona(id = state.personaId) {
    return PERSONAS.find((p) => p.id === id) || PERSONAS[0];
  }

  function getRoot() {
    return document.getElementById('call-studio-root')
      || document.querySelector('#live-call-overlay .live-call-inner');
  }

  function getOverlay() {
    return document.getElementById('live-call-overlay');
  }

  // ---- Synthesized Web Audio Ringtone & Chimes (Zero External Files) ----
  function playWebAudioTone(notes, gainPeak = 0.08) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = state.playCtx && state.playCtx.state === 'running' ? state.playCtx : new AC();
      const ownCtx = ctx !== state.playCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = n.type || 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        g.gain.setValueAtTime(0.0001, now + n.start);
        g.gain.exponentialRampToValueAtTime(n.gain || gainPeak, now + n.start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.02);
      }
      if (ownCtx) {
        setTimeout(() => ctx.close().catch(() => {}), 1800);
      }
    } catch {}
  }

  function playRingPulse() {
    // Pleasant Bangkok dual-tone ringback (400Hz + 450Hz, 2 soft pulses)
    playWebAudioTone([
      { freq: 400, start: 0.0, dur: 0.36, gain: 0.045 },
      { freq: 450, start: 0.0, dur: 0.36, gain: 0.035 },
      { freq: 400, start: 0.56, dur: 0.36, gain: 0.045 },
      { freq: 450, start: 0.56, dur: 0.36, gain: 0.035 },
    ]);
  }

  function playObjectiveChime() {
    if (window.KhrapFlowSFX && typeof window.KhrapFlowSFX.playMilestone === 'function') {
      try {
        window.KhrapFlowSFX.playMilestone();
        return;
      } catch {}
    }
    playWebAudioTone([
      { freq: 587.33, start: 0.0, dur: 0.14, gain: 0.07 },
      { freq: 880.0, start: 0.11, dur: 0.22, gain: 0.08 },
    ]);
  }

  function playHangupTone() {
    playWebAudioTone([
      { freq: 520, start: 0.0, dur: 0.10, gain: 0.05 },
      { freq: 380, start: 0.09, dur: 0.14, gain: 0.045 },
    ]);
  }

  // ---- Gesture-Unlocked Dual AudioContexts (iOS Safari Hardened!) ----
  function unlockAudioContextsOnGesture() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    if (!state.playCtx) {
      try {
        state.playCtx = new AC({ sampleRate: 24000 });
      } catch {
        state.playCtx = new AC();
      }
      state.speakerGain = state.playCtx.createGain();
      state.speakerGain.gain.value = state.speakerOn ? 1.0 : 0.0;
      state.playAnalyser = state.playCtx.createAnalyser();
      state.playAnalyser.fftSize = 256;
      state.playAnalyserBuf = new Uint8Array(state.playAnalyser.frequencyBinCount);
      state.speakerGain.connect(state.playAnalyser);
      state.playAnalyser.connect(state.playCtx.destination);
      state.nextPlayTime = 0;
    }
    if (state.playCtx.state === 'suspended') {
      state.playCtx.resume().catch(() => {});
    }

    if (!state.micCtx) {
      try {
        state.micCtx = new AC();
      } catch {}
    }
    if (state.micCtx && state.micCtx.state === 'suspended') {
      state.micCtx.resume().catch(() => {});
    }
  }

  function flushLivePlayback() {
    state.activeSources.forEach((src) => {
      try {
        src.onended = null;
        src.stop();
      } catch {}
    });
    state.activeSources.clear();
    state.nextPlayTime = 0;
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

  function schedulePcm24kChunk(base64Pcm) {
    if (!state.playCtx || !base64Pcm || state.stage !== 'active') return;
    if (state.playCtx.state === 'suspended') state.playCtx.resume().catch(() => {});
    try {
      const int16 = base64ToInt16Array(base64Pcm);
      if (int16.length === 0) return;

      // Best practice: discard tiny leading <=4-byte (<=2-sample) all-zero PCM chunks
      if (int16.length <= 2 && int16.every((v) => v === 0)) return;

      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i += 1) {
        float32[i] = int16[i] / 32768;
      }
      const buffer = state.playCtx.createBuffer(1, float32.length, 24000);
      buffer.copyToChannel(float32, 0);

      const src = state.playCtx.createBufferSource();
      src.buffer = buffer;
      src.connect(state.speakerGain || state.playCtx.destination);

      const now = state.playCtx.currentTime;
      const startAt = Math.max(now + 0.015, state.nextPlayTime);
      state.nextPlayTime = startAt + buffer.duration;
      state.activeSources.add(src);
      setCallStatus('speaking', `${getPersona().name} speaking`);

      src.onended = () => {
        state.activeSources.delete(src);
        if (state.stage === 'active' && state.activeSources.size === 0) {
          setCallStatus(
            state.muted ? 'muted' : 'listening',
            state.muted ? 'Muted' : 'Your turn — speak Thai'
          );
          scheduleAutoWhisperIfBeginner();
        }
      };
      src.start(startAt);
    } catch {}
  }

  function sendLivePcm16Chunk(pcmArrayBuffer) {
    if (state.stage !== 'active' || state.callMode !== 'live') return;
    if (!state.setupDone || state.muted || state.whisperSoftMuted) return;
    if (state.echoGuard && state.activeSources.size > 0) return; // Mobile echo shield
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
    try {
      state.ws.send(JSON.stringify({
        realtimeInput: {
          audio: {
            mimeType: 'audio/pcm;rate=16000',
            data: int16BufferToBase64(pcmArrayBuffer),
          },
        },
      }));
      state.lastAudioSentAt = Date.now();
      if (state.idleWarningShown) {
        state.idleWarningShown = false;
        renderBannersOnly();
      }
    } catch {}
  }

  async function startLiveMicCapture() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      addTranscriptEntry('sys', 'Microphone unavailable — listen & use Whisper Coach.');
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
      if (state.stage !== 'active' && state.stage !== 'ringing') {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const AC = window.AudioContext || window.webkitAudioContext;
      const micCtx = state.micCtx || new AC();
      state.micCtx = micCtx;
      if (micCtx.state === 'suspended') await micCtx.resume().catch(() => {});

      const micSource = micCtx.createMediaStreamSource(stream);
      const zeroGain = micCtx.createGain();
      zeroGain.gain.value = 0;

      state.micStream = stream;
      state.micSource = micSource;
      state.micSink = zeroGain;

      // Prefer AudioWorkletNode with mandatory zeroGain -> destination sink for WebKit/Safari
      if (micCtx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
        const workletCode = `
          class CsPcm16Downsampler extends AudioWorkletProcessor {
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
                const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
                this.sumSq += sample * sample;
                this.out[this.idx++] = sample < 0 ? sample * 32768 : sample * 32767;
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
          registerProcessor('cs-pcm16', CsPcm16Downsampler);
        `;
        const blob = new Blob([workletCode], { type: 'application/javascript' });
        const blobUrl = URL.createObjectURL(blob);
        try {
          await micCtx.audioWorklet.addModule(blobUrl);
          URL.revokeObjectURL(blobUrl);
          if (state.stage !== 'active' && state.stage !== 'ringing') return;
          const workletNode = new AudioWorkletNode(micCtx, 'cs-pcm16');
          workletNode.port.onmessage = (ev) => {
            if (!ev.data) return;
            state.latestMicRms = state.muted ? 0 : (ev.data.rms || 0);
            if (ev.data.rms > 0.025) clearAutoWhisperTimer();
            if (ev.data.pcm && state.callMode === 'live') sendLivePcm16Chunk(ev.data.pcm);
          };
          micSource.connect(workletNode);
          workletNode.connect(zeroGain);
          zeroGain.connect(micCtx.destination);
          state.micNode = workletNode;
          return;
        } catch {
          URL.revokeObjectURL(blobUrl);
        }
      }

      // ScriptProcessorNode fallback
      const proc = micCtx.createScriptProcessor(4096, 1, 1);
      const ratio = micCtx.sampleRate / 16000;
      let phase = 0;
      const out = new Int16Array(1600);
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
            const rms = Math.sqrt(sumSq / out.length);
            state.latestMicRms = state.muted ? 0 : rms;
            if (rms > 0.025) clearAutoWhisperTimer();
            if (state.callMode === 'live') sendLivePcm16Chunk(out.buffer.slice(0));
            idx = 0;
            sumSq = 0;
          }
          phase += ratio;
        }
        phase -= ch.length;
      };
      micSource.connect(proc);
      proc.connect(zeroGain);
      zeroGain.connect(micCtx.destination);
      state.micNode = proc;
    } catch {
      addTranscriptEntry('sys', 'Mic access declined — you can still listen & tap Whisper Coach.');
    }
  }

  // ---- Dual-State Visualizer Loop (AI Gold/Violet Halo vs User Emerald Halo) ----
  function startVisualizerLoop() {
    stopVisualizerLoop();
    const weights = [0.45, 0.72, 0.94, 1.0, 0.94, 0.72, 0.45];
    const tick = () => {
      if (state.stage !== 'active') return;
      const ringEl = document.getElementById('cs-halo-ring');
      const barsEl = document.getElementById('cs-caller-bars');

      let aiSpeaking = state.activeSources.size > 0 || state.guidedAudioPlaying;
      let energy = 0;

      if (aiSpeaking && state.playAnalyser && state.playAnalyserBuf && state.activeSources.size > 0) {
        state.playAnalyser.getByteTimeDomainData(state.playAnalyserBuf);
        let sum = 0;
        for (let i = 0; i < state.playAnalyserBuf.length; i += 1) {
          const v = (state.playAnalyserBuf[i] - 128) / 128;
          sum += v * v;
        }
        energy = Math.min(1, Math.sqrt(sum / state.playAnalyserBuf.length) * 4.2);
      } else if (state.guidedAudioPlaying) {
        energy = 0.35 + 0.35 * Math.abs(Math.sin(Date.now() / 140));
      } else if (!state.muted) {
        energy = Math.min(1, state.latestMicRms * 7.0);
      }

      if (ringEl) {
        ringEl.classList.toggle('state-ai', aiSpeaking);
        ringEl.classList.toggle('state-user', !aiSpeaking && !state.muted && energy > 0.06);
        ringEl.classList.toggle('state-muted', !aiSpeaking && state.muted);
        const scale = (1 + energy * 0.16).toFixed(3);
        ringEl.style.setProperty('--cs-energy-scale', scale);
      }

      if (barsEl) {
        barsEl.classList.toggle('bars-ai', aiSpeaking);
        barsEl.classList.toggle('bars-muted', !aiSpeaking && state.muted);
        const bars = barsEl.children;
        for (let i = 0; i < bars.length; i += 1) {
          const h = Math.max(4, Math.round(4 + energy * 15 * weights[i % weights.length]));
          bars[i].style.height = `${h}px`;
        }
      }

      state.vizRaf = requestAnimationFrame(tick);
    };
    state.vizRaf = requestAnimationFrame(tick);
  }

  function stopVisualizerLoop() {
    if (state.vizRaf) {
      cancelAnimationFrame(state.vizRaf);
      state.vizRaf = null;
    }
  }

  // ---- Auto-Whisper Timer for Beginner Freeze Rescue ----
  function clearAutoWhisperTimer() {
    if (state.autoWhisperTimer) {
      clearTimeout(state.autoWhisperTimer);
      state.autoWhisperTimer = null;
    }
  }

  function scheduleAutoWhisperIfBeginner() {
    clearAutoWhisperTimer();
    const diff = DIFFICULTIES[state.difficulty];
    if (!diff || !diff.autoWhisperMs || state.whisperOpen || state.stage !== 'active') return;
    state.autoWhisperTimer = setTimeout(() => {
      if (state.stage === 'active' && state.activeSources.size === 0 && !state.whisperOpen) {
        state.whisperOpen = true;
        renderWhisperOnly();
      }
    }, diff.autoWhisperMs);
  }

  // ---- System Instruction Builder (Gemini 4 Live) ----
  function buildLiveSystemInstruction(persona) {
    const covered = getCoveredPhrases();
    const diff = DIFFICULTIES[state.difficulty] || DIFFICULTIES.beginner;
    const pool = covered.length >= 8
      ? covered.slice(0, 26)
      : [...covered, ...getCurriculumPhrases().filter((p) => p.module_id === 'm01')].slice(0, 20);

    const vocabLines = pool
      .map((p) => `- ${p.thai} (${p.romanization}) = ${p.english}`)
      .join('\n');

    const objLines = persona.objectives
      .map((o, i) => `${i + 1}. ${o.label}`)
      .join('\n');

    return [
      `You are roleplaying as ${persona.partnerRole} at ${persona.setting}.`,
      'The learner is a MALE traveler/professional practicing spoken Bangkok Thai (must use ผม / ครับ).',
      `Your persona gender is ${persona.partnerGender}: speak authentic Bangkok Thai matching your gender (${persona.partnerGender === 'female' ? 'use ค่ะ / คะ naturally' : 'use ครับ naturally'}).`,
      `PACE & DIFFICULTY (${diff.label}): ${diff.promptNote}`,
      'CALL OBJECTIVES FOR THE LEARNER (naturally create openings for these 3 goals):',
      objLines,
      'STRICT RULES:',
      '1. Keep EVERY reply short and conversational (1–2 sentences max) so the learner talks 60% of the time.',
      '2. Stay in character in Bangkok Thai. Do NOT lecture in English unless the learner explicitly asks for help or uses a female particle (ค่ะ/คะ)—if so, give a 1-sentence warm tip and continue in Thai.',
      '3. Favor the learner’s known vocabulary below when natural:',
      vocabLines || '- สวัสดีครับ (sà-wàt-dii khráp) = Hello\n- ขอบคุณมากครับ (khàwp-khun mâak khráp) = Thank you',
    ].join('\n');
  }

  // ---- Live Transcript & Objective Engine ----
  function addTranscriptEntry(who, thai, rom = '', en = '') {
    const id = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const entry = { id, who, thai: String(thai || ''), rom: String(rom || ''), en: String(en || ''), revealed: false };
    state.transcript.push(entry);
    if (who === 'local' || who === 'user') {
      state.activeBubbleId[who] = id;
      state.activeBubbleId[who === 'local' ? 'user' : 'local'] = null;
    }
    renderTranscriptOnly();
    return entry;
  }

  function appendLiveTranscriptChunk(who, chunk) {
    if (!chunk) return;
    const curId = state.activeBubbleId[who];
    let entry = curId ? state.transcript.find((m) => m.id === curId) : null;
    if (!entry) {
      entry = addTranscriptEntry(who, chunk, '', '');
    } else {
      entry.thai += chunk;
      renderTranscriptOnly();
    }
    if (who === 'user') {
      checkObjectivesByRegex(entry.thai);
    }
  }

  function checkObjectivesByRegex(thaiText) {
    if (!thaiText) return;
    const persona = getPersona();
    let changed = false;
    for (const obj of persona.objectives) {
      if (!state.completedObjectives.has(obj.id) && obj.matchRe && obj.matchRe.test(thaiText)) {
        markObjectiveCompleted(obj.id, true);
        changed = true;
      }
    }
    if (changed) renderMissionsOnly();
  }

  function markObjectiveCompleted(objId, announce = true) {
    const persona = getPersona();
    const obj = persona.objectives.find((o) => o.id === objId);
    if (!obj || state.completedObjectives.has(objId)) return;
    state.completedObjectives.add(objId);
    if (announce) {
      playObjectiveChime();
      showToast(`✅ Goal cleared: ${obj.label} (+25 XP)`, 'success');
    }
    if (state.completedObjectives.size >= persona.objectives.length && !state.allClearedBanner) {
      state.allClearedBanner = true;
      renderBannersOnly();
    }
    renderMissionsOnly();
  }

  // ---- Non-Blocking Gemini Fast AI Turn Sidecar ----
  async function runTurnSidecar(localEntry) {
    if (!localEntry || !localEntry.thai || state.callMode !== 'live' || !getGeminiKey()) return;
    const myToken = ++state.sidecarToken;
    const persona = getPersona();
    const recentLog = state.transcript
      .filter((m) => m.who === 'local' || m.who === 'user')
      .slice(-6)
      .map((m) => `${m.who === 'user' ? 'LEARNER' : persona.name}: ${m.thai}`)
      .join('\n');

    const objDesc = persona.objectives
      .map((o) => `- ${o.id}: ${o.label} [${state.completedObjectives.has(o.id) ? 'DONE' : 'TODO'}]`)
      .join('\n');

    const prompt = [
      `Analyze the latest Bangkok Thai line spoken by ${persona.name} (${persona.role}):`,
      `LATEST LOCAL LINE: "${localEntry.thai}"`,
      `RECENT TRANSCRIPT:\n${recentLog}`,
      `OBJECTIVES:\n${objDesc}`,
      'Return strict JSON:',
      '1. local_rom: accurate 5-tone diacritic romanization (e.g. sà-wàt-dii khâ) of LATEST LOCAL LINE. NEVER use IPA/Paiboon phonetic symbols (no open-o, epsilon, schwa, engma, glottal stop, or barred vowels) — plain English letters a-z with tone accents (à á â ǎ) ONLY, e.g. nói, nòi, khǎw, láew, ngoen, choen.',
      '2. local_en: crisp natural English translation of LATEST LOCAL LINE.',
      '3. completed_objective_ids: list any TODO objective IDs the LEARNER clearly accomplished in RECENT TRANSCRIPT.',
      '4. rescue_chips: 3 short, natural MALE Bangkok Thai reply options the learner can say next. STRICT: EVERY chip thai MUST use male ผม/ครับ with ZERO female particles (ค่ะ, คะ, นะคะ, ดิฉัน, หนู) and ZERO ASCII letters or digits inside Thai script. Every chip rom MUST use plain English letters + tone accents ONLY (zero IPA symbols).',
    ].join('\n');

    try {
      const res = await callSidecarJson([{ type: 'text', text: prompt }], SIDECAR_SCHEMA);
      if (myToken !== state.sidecarToken || state.stage !== 'active') return;
      if (res.local_rom) localEntry.rom = sanitizeRomanization(String(res.local_rom).trim());
      if (res.local_en) localEntry.en = String(res.local_en).trim();
      renderTranscriptOnly();

      if (Array.isArray(res.completed_objective_ids)) {
        for (const oid of res.completed_objective_ids) {
          markObjectiveCompleted(oid, true);
        }
      }

      const clean = [];
      const seenThai = new Set();
      if (Array.isArray(res.rescue_chips)) {
        for (const c of res.rescue_chips) {
          const safeThai = sanitizeMaleThai(c && c.thai);
          const safeRom = sanitizeRomanization(String((c && c.rom) || '').trim());
          const safeEn = String((c && c.en) || '').trim();
          const normKey = normalizeThaiMatch(safeThai);
          if (safeThai && safeRom && safeEn && !seenThai.has(normKey)) {
            seenThai.add(normKey);
            clean.push({
              thai: safeThai,
              rom: safeRom,
              en: safeEn,
              phraseId: findCurriculumPhraseIdByThai(safeThai) || undefined,
            });
          }
        }
      }
      // Always guarantee 3 clean Whisper chips by topping up from persona.rescuePool if needed
      for (const fallbackChip of (persona.rescuePool || [])) {
        if (clean.length >= 3) break;
        const normKey = normalizeThaiMatch(fallbackChip.thai);
        if (!seenThai.has(normKey)) {
          seenThai.add(normKey);
          clean.push({
            ...fallbackChip,
            rom: sanitizeRomanization(fallbackChip.rom),
          });
        }
      }
      if (clean.length > 0) {
        state.rescueChips = clean.slice(0, 3);
        renderWhisperOnly();
      }
    } catch {
      // Sidecar failure never disrupts live voice call; ensure Whisper Coach always has fallback chips
      if (!Array.isArray(state.rescueChips) || state.rescueChips.length === 0) {
        state.rescueChips = (persona.rescuePool || []).slice(0, 3);
        renderWhisperOnly();
      }
    }
  }

  // ---- WebSocket Message Handler (Gemini 4 Live) ----
  async function handleLiveServerMessage(ev) {
    if (state.stage !== 'active' && state.stage !== 'ringing') return;
    let msg;
    try {
      const text = typeof ev.data === 'string'
        ? ev.data
        : (ev.data instanceof Blob ? await ev.data.text() : new TextDecoder().decode(ev.data));
      msg = JSON.parse(text);
    } catch {
      return;
    }

    if (msg.goAway) {
      state.goAwayBanner = true;
      renderBannersOnly();
    }

    if (msg.setupComplete) {
      state.setupDone = true;
      state.lastAudioSentAt = Date.now();
      if (state.stage === 'ringing') {
        enterActiveStage();
      }
      setCallStatus(state.muted ? 'muted' : 'listening', state.muted ? 'Muted' : 'Connected');

      // Kick off warm 1-sentence greeting (or smooth continuation on reconnect)
      if (state.ws && state.ws.readyState === WebSocket.OPEN) {
        const isReconnect = state.transcript.some((m) => m.who === 'user');
        const kickText = isReconnect
          ? 'Our phone line briefly reconnected. Warmly greet me back in 1 short Bangkok Thai sentence and continue right where we left off.'
          : 'Answer the phone now with a warm, short 1-sentence Bangkok Thai greeting matching your persona and setting.';
        try {
          state.ws.send(JSON.stringify({
            clientContent: {
              turns: [{ role: 'user', parts: [{ text: kickText }] }],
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
      state.activeBubbleId.local = null;
      setCallStatus(state.muted ? 'muted' : 'listening', state.muted ? 'Muted' : 'Listening');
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

    if (sc.turnComplete === true || sc.interactionStatus === 'IDLE') {
      const finishedLocalId = state.activeBubbleId.local;
      state.activeBubbleId.local = null;
      state.activeBubbleId.user = null;
      if (finishedLocalId) {
        const entry = state.transcript.find((m) => m.id === finishedLocalId);
        if (entry && !entry.rom) runTurnSidecar(entry);
      }
      if (state.activeSources.size === 0) {
        setCallStatus(state.muted ? 'muted' : 'listening', state.muted ? 'Muted' : 'Your turn — speak Thai');
        scheduleAutoWhisperIfBeginner();
      }
    }
  }

  function decodeCloseReason(code, reason) {
    const r = String(reason || '').toLowerCase();
    if (code === 1008 || r.includes('api key') || r.includes('permission') || r.includes('unauth')) {
      return 'Gemini Live disconnected (invalid key, quota limit, or 120s inactivity timeout).';
    }
    if (code === 1007) {
      return 'Session setup rejected by Gemini Live (code 1007). Try reconnecting or Offline Guided mode.';
    }
    if (code === 1011) {
      return 'Temporary Google server hiccup (code 1011). Tap Reconnect to keep your progress.';
    }
    return `Live call disconnected${reason ? ` (${reason})` : ''}. Reconnect or try Offline Guided Call.`;
  }

  function connectLiveWebSocket(persona) {
    const apiKey = getGeminiKey();
    if (!apiKey) {
      state.callMode = 'guided';
      enterActiveStage();
      return;
    }

    const wsUrl = `${GEMINI_LIVE_WS_BASE}?key=${encodeURIComponent(apiKey)}`;
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
    } catch (err) {
      state.errorBanner = `WebSocket unavailable: ${err.message}`;
      enterActiveStage();
      return;
    }
    state.ws = ws;

    ws.onopen = () => {
      if (state.ws !== ws) return;
      const setupPayload = {
        setup: {
          model: GEMINI_LIVE_MODEL,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              languageCode: 'th-TH',
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: persona.voiceName },
              },
            },
          },
          systemInstruction: {
            parts: [{ text: buildLiveSystemInstruction(persona) }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      };
      try {
        ws.send(JSON.stringify(setupPayload));
      } catch {
        state.errorBanner = 'Could not send Live setup frame.';
        renderBannersOnly();
      }
      startLiveMicCapture();
    };

    ws.onmessage = handleLiveServerMessage;

    ws.onerror = () => {
      if (state.ws !== ws) return;
      state.errorBanner = 'Connection error — verify your Gemini API key & internet connection.';
      setCallStatus('error', 'Connection Error');
      renderBannersOnly();
    };

    ws.onclose = (ev) => {
      if (state.ws !== ws) return;
      state.ws = null;
      state.setupDone = false;
      if (state.stage === 'active' || state.stage === 'ringing') {
        if (state.stage === 'ringing') enterActiveStage();
        state.errorBanner = decodeCloseReason(ev && ev.code, ev && ev.reason);
        setCallStatus('error', 'Disconnected');
        renderBannersOnly();
      }
    };
  }

  // ---- Offline / No-Key Guided Voice Call Engine ----
  function resolveGuidedStep(idx) {
    const persona = getPersona();
    const step = persona.guidedSteps[idx];
    if (!step) return null;
    const phrase = getPhraseById(step.phraseId);
    const fallbackChip = persona.rescuePool[idx] || persona.rescuePool[0];
    if (!phrase) {
      return {
        phraseId: step.phraseId,
        objectiveId: step.objectiveId,
        promptThai: 'สวัสดีค่ะ รับอะไรดีคะ',
        promptRom: 'sà-wàt-dii khâ ráp à-rai dii khá',
        promptEn: 'Hello! What can I get for you?',
        promptUrl: `./audio/${step.phraseId}_prompt.mp3`,
        replyThai: fallbackChip.thai,
        replyRom: fallbackChip.rom,
        replyEn: fallbackChip.en,
        slowUrl: `./audio/${step.phraseId}_slow.mp3`,
        natUrl: `./audio/${step.phraseId}_nat.mp3`,
      };
    }
    const dp = phrase.dialogue_prompt || {};
    return {
      phraseId: phrase.id,
      objectiveId: step.objectiveId,
      promptThai: dp.thai || 'สวัสดีค่ะ',
      promptRom: dp.romanization || '',
      promptEn: dp.english || '',
      promptUrl: `./audio/${phrase.id}_prompt.mp3`,
      replyThai: phrase.thai,
      replyRom: phrase.romanization,
      replyEn: phrase.english,
      slowUrl: `./audio/${phrase.id}_slow.mp3`,
      natUrl: `./audio/${phrase.id}_nat.mp3`,
      phraseObj: phrase,
    };
  }

  function playLocalClip(url, fallbackThai, rate, onEnd) {
    const b = getBridge();
    let finalUrl = url;
    if (typeof b.applyVariantToAudioUrl === 'function' && /_prompt\.mp3/.test(url)) {
      const variant = (state.guidedStepIdx % 3) + 1;
      finalUrl = b.applyVariantToAudioUrl(url, variant);
    }
    if (typeof b.playAudioUrl === 'function') {
      b.playAudioUrl(finalUrl, null, onEnd, fallbackThai, rate);
      return;
    }
    try {
      const a = new Audio(finalUrl);
      a.playbackRate = rate || 1.0;
      a.onended = () => { if (onEnd) onEnd(); };
      a.onerror = () => { if (onEnd) onEnd(); };
      a.play().catch(() => { if (onEnd) onEnd(); });
    } catch {
      if (onEnd) onEnd();
    }
  }

  function runGuidedStep(idx) {
    const persona = getPersona();
    if (idx >= persona.guidedSteps.length) {
      addTranscriptEntry('sys', `🎉 Great conversation with ${persona.name}! Wrapping up your Report Card…`);
      setTimeout(() => {
        if (state.stage === 'active') finishAndShowReport();
      }, 900);
      return;
    }

    state.guidedStepIdx = idx;
    const step = resolveGuidedStep(idx);
    if (!step) return;

    // Build contextual Whisper Rescue Chips (target reply first + 2 alternates)
    const alts = persona.rescuePool
      .filter((r) => r.phraseId !== step.phraseId)
      .slice(0, 2);
    state.rescueChips = [
      { phraseId: step.phraseId, thai: step.replyThai, rom: step.replyRom, en: step.replyEn },
      ...alts,
    ];
    if (state.difficulty === 'beginner') state.whisperOpen = true;

    addTranscriptEntry('local', step.promptThai, step.promptRom, step.promptEn);
    renderWhisperOnly();
    renderGuidedControlsOnly();

    state.guidedAudioPlaying = true;
    setCallStatus('speaking', `${persona.name} speaking`);
    const playRate = state.difficulty === 'beginner' ? 0.88 : (state.difficulty === 'local' ? 1.08 : 0.98);
    playLocalClip(step.promptUrl, step.promptThai, playRate, () => {
      state.guidedAudioPlaying = false;
      if (state.stage === 'active') {
        setCallStatus('listening', 'Your turn — speak Thai');
        renderGuidedControlsOnly();
      }
    });
  }

  function stopGuidedRecognition() {
    state.guidedListening = false;
    if (state.guidedRecognition) {
      try { state.guidedRecognition.onresult = null; state.guidedRecognition.onend = null; state.guidedRecognition.stop(); } catch {}
      state.guidedRecognition = null;
    }
  }

  function completeGuidedTurn(spokenThai, matchedSpeech = true) {
    stopGuidedRecognition();
    const step = resolveGuidedStep(state.guidedStepIdx);
    if (!step) return;

    if (matchedSpeech) state.guidedMatchedCount += 1;
    addTranscriptEntry('user', spokenThai || step.replyThai, step.replyRom, step.replyEn);
    if (step.objectiveId) markObjectiveCompleted(step.objectiveId, true);
    checkObjectivesByRegex(spokenThai || step.replyThai);

    setTimeout(() => {
      if (state.stage === 'active' && state.callMode === 'guided') {
        runGuidedStep(state.guidedStepIdx + 1);
      }
    }, 650);
  }

  function toggleGuidedSpeak() {
    if (state.guidedListening) {
      stopGuidedRecognition();
      renderGuidedControlsOnly();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const step = resolveGuidedStep(state.guidedStepIdx);
    if (!step) return;

    if (!SR) {
      // Clean fallback for browsers without Web Speech API (e.g. Firefox): play native male model & advance
      showToast('Mic speech recognition unavailable in this browser — echoing model phrase.', 'info');
      playWhisperChip(0);
      completeGuidedTurn(step.replyThai, true);
      return;
    }

    try {
      const rec = new SR();
      rec.lang = 'th-TH';
      rec.interimResults = false;
      rec.maxAlternatives = 2;
      state.guidedRecognition = rec;
      state.guidedListening = true;
      setCallStatus('listening', 'Listening in Thai…');
      renderGuidedControlsOnly();

      let handled = false;
      rec.onresult = (ev) => {
        if (handled) return;
        handled = true;
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        const cleanSpoken = sanitizeMaleThai(transcript) || step.replyThai;
        completeGuidedTurn(cleanSpoken, Boolean(transcript.trim()));
      };
      rec.onerror = () => {
        if (handled) return;
        state.guidedListening = false;
        setCallStatus('listening', 'Tap Speak again or "I Said It"');
        renderGuidedControlsOnly();
      };
      rec.onend = () => {
        if (!handled) {
          state.guidedListening = false;
          renderGuidedControlsOnly();
        }
      };
      rec.start();
    } catch {
      state.guidedListening = false;
      renderGuidedControlsOnly();
    }
  }

  // ---- Whisper Coach Tap-to-Hear (Auto-Mutes Live Mic While Playing!) ----
  function playWhisperChip(chipIdx, triggerEl = null) {
    const chip = state.rescueChips[chipIdx];
    if (!chip) return;
    state.whisperUsedCount += 1;

    const chipEl = (triggerEl && triggerEl.closest ? triggerEl.closest('.cs-rescue-chip') : null)
      || document.querySelector(`.cs-rescue-chip[data-cs-whisper="${chipIdx}"]`)
      || triggerEl;
    const badgeEl = chipEl && chipEl.querySelector ? chipEl.querySelector('.cs-whisper-play') : null;

    const setChipState = (mode) => {
      if (!chipEl) return;
      chipEl.classList.toggle('loading', mode === 'loading');
      chipEl.classList.toggle('playing', mode === 'playing');
      if (badgeEl) {
        badgeEl.classList.toggle('loading', mode === 'loading');
        badgeEl.classList.toggle('playing', mode === 'playing');
        badgeEl.textContent = mode === 'loading' ? '⏳ Loading…' : (mode === 'playing' ? '🔊 Playing' : '👂 Hear');
      }
    };

    // Soft-mute live mic during whisper so Gemini Live doesn't hear the coach
    state.whisperSoftMuted = true;
    let finished = false;
    const restoreMic = (res) => {
      if (finished) return;
      finished = true;
      clearTimeout(safetyTimer);
      state.whisperSoftMuted = false;
      setChipState('idle');
      if (res && res.ok === false && !res.cancelled) {
        showToast(res.reason || 'Could not play Whisper audio — check your Gemini key or tap again.', 'info');
      }
    };
    const safetyTimer = setTimeout(() => restoreMic({ ok: true }), 10000);
    const done = (res) => restoreMic(res);

    const b = getBridge();
    const matchedPhraseId = chip.phraseId || findCurriculumPhraseIdByThai(chip.thai);
    if (matchedPhraseId) {
      setChipState('playing');
      const url = `./audio/${matchedPhraseId}_slow.mp3`;
      playLocalClip(url, chip.thai, 0.92, done);
      return;
    }
    if (typeof b.speakNativeThai === 'function') {
      setChipState('loading');
      b.speakNativeThai(chip.thai, 0.84, chipEl, done, () => {
        if (!finished) setChipState('playing');
      });
      return;
    }
    // Never use non-Thai OS speechSynthesis for Thai; require a native th-TH voice only
    try {
      const voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
      const thVoice = voices.find((v) => /^th(-|_|$)/i.test(v.lang || ''));
      if (thVoice) {
        setChipState('playing');
        const u = new SpeechSynthesisUtterance(chip.thai);
        u.lang = 'th-TH';
        u.voice = thVoice;
        u.rate = 0.84;
        u.onend = () => done({ ok: true });
        u.onerror = () => done({ ok: false, reason: 'Thai speech synthesis failed.' });
        window.speechSynthesis.speak(u);
        return;
      }
    } catch {}
    done({ ok: false, reason: 'No Thai voice available — add your Gemini API key in Settings.' });
  }

  // ---- Call Lifecycle ----
  function cleanupMediaAndTimers(keepTranscript = false) {
    stopVisualizerLoop();
    clearAutoWhisperTimer();
    stopGuidedRecognition();
    if (state.ringTimer) { clearTimeout(state.ringTimer); state.ringTimer = null; }
    if (state.timerInterval) { clearInterval(state.timerInterval); state.timerInterval = null; }
    if (state.idleCheckInterval) { clearInterval(state.idleCheckInterval); state.idleCheckInterval = null; }

    const ws = state.ws;
    state.ws = null;
    state.setupDone = false;
    if (ws) {
      try {
        ws.onopen = null; ws.onmessage = null; ws.onerror = null; ws.onclose = null;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
      } catch {}
    }

    flushLivePlayback();
    if (state.micNode) { try { state.micNode.disconnect(); } catch {} state.micNode = null; }
    if (state.micSource) { try { state.micSource.disconnect(); } catch {} state.micSource = null; }
    if (state.micSink) { try { state.micSink.disconnect(); } catch {} state.micSink = null; }
    if (state.micStream) { state.micStream.getTracks().forEach((t) => t.stop()); state.micStream = null; }
    if (state.micCtx) { state.micCtx.close().catch(() => {}); state.micCtx = null; }
    if (state.playCtx) { state.playCtx.close().catch(() => {}); state.playCtx = null; }
    state.speakerGain = null;
    state.playAnalyser = null;
    state.playAnalyserBuf = null;
    state.latestMicRms = 0;
    state.guidedAudioPlaying = false;

    const b = getBridge();
    if (typeof b.stopAudio === 'function') b.stopAudio();

    if (!keepTranscript) {
      state.transcript = [];
      state.activeBubbleId = { local: null, user: null };
      state.completedObjectives.clear();
      state.allClearedBanner = false;
      state.goAwayBanner = false;
      state.errorBanner = null;
      state.idleWarningShown = false;
    }
  }

  function startCall(forcedMode = null) {
    const hasKey = Boolean(getGeminiKey());
    const mode = forcedMode || (hasKey ? state.callMode : 'guided');
    state.callMode = mode === 'live' && !hasKey ? 'guided' : mode;

    cleanupMediaAndTimers(false);
    // CRITICAL: unlock both AudioContexts synchronously inside the user tap gesture!
    unlockAudioContextsOnGesture();

    const persona = getPersona();
    state.rescueChips = persona.rescuePool.slice(0, 3);
    state.whisperOpen = state.difficulty === 'beginner';
    state.muted = false;
    state.whisperSoftMuted = false;
    state.speakerOn = true;
    state.whisperUsedCount = 0;
    state.guidedStepIdx = 0;
    state.guidedMatchedCount = 0;
    state.savedPhraseIds.clear();
    state.reportData = null;
    state.reportLoading = false;

    // Enter Ringing Stage (1.4s realistic Bangkok ring)
    state.stage = 'ringing';
    setCallStatus('connecting', 'Ringing…');
    renderAll();
    playRingPulse();

    if (state.callMode === 'live') {
      connectLiveWebSocket(persona);
    }

    state.ringTimer = setTimeout(() => {
      state.ringTimer = null;
      if (state.stage === 'ringing') {
        enterActiveStage();
      }
    }, 1400);
  }

  function enterActiveStage() {
    if (state.ringTimer) { clearTimeout(state.ringTimer); state.ringTimer = null; }
    state.stage = 'active';
    state.startedAt = Date.now();
    state.elapsedSec = 0;
    state.lastAudioSentAt = Date.now();

    if (state.timerInterval) clearInterval(state.timerInterval);
    state.timerInterval = setInterval(() => {
      if (state.stage !== 'active') return;
      state.elapsedSec = Math.floor((Date.now() - state.startedAt) / 1000);
      const tEl = document.getElementById('cs-timer');
      if (tEl) tEl.textContent = formatClock(state.elapsedSec);
    }, 1000);

    // 120s BidiGenerateContent inactivity guard (warn at 90s)
    if (state.idleCheckInterval) clearInterval(state.idleCheckInterval);
    if (state.callMode === 'live') {
      state.idleCheckInterval = setInterval(() => {
        if (state.stage !== 'active' || state.callMode !== 'live') return;
        const idleSec = (Date.now() - state.lastAudioSentAt) / 1000;
        if (idleSec >= 90 && !state.idleWarningShown) {
          state.idleWarningShown = true;
          renderBannersOnly();
        }
      }, 5000);
    }

    renderAll();
    startVisualizerLoop();

    if (state.callMode === 'guided') {
      startLiveMicCapture().catch(() => {}); // Optional mic RMS halo during guided speak
      runGuidedStep(0);
    } else if (!state.setupDone) {
      setCallStatus('connecting', 'Connecting…');
    }
  }

  function reconnectLivePreserveState() {
    state.goAwayBanner = false;
    state.errorBanner = null;
    state.idleWarningShown = false;
    const persona = getPersona();
    cleanupMediaAndTimers(true);
    unlockAudioContextsOnGesture();
    state.stage = 'active';
    setCallStatus('connecting', 'Reconnecting…');
    renderAll();
    startVisualizerLoop();
    connectLiveWebSocket(persona);
  }

  function setCallStatus(key, label) {
    state.statusKey = key;
    state.statusLabel = label;
    const pill = document.getElementById('cs-status-pill');
    if (pill) {
      pill.className = `cs-mode-badge status-${key}`;
      pill.textContent = label;
    }
  }

  function toggleMute() {
    if (state.stage !== 'active') return;
    state.muted = !state.muted;
    if (state.muted) {
      state.latestMicRms = 0;
      setCallStatus('muted', 'Muted');
      if (state.ws && state.ws.readyState === WebSocket.OPEN) {
        try { state.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); } catch {}
      }
    } else {
      state.lastAudioSentAt = Date.now();
      state.idleWarningShown = false;
      setCallStatus(
        state.activeSources.size > 0 ? 'speaking' : 'listening',
        state.activeSources.size > 0 ? `${getPersona().name} speaking` : 'Listening'
      );
      renderBannersOnly();
    }
    renderDockOnly();
  }

  function toggleSpeaker() {
    state.speakerOn = !state.speakerOn;
    if (state.speakerGain && state.playCtx) {
      state.speakerGain.gain.setTargetAtTime(state.speakerOn ? 1.0 : 0.0, state.playCtx.currentTime, 0.02);
    }
    renderDockOnly();
  }

  function requestSlowerOrRepeat() {
    if (state.stage !== 'active') return;
    if (state.callMode === 'guided') {
      const step = resolveGuidedStep(state.guidedStepIdx);
      if (step) {
        state.guidedAudioPlaying = true;
        playLocalClip(step.promptUrl, step.promptThai, 0.80, () => {
          state.guidedAudioPlaying = false;
        });
        showToast('Replaying slower…', 'info');
      }
      return;
    }
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
    flushLivePlayback();
    state.activeBubbleId.local = null;
    state.whisperOpen = true;
    renderWhisperOnly();
    addTranscriptEntry('sys', 'Asked partner to repeat slowly in Thai…');
    try {
      state.ws.send(JSON.stringify({
        clientContent: {
          turns: [{
            role: 'user',
            parts: [{ text: 'Please repeat your last Thai sentence much slower and simpler so I can understand.' }],
          }],
          turnComplete: true,
        },
      }));
      state.lastAudioSentAt = Date.now();
    } catch {}
  }

  function sendKeepAlivePing() {
    if (!state.ws || state.ws.readyState !== WebSocket.OPEN) return;
    const zeroPcm = new Int16Array(1600);
    try {
      state.ws.send(JSON.stringify({
        realtimeInput: {
          audio: { mimeType: 'audio/pcm;rate=16000', data: int16BufferToBase64(zeroPcm.buffer) },
        },
      }));
      state.lastAudioSentAt = Date.now();
      state.idleWarningShown = false;
      renderBannersOnly();
      showToast('Call kept alive!', 'info');
    } catch {}
  }

  function handleEndCallClick() {
    playHangupTone();
    const userTurns = state.transcript.filter((m) => m.who === 'user').length;
    if (userTurns >= 1) {
      finishAndShowReport();
    } else {
      cleanupMediaAndTimers(false);
      state.stage = 'setup';
      setCallStatus('idle', 'Ready');
      renderAll();
    }
  }

  // ---- Post-Call Report Card, XP/Streak Credit & 1-Tap Save to Deck ----
  function buildLocalFallbackReport(persona, userTurns) {
    const objDone = state.completedObjectives.size;
    const objTotal = persona.objectives.length;
    const objRatio = objTotal > 0 ? objDone / objTotal : 1;
    const score = Math.min(98, Math.max(62, Math.round(55 + objRatio * 30 + Math.min(userTurns, 5) * 3 - Math.min(state.whisperUsedCount, 4) * 2)));
    const grade = score >= 90 ? 'S' : (score >= 80 ? 'A' : (score >= 70 ? 'B' : 'C'));

    // Check for any accidental female particles in user transcript
    const usedFemale = state.transcript.some((m) => m.who === 'user' && FEMALE_PARTICLE_RE.test(m.thai));
    const politeness = usedFemale ? 72 : 95;
    const fluency = Math.min(96, Math.max(65, score - 2));

    const tips = [];
    if (usedFemale) {
      tips.push('Watch male endings: swap ค่ะ/คะ for crisp high-tone ครับ (khráp) in every reply.');
    } else {
      tips.push('Clean male Bangkok politeness — your ผม / ครับ register sounded natural!');
    }
    if (objDone < objTotal) {
      const missed = persona.objectives.find((o) => !state.completedObjectives.has(o.id));
      if (missed) tips.push(`Next call, try hitting the remaining goal: "${missed.label}".`);
    } else {
      tips.push(`All ${objTotal}/${objTotal} call goals cleared — try stepping up to the next speed tier!`);
    }
    tips.push('Save any phrase below to lock its 5-tone melody into your FSRS & Sleep Recap loop.');

    // Extract real validated male Thai phrases from the scenario's curriculum
    const phrasesLearned = [];
    const seenThai = new Set();
    for (const step of persona.guidedSteps) {
      const p = getPhraseById(step.phraseId);
      if (p && isValidMaleThai(p.thai) && !seenThai.has(p.thai)) {
        seenThai.add(p.thai);
        phrasesLearned.push({
          thai: p.thai,
          romanization: p.romanization,
          english: p.english,
          syllables: p.syllables || [],
          literal_gloss: p.literal_gloss || '',
          usage_tip: p.usage_tip || `Practiced with ${persona.name} (${persona.neighborhood})`,
        });
      }
    }
    if (phrasesLearned.length === 0) {
      for (const r of persona.rescuePool.slice(0, 3)) {
        if (isValidMaleThai(r.thai)) {
          phrasesLearned.push({
            thai: r.thai,
            romanization: r.rom,
            english: r.en,
            syllables: [],
            literal_gloss: '',
            usage_tip: `Practiced with ${persona.name}`,
          });
        }
      }
    }

    return {
      overall_score: score,
      fluency_score: fluency,
      politeness_score: politeness,
      grade,
      summary_praise: objDone === objTotal
        ? `Smooth Bangkok call with ${persona.name} — you nailed every mission goal!`
        : `Great real-time Thai practice with ${persona.name} (${userTurns} spoken turns)!`,
      tips,
      phrases_learned: phrasesLearned.slice(0, 4),
    };
  }

  function recordCallHistoryAndCredits(persona, report, userTurns) {
    const diff = DIFFICULTIES[state.difficulty] || DIFFICULTIES.beginner;
    const rawXp = 25 + (state.completedObjectives.size * 25) + (Math.min(userTurns, 8) * 10);
    const totalXp = Math.round(rawXp * diff.xpMult);
    state.reportXpAwarded = totalXp;

    // 1. Save local call history (best grade per persona)
    const hist = loadJson(CALL_HISTORY_KEY, []);
    const arr = Array.isArray(hist) ? hist : [];
    arr.unshift({
      ts: new Date().toISOString(),
      personaId: persona.id,
      mode: state.callMode,
      difficulty: state.difficulty,
      score: report.overall_score,
      grade: report.grade,
      objectives: state.completedObjectives.size,
      turns: userTurns,
      xp: totalXp,
    });
    saveJson(CALL_HISTORY_KEY, arr.slice(0, 30));

    // 2. Award XP via KhrapFlowGamify (if loaded)
    if (window.KhrapFlowGamify && typeof window.KhrapFlowGamify.awardBonusXp === 'function') {
      try { window.KhrapFlowGamify.awardBonusXp(totalXp, `Call: ${persona.name}`); } catch {}
    }

    // 3. Credit today's streak & daily review count via bridge
    const b = getBridge();
    if (typeof b.creditCallActivity === 'function') {
      try { b.creditCallActivity(Math.max(1, userTurns)); } catch {}
    }
  }

  async function finishAndShowReport() {
    const persona = getPersona();
    const userTurns = state.transcript.filter((m) => m.who === 'user').length;
    const transcriptSnapshot = state.transcript.slice();

    cleanupMediaAndTimers(true);
    state.stage = 'report';
    setCallStatus('idle', 'Call Complete');

    // Compute instant baseline report first
    const fallback = buildLocalFallbackReport(persona, userTurns);

    if (state.callMode === 'live' && getGeminiKey() && userTurns >= 1) {
      state.reportLoading = true;
      state.reportData = fallback;
      renderAll();

      try {
        const logText = transcriptSnapshot
          .filter((m) => m.who === 'local' || m.who === 'user')
          .map((m) => `${m.who === 'user' ? 'LEARNER' : persona.name}: ${m.thai}`)
          .join('\n');
        const prompt = [
          `Evaluate this male Thai learner's Bangkok roleplay call with ${persona.name} (${persona.role}).`,
          `Difficulty: ${state.difficulty}. Objectives hit: ${state.completedObjectives.size}/${persona.objectives.length}.`,
          `TRANSCRIPT:\n${logText}`,
          'Return strict JSON grading overall_score (1-100), fluency_score (1-100), politeness_score (1-100 for male ผม/ครับ usage), grade (S/A/B/C), 1 encouraging summary_praise, 2-3 concrete Bangkok tone/politeness tips, and 2-4 useful male Thai phrases_learned from this call.',
          'STRICT MALE GUARDRAIL: Every phrases_learned item MUST have natural male Bangkok Thai (ผม/ครับ) with ZERO female particles (ค่ะ, คะ, นะคะ, ดิฉัน, หนู) and ZERO ASCII Latin letters or digits in the thai field.',
          'ROMANIZATION FORMAT: NEVER use IPA/Paiboon phonetic symbols (no open-o, epsilon, schwa, engma, glottal stop, or barred vowels). Use ONLY plain English letters a-z with standard tone accents (à á â ǎ), e.g. nói, nòi, khǎw, láew, ngoen, choen.',
        ].join('\n');

        const aiReport = await callSidecarJson([{ type: 'text', text: prompt }], REPORT_SCHEMA);
        if (state.stage !== 'report') return;

        // Sanitize & validate phrases_learned strictly
        const validPhrases = [];
        for (const p of (aiReport.phrases_learned || [])) {
          const safeThai = sanitizeMaleThai(p && p.thai);
          if (safeThai && p.romanization && p.english) {
            validPhrases.push({
              thai: safeThai,
              romanization: sanitizeRomanization(String(p.romanization).trim()),
              english: String(p.english).trim(),
              literal_gloss: sanitizeRomanization(String(p.literal_gloss || '').trim()),
              usage_tip: sanitizeRomanization(String(p.usage_tip || `From call with ${persona.name}`).trim()),
              syllables: Array.isArray(p.syllables)
                ? p.syllables.map((s) => ({ text: sanitizeRomanization(String(s.text || '').trim()), tone: normalizeTone(s.tone) }))
                : [],
            });
          }
        }

        state.reportData = {
          overall_score: Math.max(1, Math.min(100, Math.round(Number(aiReport.overall_score) || fallback.overall_score))),
          fluency_score: Math.max(1, Math.min(100, Math.round(Number(aiReport.fluency_score) || fallback.fluency_score))),
          politeness_score: Math.max(1, Math.min(100, Math.round(Number(aiReport.politeness_score) || fallback.politeness_score))),
          grade: ['S', 'A', 'B', 'C'].includes(aiReport.grade) ? aiReport.grade : fallback.grade,
          summary_praise: sanitizeRomanization(String(aiReport.summary_praise || fallback.summary_praise).trim()),
          tips: Array.isArray(aiReport.tips) && aiReport.tips.length ? aiReport.tips.slice(0, 3).map((t) => sanitizeRomanization(String(t))) : fallback.tips,
          phrases_learned: validPhrases.length ? validPhrases.slice(0, 4) : fallback.phrases_learned,
        };
      } catch {
        state.reportData = fallback;
      } finally {
        state.reportLoading = false;
        recordCallHistoryAndCredits(persona, state.reportData, userTurns);
        renderAll();
      }
      return;
    }

    state.reportLoading = false;
    state.reportData = fallback;
    recordCallHistoryAndCredits(persona, fallback, userTurns);
    renderAll();
  }

  function savePhrasesToDeck(phrases) {
    const clean = [];
    for (const p of phrases || []) {
      const safeThai = sanitizeMaleThai(p && p.thai);
      if (!safeThai || !p.romanization || !p.english) continue;
      clean.push({
        thai: safeThai,
        romanization: String(p.romanization).trim(),
        english: String(p.english).trim(),
        literal_gloss: String(p.literal_gloss || '').trim(),
        usage_tip: String(p.usage_tip || 'Saved from AI Bangkok Call Studio').trim(),
        syllables: Array.isArray(p.syllables) ? p.syllables : [],
      });
    }
    if (clean.length === 0) return false;

    const b = getBridge();
    if (typeof b.saveCallPhrasesToDeck === 'function') {
      b.saveCallPhrasesToDeck(clean);
      return true;
    }

    // Standalone localStorage fallback compatible with app.js CUSTOM_MISSIONS_KEY & Firestore schema
    const custom = loadJson(CUSTOM_MISSIONS_KEY, { modules: [], phrases: [] });
    if (!Array.isArray(custom.modules)) custom.modules = [];
    if (!Array.isArray(custom.phrases)) custom.phrases = [];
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
    for (const p of clean) {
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
    saveJson(CUSTOM_MISSIONS_KEY, custom);
    if (typeof b.refreshState === 'function') b.refreshState(true);
    return true;
  }

  function getPersonaBestGrades() {
    const hist = loadJson(CALL_HISTORY_KEY, []);
    const map = {};
    const rank = { S: 4, A: 3, B: 2, C: 1 };
    for (const h of Array.isArray(hist) ? hist : []) {
      if (!h || !h.personaId) continue;
      const prev = map[h.personaId];
      if (!prev || (rank[h.grade] || 0) > (rank[prev.grade] || 0)) {
        map[h.personaId] = { grade: h.grade, score: h.score };
      }
    }
    return map;
  }

  // ---- Rendering ----
  function renderTopBarHtml() {
    const hasKey = Boolean(getGeminiKey());
    const persona = getPersona();
    const title = state.stage === 'setup'
      ? '📞 AI Bangkok Call Studio'
      : `${persona.emoji} ${persona.name} · ${persona.role}`;

    const modeCls = state.stage === 'setup'
      ? (hasKey && state.callMode === 'live' ? 'mode-live' : 'mode-guided')
      : `status-${state.statusKey}`;
    const modeTxt = state.stage === 'setup'
      ? (hasKey && state.callMode === 'live' ? 'Live AI Ready' : 'Offline Guided')
      : state.statusLabel;

    return `
      <div class="cs-topbar">
        <div class="cs-topbar-left">
          <span class="cs-brand-title">${esc(title)}</span>
          <span id="cs-status-pill" class="cs-mode-badge ${modeCls}">${esc(modeTxt)}</span>
        </div>
        <div class="cs-topbar-right">
          ${state.stage === 'active' ? `<span id="cs-timer" class="cs-timer">${formatClock(state.elapsedSec)}</span>` : ''}
          <button type="button" class="cs-close-btn" data-cs-action="close" aria-label="Close AI Bangkok Call Studio" title="Close (Esc)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M18 6L6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
      </div>
    `;
  }

  function renderSetupHtml() {
    const hasKey = Boolean(getGeminiKey());
    const activeMode = hasKey ? state.callMode : 'guided';
    const persona = getPersona();
    const covered = getCoveredPhrases();
    const bestGrades = getPersonaBestGrades();

    const unlockCardHtml = !hasKey ? `
      <div class="cs-unlock-card">
        <div class="cs-unlock-head">
          <span class="cs-unlock-title">🔑 Unlock Unscripted Live AI Calls (10-sec setup)</span>
          <button type="button" class="cs-unlock-toggle" data-cs-action="toggle-unlock">
            ${state.unlockDrawerOpen ? 'Hide' : 'Add Key'}
          </button>
        </div>
        ${state.unlockDrawerOpen ? `
          <div class="cs-unlock-body">
            <p class="cs-unlock-steps">
              1. Grab a free key at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>.<br>
              2. Paste below — saved only on your device (and synced to your private Google account if signed in).
            </p>
            <div class="cs-unlock-form">
              <input type="password" id="cs-inline-key-input" class="cs-unlock-input" placeholder="Paste personal Gemini API key…" autocomplete="off" />
              <button type="button" class="cs-unlock-save" data-cs-action="save-inline-key">Save &amp; Unlock</button>
            </div>
          </div>
        ` : ''}
      </div>
    ` : '';

    const modeSwitcherHtml = `
      <div class="cs-mode-switch" role="tablist" aria-label="Call mode">
        <button type="button" class="cs-mode-tab ${activeMode === 'live' ? 'active live-active' : ''}" data-cs-mode="live" ${!hasKey ? 'data-cs-needs-key="1"' : ''}>
          <span>⚡ Live Voice AI</span>
        </button>
        <button type="button" class="cs-mode-tab ${activeMode === 'guided' ? 'active guided-active' : ''}" data-cs-mode="guided">
          <span>🎧 Guided Call (Offline)</span>
        </button>
      </div>
    `;

    const diffHtml = Object.values(DIFFICULTIES).map((d) => `
      <button type="button" class="cs-diff-btn ${state.difficulty === d.id ? 'active' : ''}" data-cs-diff="${esc(d.id)}">
        <span class="cs-diff-name">${esc(d.label)}</span>
        <span class="cs-diff-sub">${esc(d.sub)}</span>
      </button>
    `).join('');

    const personasHtml = PERSONAS.map((p) => {
      const sel = p.id === state.personaId;
      const best = bestGrades[p.id];
      return `
        <button type="button" class="cs-persona-card ${sel ? 'selected' : ''}" data-cs-persona="${esc(p.id)}" role="radio" aria-checked="${sel ? 'true' : 'false'}">
          <div class="cs-avatar" style="background: ${p.avatarGrad}">
            <span aria-hidden="true">${p.emoji}</span>
            <span class="cs-avatar-dot" aria-hidden="true"></span>
          </div>
          <div class="cs-persona-body">
            <div class="cs-persona-top">
              <span class="cs-persona-name">${esc(p.name)}</span>
              ${best ? `<span class="cs-persona-grade">★ ${esc(best.grade)} · ${best.score}</span>` : `<span class="cs-persona-grade">${esc(p.badge)}</span>`}
            </div>
            <div class="cs-persona-role">${esc(p.role)} · ${esc(p.neighborhood)}</div>
            <p class="cs-persona-desc">${esc(p.desc)}</p>
          </div>
        </button>
      `;
    }).join('');

    const missionsPreview = persona.objectives
      .map((o, i) => `<span class="cs-mission-chip-static"><span>${i + 1}.</span><span>${esc(o.label)}</span></span>`)
      .join('');

    const ctaLabel = activeMode === 'live'
      ? `📞 Call ${persona.name} Live (Gemini Voice)`
      : `📞 Start Guided Voice Call with ${persona.name}`;

    return `
      <div class="cs-setup">
        <div class="cs-hero-strip">
          <p class="cs-hero-copy">
            Practice real Bangkok calls in natural male Thai (<code>phǒm / khráp</code>) with live subtitles, <strong>Whisper Rescue Chips</strong>, and 3 call goals. Tuned to your <strong>${covered.length} covered phrases</strong>.
          </p>
          ${modeSwitcherHtml}
        </div>

        ${unlockCardHtml}

        <div>
          <div class="cs-section-label"><span>Difficulty &amp; Pace</span></div>
          <div class="cs-diff-row" style="margin-top:6px;">${diffHtml}</div>
        </div>

        <div>
          <div class="cs-section-label">
            <span>Choose a Bangkok Caller (8 Personas)</span>
            <span>Native th-TH</span>
          </div>
          <div class="cs-personas-grid" role="radiogroup" aria-label="Bangkok personas" style="margin-top:6px;">
            ${personasHtml}
          </div>
        </div>

        <div class="cs-mission-preview">
          <div class="cs-section-label"><span>3 Call Mission Objectives · +25 XP each</span></div>
          <div class="cs-mission-preview-list">${missionsPreview}</div>
        </div>

        <button type="button" class="cs-start-cta ${activeMode === 'guided' ? 'guided-cta' : ''}" data-cs-action="start-call">
          <span>${esc(ctaLabel)}</span>
        </button>
        <p class="cs-privacy-note">
          ${activeMode === 'live'
            ? 'Direct browser-to-Gemini Live WebSocket using your device-only key — zero middleman server.'
            : '100% offline-ready using pre-generated native th-TH Bangkok voices — works on flights with zero API key.'}
        </p>
      </div>
    `;
  }

  function renderRingingHtml() {
    const persona = getPersona();
    return `
      <div class="cs-ringing">
        <div class="cs-ring-avatar-wrap">
          <div class="cs-ring-pulse"></div>
          <div class="cs-ring-pulse delay"></div>
          <div class="cs-ring-avatar" style="background: ${persona.avatarGrad}">${persona.emoji}</div>
        </div>
        <h3 class="cs-ring-name">${esc(persona.name)}</h3>
        <p class="cs-ring-sub">${esc(persona.role)} · ${esc(persona.neighborhood)}</p>
        <div class="cs-ring-status">
          ${state.callMode === 'live' ? 'Dialing Bangkok via Gemini 4 Live…' : 'Connecting Guided Bangkok Call…'}
        </div>
        <div class="cs-ring-actions">
          <button type="button" class="cs-btn-ghost" data-cs-action="skip-ring">Answer Now</button>
          <button type="button" class="cs-btn-ghost" data-cs-action="cancel-ring">Cancel</button>
        </div>
      </div>
    `;
  }

  function renderBannersHtml() {
    const parts = [];
    if (state.allClearedBanner) {
      parts.push(`
        <div class="cs-banner cs-banner-win">
          <span>🏆 All 3 Call Missions Cleared! Keep chatting or tap End Call for your Report Card.</span>
          <button type="button" class="cs-banner-btn" data-cs-action="end-call">View Report</button>
        </div>
      `);
    }
    if (state.goAwayBanner) {
      parts.push(`
        <div class="cs-banner cs-banner-warn">
          <span>🔄 Gemini Live session refreshing soon. Reconnect seamlessly without losing progress.</span>
          <button type="button" class="cs-banner-btn" data-cs-action="reconnect">Reconnect</button>
        </div>
      `);
    }
    if (state.idleWarningShown) {
      parts.push(`
        <div class="cs-banner cs-banner-warn">
          <span>⏱️ Muted 90s — unmute or tap Keep Alive within 30s to stay connected.</span>
          <button type="button" class="cs-banner-btn" data-cs-action="keep-alive">Keep Alive</button>
        </div>
      `);
    }
    if (state.errorBanner) {
      parts.push(`
        <div class="cs-banner cs-banner-err">
          <span>⚠️ ${esc(state.errorBanner)}</span>
          <div class="cs-banner-actions">
            <button type="button" class="cs-banner-btn" data-cs-action="reconnect">Reconnect</button>
            <button type="button" class="cs-banner-btn" data-cs-action="switch-guided">Offline Guided</button>
          </div>
        </div>
      `);
    }
    return parts.join('');
  }

  function renderMissionsHtml() {
    const persona = getPersona();
    return persona.objectives.map((o) => {
      const done = state.completedObjectives.has(o.id);
      return `
        <div class="cs-mission-pill ${done ? 'done' : ''}">
          <span class="cs-mission-check">${done ? '✓' : '○'}</span>
          <span>${esc(o.label)}</span>
        </div>
      `;
    }).join('');
  }

  function renderTranscriptItemsHtml() {
    const persona = getPersona();
    const mode = state.subtitleMode;
    if (state.transcript.length === 0) {
      return `<div class="cs-bubble cs-bubble-sys">Connected with ${esc(persona.name)} — listening for greeting…</div>`;
    }
    return state.transcript.map((m) => {
      if (m.who === 'sys') {
        return `<div class="cs-bubble cs-bubble-sys">${esc(m.thai)}</div>`;
      }
      const isUser = m.who === 'user';
      const showAll = m.revealed || mode === 'rom_en';
      const showThai = mode !== 'audio_only' || m.revealed;
      const showRom = (showAll || mode === 'thai_rom') && Boolean(m.rom);
      const showEn = showAll && Boolean(m.en);

      let bodyHtml = '';
      if (mode === 'audio_only' && !m.revealed && !isUser) {
        bodyHtml = `<span class="cs-bubble-hidden-hint">🔊 Audio-only mode · tap bubble to peek subtitles</span>`;
      } else {
        if (showThai) bodyHtml += `<span class="cs-bubble-thai">${esc(m.thai)}</span>`;
        if (showRom) bodyHtml += `<span class="cs-bubble-rom">${esc(m.rom)}</span>`;
        if (showEn) bodyHtml += `<span class="cs-bubble-en">${esc(m.en)}</span>`;
        if (!isUser && !m.revealed && (mode === 'thai_rom' || mode === 'thai_only')) {
          bodyHtml += `<span class="cs-bubble-hidden-hint">Tap to peek translation</span>`;
        }
      }

      return `
        <div class="cs-bubble ${isUser ? 'cs-bubble-user' : 'cs-bubble-local'}" ${!isUser ? `data-cs-peek-msg="${esc(m.id)}"` : ''}>
          <span class="cs-bubble-who">
            <span>${esc(isUser ? 'You (phǒm / khráp)' : persona.name)}</span>
          </span>
          ${bodyHtml}
        </div>
      `;
    }).join('');
  }

  function renderWhisperBoxHtml() {
    if (!state.whisperOpen) return '';
    const chipsHtml = state.rescueChips.slice(0, 3).map((c, idx) => `
      <div class="cs-rescue-chip" data-cs-whisper="${idx}" role="button" tabindex="0" title="Tap anywhere to hear Whisper pronunciation">
        <div class="cs-rescue-text">
          <span class="cs-rescue-rom">${esc(sanitizeRomanization(c.rom))}</span>
          <span class="cs-rescue-thai">${esc(c.thai)}</span>
          <span class="cs-rescue-en">${esc(c.en)}</span>
        </div>
        <div class="cs-rescue-btns">
          <span class="cs-whisper-play" aria-hidden="true">👂 Hear</span>
        </div>
      </div>
    `).join('');

    return `
      <div class="cs-whisper-box">
        <div class="cs-whisper-head">
          <span class="cs-whisper-title">💡 Whisper Coach · Male Thai Reply Hints (ผม / ครับ)</span>
          <button type="button" class="cs-sub-pill" data-cs-action="toggle-whisper">Hide</button>
        </div>
        <div class="cs-whisper-chips">${chipsHtml}</div>
      </div>
    `;
  }

  function renderGuidedBarHtml() {
    if (state.callMode !== 'guided') return '';
    const total = getPersona().guidedSteps.length;
    const stepNum = Math.min(state.guidedStepIdx + 1, total);
    return `
      <div class="cs-guided-bar">
        <button type="button" class="cs-guided-speak-btn ${state.guidedListening ? 'listening' : ''}" data-cs-action="guided-speak">
          <span>${state.guidedListening ? '⏹️ Listening… Tap to Stop' : `🎙️ Speak Reply (${stepNum}/${total})`}</span>
        </button>
        <button type="button" class="cs-guided-next-btn" data-cs-action="guided-said-it">✅ I Said It</button>
      </div>
    `;
  }

  function renderDockHtml() {
    return `
      <div class="cs-dock">
        <button type="button" class="cs-dock-btn ${state.muted ? 'is-muted' : ''}" data-cs-action="toggle-mute">
          <span class="cs-dock-ico">${state.muted ? '🔇' : '🎙️'}</span>
          <span>${state.muted ? 'Unmute' : 'Mute'}</span>
        </button>
        <button type="button" class="cs-dock-btn ${!state.speakerOn ? 'is-muted' : ''}" data-cs-action="toggle-speaker">
          <span class="cs-dock-ico">${state.speakerOn ? '🔊' : '🔈'}</span>
          <span>${state.speakerOn ? 'Speaker' : 'Spkr Off'}</span>
        </button>
        <button type="button" class="cs-dock-btn ${state.whisperOpen ? 'is-active' : ''}" data-cs-action="toggle-whisper">
          <span class="cs-dock-ico">💡</span>
          <span>Whisper</span>
        </button>
        <button type="button" class="cs-dock-btn" data-cs-action="slower">
          <span class="cs-dock-ico">🐢</span>
          <span>Slower</span>
        </button>
        <button type="button" class="cs-dock-btn dock-end" data-cs-action="end-call">
          <span class="cs-dock-ico">📞</span>
          <span>End</span>
        </button>
      </div>
    `;
  }

  function renderActiveHtml() {
    const persona = getPersona();
    const subPills = SUBTITLE_MODES.map((m) => `
      <button type="button" class="cs-sub-pill ${state.subtitleMode === m.id ? 'active' : ''}" data-cs-submode="${esc(m.id)}">
        ${esc(m.label)}
      </button>
    `).join('');

    return `
      <div class="cs-active">
        <div class="cs-caller-stage">
          <div class="cs-halo-wrap">
            <div id="cs-halo-ring" class="cs-halo-ring"></div>
            <div class="cs-caller-avatar" style="background: ${persona.avatarGrad}">${persona.emoji}</div>
          </div>
          <div class="cs-caller-meta">
            <div class="cs-caller-name-row">
              <span class="cs-caller-name">${esc(persona.name)}</span>
              <span class="cs-caller-loc">${esc(persona.neighborhood)}</span>
            </div>
            <div id="cs-caller-bars" class="cs-caller-bars" aria-hidden="true">
              <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
        </div>

        <div id="cs-missions-bar" class="cs-missions-bar">${renderMissionsHtml()}</div>

        <div id="cs-banners-slot">${renderBannersHtml()}</div>

        <div class="cs-sub-toolbar">
          <div class="cs-sub-pills">${subPills}</div>
          ${state.callMode === 'live' ? `
            <button type="button" class="cs-sub-pill ${state.echoGuard ? 'active' : ''}" data-cs-action="toggle-echoguard" title="Pause mic while AI speaks to stop phone speaker echo">
              ${state.echoGuard ? '🛡️ Echo Shield ON' : '🛡️ Echo Shield OFF'}
            </button>
          ` : ''}
        </div>

        <div id="cs-transcript" class="cs-transcript" aria-live="polite">${renderTranscriptItemsHtml()}</div>

        <div id="cs-whisper-slot">${renderWhisperBoxHtml()}</div>

        <div id="cs-guided-slot">${renderGuidedBarHtml()}</div>

        <div id="cs-dock-slot">${renderDockHtml()}</div>
      </div>
    `;
  }

  function renderReportHtml() {
    const persona = getPersona();
    const r = state.reportData || buildLocalFallbackReport(persona, 1);
    const objDone = state.completedObjectives.size;
    const objTotal = persona.objectives.length;

    const tipsHtml = (r.tips || []).map((t) => `<li>${esc(t)}</li>`).join('');
    const phrasesHtml = (r.phrases_learned || []).map((p, idx) => {
      const saved = state.savedPhraseIds.has(idx);
      return `
        <div class="cs-saved-phrase-row">
          <div class="cs-rescue-text">
            <span class="cs-rescue-rom">${esc(p.romanization)}</span>
            <span class="cs-rescue-thai">${esc(p.thai)}</span>
            <span class="cs-rescue-en">${esc(p.english)}</span>
          </div>
          <button type="button" class="cs-save-btn ${saved ? 'saved' : ''}" data-cs-save-phrase="${idx}">
            ${saved ? '✓ Saved' : '＋ Save'}
          </button>
        </div>
      `;
    }).join('');

    return `
      <div class="cs-report">
        <div class="cs-report-hero">
          <div class="cs-grade-badge">
            <span class="cs-grade-letter">${esc(r.grade)}</span>
            <span class="cs-grade-score">${r.overall_score}/100</span>
          </div>
          <div class="cs-report-head-meta">
            <h3 class="cs-report-title">Call Report · ${esc(persona.name)}</h3>
            <p class="cs-report-praise">
              ${state.reportLoading ? '✨ Gemini Fast AI analyzing your fluency & 5-tone politeness…' : esc(r.summary_praise)}
            </p>
            <div class="cs-xp-pills">
              <span class="cs-xp-pill">+${state.reportXpAwarded} XP Earned</span>
              <span class="cs-xp-pill gold">🎯 ${objDone}/${objTotal} Goals</span>
              <span class="cs-xp-pill">🔥 Streak Credited</span>
            </div>
          </div>
        </div>

        <div class="cs-report-card">
          <h4>Call Breakdown</h4>
          <div class="cs-metrics-grid">
            <div class="cs-metric-tile">
              <span class="cs-metric-val">${r.fluency_score}%</span>
              <span class="cs-metric-lbl">Fluency</span>
            </div>
            <div class="cs-metric-tile">
              <span class="cs-metric-val">${r.politeness_score}%</span>
              <span class="cs-metric-lbl">Male ผม/ครับ</span>
            </div>
            <div class="cs-metric-tile">
              <span class="cs-metric-val">${formatClock(state.elapsedSec)}</span>
              <span class="cs-metric-lbl">Call Time</span>
            </div>
          </div>
        </div>

        <div class="cs-report-card">
          <h4>Fluency &amp; Tone Coaching Tips</h4>
          <ul class="cs-tips-list">${tipsHtml}</ul>
        </div>

        <div class="cs-report-card">
          <div class="cs-whisper-head">
            <h4>Phrases Learned · Save to FSRS Deck</h4>
            ${(r.phrases_learned || []).length > 1 ? `<button type="button" class="cs-sub-pill active" data-cs-action="save-all-phrases">＋ Save All</button>` : ''}
          </div>
          ${phrasesHtml || '<p class="cs-hero-copy">Speak a few turns to unlock saved phrases.</p>'}
        </div>

        ${state.callMode === 'guided' && !getGeminiKey() ? `
          <div class="cs-unlock-card">
            <div class="cs-unlock-head">
              <span class="cs-unlock-title">⚡ Loved Guided Call? Add a free Gemini key for unscripted AI calls!</span>
              <button type="button" class="cs-unlock-toggle" data-cs-action="back-setup-unlock">Unlock</button>
            </div>
          </div>
        ` : ''}

        <div class="cs-report-actions">
          ${state.savedPhraseIds.size > 0
            ? `<button type="button" class="cs-btn-primary" data-cs-action="drill-saved">🎯 Drill Saved Phrases</button>`
            : `<button type="button" class="cs-btn-primary" data-cs-action="call-again">📞 Call Again</button>`}
          <button type="button" class="cs-btn-ghost" data-cs-action="back-setup">Change Caller</button>
        </div>
      </div>
    `;
  }

  function renderTranscriptOnly() {
    const el = document.getElementById('cs-transcript');
    if (!el) return;
    el.innerHTML = renderTranscriptItemsHtml();
    el.scrollTop = el.scrollHeight;
  }

  function renderMissionsOnly() {
    const el = document.getElementById('cs-missions-bar');
    if (el) el.innerHTML = renderMissionsHtml();
  }

  function renderBannersOnly() {
    const el = document.getElementById('cs-banners-slot');
    if (el) el.innerHTML = renderBannersHtml();
  }

  function renderWhisperOnly() {
    const el = document.getElementById('cs-whisper-slot');
    if (el) el.innerHTML = renderWhisperBoxHtml();
    renderDockOnly();
  }

  function renderGuidedControlsOnly() {
    const el = document.getElementById('cs-guided-slot');
    if (el) el.innerHTML = renderGuidedBarHtml();
  }

  function renderDockOnly() {
    const el = document.getElementById('cs-dock-slot');
    if (el) el.innerHTML = renderDockHtml();
  }

  function resetOverlayScroll() {
    const apply = () => {
      const overlay = getOverlay();
      const root = getRoot();
      if (overlay) {
        overlay.scrollTop = 0;
        if (typeof overlay.scrollTo === 'function') {
          try { overlay.scrollTo(0, 0); } catch {}
        }
      }
      if (root) {
        root.scrollTop = 0;
        if (typeof root.scrollTo === 'function') {
          try { root.scrollTo(0, 0); } catch {}
        }
      }
    };
    apply();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(apply);
    }
  }

  function renderAll() {
    const root = getRoot();
    if (!root) return;
    const stageChanged = state.lastRenderedStage !== state.stage;
    state.lastRenderedStage = state.stage;

    let body = '';
    if (state.stage === 'setup') body = renderSetupHtml();
    else if (state.stage === 'ringing') body = renderRingingHtml();
    else if (state.stage === 'active') body = renderActiveHtml();
    else body = renderReportHtml();

    root.innerHTML = `${renderTopBarHtml()}${body}`;
    if (stageChanged) {
      resetOverlayScroll();
    }
    if (state.stage === 'active') {
      const tr = document.getElementById('cs-transcript');
      if (tr) tr.scrollTop = tr.scrollHeight;
    }
  }

  // ---- Event Delegation ----
  let bound = false;
  function ensureEventsBound() {
    if (bound) return;
    const root = getRoot();
    if (!root) return;
    bound = true;

    root.addEventListener('click', (e) => {
      const personaBtn = e.target.closest('[data-cs-persona]');
      if (personaBtn) {
        state.personaId = personaBtn.dataset.csPersona;
        renderAll();
        return;
      }

      const diffBtn = e.target.closest('[data-cs-diff]');
      if (diffBtn && DIFFICULTIES[diffBtn.dataset.csDiff]) {
        state.difficulty = diffBtn.dataset.csDiff;
        state.subtitleMode = DIFFICULTIES[state.difficulty].defaultSubs;
        persistCallPrefs();
        renderAll();
        return;
      }

      const modeBtn = e.target.closest('[data-cs-mode]');
      if (modeBtn) {
        const chosen = modeBtn.dataset.csMode;
        if (chosen === 'live' && !getGeminiKey()) {
          state.unlockDrawerOpen = true;
          showToast('Add your free Gemini key below to unlock Live Voice AI!', 'info');
          renderAll();
          const inp = document.getElementById('cs-inline-key-input');
          if (inp) inp.focus();
          return;
        }
        state.callMode = chosen;
        renderAll();
        return;
      }

      const subBtn = e.target.closest('[data-cs-submode]');
      if (subBtn) {
        state.subtitleMode = subBtn.dataset.csSubmode;
        persistCallPrefs();
        renderAll();
        return;
      }

      const peekBubble = e.target.closest('[data-cs-peek-msg]');
      if (peekBubble) {
        const msg = state.transcript.find((m) => m.id === peekBubble.dataset.csPeekMsg);
        if (msg) {
          msg.revealed = !msg.revealed;
          renderTranscriptOnly();
        }
        return;
      }

      const whisperBtn = e.target.closest('[data-cs-whisper]');
      if (whisperBtn) {
        playWhisperChip(Number(whisperBtn.dataset.csWhisper), whisperBtn);
        return;
      }

      const saveOne = e.target.closest('[data-cs-save-phrase]');
      if (saveOne && state.reportData) {
        const idx = Number(saveOne.dataset.csSavePhrase);
        const p = (state.reportData.phrases_learned || [])[idx];
        if (p && savePhrasesToDeck([p])) {
          state.savedPhraseIds.add(idx);
          showToast(`Saved "${p.romanization}" to My Review Deck!`, 'success');
          renderAll();
        }
        return;
      }

      const actEl = e.target.closest('[data-cs-action]');
      if (!actEl) return;
      const act = actEl.dataset.csAction;

      if (act === 'close') {
        close();
      } else if (act === 'toggle-unlock') {
        state.unlockDrawerOpen = !state.unlockDrawerOpen;
        renderAll();
      } else if (act === 'save-inline-key') {
        const inp = document.getElementById('cs-inline-key-input');
        const val = (inp && inp.value || '').trim();
        if (val.length < 10) {
          showToast('Paste a valid Gemini API key first.', 'info');
          return;
        }
        setGeminiKey(val);
        state.callMode = 'live';
        state.unlockDrawerOpen = false;
        showToast('Gemini key saved! Live Bangkok Voice AI unlocked.', 'success');
        renderAll();
      } else if (act === 'start-call') {
        startCall();
      } else if (act === 'skip-ring') {
        enterActiveStage();
      } else if (act === 'cancel-ring') {
        cleanupMediaAndTimers(false);
        state.stage = 'setup';
        renderAll();
      } else if (act === 'toggle-mute') {
        toggleMute();
      } else if (act === 'toggle-speaker') {
        toggleSpeaker();
      } else if (act === 'toggle-whisper') {
        state.whisperOpen = !state.whisperOpen;
        renderWhisperOnly();
        const dockBtn = document.querySelector('.cs-dock-btn[data-cs-action="toggle-whisper"]');
        if (dockBtn) dockBtn.classList.toggle('is-active', state.whisperOpen);
        if (state.whisperOpen) {
          requestAnimationFrame(() => {
            const slot = document.getElementById('cs-whisper-slot');
            if (slot && typeof slot.scrollIntoView === 'function') {
              slot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          });
        }
      } else if (act === 'toggle-echoguard') {
        state.echoGuard = !state.echoGuard;
        persistCallPrefs();
        renderAll();
      } else if (act === 'slower') {
        requestSlowerOrRepeat();
      } else if (act === 'end-call') {
        handleEndCallClick();
      } else if (act === 'reconnect') {
        reconnectLivePreserveState();
      } else if (act === 'keep-alive') {
        sendKeepAlivePing();
      } else if (act === 'switch-guided') {
        startCall('guided');
      } else if (act === 'guided-speak') {
        toggleGuidedSpeak();
      } else if (act === 'guided-said-it') {
        const step = resolveGuidedStep(state.guidedStepIdx);
        if (step) completeGuidedTurn(step.replyThai, true);
      } else if (act === 'save-all-phrases' && state.reportData) {
        const all = state.reportData.phrases_learned || [];
        if (savePhrasesToDeck(all)) {
          all.forEach((_, idx) => state.savedPhraseIds.add(idx));
          showToast(`Saved ${all.length} phrases to "Saved from AI Calls" deck!`, 'success');
          renderAll();
        }
      } else if (act === 'call-again') {
        startCall(state.callMode);
      } else if (act === 'drill-saved') {
        const b = getBridge();
        close();
        if (typeof b.startSession === 'function') {
          b.startSession('mission', 'custom_ai_calls');
        }
      } else if (act === 'back-setup') {
        cleanupMediaAndTimers(false);
        state.stage = 'setup';
        setCallStatus('idle', 'Ready');
        renderAll();
      } else if (act === 'back-setup-unlock') {
        cleanupMediaAndTimers(false);
        state.stage = 'setup';
        state.unlockDrawerOpen = true;
        renderAll();
      }
    });

    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const whisperChip = e.target && e.target.closest ? e.target.closest('[data-cs-whisper]') : null;
      if (whisperChip) {
        e.preventDefault();
        playWhisperChip(Number(whisperChip.dataset.csWhisper), whisperChip);
      }
    });
  }

  // ---- Public API ----
  function open(scenarioIdOrOpts = null) {
    const b = getBridge();
    if (typeof b.stopAudio === 'function') b.stopAudio();

    if (typeof scenarioIdOrOpts === 'string' && PERSONAS.some((p) => p.id === scenarioIdOrOpts)) {
      state.personaId = scenarioIdOrOpts;
    } else if (scenarioIdOrOpts && typeof scenarioIdOrOpts === 'object' && scenarioIdOrOpts.personaId) {
      if (PERSONAS.some((p) => p.id === scenarioIdOrOpts.personaId)) {
        state.personaId = scenarioIdOrOpts.personaId;
      }
    }

    state.callMode = getGeminiKey() ? 'live' : 'guided';
    state.open = true;
    state.stage = 'setup';
    state.lastRenderedStage = null;
    setCallStatus('idle', 'Ready');

    const overlay = getOverlay();
    if (overlay) overlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    ensureEventsBound();
    renderAll();
  }

  function close() {
    cleanupMediaAndTimers(false);
    state.open = false;
    state.stage = 'setup';
    const overlay = getOverlay();
    if (overlay) overlay.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function isOpen() {
    return Boolean(state.open);
  }

  function isActive() {
    return Boolean(state.open && (state.stage === 'ringing' || state.stage === 'active'));
  }

  function refreshKeyState() {
    if (state.open && state.stage === 'setup') {
      state.callMode = getGeminiKey() ? 'live' : 'guided';
      renderAll();
    }
  }

  window.KhrapFlowCallStudio = {
    open,
    close,
    isOpen,
    isActive,
    refreshKeyState,
    getPersonas: () => PERSONAS.slice(),
    getHistory: () => loadJson(CALL_HISTORY_KEY, []),
    getPersonaBestGrades,
  };
})();
