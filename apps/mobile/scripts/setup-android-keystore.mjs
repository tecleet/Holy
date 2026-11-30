import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const androidDir = path.resolve(__dirname, '../android');
const keystoreFilename = 'upload-keystore.jks';
const keystorePath = path.join(androidDir, keystoreFilename);
const propsPath = path.join(androidDir, 'keystore.properties');
const alias = process.env.ANDROID_KEY_ALIAS || 'biblevdawit-upload';

if (!existsSync(androidDir)) {
  console.error('Android directory not found. Initialize Android first.');
  process.exit(1);
}

if (existsSync(keystorePath) && existsSync(propsPath)) {
  console.log(`[mobile:keystore] Existing keystore found at ${keystorePath}`);
} else {
  const password = process.env.ANDROID_KEYSTORE_PASSWORD || randomBytes(24).toString('base64url');
  const dname =
    process.env.ANDROID_KEY_DNAME ||
    'CN=BIBLEVDAWIT, OU=EOTC Tech, O=Tecleet, L=Addis Ababa, S=AA, C=ET';

  execFileSync(
    'keytool',
    [
      '-genkeypair',
      '-v',
      '-keystore',
      keystorePath,
      '-alias',
      alias,
      '-keyalg',
      'RSA',
      '-keysize',
      '2048',
      '-validity',
      '10000',
      '-storepass',
      password,
      '-keypass',
      password,
      '-dname',
      dname
    ],
    { stdio: 'inherit' }
  );

  writeFileSync(
    propsPath,
    `storeFile=${keystoreFilename}\nstorePassword=${password}\nkeyAlias=${alias}\nkeyPassword=${password}\n`,
    'utf8'
  );
  chmodSync(keystorePath, 0o600);
  chmodSync(propsPath, 0o600);
  console.log(`[mobile:keystore] Generated gitignored upload keystore: ${keystorePath}`);
  console.log(`[mobile:keystore] Wrote gitignored Gradle config: ${propsPath}`);
}

const listOut = execFileSync(
  'keytool',
  ['-list', '-v', '-keystore', keystorePath, '-alias', alias, '-storepass', process.env.ANDROID_KEYSTORE_PASSWORD || (() => {
    // Parse storePassword cleanly from existing keystore.properties when re-running
    return execFileSync('sh', ['-c', `grep '^storePassword=' "${propsPath}" | cut -d= -f2-`], { encoding: 'utf8' }).trim();
  })()],
  { encoding: 'utf8' }
);

const sha1 = listOut.match(/SHA1:\s*([0-9A-Fa-f:]+)/)?.[1] ?? '';
const sha256 = listOut.match(/SHA256:\s*([0-9A-Fa-f:]+)/)?.[1] ?? '';
console.log('[mobile:keystore] Certificate SHA-1  :', sha1);
console.log('[mobile:keystore] Certificate SHA-256:', sha256);
console.log('[mobile:keystore] Next:');
console.log('  - Register SHA-1/SHA-256 in Firebase Android app (`apps:android:sha:create`) for native Google Sign-In.');
console.log('  - Back up upload-keystore.jks + keystore.properties safely offline before Play Store upload.');
