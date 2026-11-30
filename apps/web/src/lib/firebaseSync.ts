import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type Auth,
  type User
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  type Firestore
} from 'firebase/firestore';
import { FIRESTORE_LIMITS, type CanonMode, type LangCode, type ThemePreference } from '@biblevdawit/core';
import type { LocalBookmark, LocalHighlight, LocalNote, LocalPrefs } from './db';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.authDomain
);

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

function ensureFirebase(): { app: FirebaseApp; auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured) return null;
  try {
    if (!cachedApp) {
      cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    }
    if (!cachedAuth) {
      cachedAuth = getAuth(cachedApp);
    }
    if (!cachedDb) {
      cachedDb = initializeFirestore(cachedApp, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      });
    }
    return { app: cachedApp, auth: cachedAuth, db: cachedDb };
  } catch {
    return null;
  }
}

export interface SyncUserSummary {
  uid: string;
  displayName: string | null;
  email: string | null;
  isAnonymous: boolean;
}

export function subscribeAuthState(cb: (user: SyncUserSummary | null) => void): () => void {
  const ctx = ensureFirebase();
  if (!ctx) {
    cb(null);
    return () => {};
  }
  return onAuthStateChanged(ctx.auth, (user: User | null) => {
    if (!user) {
      cb(null);
      return;
    }
    cb({
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      isAnonymous: user.isAnonymous
    });
  });
}

export async function signInGuestSync(): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  await signInAnonymously(ctx.auth);
}

export async function signInWithGoogleSync(): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  // Inside Capacitor WebViews, native bridge handles Google Auth when present
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    throw new Error('Use native Google Sign-In in the mobile app shell.');
  }
  const provider = new GoogleAuthProvider();
  await signInWithPopup(ctx.auth, provider);
}

export async function signOutSync(): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  await signOut(ctx.auth);
}

function validCanonId(id: string): boolean {
  return FIRESTORE_LIMITS.CANON_ID_RE.test(id);
}

export async function pushUserPrefsToCloud(uid: string, prefs: LocalPrefs): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx || !validCanonId(prefs.lastRead.canonId)) return;

  const preferredLangs: LangCode[] =
    prefs.displayMode === 'en'
      ? ['en']
      : prefs.displayMode === 'am'
        ? ['am']
        : prefs.displayMode === 'gez'
          ? ['gez']
          : prefs.displayMode === '2col'
            ? [...prefs.parallelPair]
            : ['gez', 'am', 'en'];

  const canonMode: CanonMode = prefs.canonMode;
  const theme: ThemePreference = prefs.theme;
  const fontScale = Math.min(
    FIRESTORE_LIMITS.MAX_FONT_SCALE,
    Math.max(FIRESTORE_LIMITS.MIN_FONT_SCALE, prefs.fontScale)
  );

  await setDoc(
    doc(ctx.db, 'users', uid),
    {
      uid,
      preferredLangs,
      canonMode,
      theme,
      fontScale,
      rubricRed: prefs.rubricRed,
      lastRead: {
        canonId: prefs.lastRead.canonId,
        chapter: Math.min(FIRESTORE_LIMITS.MAX_CHAPTER, Math.max(1, prefs.lastRead.chapter)),
        verse: Math.min(FIRESTORE_LIMITS.MAX_VERSE, Math.max(1, prefs.lastRead.verse))
      },
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

export async function pushBookmarkToCloud(uid: string, item: LocalBookmark): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx || !validCanonId(item.canonId)) return;
  await setDoc(doc(ctx.db, 'users', uid, 'bookmarks', item.id), {
    uid,
    canonId: item.canonId,
    chapter: Math.min(FIRESTORE_LIMITS.MAX_CHAPTER, Math.max(1, item.chapter)),
    verseStart: Math.min(FIRESTORE_LIMITS.MAX_VERSE, Math.max(1, item.verseStart)),
    ...(item.verseEnd
      ? { verseEnd: Math.min(FIRESTORE_LIMITS.MAX_VERSE, Math.max(item.verseStart, item.verseEnd)) }
      : {}),
    lang: item.lang,
    label: (item.label ?? '').slice(0, FIRESTORE_LIMITS.MAX_BOOKMARK_LABEL),
    color: item.color,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function deleteBookmarkFromCloud(uid: string, id: string): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  await deleteDoc(doc(ctx.db, 'users', uid, 'bookmarks', id));
}

export async function pushHighlightToCloud(uid: string, item: LocalHighlight): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx || !validCanonId(item.canonId)) return;
  await setDoc(doc(ctx.db, 'users', uid, 'highlights', item.id), {
    uid,
    canonId: item.canonId,
    chapter: Math.min(FIRESTORE_LIMITS.MAX_CHAPTER, Math.max(1, item.chapter)),
    verse: Math.min(FIRESTORE_LIMITS.MAX_VERSE, Math.max(1, item.verse)),
    lang: item.lang,
    palette: item.palette,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export async function deleteHighlightFromCloud(uid: string, id: string): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx) return;
  await deleteDoc(doc(ctx.db, 'users', uid, 'highlights', id));
}

export async function pushNoteToCloud(uid: string, item: LocalNote): Promise<void> {
  const ctx = ensureFirebase();
  if (!ctx || !validCanonId(item.canonId)) return;
  const trimmedBody = item.body.trim().slice(0, FIRESTORE_LIMITS.MAX_NOTE_BODY);
  if (!trimmedBody) return;
  await setDoc(doc(ctx.db, 'users', uid, 'notes', item.id), {
    uid,
    canonId: item.canonId,
    chapter: Math.min(FIRESTORE_LIMITS.MAX_CHAPTER, Math.max(1, item.chapter)),
    verseStart: Math.min(FIRESTORE_LIMITS.MAX_VERSE, Math.max(1, item.verseStart)),
    ...(item.verseEnd
      ? { verseEnd: Math.min(FIRESTORE_LIMITS.MAX_VERSE, Math.max(item.verseStart, item.verseEnd)) }
      : {}),
    title: (item.title ?? '').slice(0, FIRESTORE_LIMITS.MAX_NOTE_TITLE),
    body: trimmedBody,
    tags: item.tags.slice(0, FIRESTORE_LIMITS.MAX_TAGS).map((t) => t.slice(0, FIRESTORE_LIMITS.MAX_TAG_LEN)),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export function subscribeUserBookmarks(
  uid: string,
  onData: (items: LocalBookmark[]) => void
): () => void {
  const ctx = ensureFirebase();
  if (!ctx) return () => {};
  return onSnapshot(collection(ctx.db, 'users', uid, 'bookmarks'), (snap) => {
    const out: LocalBookmark[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (typeof d.canonId === 'string' && typeof d.chapter === 'number') {
        out.push({
          id: docSnap.id,
          canonId: d.canonId,
          chapter: d.chapter,
          verseStart: Number(d.verseStart ?? 1),
          ...(typeof d.verseEnd === 'number' ? { verseEnd: d.verseEnd } : {}),
          lang: (d.lang as LangCode) ?? 'en',
          label: typeof d.label === 'string' ? d.label : undefined,
          color: (d.color as LocalBookmark['color']) ?? 'gold',
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
      }
    });
    onData(out);
  });
}
