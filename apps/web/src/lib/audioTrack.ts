import {
  resolveChapterAudio,
  type AudioTrack,
  type BookAudioPayload,
  type LangCode,
  type ResolvedAudioResult
} from '@biblevdawit/core';
import { isOfflineWasmTtsSupported } from './offlineTts';

export interface ChapterAudioResolution {
  resolved: ResolvedAudioResult;
  activeTrack: AudioTrack | null;
  buttonLabel: string;
  fallbackNotice?: string;
}

/**
 * Checks whether the current browser/OS exposes a native SpeechSynthesis voice for the language.
 */
export function hasDeviceSpeechVoice(lang: 'en' | 'am'): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return false;
    const prefix = lang === 'am' ? 'am' : 'en';
    return voices.some((v) => v.lang.toLowerCase().startsWith(prefix));
  } catch {
    return false;
  }
}

/**
 * Returns true when either native device SpeechSynthesis OR the bundled offline eSpeak-NG WASM engine can speak `lang`.
 */
export function canSpeakLanguage(lang: 'en' | 'am'): boolean {
  return hasDeviceSpeechVoice(lang) || isOfflineWasmTtsSupported();
}

/**
 * Shared audio track resolver for BibleReader and StickyAudioPlayer so the Listen
 * button and sticky player always resolve a playable track when one exists across languages.
 */
export function resolveUiChapterAudio(
  bookAudio: BookAudioPayload | null | undefined,
  chapter: number,
  audioLang: LangCode
): ChapterAudioResolution {
  const chEntry = bookAudio?.chapters.find((c) => c.chapter === chapter);
  const resolved = resolveChapterAudio(bookAudio, chapter, [audioLang]);

  if (resolved.selectedTrack) {
    const langTag = resolved.selectedTrack.lang.toUpperCase();
    const buttonLabel =
      resolved.selectedTrack.tier === 'human'
        ? `Human ${langTag}`
        : hasDeviceSpeechVoice(resolved.selectedTrack.lang === 'am' ? 'am' : 'en')
          ? `AI Read-Aloud ${langTag}`
          : `Offline Voice ${langTag}`;
    return { resolved, activeTrack: resolved.selectedTrack, buttonLabel };
  }

  if (audioLang === 'gez') {
    return { resolved, activeTrack: null, buttonLabel: "Ge'ez Text Only" };
  }

  const amTts = chEntry?.tracks.find((t) => t.lang === 'am' && t.tier === 'tts') ?? null;
  const enTts = chEntry?.tracks.find((t) => t.lang === 'en' && t.tier === 'tts') ?? null;

  if (audioLang === 'am') {
    if (amTts && canSpeakLanguage('am')) {
      return {
        resolved,
        activeTrack: amTts,
        buttonLabel: hasDeviceSpeechVoice('am') ? 'AI Read-Aloud AM' : 'Offline Voice AM'
      };
    }

    // Amharic text is unavailable for this chapter: fall back honestly to Human EN or EN Read-Aloud.
    const enHuman = resolveChapterAudio(bookAudio, chapter, ['en']).selectedTrack;
    if (enHuman) {
      return {
        resolved,
        activeTrack: enHuman,
        buttonLabel: 'Human EN Audio',
        fallbackNotice: 'Amharic audio unavailable for this chapter — playing Human English recording.'
      };
    }

    if (enTts && canSpeakLanguage('en')) {
      return {
        resolved,
        activeTrack: enTts,
        buttonLabel: 'Read-Aloud EN',
        fallbackNotice: 'Amharic text unavailable for this chapter — reading English text aloud.'
      };
    }

    if (amTts) {
      return {
        resolved,
        activeTrack: amTts,
        buttonLabel: 'Offline Voice AM'
      };
    }
  }

  if (audioLang === 'en') {
    if (enTts && canSpeakLanguage('en')) {
      return {
        resolved,
        activeTrack: enTts,
        buttonLabel: hasDeviceSpeechVoice('en') ? 'AI Read-Aloud EN' : 'Offline Voice EN'
      };
    }
    const amHuman = resolveChapterAudio(bookAudio, chapter, ['am']).selectedTrack;
    if (amHuman) {
      return {
        resolved,
        activeTrack: amHuman,
        buttonLabel: 'Human AM Audio',
        fallbackNotice: 'English audio unavailable for this chapter — playing Human Amharic recording.'
      };
    }
    if (amTts && canSpeakLanguage('am')) {
      return {
        resolved,
        activeTrack: amTts,
        buttonLabel: hasDeviceSpeechVoice('am') ? 'AI Read-Aloud AM' : 'Offline Voice AM',
        fallbackNotice: 'English text unavailable for this chapter — reading Amharic text aloud.'
      };
    }
  }

  return { resolved, activeTrack: null, buttonLabel: 'Text Only' };
}
