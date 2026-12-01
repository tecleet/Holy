import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Headphones,
  Music,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Timer,
  X
} from 'lucide-react';
import {
  BEGENA_AMBIENT_TRACK,
  getGeezAudioFallbackPrompt,
  getTodayWorshipSummary,
  resolveNextAudioTarget,
  type AudioTier,
  type AudioTrack,
  type BookAudioPayload,
  type LangCode,
  type Manifest
} from '@biblevdawit/core';
import {
  canSpeakLanguage,
  hasDeviceSpeechVoice,
  resolveUiChapterAudio
} from '../lib/audioTrack';
import { fetchBookAudio, fetchChapter } from '../lib/dataClient';
import type { LocalPrefs } from '../lib/db';
import {
  isOfflineWasmTtsSupported,
  synthesizeOfflineSpeechWavUrl,
  warmOfflineVoiceEngine
} from '../lib/offlineTts';

export type AudioPlayRequest =
  | {
      kind: 'chapter';
      canonId: string;
      chapter: number;
      title: string;
    }
  | {
      kind: 'direct';
      url: string;
      title: string;
      lang: LangCode;
      tier: AudioTier;
      provider: string;
    }
  | {
      kind: 'tts';
      title: string;
      lang: 'en' | 'am';
      chunks: string[];
      fallbackEnChunks?: string[];
      provider?: string;
    };

type SleepTimerMode = 'off' | '15m' | '30m' | 'chapter' | 'dawit';

interface StickyAudioPlayerProps {
  manifest: Manifest | null;
  request: AudioPlayRequest | null;
  prefs: LocalPrefs;
  onUpdatePrefs: (patch: Partial<LocalPrefs>) => void;
  onNavigateChapter: (canonId: string, chapter: number) => void;
  onClose: () => void;
  onAnnounce: (msg: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function splitSpeechChunks(lines: string[], maxLen = 220): string[] {
  const chunks: string[] = [];
  for (const raw of lines) {
    const clean = raw.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    if (clean.length <= maxLen) {
      chunks.push(clean);
      continue;
    }
    let cursor = 0;
    while (cursor < clean.length) {
      let end = Math.min(cursor + maxLen, clean.length);
      if (end < clean.length) {
        const sub = clean.slice(cursor, end);
        const lastBreak = Math.max(
          sub.lastIndexOf('።'),
          sub.lastIndexOf('.'),
          sub.lastIndexOf(';'),
          sub.lastIndexOf('፤'),
          sub.lastIndexOf(','),
          sub.lastIndexOf(' ')
        );
        if (lastBreak > 40) end = cursor + lastBreak + 1;
      }
      const part = clean.slice(cursor, end).trim();
      if (part) chunks.push(part);
      cursor = end;
    }
  }
  return chunks;
}

function pickBestVoice(lang: 'en' | 'am'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const prefix = lang === 'am' ? 'am' : 'en';
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (matching.length === 0) return null;
  if (lang === 'en') {
    const preferred = matching.find((v) =>
      /(daniel|samantha|natural|neural|google us|google uk|alex|karen)/i.test(v.name)
    );
    return preferred ?? matching[0]!;
  }
  return matching[0]!;
}

export function StickyAudioPlayer({
  manifest,
  request,
  prefs,
  onUpdatePrefs,
  onNavigateChapter,
  onClose,
  onAnnounce
}: StickyAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const ttsAudioRef = useRef<HTMLAudioElement>(null);
  const begenaRef = useRef<HTMLAudioElement>(null);
  const speechSessionRef = useRef(0);
  const autoStartKeyRef = useRef('');
  const wasmUrlCacheRef = useRef<Map<number, Promise<string>>>(new Map());
  const wasmResolvedUrlsRef = useRef<string[]>([]);

  const [bookAudio, setBookAudio] = useState<BookAudioPayload | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ttsActive, setTtsActive] = useState(false);
  const [ttsEngine, setTtsEngine] = useState<'browser' | 'wasm' | null>(null);
  const [ttsSynthesizing, setTtsSynthesizing] = useState(false);
  const [ttsChunks, setTtsChunks] = useState<string[]>([]);
  const [ttsIndex, setTtsIndex] = useState(0);
  const [ttsLangActive, setTtsLangActive] = useState<'en' | 'am'>('en');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [sleepMode, setSleepMode] = useState<SleepTimerMode>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [, setVoiceTick] = useState(0);

  const today = useMemo(() => getTodayWorshipSummary(), []);

  useEffect(() => {
    if (isOfflineWasmTtsSupported()) {
      warmOfflineVoiceEngine();
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const onVoices = () => setVoiceTick((t) => t + 1);
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
  }, []);

  // Load chapter audio metadata whenever chapter request changes
  useEffect(() => {
    if (!request || request.kind !== 'chapter') {
      setBookAudio(null);
      setAudioLoading(false);
      return;
    }
    let active = true;
    setAudioLoading(true);
    setAudioError(null);
    void fetchBookAudio(request.canonId)
      .then((payload) => {
        if (active) setBookAudio(payload);
      })
      .catch(() => {
        if (active) setBookAudio(null);
      })
      .finally(() => {
        if (active) setAudioLoading(false);
      });
    return () => {
      active = false;
    };
  }, [request]);

  const chapterAudioResolution = useMemo(() => {
    if (!request || request.kind !== 'chapter') return null;
    return resolveUiChapterAudio(bookAudio, request.chapter, prefs.audioLang);
  }, [request, bookAudio, prefs.audioLang]);

  const resolvedChapter = chapterAudioResolution?.resolved ?? null;

  const activeTrack: AudioTrack | null = useMemo(() => {
    if (!request) return null;
    if (request.kind === 'direct') {
      return {
        lang: request.lang,
        tier: request.tier,
        provider: request.provider,
        title: request.title,
        url: request.url,
        format: 'mp3'
      };
    }
    if (request.kind === 'tts') {
      return {
        lang: request.lang,
        tier: 'tts',
        provider: request.provider ?? 'Browser Read-Aloud',
        title: request.title
      };
    }
    return chapterAudioResolution?.activeTrack ?? null;
  }, [request, chapterAudioResolution]);

  const revokeCachedWasmUrls = useCallback(() => {
    for (const url of wasmResolvedUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    wasmResolvedUrlsRef.current = [];
    wasmUrlCacheRef.current.clear();
  }, []);

  const stopAllSpeech = useCallback(() => {
    speechSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const ttsAudio = ttsAudioRef.current;
    if (ttsAudio) {
      ttsAudio.pause();
      ttsAudio.removeAttribute('src');
    }
    revokeCachedWasmUrls();
    setTtsActive(false);
    setTtsSynthesizing(false);
  }, [revokeCachedWasmUrls]);

  useEffect(() => () => revokeCachedWasmUrls(), [revokeCachedWasmUrls]);

  const handleStep = useCallback(
    (delta: number) => {
      if (!request || request.kind !== 'chapter') return;
      if (delta > 0) {
        const next = resolveNextAudioTarget(manifest, request.canonId, request.chapter);
        if (next) onNavigateChapter(next.canonId, next.chapter);
      } else if (request.chapter > 1) {
        onNavigateChapter(request.canonId, request.chapter - 1);
      }
    },
    [manifest, onNavigateChapter, request]
  );

  const handleTrackEnded = useCallback(() => {
    setPlaying(false);
    setTtsActive(false);
    if (sleepMode === 'chapter') {
      setSleepMode('off');
      return;
    }
    if (
      sleepMode === 'dawit' &&
      request?.kind === 'chapter' &&
      request.canonId === 'PSA' &&
      request.chapter >= today.dawitRange.end
    ) {
      setSleepMode('off');
      onAnnounce("Completed Today's Dawit portion — sleep timer paused");
      return;
    }
    if (prefs.continuousPlay && request?.kind === 'chapter') {
      handleStep(1);
    }
  }, [handleStep, onAnnounce, prefs.continuousPlay, request, sleepMode, today.dawitRange.end]);

  const speakChunkQueue = useCallback(
    (chunks: string[], startIndex: number, lang: 'en' | 'am', forceWasm = false) => {
      if (chunks.length === 0) {
        setAudioError('No readable text available for this selection.');
        return;
      }

      const clampedStart = Math.max(0, Math.min(chunks.length - 1, startIndex));
      const useBrowserSpeech = !forceWasm && hasDeviceSpeechVoice(lang);
      const useWasmSpeech = !useBrowserSpeech && isOfflineWasmTtsSupported();

      if (!useBrowserSpeech && !useWasmSpeech) {
        setAudioError('Speech synthesis is unavailable on this browser.');
        return;
      }

      const sessionId = speechSessionRef.current + 1;
      speechSessionRef.current = sessionId;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (ttsAudioRef.current) {
        ttsAudioRef.current.pause();
      }
      revokeCachedWasmUrls();

      setTtsChunks(chunks);
      setTtsIndex(clampedStart);
      setTtsLangActive(lang);
      setTtsEngine(useWasmSpeech ? 'wasm' : 'browser');
      setTtsActive(true);
      setPlaying(true);
      setAudioError(null);

      if (useWasmSpeech) {
        const getOrSynthChunk = (idx: number): Promise<string> => {
          const existing = wasmUrlCacheRef.current.get(idx);
          if (existing) return existing;
          const p = synthesizeOfflineSpeechWavUrl(chunks[idx]!, lang).then((blobUrl) => {
            if (speechSessionRef.current === sessionId) {
              wasmResolvedUrlsRef.current.push(blobUrl);
            } else {
              URL.revokeObjectURL(blobUrl);
            }
            return blobUrl;
          });
          wasmUrlCacheRef.current.set(idx, p);
          return p;
        };

        const playWasmChunk = async (idx: number) => {
          if (speechSessionRef.current !== sessionId) return;
          if (idx >= chunks.length) {
            handleTrackEnded();
            return;
          }
          setTtsIndex(idx);
          setTtsSynthesizing(true);
          try {
            const url = await getOrSynthChunk(idx);
            if (speechSessionRef.current !== sessionId) return;
            setTtsSynthesizing(false);

            // Pre-synthesize the next segment in background so transitions have zero gap
            if (idx + 1 < chunks.length) {
              void getOrSynthChunk(idx + 1).catch(() => undefined);
            }

            const ttsAudio = ttsAudioRef.current;
            if (!ttsAudio) {
              setTtsActive(false);
              setPlaying(false);
              return;
            }
            ttsAudio.onended = () => {
              if (speechSessionRef.current === sessionId) {
                void playWasmChunk(idx + 1);
              }
            };
            ttsAudio.onerror = () => {
              if (speechSessionRef.current === sessionId) {
                setTtsActive(false);
                setPlaying(false);
                setAudioError('Offline voice playback interrupted.');
              }
            };
            ttsAudio.src = url;
            ttsAudio.playbackRate = prefs.audioRate;
            await ttsAudio.play();
            setPlaying(true);
          } catch (err) {
            if (speechSessionRef.current === sessionId) {
              setTtsSynthesizing(false);
              setTtsActive(false);
              setPlaying(false);
              setAudioError(
                err instanceof Error ? err.message : 'Unable to initialize offline voice engine.'
              );
            }
          }
        };

        void playWasmChunk(clampedStart);
        return;
      }

      const voice = pickBestVoice(lang);
      const speakNext = (idx: number) => {
        if (speechSessionRef.current !== sessionId) return;
        if (idx >= chunks.length) {
          handleTrackEnded();
          return;
        }
        setTtsIndex(idx);
        const utter = new SpeechSynthesisUtterance(chunks[idx]!);
        utter.lang = lang === 'am' ? 'am-ET' : 'en-US';
        if (voice) utter.voice = voice;
        utter.rate = prefs.audioRate;
        const startedAt = performance.now();
        utter.onend = () => {
          if (speechSessionRef.current !== sessionId) return;
          const elapsed = performance.now() - startedAt;
          if (elapsed < 80 && chunks[idx]!.length > 10 && isOfflineWasmTtsSupported()) {
            // Silent/stub browser speechSynthesis detected: fall back cleanly to offline WASM instead of skipping chapter.
            speakChunkQueue(chunks, idx, lang, true);
            return;
          }
          speakNext(idx + 1);
        };
        utter.onerror = () => {
          if (speechSessionRef.current !== sessionId) return;
          if (isOfflineWasmTtsSupported()) {
            speakChunkQueue(chunks, idx, lang, true);
            return;
          }
          setTtsActive(false);
          setPlaying(false);
          setAudioError('Read-aloud interrupted by browser speech engine.');
        };
        window.speechSynthesis.speak(utter);
      };

      speakNext(clampedStart);
    },
    [handleTrackEnded, prefs.audioRate, revokeCachedWasmUrls]
  );

  const startChapterOrRequestSpeech = useCallback(
    async (startAtIdx = 0, forcedLang?: 'en' | 'am') => {
      if (!request) return;
      if (request.kind === 'tts') {
        let targetLang: 'en' | 'am' = forcedLang ?? request.lang;
        let rawLines = targetLang === 'en' && request.lang === 'am' && request.fallbackEnChunks?.length
          ? request.fallbackEnChunks
          : request.chunks;

        if (targetLang === 'am' && !canSpeakLanguage('am')) {
          if (request.fallbackEnChunks && request.fallbackEnChunks.length > 0) {
            targetLang = 'en';
            rawLines = request.fallbackEnChunks;
            setVoiceNotice('Speech synthesis unavailable for Amharic — reading English aloud.');
          } else {
            setAudioError('Amharic speech voice is unavailable on this browser/OS.');
            return;
          }
        }
        if (targetLang === 'am' && !hasDeviceSpeechVoice('am') && isOfflineWasmTtsSupported()) {
          setVoiceNotice('Speaking Amharic via bundled Offline eSpeak Voice.');
        }
        const chunks = splitSpeechChunks(rawLines);
        speakChunkQueue(chunks, startAtIdx, targetLang);
        return;
      }

      if (request.kind !== 'chapter') return;
      if (prefs.audioLang === 'gez' && !activeTrack && !forcedLang) return;

      const desiredLang: 'en' | 'am' =
        forcedLang ??
        (activeTrack?.lang === 'am' || activeTrack?.lang === 'en'
          ? activeTrack.lang
          : prefs.audioLang === 'am'
            ? 'am'
            : 'en');

      try {
        const ch = await fetchChapter(request.canonId, request.chapter);
        let useLang: 'en' | 'am' = desiredLang;
        if (useLang === 'am' && !canSpeakLanguage('am')) {
          const hasEn = ch.verses.some((v) => Boolean(v.en?.trim()));
          if (hasEn) {
            useLang = 'en';
            setVoiceNotice('No Amharic voice available on this device — reading English text aloud.');
          } else {
            setAudioError('No Amharic speech voice available on this device.');
            return;
          }
        }

        let lines = ch.verses
          .map((v) => (useLang === 'am' ? v.am : v.en))
          .filter((s): s is string => Boolean(s?.trim()));

        if (lines.length === 0 && useLang === 'am') {
          const enLines = ch.verses
            .map((v) => v.en)
            .filter((s): s is string => Boolean(s?.trim()));
          if (enLines.length > 0 && canSpeakLanguage('en')) {
            useLang = 'en';
            lines = enLines;
            setVoiceNotice('Amharic text unavailable for this chapter — reading English text aloud.');
          }
        }

        if (lines.length === 0) {
          setAudioError(`No ${useLang.toUpperCase()} text available to read aloud in this chapter.`);
          return;
        }
        if (useLang === 'am' && !hasDeviceSpeechVoice('am') && isOfflineWasmTtsSupported()) {
          setVoiceNotice('Speaking Amharic via bundled Offline eSpeak Voice.');
        }
        const chunks = splitSpeechChunks(lines);
        speakChunkQueue(chunks, startAtIdx, useLang);
      } catch {
        setAudioError('Unable to load chapter text for read-aloud.');
      }
    },
    [activeTrack, prefs.audioLang, request, speakChunkQueue]
  );

  // Sync HTMLAudioElement OR auto-start Read-Aloud when request/track settles
  useEffect(() => {
    const audio = audioRef.current;
    stopAllSpeech();
    setAudioError(null);
    setTtsChunks([]);
    setTtsIndex(0);
    if (!audio || !request) {
      setVoiceNotice(null);
      return;
    }

    if (request.kind === 'chapter' && audioLoading) return;

    const reqKey =
      request.kind === 'chapter'
        ? `ch:${request.canonId}:${request.chapter}:${prefs.audioLang}`
        : request.kind === 'direct'
          ? `dir:${request.url}`
          : `tts:${request.title}:${request.lang}:${request.chunks.length}`;

    if (activeTrack?.url && activeTrack.tier !== 'none') {
      setVoiceNotice(chapterAudioResolution?.fallbackNotice ?? null);
      if (audio.src !== activeTrack.url) {
        audio.pause();
        setCurrentTime(0);
        setDuration(0);
        audio.src = activeTrack.url;
      }
      audio.playbackRate = prefs.audioRate;
      const startAt = activeTrack.startSec ?? 0;
      const onLoaded = () => {
        if (startAt > 0) {
          audio.currentTime = startAt;
        }
        setDuration(
          activeTrack.endSec && activeTrack.startSec !== undefined
            ? activeTrack.endSec - activeTrack.startSec
            : audio.duration || 0
        );
      };
      audio.addEventListener('loadedmetadata', onLoaded, { once: true });
      void audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => {
          setPlaying(false);
        });
      return () => audio.removeEventListener('loadedmetadata', onLoaded);
    }

    // Pause <audio> when track is TTS or unavailable
    audio.pause();
    audio.removeAttribute('src');
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setVoiceNotice(chapterAudioResolution?.fallbackNotice ?? null);

    const shouldAutoSpeak =
      request.kind === 'tts' ||
      (request.kind === 'chapter' && activeTrack?.tier === 'tts');

    if (shouldAutoSpeak && autoStartKeyRef.current !== reqKey) {
      autoStartKeyRef.current = reqKey;
      void startChapterOrRequestSpeech(0);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTrack?.url, activeTrack?.tier, activeTrack?.lang, activeTrack?.startSec, audioLoading, request, prefs.audioLang]);

  // Sync playbackRate across main audio & offline WASM TTS audio
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = prefs.audioRate;
    }
    if (ttsAudioRef.current) {
      ttsAudioRef.current.playbackRate = prefs.audioRate;
    }
  }, [prefs.audioRate]);

  // Begena ambient layer controller
  useEffect(() => {
    const beg = begenaRef.current;
    if (!beg) return;
    beg.volume = Math.max(0, Math.min(1, prefs.begenaVolume));
    if (prefs.begenaEnabled && request) {
      void beg.play().catch(() => undefined);
    } else {
      beg.pause();
    }
  }, [prefs.begenaEnabled, prefs.begenaVolume, request]);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepMode === '15m') setSleepRemainingSec(15 * 60);
    else if (sleepMode === '30m') setSleepRemainingSec(30 * 60);
    else setSleepRemainingSec(null);
  }, [sleepMode]);

  useEffect(() => {
    if (sleepRemainingSec === null) return;
    if (sleepRemainingSec <= 0) {
      audioRef.current?.pause();
      begenaRef.current?.pause();
      stopAllSpeech();
      setPlaying(false);
      setSleepMode('off');
      setSleepRemainingSec(null);
      onAnnounce('Sleep timer stopped playback');
      return;
    }
    const t = window.setTimeout(() => {
      setSleepRemainingSec((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [sleepRemainingSec, onAnnounce, stopAllSpeech]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!request) return;

    if (activeTrack?.url) {
      if (!audio) return;
      if (audio.paused) {
        void audio.play().then(() => setPlaying(true));
      } else {
        audio.pause();
        setPlaying(false);
      }
      return;
    }

    if (request.kind === 'chapter' && prefs.audioLang === 'gez' && !activeTrack) {
      return;
    }

    if (ttsActive) {
      if (ttsEngine === 'wasm' && ttsAudioRef.current?.src) {
        if (ttsAudioRef.current.paused) {
          void ttsAudioRef.current.play().then(() => setPlaying(true));
        } else {
          ttsAudioRef.current.pause();
          setPlaying(false);
        }
        return;
      }
      stopAllSpeech();
      setPlaying(false);
    } else if (ttsChunks.length > 0) {
      speakChunkQueue(ttsChunks, ttsIndex, ttsLangActive);
    } else {
      void startChapterOrRequestSpeech(0);
    }
  }, [
    activeTrack,
    prefs.audioLang,
    request,
    speakChunkQueue,
    startChapterOrRequestSpeech,
    stopAllSpeech,
    ttsActive,
    ttsChunks,
    ttsEngine,
    ttsIndex,
    ttsLangActive
  ]);

  const seekBy = useCallback(
    (deltaSec: number) => {
      const audio = audioRef.current;
      if (activeTrack?.url && audio) {
        const min = activeTrack.startSec ?? 0;
        const max = activeTrack.endSec ?? (Number.isFinite(audio.duration) ? audio.duration : Infinity);
        audio.currentTime = Math.max(min, Math.min(max, audio.currentTime + deltaSec));
        return;
      }
      if (ttsChunks.length > 0) {
        const step = deltaSec < 0 ? -1 : 1;
        const nextIdx = Math.max(0, Math.min(ttsChunks.length - 1, ttsIndex + step));
        speakChunkQueue(ttsChunks, nextIdx, ttsLangActive);
      }
    },
    [activeTrack, speakChunkQueue, ttsChunks, ttsIndex, ttsLangActive]
  );

  // Media Session API lock-screen controls
  useEffect(() => {
    if (!request || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: activeTrack?.title ?? request.title,
      artist: activeTrack?.provider ?? 'BIBLEVDAWIT',
      album: 'EOTC Scripture & Liturgy'
    });
    navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('seekbackward', () => seekBy(-15));
    navigator.mediaSession.setActionHandler('seekforward', () => seekBy(15));
    navigator.mediaSession.setActionHandler('previoustrack', () => handleStep(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => handleStep(1));
  }, [request, activeTrack, togglePlayPause, seekBy, handleStep]);

  if (!request) return null;

  const fallbackPrompt =
    request.kind === 'chapter' && prefs.audioLang === 'gez'
      ? resolvedChapter?.fallbackPrompt ?? getGeezAudioFallbackPrompt(bookAudio, request.chapter)
      : null;

  const isTtsPlayback = !activeTrack?.url && (activeTrack?.tier === 'tts' || request.kind === 'tts');

  const activeTtsLang = (ttsActive ? ttsLangActive : activeTrack?.lang ?? 'en') === 'am' ? 'am' : 'en';
  const usingOfflineVoice =
    ttsEngine === 'wasm' ||
    (!hasDeviceSpeechVoice(activeTtsLang) && isOfflineWasmTtsSupported());

  const tierBadge = (() => {
    if (request.kind === 'chapter' && prefs.audioLang === 'gez') {
      return { label: "Ge'ez Text Only", cls: 'border-dashed text-[var(--text-secondary)]' };
    }
    if (activeTrack?.tier === 'human' && activeTrack.url) {
      return {
        label: `Human (${activeTrack.lang.toUpperCase()})`,
        cls: 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
      };
    }
    return {
      label: `${usingOfflineVoice ? 'Offline Voice' : 'AI Read-Aloud'} (${activeTtsLang.toUpperCase()})`,
      cls: 'bg-[var(--bg-elevated)] text-[var(--accent-gold)]'
    };
  })();

  const hasSeek = Boolean(activeTrack?.url) || ttsChunks.length > 1;
  const playDisabled = request.kind === 'chapter' && prefs.audioLang === 'gez' && !activeTrack;

  return (
    <aside className="audio-dock" aria-label="Audio player">
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const baseStart = activeTrack?.startSec ?? 0;
          setCurrentTime(Math.max(0, el.currentTime - baseStart));
          if (activeTrack?.endSec && el.currentTime >= activeTrack.endSec) {
            el.pause();
            handleTrackEnded();
          }
        }}
        onEnded={handleTrackEnded}
        onError={() => {
          setPlaying(false);
          setAudioError('Remote audio stream unavailable — tap Offline Voice Read-Aloud or switch language.');
        }}
      />
      <audio ref={ttsAudioRef} preload="none" />
      <audio ref={begenaRef} src={BEGENA_AMBIENT_TRACK.url} loop preload="none" />

      <div className="max-w-[78rem] mx-auto space-y-2">
        {/* Main Single-Row Sticky Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Headphones className="h-4 w-4 text-[var(--accent-crimson)] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold truncate">{request.title}</p>
                <span
                  className={`text-[0.68rem] px-2 py-0.5 rounded-full border border-[var(--border-subtle)] shrink-0 ${tierBadge.cls}`}
                >
                  {tierBadge.label}
                </span>
              </div>
              {activeTrack?.url ? (
                <p className="text-[0.7rem] text-[var(--text-secondary)]">
                  {formatTime(currentTime)} / {formatTime(duration)} · {activeTrack.provider}
                </p>
              ) : isTtsPlayback ? (
                <p className="text-[0.7rem] text-[var(--text-secondary)]">
                  {ttsSynthesizing
                    ? `Synthesizing offline voice (${ttsIndex + 1} / ${ttsChunks.length})…`
                    : ttsChunks.length > 0
                      ? `Segment ${ttsIndex + 1} / ${ttsChunks.length} · ${usingOfflineVoice ? 'Offline eSpeak Voice' : 'Browser Read-Aloud'}`
                      : 'Ready to read aloud'}
                </p>
              ) : null}
            </div>
          </div>

          {hasSeek && (
            <div className="flex-1 min-w-[8rem] max-w-md hidden md:flex items-center gap-2 px-1">
              {activeTrack?.url ? (
                <input
                  type="range"
                  aria-label="Seek audio position"
                  min={0}
                  max={Math.max(1, Math.floor(duration || 0))}
                  step={1}
                  value={Math.min(Math.floor(currentTime), Math.max(1, Math.floor(duration || 0)))}
                  onChange={(e) => {
                    const audio = audioRef.current;
                    if (!audio) return;
                    const target = (activeTrack.startSec ?? 0) + Number.parseFloat(e.target.value);
                    audio.currentTime = target;
                    setCurrentTime(Math.max(0, target - (activeTrack.startSec ?? 0)));
                  }}
                  className="w-full accent-[var(--accent-crimson)] cursor-pointer"
                />
              ) : (
                <input
                  type="range"
                  aria-label="Seek read-aloud segment"
                  min={0}
                  max={Math.max(1, ttsChunks.length - 1)}
                  step={1}
                  value={Math.min(ttsIndex, Math.max(1, ttsChunks.length - 1))}
                  onChange={(e) => {
                    const nextIdx = Number.parseInt(e.target.value, 10);
                    speakChunkQueue(ttsChunks, nextIdx, ttsLangActive);
                  }}
                  className="w-full accent-[var(--accent-crimson)] cursor-pointer"
                />
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {request.kind === 'chapter' && (
              <button
                type="button"
                className="toolbar-btn px-2"
                aria-label="Previous chapter audio"
                onClick={() => handleStep(-1)}
              >
                <SkipBack className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className="toolbar-btn px-2 text-xs"
              aria-label={activeTrack?.url ? 'Rewind 15 seconds' : 'Previous segment'}
              aria-disabled={!activeTrack?.url && ttsChunks.length === 0}
              onClick={() => seekBy(-15)}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{activeTrack?.url ? '-15s' : 'Prev'}</span>
            </button>

            <button
              type="button"
              className="toolbar-btn is-active px-3.5"
              aria-label={playing ? 'Pause audio' : 'Play audio'}
              aria-disabled={playDisabled}
              onClick={togglePlayPause}
            >
              {playing ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className="toolbar-btn px-2 text-xs"
              aria-label={activeTrack?.url ? 'Forward 15 seconds' : 'Next segment'}
              aria-disabled={!activeTrack?.url && ttsChunks.length === 0}
              onClick={() => seekBy(15)}
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{activeTrack?.url ? '+15s' : 'Next'}</span>
            </button>

            {request.kind === 'chapter' && (
              <button
                type="button"
                className="toolbar-btn px-2"
                aria-label="Next chapter audio"
                onClick={() => handleStep(1)}
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {/* Independent Audio Language Selector */}
            {request.kind === 'chapter' && (
              <div className="hidden sm:flex items-center gap-1 ml-1">
                {(['am', 'en', 'gez'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    className={`toolbar-btn text-xs px-2 ${
                      prefs.audioLang === lang ? 'is-active' : ''
                    }`}
                    aria-pressed={prefs.audioLang === lang}
                    onClick={() => {
                      autoStartKeyRef.current = '';
                      onUpdatePrefs({ audioLang: lang });
                    }}
                    title={`Audio language: ${lang.toUpperCase()}`}
                  >
                    {lang === 'am' ? 'አማ' : lang === 'en' ? 'EN' : 'ግዕዝ'}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              className="toolbar-btn px-2"
              aria-label={expanded ? 'Collapse audio options' : 'Expand audio options'}
              aria-expanded={expanded}
              onClick={() => setExpanded((e) => !e)}
            >
              {expanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className="toolbar-btn px-2"
              aria-label="Close audio player"
              onClick={() => {
                audioRef.current?.pause();
                begenaRef.current?.pause();
                stopAllSpeech();
                onClose();
              }}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Honest Ge'ez Audio Fallback Prompt */}
        {fallbackPrompt && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs">
            <span>{fallbackPrompt.message}</span>
            <div className="flex flex-wrap gap-1.5">
              {fallbackPrompt.fallbackLangs.map((l) => (
                <button
                  key={l}
                  type="button"
                  className="toolbar-btn is-active text-xs px-2.5 py-0.5"
                  onClick={() => {
                    autoStartKeyRef.current = '';
                    onUpdatePrefs({ audioLang: l });
                  }}
                >
                  Listen in {l === 'am' ? 'Amharic (አማ)' : 'English (EN)'}
                </button>
              ))}
              {fallbackPrompt.fallbackLangs.length === 0 && (
                <button
                  type="button"
                  className="toolbar-btn is-active text-xs px-2.5 py-0.5"
                  onClick={() => {
                    autoStartKeyRef.current = '';
                    onUpdatePrefs({ audioLang: 'en' });
                  }}
                >
                  Try English Read-Aloud (EN)
                </button>
              )}
            </div>
          </div>
        )}

        {voiceNotice && !fallbackPrompt && (
          <p className="text-xs text-[var(--text-secondary)]">{voiceNotice}</p>
        )}

        {audioError && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--rubric-red)]">
            <span>{audioError}</span>
            {request.kind === 'chapter' && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="toolbar-btn text-xs px-2.5 py-0.5"
                  onClick={() => void startChapterOrRequestSpeech(0, prefs.audioLang === 'am' ? 'am' : 'en')}
                >
                  Read Aloud ({prefs.audioLang === 'am' ? 'AM' : 'EN'})
                </button>
                {prefs.audioLang === 'am' && (
                  <button
                    type="button"
                    className="toolbar-btn text-xs px-2.5 py-0.5"
                    onClick={() => void startChapterOrRequestSpeech(0, 'en')}
                  >
                    Read Aloud (EN)
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {hasSeek && (
          <div className="flex md:hidden items-center gap-2">
            {activeTrack?.url ? (
              <input
                type="range"
                aria-label="Seek audio position mobile"
                min={0}
                max={Math.max(1, Math.floor(duration || 0))}
                step={1}
                value={Math.min(Math.floor(currentTime), Math.max(1, Math.floor(duration || 0)))}
                onChange={(e) => {
                  const audio = audioRef.current;
                  if (!audio) return;
                  const target = (activeTrack.startSec ?? 0) + Number.parseFloat(e.target.value);
                  audio.currentTime = target;
                  setCurrentTime(Math.max(0, target - (activeTrack.startSec ?? 0)));
                }}
                className="w-full accent-[var(--accent-crimson)] cursor-pointer"
              />
            ) : (
              <input
                type="range"
                aria-label="Seek read-aloud segment mobile"
                min={0}
                max={Math.max(1, ttsChunks.length - 1)}
                step={1}
                value={Math.min(ttsIndex, Math.max(1, ttsChunks.length - 1))}
                onChange={(e) => {
                  const nextIdx = Number.parseInt(e.target.value, 10);
                  speakChunkQueue(ttsChunks, nextIdx, ttsLangActive);
                }}
                className="w-full accent-[var(--accent-crimson)] cursor-pointer"
              />
            )}
          </div>
        )}

        {/* Expanded Audio Controls: Speed, Sleep Timer, Continuous Play, Begena Ambient */}
        {expanded && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
            {request.kind === 'chapter' && (
              <div className="flex sm:hidden items-center gap-1">
                <span>Audio Lang:</span>
                {(['am', 'en', 'gez'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    className={`toolbar-btn text-xs px-2 ${
                      prefs.audioLang === lang ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      autoStartKeyRef.current = '';
                      onUpdatePrefs({ audioLang: lang });
                    }}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="font-semibold">Speed:</span>
              {[0.75, 1, 1.25, 1.5].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  className={`toolbar-btn text-xs px-2 ${
                    prefs.audioRate === rate ? 'is-active' : ''
                  }`}
                  onClick={() => onUpdatePrefs({ audioRate: rate })}
                >
                  {rate}x
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              <label htmlFor="sleep-timer-select" className="font-semibold">
                Sleep:
              </label>
              <select
                id="sleep-timer-select"
                value={sleepMode}
                onChange={(e) => setSleepMode(e.target.value as SleepTimerMode)}
                className="rounded border px-2 py-0.5 bg-[var(--bg-card)] border-[var(--border-subtle)]"
              >
                <option value="off">Off</option>
                <option value="15m">15 min</option>
                <option value="30m">30 min</option>
                <option value="chapter">End of Chapter</option>
                <option value="dawit">End of Today&apos;s Dawit</option>
              </select>
              {sleepRemainingSec !== null && (
                <span>({formatTime(sleepRemainingSec)})</span>
              )}
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.continuousPlay}
                onChange={(e) => onUpdatePrefs({ continuousPlay: e.target.checked })}
              />
              <span>Continuous Auto-Advance</span>
            </label>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.begenaEnabled}
                  onChange={(e) => onUpdatePrefs({ begenaEnabled: e.target.checked })}
                />
                <Music className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Begena Ambient</span>
              </label>
              {prefs.begenaEnabled && (
                <input
                  type="range"
                  aria-label="Begena ambient volume"
                  min="0.05"
                  max="0.8"
                  step="0.05"
                  value={prefs.begenaVolume}
                  onChange={(e) =>
                    onUpdatePrefs({ begenaVolume: Number.parseFloat(e.target.value) })
                  }
                  className="w-20"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
