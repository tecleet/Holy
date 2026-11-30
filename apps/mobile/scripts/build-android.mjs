import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, '..');
const androidDir = path.join(mobileDir, 'android');
const task = process.argv[2] || 'assembleDebug';

if (!existsSync(path.join(androidDir, 'gradlew'))) {
  console.error('Android project is not initialized yet. Run `npx cap add android` inside apps/mobile first.');
  process.exit(1);
}

function resolveAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    path.join(os.homedir(), 'Library/Android/sdk'),
    path.join(os.homedir(), 'Android/Sdk')
  ].filter(Boolean);
  return candidates.find((dir) => existsSync(dir));
}

function resolveJdk21() {
  const candidates = [
    '/Users/guest2/Library/Java/JavaVirtualMachines/jbr-21.0.11/Contents/Home',
    process.env.JAVA_HOME
  ].filter(Boolean);

  if (process.platform === 'darwin') {
    try {
      const home21 = execFileSync('/usr/libexec/java_home', ['-v', '21'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim();
      if (home21) candidates.unshift(home21);
    } catch {
      // Fallback to other candidates if JDK 21 is not registered with java_home
    }
  }
  return candidates.find((dir) => existsSync(dir));
}

const androidSdk = resolveAndroidSdk();
if (!androidSdk) {
  console.error('Android SDK not found. Set ANDROID_HOME or install SDK at ~/Library/Android/sdk.');
  process.exit(1);
}

const localPropsPath = path.join(androidDir, 'local.properties');
if (!existsSync(localPropsPath)) {
  writeFileSync(localPropsPath, `sdk.dir=${androidSdk.replace(/\\/g, '\\\\')}\n`, 'utf8');
}

const javaHome = resolveJdk21();
const env = {
  ...process.env,
  ANDROID_HOME: androidSdk,
  ANDROID_SDK_ROOT: androidSdk,
  ...(javaHome ? { JAVA_HOME: javaHome, PATH: `${path.join(javaHome, 'bin')}:${process.env.PATH ?? ''}` } : {})
};

console.log(`[mobile:android] Running ./gradlew ${task} (ANDROID_HOME=${androidSdk}, JAVA_HOME=${env.JAVA_HOME ?? 'default'})`);
const result = spawnSync('./gradlew', [task, '--no-daemon'], {
  cwd: androidDir,
  env,
  stdio: 'inherit'
});

process.exit(result.status ?? 1);
