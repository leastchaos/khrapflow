/**
 * KhrapFlow — Firebase Google Sign-In & Cloud Firestore Auto-Sync (ES Module)
 *
 * Strictly personal single-owner database (khrapflow-thai, asia-southeast1):
 *   - /users/{uid}/khrapflow/state           (progress, cards, streak, custom missions, settings)
 *   - /users/{uid}/khrapflow/private_config  (personal Gemini API key, owner-only Firestore rules)
 *
 * Gracefully degrades offline (e.g. flights) — localStorage stays authoritative locally and
 * smart-merges automatically on reconnect.
 */

const FIREBASE_SDK_VERSION = '11.6.0';
const ALLOWED_OWNER_EMAIL = 'leastchaos@gmail.com';

// Public Firebase Web client config (identifies project khrapflow-thai; access is strictly
// enforced server-side by Cloud Firestore Security Rules for verified leastchaos@gmail.com).
const FIREBASE_CONFIG = {
  projectId: 'khrapflow-thai',
  appId: '1:1082727401627:web:612cbf93762e1c492c5e3e',
  storageBucket: 'khrapflow-thai.firebasestorage.app',
  apiKey: 'AIzaSyAxoUMxHoWx5aFKev4I-phTttUoOOKspgc',
  authDomain: 'khrapflow-thai.firebaseapp.com',
  messagingSenderId: '1082727401627',
};

let sdkReady = false;
let fbAuth = null;
let fbDb = null;
let fbMod = null;
let currentUser = null;
let syncState = 'signed_out'; // signed_out | signing_in | syncing | synced | offline | error
let syncError = '';
let lastSyncedAt = '';
let pushTimer = null;
let dirty = false;
let unsubscribeSnapshot = null;
let applyingRemote = false;

function stripUndefined(obj) {
  return JSON.parse(JSON.stringify(obj === undefined ? null : obj));
}

function serializeCustomMissionsList(customObj) {
  if (Array.isArray(customObj)) return customObj.slice(0, 100);
  const modules = (customObj && Array.isArray(customObj.modules)) ? customObj.modules : [];
  const phrases = (customObj && Array.isArray(customObj.phrases)) ? customObj.phrases : [];
  const byMod = new Map();
  for (const m of modules) {
    if (m && m.id) byMod.set(m.id, { ...m, phrases: [] });
  }
  for (const p of phrases) {
    if (!p || !p.module_id) continue;
    if (!byMod.has(p.module_id)) {
      byMod.set(p.module_id, { id: p.module_id, title: p.module_id, phrases: [] });
    }
    byMod.get(p.module_id).phrases.push(p);
  }
  return Array.from(byMod.values()).slice(0, 100);
}

function deserializeCustomMissionsList(raw) {
  if (raw && !Array.isArray(raw) && Array.isArray(raw.modules)) {
    return {
      modules: raw.modules,
      phrases: Array.isArray(raw.phrases) ? raw.phrases : [],
    };
  }
  if (!Array.isArray(raw)) return { modules: [], phrases: [] };
  const modules = [];
  const phrases = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const { phrases: modPhrases, ...modMeta } = item;
    if (modMeta.id) modules.push(modMeta);
    if (Array.isArray(modPhrases)) {
      for (const p of modPhrases) {
        if (p && p.id) phrases.push(p);
      }
    }
  }
  return { modules, phrases };
}

function buildValidFirestoreStateDoc(payload) {
  const dailyCounts = (payload && payload.daily_counts && typeof payload.daily_counts === 'object')
    ? payload.daily_counts
    : {};
  const activityDates = Array.from(
    new Set(
      [
        ...(Array.isArray(payload && payload.activity_dates) ? payload.activity_dates : []),
        ...Object.keys(dailyCounts),
        ...(payload && payload.last_active_date ? [payload.last_active_date] : []),
      ].filter((d) => typeof d === 'string' && d.length >= 8 && d.length <= 32)
    )
  ).sort().slice(-4000);

  let lastActive = (payload && typeof payload.last_active_date === 'string' && payload.last_active_date.trim())
    ? payload.last_active_date.trim().slice(0, 32)
    : (activityDates.length ? activityDates[activityDates.length - 1] : null);
  if (lastActive && !/^\d{4}-\d{2}-\d{2}/.test(lastActive)) {
    lastActive = null;
  }

  const streakInt = Math.max(0, Math.min(36500, Math.floor(Number(payload && payload.streak_days) || 0)));
  const cardsObj = (payload && payload.cards && typeof payload.cards === 'object') ? payload.cards : {};
  const settingsObj = (payload && payload.settings && typeof payload.settings === 'object') ? payload.settings : {};

  return stripUndefined({
    version: 1,
    streak_days: streakInt,
    last_active_date: lastActive,
    activity_dates: activityDates,
    daily_counts: dailyCounts,
    custom_missions: serializeCustomMissionsList(payload && payload.custom_missions),
    cards: cardsObj,
    settings: settingsObj,
    updated_at: new Date().toISOString(),
  });
}

function getBridge() {
  return window.__khrapflowBridge || null;
}

function notifyUI() {
  const bridge = getBridge();
  const status = getStatus();

  const statusPill = document.getElementById('fb-sync-status');
  const metaLine = document.getElementById('fb-sync-meta');
  const userRow = document.getElementById('fb-user-row');
  const userEmailEl = document.getElementById('fb-user-email');
  const userAvatarEl = document.getElementById('fb-user-avatar');
  const btnSignIn = document.getElementById('btn-fb-signin');
  const btnSyncNow = document.getElementById('btn-fb-sync-now');
  const btnSignOut = document.getElementById('btn-fb-signout');

  if (statusPill) {
    statusPill.classList.toggle('configured', Boolean(status.signedIn && status.state !== 'offline' && status.state !== 'error'));
    if (status.state === 'signing_in') statusPill.textContent = 'Signing in…';
    else if (status.state === 'syncing') statusPill.textContent = 'Syncing…';
    else if (status.signedIn && status.state === 'offline') statusPill.textContent = 'Offline';
    else if (status.signedIn && status.state === 'error') statusPill.textContent = 'Sync error';
    else if (status.signedIn) statusPill.textContent = 'Google Synced';
    else statusPill.textContent = 'Not signed in';
  }

  if (userRow) userRow.classList.toggle('hidden', !status.signedIn);
  if (userEmailEl && status.email) userEmailEl.textContent = status.email;
  if (userAvatarEl) {
    if (status.photoURL) {
      userAvatarEl.src = status.photoURL;
      userAvatarEl.classList.remove('hidden');
    } else {
      userAvatarEl.classList.add('hidden');
    }
  }

  if (btnSignIn) {
    btnSignIn.classList.toggle('hidden', status.signedIn);
    btnSignIn.disabled = status.state === 'signing_in';
  }
  if (btnSyncNow) btnSyncNow.classList.toggle('hidden', !status.signedIn);
  if (btnSignOut) btnSignOut.classList.toggle('hidden', !status.signedIn);

  if (metaLine) {
    if (status.error) {
      metaLine.textContent = status.error;
      metaLine.classList.remove('hidden');
      metaLine.classList.add('sync-meta-error');
    } else if (status.signedIn && status.lastSyncedAt) {
      const ts = new Date(status.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      metaLine.textContent = `Auto-syncing progress, settings & Gemini key · Last synced ${ts}`;
      metaLine.classList.remove('hidden', 'sync-meta-error');
    } else if (status.signedIn) {
      metaLine.textContent = 'Connected to khrapflow-thai Firestore · Auto-sync active';
      metaLine.classList.remove('hidden', 'sync-meta-error');
    } else {
      metaLine.classList.add('hidden');
    }
  }

  if (bridge && typeof bridge.onFirebaseStatusChange === 'function') {
    bridge.onFirebaseStatusChange(status);
  }
}

function getStatus() {
  return {
    sdkReady,
    signedIn: Boolean(currentUser),
    email: currentUser ? (currentUser.email || '') : '',
    displayName: currentUser ? (currentUser.displayName || '') : '',
    photoURL: currentUser ? (currentUser.photoURL || '') : '',
    uid: currentUser ? currentUser.uid : '',
    state: syncState,
    error: syncError,
    lastSyncedAt,
  };
}

async function ensureSdkLoaded() {
  if (sdkReady && fbAuth && fbDb && fbMod) return true;
  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`),
    ]);
    const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(FIREBASE_CONFIG);
    fbAuth = authMod.getAuth(app);
    fbDb = fsMod.getFirestore(app);
    fbMod = { ...authMod, ...fsMod };
    sdkReady = true;
    return true;
  } catch (err) {
    sdkReady = false;
    if (!navigator.onLine) {
      syncState = 'offline';
      syncError = 'Offline mode — Google Sign-In will connect automatically when back online.';
    } else {
      syncState = 'error';
      syncError = 'Could not load Firebase SDK (check connection).';
    }
    notifyUI();
    return false;
  }
}

function docRefsForUser(uid) {
  return {
    stateRef: fbMod.doc(fbDb, 'users', uid, 'khrapflow', 'state'),
    privateRef: fbMod.doc(fbDb, 'users', uid, 'khrapflow', 'private_config'),
  };
}

async function pullAndMergeAll(pushIfLocalNewer = true) {
  if (!currentUser || !fbDb || !fbMod) return false;
  const bridge = getBridge();
  if (!bridge) return false;

  syncState = 'syncing';
  syncError = '';
  notifyUI();

  try {
    const { stateRef, privateRef } = docRefsForUser(currentUser.uid);
    const [stateSnap, privateSnap] = await Promise.all([
      fbMod.getDoc(stateRef),
      fbMod.getDoc(privateRef),
    ]);

    // 1. Progress, custom missions, and settings
    let shouldPushState = false;
    if (stateSnap.exists()) {
      const remoteData = stateSnap.data() || {};
      const normalizedRemote = {
        ...remoteData,
        custom_missions: deserializeCustomMissionsList(remoteData.custom_missions),
      };
      applyingRemote = true;
      try {
        const res = await bridge.applyRemoteState(normalizedRemote);
        shouldPushState = Boolean(pushIfLocalNewer && res && res.localHadNewer);
      } finally {
        applyingRemote = false;
      }
    } else {
      shouldPushState = true;
    }

    if (shouldPushState) {
      const localPayload = bridge.buildLocalPayload();
      const docData = buildValidFirestoreStateDoc(localPayload);
      await fbMod.setDoc(stateRef, docData);
    }

    // 2. Private Gemini API key sync (auto-fill on new devices, or seed from PC on first sign-in!)
    const localKey = (bridge.getGeminiKey && bridge.getGeminiKey()) || '';
    const remoteKey = privateSnap.exists() ? String((privateSnap.data() || {}).gemini_api_key || '').trim() : '';

    if (remoteKey && remoteKey !== localKey) {
      bridge.applyRemoteGeminiKey(remoteKey);
      if (bridge.showToast) bridge.showToast('Gemini AI key auto-filled from your Google account.', 'success');
    } else if (localKey && !remoteKey) {
      await fbMod.setDoc(privateRef, {
        gemini_api_key: localKey.slice(0, 256),
        updated_at: new Date().toISOString(),
      });
    }

    dirty = false;
    syncState = 'synced';
    lastSyncedAt = new Date().toISOString();
    syncError = '';
    notifyUI();
    return true;
  } catch (err) {
    const code = (err && err.code) || '';
    if (code === 'permission-denied') {
      syncState = 'error';
      syncError = `Access restricted to ${ALLOWED_OWNER_EMAIL}. Sign in with your owner Google account.`;
    } else if (!navigator.onLine || code === 'unavailable') {
      syncState = 'offline';
      syncError = 'Offline — changes saved locally and will sync automatically when online.';
    } else {
      syncState = 'error';
      syncError = (err && err.message) ? err.message : 'Firebase sync failed.';
    }
    notifyUI();
    return false;
  }
}

async function pushStateNow() {
  if (!currentUser || !fbDb || !fbMod || applyingRemote) return false;
  const bridge = getBridge();
  if (!bridge) return false;

  syncState = 'syncing';
  syncError = '';
  notifyUI();

  try {
    const { stateRef } = docRefsForUser(currentUser.uid);
    const localPayload = bridge.buildLocalPayload();
    const docData = buildValidFirestoreStateDoc(localPayload);
    await fbMod.setDoc(stateRef, docData);
    dirty = false;
    syncState = 'synced';
    lastSyncedAt = new Date().toISOString();
    notifyUI();
    return true;
  } catch (err) {
    syncState = !navigator.onLine ? 'offline' : 'error';
    syncError = (err && err.message) || 'Could not push progress to Firestore.';
    notifyUI();
    return false;
  }
}

function schedulePush() {
  if (!currentUser || applyingRemote) return;
  dirty = true;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    if (dirty && currentUser) pushStateNow();
  }, 1200);
}

function flushPush() {
  if (pushTimer) {
    clearTimeout(pushTimer);
    pushTimer = null;
  }
  if (dirty && currentUser) {
    pushStateNow();
  }
}

async function syncGeminiKey(keyVal) {
  if (!currentUser || !fbDb || !fbMod) return false;
  try {
    const { privateRef } = docRefsForUser(currentUser.uid);
    await fbMod.setDoc(privateRef, {
      gemini_api_key: String(keyVal || '').trim().slice(0, 256),
      updated_at: new Date().toISOString(),
    });
    lastSyncedAt = new Date().toISOString();
    notifyUI();
    return true;
  } catch {
    return false;
  }
}

function attachRealtimeListener(uid) {
  if (unsubscribeSnapshot) {
    unsubscribeSnapshot();
    unsubscribeSnapshot = null;
  }
  if (!fbDb || !fbMod) return;
  const { stateRef } = docRefsForUser(uid);
  unsubscribeSnapshot = fbMod.onSnapshot(
    stateRef,
    async (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const bridge = getBridge();
      if (!bridge) return;
      const remoteData = snap.data() || {};
      const normalizedRemote = {
        ...remoteData,
        custom_missions: deserializeCustomMissionsList(remoteData.custom_missions),
      };
      applyingRemote = true;
      try {
        await bridge.applyRemoteState(normalizedRemote);
      } finally {
        applyingRemote = false;
      }
      syncState = 'synced';
      lastSyncedAt = new Date().toISOString();
      notifyUI();
    },
    () => {
      // Ignore transient listener errors while offline
    }
  );
}

async function signInWithGoogle() {
  const bridge = getBridge();
  syncState = 'signing_in';
  syncError = '';
  notifyUI();

  const ok = await ensureSdkLoaded();
  if (!ok) return false;

  const provider = new fbMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await fbMod.signInWithPopup(fbAuth, provider);
    return true;
  } catch (err) {
    const code = (err && err.code) || '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      try {
        await fbMod.signInWithRedirect(fbAuth, provider);
        return true;
      } catch (rErr) {
        syncState = 'error';
        syncError = (rErr && rErr.message) || 'Google Sign-In redirect failed.';
        notifyUI();
        return false;
      }
    }
    if (code === 'auth/unauthorized-domain') {
      syncState = 'error';
      syncError = `Domain "${location.hostname}" not authorized yet — open https://khrapflow-thai.web.app or add it in Firebase Auth Authorized Domains.`;
    } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      syncState = 'signed_out';
      syncError = '';
    } else {
      syncState = 'error';
      syncError = (err && err.message) || 'Google Sign-In failed.';
    }
    notifyUI();
    if (syncError && bridge && bridge.showToast) bridge.showToast(syncError, 'error');
    return false;
  }
}

async function signOutGoogle() {
  const bridge = getBridge();
  if (unsubscribeSnapshot) {
    unsubscribeSnapshot();
    unsubscribeSnapshot = null;
  }
  if (fbAuth && fbMod) {
    try {
      await fbMod.signOut(fbAuth);
    } catch {}
  }
  currentUser = null;
  dirty = false;
  syncState = 'signed_out';
  syncError = '';
  notifyUI();
  if (bridge && bridge.showToast) bridge.showToast('Signed out of Google Sync. Local progress stays saved.', 'info');
}

function bindFirebaseButtons() {
  const btnSignIn = document.getElementById('btn-fb-signin');
  const btnSyncNow = document.getElementById('btn-fb-sync-now');
  const btnSignOut = document.getElementById('btn-fb-signout');

  if (btnSignIn) btnSignIn.addEventListener('click', () => signInWithGoogle());
  if (btnSyncNow) btnSyncNow.addEventListener('click', async () => {
    const ok = await pullAndMergeAll(true);
    const bridge = getBridge();
    if (ok && bridge && bridge.showToast) bridge.showToast('Google Cloud sync up to date!', 'success');
  });
  if (btnSignOut) btnSignOut.addEventListener('click', () => signOutGoogle());
}

async function bootFirebaseSync() {
  bindFirebaseButtons();
  notifyUI();

  if (!navigator.onLine) {
    syncState = 'offline';
    notifyUI();
    window.addEventListener('online', () => bootFirebaseSync(), { once: true });
    return;
  }

  const ok = await ensureSdkLoaded();
  if (!ok) return;

  try {
    await fbMod.getRedirectResult(fbAuth);
  } catch (err) {
    if (err && err.code && err.code !== 'auth/no-auth-event') {
      syncState = 'error';
      syncError = err.message || 'Sign-in redirect failed.';
      notifyUI();
    }
  }

  fbMod.onAuthStateChanged(fbAuth, async (user) => {
    if (user) {
      currentUser = user;
      if (user.email && user.email.toLowerCase() !== ALLOWED_OWNER_EMAIL) {
        syncState = 'error';
        syncError = `Signed in as ${user.email}, but this personal DB is locked to ${ALLOWED_OWNER_EMAIL}.`;
        notifyUI();
        return;
      }
      await pullAndMergeAll(true);
      attachRealtimeListener(user.uid);
    } else {
      currentUser = null;
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      if (syncState !== 'error') syncState = 'signed_out';
      notifyUI();
    }
  });
}

window.KhrapFlowFirebase = {
  signInWithGoogle,
  signOutGoogle,
  schedulePush,
  flushPush,
  syncGeminiKey,
  pullAndMergeAll,
  getStatus,
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => bootFirebaseSync());
} else {
  bootFirebaseSync();
}
