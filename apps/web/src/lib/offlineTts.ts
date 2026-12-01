/**
 * Client-side offline speech synthesizer powered by `espeak-ng` WebAssembly.
 * Enables spoken Amharic (`-v am`) and fallback English (`-v en-us`) playback
 * on macOS, Linux, iOS, and Android browsers that lack a native OS Amharic voice.
 */

interface ESpeakNgModule {
  FS: {
    readFile: (path: string) => Uint8Array;
  };
}

type ESpeakNgFactory = (options: Record<string, unknown>) => Promise<ESpeakNgModule>;

const ESPEAK_JS_URL = '/vendor/espeak-ng/espeak-ng.js';
const ESPEAK_WASM_URL = '/vendor/espeak-ng/espeak-ng.wasm';

let factoryPromise: Promise<ESpeakNgFactory> | null = null;
let wasmModulePromise: Promise<WebAssembly.Module> | null = null;

async function loadESpeakFactory(): Promise<ESpeakNgFactory> {
  if (!factoryPromise) {
    factoryPromise = import(/* @vite-ignore */ ESPEAK_JS_URL)
      .then((mod: { default?: ESpeakNgFactory }) => {
        if (!mod?.default) {
          throw new Error('Offline voice module did not export ESpeakNG.');
        }
        return mod.default;
      })
      .catch((err) => {
        factoryPromise = null;
        throw err;
      });
  }
  return factoryPromise;
}

async function loadCompiledWasm(): Promise<WebAssembly.Module> {
  if (!wasmModulePromise) {
    wasmModulePromise = fetch(ESPEAK_WASM_URL)
      .then(async (resp) => {
        if (!resp.ok) {
          throw new Error(`Unable to fetch offline voice engine (${resp.status}).`);
        }
        if (typeof WebAssembly.compileStreaming === 'function') {
          try {
            return await WebAssembly.compileStreaming(resp.clone());
          } catch {
            // Fall through to arrayBuffer compile when MIME type isn't application/wasm
          }
        }
        const bytes = await resp.arrayBuffer();
        return WebAssembly.compile(bytes);
      })
      .catch((err) => {
        wasmModulePromise = null;
        throw err;
      });
  }
  return wasmModulePromise;
}

export function isOfflineWasmTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof WebAssembly === 'object' &&
    typeof fetch === 'function' &&
    typeof Blob !== 'undefined'
  );
}

/** Pre-warm offline eSpeak-NG script and WASM module so first chunk starts smoothly. */
export function warmOfflineVoiceEngine(): void {
  if (!isOfflineWasmTtsSupported()) return;
  void loadESpeakFactory().catch(() => undefined);
  void loadCompiledWasm().catch(() => undefined);
}

function normalizeTextForSpeech(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u200B/g, '')
    .replace(/፡፡/g, '. ')
    .replace(/።/g, '. ')
    .replace(/[፤፥]/g, ', ')
    .replace(/፧/g, '? ')
    .replace(/፡/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Synthesize a sentence/paragraph into a WAV ObjectURL (`blob:...`).
 * Caller is responsible for revoking the URL with `URL.revokeObjectURL(url)` once done.
 */
export async function synthesizeOfflineSpeechWavUrl(
  rawText: string,
  lang: 'am' | 'en'
): Promise<string> {
  const cleanText = normalizeTextForSpeech(rawText);
  if (!cleanText) {
    throw new Error('No speakable text found for offline synthesis.');
  }

  const [ESpeakNG, wasmModule] = await Promise.all([loadESpeakFactory(), loadCompiledWasm()]);
  const outPath = '/speech.wav';
  const voiceCode = lang === 'am' ? 'am' : 'en-us';
  const speedWpm = lang === 'am' ? '145' : '165';

  const instance = await ESpeakNG({
    locateFile: (file: string) => `/vendor/espeak-ng/${file}`,
    instantiateWasm: (
      imports: WebAssembly.Imports,
      receiveInstance: (inst: WebAssembly.Instance, mod?: WebAssembly.Module) => void
    ) => {
      void WebAssembly.instantiate(wasmModule, imports).then((inst) => {
        receiveInstance(inst, wasmModule);
      });
      return {};
    },
    arguments: ['-v', voiceCode, '-s', speedWpm, '-p', '48', '-w', outPath, cleanText],
    print: () => undefined,
    printErr: () => undefined
  });

  const wavBytes = instance.FS.readFile(outPath);
  const copy = new Uint8Array(wavBytes.length);
  copy.set(wavBytes);
  const blob = new Blob([copy.buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}
