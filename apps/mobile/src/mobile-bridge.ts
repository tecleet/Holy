import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const PACKS_ROOT = 'biblevdawit-packs';
const DEFAULT_REMOTE_DATA_BASE = 'https://holygod-a37e3.web.app';

export interface NativeAuthCredentialResult {
  provider: 'google.com' | 'apple.com';
  idToken: string | null;
  accessToken: string | null;
  nonce?: string | null;
}

export function isNativeCapacitor(): boolean {
  return Capacitor.isNativePlatform();
}

export function getCapacitorPlatform(): 'web' | 'ios' | 'android' {
  const p = Capacitor.getPlatform();
  if (p === 'ios' || p === 'android') return p;
  return 'web';
}

/**
 * Returns the origin to use for on-demand corpus/audio fetches.
 * On native Capacitor (localhost/capacitor://localhost), fetches hit Firebase Hosting
 * where CORP: cross-origin + Access-Control-Allow-Origin: * are enabled on /data/v1/**.
 */
export function getPackRemoteBaseUrl(overrideBaseUrl?: string): string {
  if (overrideBaseUrl) return overrideBaseUrl.replace(/\/+$/, '');
  return isNativeCapacitor() ? DEFAULT_REMOTE_DATA_BASE : '';
}

/**
 * Native Google Sign-In via @capacitor-firebase/authentication.
 * Caller passes the returned idToken/accessToken into Firebase JS `GoogleAuthProvider.credential(...)`
 * + `signInWithCredential(auth, cred)` so WebView popup/ITP blocks never occur.
 */
export async function signInWithGoogleNative(): Promise<NativeAuthCredentialResult> {
  const result = await FirebaseAuthentication.signInWithGoogle();
  return {
    provider: 'google.com',
    idToken: result.credential?.idToken ?? null,
    accessToken: result.credential?.accessToken ?? null
  };
}

/**
 * Native Apple Sign-In via @capacitor-firebase/authentication (required on iOS when offering Google Sign-In).
 */
export async function signInWithAppleNative(): Promise<NativeAuthCredentialResult> {
  const result = await FirebaseAuthentication.signInWithApple();
  return {
    provider: 'apple.com',
    idToken: result.credential?.idToken ?? null,
    accessToken: result.credential?.accessToken ?? null,
    nonce: result.credential?.nonce ?? null
  };
}

export async function signOutNative(): Promise<void> {
  if (!isNativeCapacitor()) return;
  await FirebaseAuthentication.signOut();
}

/**
 * Toggle screen wake-lock during prayer or continuous audio playback.
 * Uses native KeepAwake in Capacitor and falls back to the Web Screen Wake Lock API.
 */
export async function setReadingWakeLock(enabled: boolean): Promise<boolean> {
  if (isNativeCapacitor()) {
    try {
      if (enabled) await KeepAwake.keepAwake();
      else await KeepAwake.allowSleep();
      return true;
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
    try {
      if (enabled) {
        await (navigator as Navigator & { wakeLock: { request(t: 'screen'): Promise<unknown> } }).wakeLock.request('screen');
      }
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function normalizePackRelativePath(packId: string, relativePath: string): string {
  const cleanPack = packId.replace(/[^A-Za-z0-9_-]/g, '');
  const cleanRel = relativePath.replace(/^\/+/, '').replace(/\.\.+/g, '');
  if (!cleanPack || !cleanRel) {
    throw new Error(`Invalid offline pack path: ${packId}/${relativePath}`);
  }
  return `${PACKS_ROOT}/${cleanPack}/${cleanRel}`;
}

export async function saveOfflinePackJson(
  packId: string,
  relativePath: string,
  data: unknown
): Promise<string> {
  const filePath = normalizePackRelativePath(packId, relativePath);
  const res = await Filesystem.writeFile({
    path: filePath,
    data: JSON.stringify(data),
    directory: Directory.Data,
    encoding: Encoding.UTF8,
    recursive: true
  });
  return res.uri;
}

export async function readOfflinePackJson<T = unknown>(
  packId: string,
  relativePath: string
): Promise<T | null> {
  const filePath = normalizePackRelativePath(packId, relativePath);
  try {
    const res = await Filesystem.readFile({
      path: filePath,
      directory: Directory.Data,
      encoding: Encoding.UTF8
    });
    if (typeof res.data !== 'string') return null;
    return JSON.parse(res.data) as T;
  } catch {
    return null;
  }
}

export async function saveOfflinePackBinary(
  packId: string,
  relativePath: string,
  base64Payload: string
): Promise<string> {
  const filePath = normalizePackRelativePath(packId, relativePath);
  const res = await Filesystem.writeFile({
    path: filePath,
    data: base64Payload,
    directory: Directory.Data,
    recursive: true
  });
  return res.uri;
}

export async function getOfflinePackPlayableUri(
  packId: string,
  relativePath: string
): Promise<string | null> {
  const filePath = normalizePackRelativePath(packId, relativePath);
  try {
    const { uri } = await Filesystem.getUri({
      path: filePath,
      directory: Directory.Data
    });
    return Capacitor.convertFileSrc(uri);
  } catch {
    return null;
  }
}

export async function deleteOfflinePack(packId: string): Promise<void> {
  const cleanPack = packId.replace(/[^A-Za-z0-9_-]/g, '');
  if (!cleanPack) return;
  try {
    await Filesystem.rmdir({
      path: `${PACKS_ROOT}/${cleanPack}`,
      directory: Directory.Data,
      recursive: true
    });
  } catch {
    // Ignore missing pack directory
  }
}

export async function listOfflinePacks(): Promise<string[]> {
  try {
    const res = await Filesystem.readdir({
      path: PACKS_ROOT,
      directory: Directory.Data
    });
    return res.files.filter((f) => f.type === 'directory').map((f) => f.name);
  } catch {
    return [];
  }
}
