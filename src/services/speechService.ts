import type { HindiVoiceDiagnostics, SpokenLanguage } from '../types/platform';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export interface VoiceLike {
  name: string;
  lang: string;
  voiceURI: string;
  localService?: boolean;
  default?: boolean;
}

const ROMAN_HINDI_HINTS =
  /\b(namaste|aapko|aapke|aapki|saamne|samne|baayi|daayi|kursi|vyakti|madad|chahiye|hai|hain|nahi|nahin|mein|kripya|saavdhaan|seedhiyan|darwaza|dikh|raha|rahi|karega|karegi|aasan|mushkil|padhne|likhe|bolkar|dobara|batao|bataiye|kya|kaise|kahan|thoda|dheere|ruk|jao|band|karo|mujhe|tumhe|hamare|aaj|kal|paani|khana|tabiyat)\b/i;

const DEVANAGARI_RE = /[\u0900-\u097F]/;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/**
 * Determines the most natural BCP-47 speech locale for the given text + preferred language.
 * Prioritizes hi-IN whenever Devanagari OR natural Hindi/Hinglish phrasing is detected
 * so Hindi is never pronounced with a foreign American accent when an Indian Hindi voice exists.
 */
export function detectSpeechLocale(
  text: string,
  preferredLang: SpokenLanguage | string = 'hinglish'
): { targetLocale: 'hi-IN' | 'en-IN' | 'en-US'; isHindiContent: boolean } {
  const hasDevanagari = DEVANAGARI_RE.test(text);
  const hasRomanHindi = ROMAN_HINDI_HINTS.test(text);

  if (preferredLang === 'hindi' || preferredLang === 'hi-IN' || hasDevanagari) {
    return { targetLocale: 'hi-IN', isHindiContent: true };
  }

  if (preferredLang === 'hinglish' || hasRomanHindi) {
    return { targetLocale: 'hi-IN', isHindiContent: true };
  }

  if (preferredLang === 'en-IN') {
    return { targetLocale: 'en-IN', isHindiContent: false };
  }

  return { targetLocale: 'en-IN', isHindiContent: false };
}

export function mapSpokenLanguageToBcp47(lang: SpokenLanguage | string): string {
  switch (lang) {
    case 'hindi':
    case 'hi-IN':
      return 'hi-IN';
    case 'hinglish':
      return 'hi-IN';
    case 'en-IN':
      return 'en-IN';
    case 'english':
      return 'en-IN';
    case 'en-US':
      return 'en-US';
    case 'en-GB':
      return 'en-GB';
    default:
      return 'hi-IN';
  }
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

/**
 * Pure voice selector that scores Indian Hindi (`hi-IN`) voices highest for Hindi & Hinglish
 * and refuses to silently treat an American/British English voice as a native Hindi voice.
 */
export function selectBestVoice<T extends VoiceLike>(
  voices: T[],
  preferredLang: SpokenLanguage | string,
  text: string,
  preferredVoiceURI?: string
): {
  voice: T | null;
  targetLocale: string;
  isHindiContent: boolean;
  hasNativeMatch: boolean;
  warningMessage: string | null;
} {
  const { targetLocale, isHindiContent } = detectSpeechLocale(text, preferredLang);

  if (preferredVoiceURI) {
    const manual = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (manual) {
      const manualIsHindi = manual.lang.toLowerCase().startsWith('hi');
      return {
        voice: manual,
        targetLocale: manual.lang || targetLocale,
        isHindiContent,
        hasNativeMatch: !isHindiContent || manualIsHindi,
        warningMessage:
          isHindiContent && !manualIsHindi
            ? 'Selected voice is not a Hindi (hi-IN) voice; switch to an Indian Hindi voice in Settings for natural pronunciation.'
            : null,
      };
    }
  }

  const scoreVoice = (v: T): number => {
    const lang = v.lang.toLowerCase().replace('_', '-');
    const name = v.name.toLowerCase();
    let score = 0;

    if (isHindiContent) {
      if (lang === 'hi-in') score += 120;
      else if (lang.startsWith('hi')) score += 100;
      else if (lang === 'en-in') score += 55;
      else return -1; // Avoid non-Indian English accents for Hindi!

      if (/(google\s*हिन्दी|google\s*hindi|swara|madhur|lekha|kalpana|hemant|neerja|rishi|india)/i.test(name)) {
        score += 30;
      }
      if (/natural|neural|online/i.test(name)) score += 18;
      return score;
    }

    // Natural Indian English preference, then general English
    if (lang === 'en-in') score += 110;
    else if (lang === 'en-gb') score += 75;
    else if (lang === 'en-us') score += 70;
    else if (lang.startsWith('en')) score += 55;
    else return -1;

    if (/(neerja|rishi|prabhat|india|natural|neural|google)/i.test(name)) score += 20;
    return score;
  };

  let best: T | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreVoice(v);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }

  if (isHindiContent) {
    const isGenuineHindi = Boolean(best && best.lang.toLowerCase().startsWith('hi'));
    const isIndianEnglish = Boolean(best && best.lang.toLowerCase().replace('_', '-') === 'en-in');

    if (isGenuineHindi && best) {
      return {
        voice: best,
        targetLocale: 'hi-IN',
        isHindiContent: true,
        hasNativeMatch: true,
        warningMessage: null,
      };
    }
    if (isIndianEnglish && best) {
      return {
        voice: best,
        targetLocale: 'en-IN',
        isHindiContent: true,
        hasNativeMatch: false,
        warningMessage:
          'No hi-IN Hindi voice is installed on this browser/OS. Using Indian English (en-IN) fallback; install a Hindi voice pack in system settings for full Hindi pronunciation.',
      };
    }
    return {
      voice: null,
      targetLocale: 'hi-IN',
      isHindiContent: true,
      hasNativeMatch: false,
      warningMessage:
        'This device/browser does not have a Hindi (hi-IN) speech voice installed. Speech output may sound limited until a Hindi TTS voice is enabled in OS settings.',
    };
  }

  return {
    voice: best,
    targetLocale: best?.lang || targetLocale,
    isHindiContent: false,
    hasNativeMatch: Boolean(best),
    warningMessage: null,
  };
}

export function inspectHindiVoiceSupport(voicesArg?: VoiceLike[]): HindiVoiceDiagnostics {
  const voices = voicesArg ?? getAvailableVoices();
  const hindiVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('hi'));
  const inEnVoices = voices.filter((v) => v.lang.toLowerCase().replace('_', '-') === 'en-in');

  const bestHindi =
    hindiVoices.find((v) => /(google|swara|madhur|lekha|natural|neural)/i.test(v.name)) ??
    hindiVoices[0] ??
    null;
  const bestInEn =
    inEnVoices.find((v) => /(neerja|rishi|google|natural|neural)/i.test(v.name)) ??
    inEnVoices[0] ??
    null;

  let statusMessage: string;
  if (bestHindi) {
    statusMessage = `Natural Indian Hindi voice active: ${bestHindi.name} (${bestHindi.lang}).`;
  } else if (bestInEn) {
    statusMessage = `Indian English voice (${bestInEn.name}) found, but no hi-IN Hindi voice pack is installed in this browser. Install Hindi TTS in device settings for native Devanagari pronunciation.`;
  } else if (voices.length === 0) {
    statusMessage =
      'Browser voice list is still loading or unavailable in this environment. Tap Test Voice to verify device TTS.';
  } else {
    statusMessage =
      'No hi-IN Hindi or en-IN Indian voice is installed on this browser. Hindi speech requires a Hindi voice pack in your device OS settings.';
  }

  return {
    hasHindiVoice: Boolean(bestHindi),
    hasIndianEnglishVoice: Boolean(bestInEn),
    recommendedHindiVoiceName: bestHindi?.name ?? null,
    recommendedIndianEnglishVoiceName: bestInEn?.name ?? null,
    totalVoices: voices.length,
    statusMessage,
  };
}

export function subscribeToVoicesChanged(listener: () => void): () => void {
  if (!isSpeechSynthesisSupported()) return () => {};
  const synth = window.speechSynthesis;
  const handler = () => listener();
  if (typeof synth.addEventListener === 'function') {
    synth.addEventListener('voiceschanged', handler);
    return () => synth.removeEventListener('voiceschanged', handler);
  }
  const prev = synth.onvoiceschanged;
  synth.onvoiceschanged = handler;
  return () => {
    synth.onvoiceschanged = prev;
  };
}

export interface SpeechSessionHandle {
  stop: () => void;
  abort: () => void;
}

export function startSpeechRecognition(callbacks: {
  lang?: string;
  continuous?: boolean;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): SpeechSessionHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError(
      'Speech recognition is not supported in this browser. Type your message instead.'
    );
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = callbacks.lang ?? 'hi-IN';
  recognition.continuous = Boolean(callbacks.continuous);
  recognition.interimResults = true;

  let accumulatedFinal = '';

  recognition.onresult = (event) => {
    let interim = '';
    let newFinalChunk = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? '';
      if (result.isFinal) {
        newFinalChunk += `${text} `;
        accumulatedFinal += `${text} `;
      } else {
        interim += text;
      }
    }

    const displayInterim = callbacks.continuous
      ? interim.trim()
      : `${accumulatedFinal}${interim}`.trim();

    if (displayInterim) {
      callbacks.onInterim(displayInterim);
    }

    if (newFinalChunk.trim()) {
      callbacks.onFinal(
        callbacks.continuous ? newFinalChunk.trim() : accumulatedFinal.trim()
      );
    }
  };

  recognition.onerror = (event) => {
    const code = event.error;
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      callbacks.onError(
        'Microphone permission was denied. Allow microphone access in browser settings or type instead.'
      );
    } else if (code === 'no-speech') {
      callbacks.onError('No speech detected. Tap the microphone and speak clearly.');
    } else if (code !== 'aborted') {
      callbacks.onError(`Microphone error (${code}). Please try again or type instead.`);
    }
  };

  recognition.onend = () => {
    callbacks.onEnd();
  };

  try {
    recognition.start();
  } catch {
    callbacks.onError('Could not start microphone listening.');
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore already stopped
      }
    },
    abort: () => {
      try {
        recognition.abort();
      } catch {
        // Ignore
      }
    },
  };
}

export type SpeechStatus = 'IDLE' | 'SPEAKING' | 'PAUSED' | 'COMPLETED' | 'ERROR';
export type SpeechEngineMode = 'auto' | 'browser' | 'gemini';

/**
 * Pure strategy helper deciding whether browser Web Speech API has a genuinely
 * suitable voice for the target text/language or whether Gemini neural TTS
 * should handle natural Hindi/Hinglish/English playback directly.
 */
export function decideSpeechEngineStrategy<T extends VoiceLike>(params: {
  voices: T[];
  preferredLang: SpokenLanguage | string;
  text: string;
  preferredVoiceURI?: string;
  browserSupported: boolean;
  engineMode?: SpeechEngineMode;
}): {
  primaryEngine: 'browser' | 'gemini';
  pickedVoice: T | null;
  targetLocale: string;
  isHindiContent: boolean;
  voiceNotice: string | null;
} {
  const { voices, preferredLang, text, preferredVoiceURI, browserSupported, engineMode = 'auto' } = params;
  const picked = selectBestVoice(voices, preferredLang, text, preferredVoiceURI);

  if (engineMode === 'gemini' || !browserSupported) {
    return {
      primaryEngine: 'gemini',
      pickedVoice: null,
      targetLocale: picked.targetLocale,
      isHindiContent: picked.isHindiContent,
      voiceNotice: !browserSupported
        ? 'Browser speech synthesis is unavailable here. Using natural cloud voice playback.'
        : null,
    };
  }

  if (engineMode === 'browser') {
    return {
      primaryEngine: 'browser',
      pickedVoice: picked.voice,
      targetLocale: picked.targetLocale,
      isHindiContent: picked.isHindiContent,
      voiceNotice: picked.warningMessage,
    };
  }

  // Auto mode: never silently speak Hindi/Devanagari with a non-Hindi voice or empty voice list
  if (voices.length === 0) {
    return {
      primaryEngine: 'gemini',
      pickedVoice: null,
      targetLocale: picked.targetLocale,
      isHindiContent: picked.isHindiContent,
      voiceNotice: picked.isHindiContent
        ? 'No Hindi (hi-IN) browser voice found on this device. Using natural Gemini Hindi voice.'
        : 'Device browser voices unavailable. Using natural Gemini voice.',
    };
  }

  if (picked.isHindiContent && !picked.hasNativeMatch) {
    return {
      primaryEngine: 'gemini',
      pickedVoice: picked.voice,
      targetLocale: 'hi-IN',
      isHindiContent: true,
      voiceNotice:
        'No native Hindi (hi-IN) voice is installed in this browser. Playing natural Hindi audio via Gemini voice (you can also install a Hindi voice pack in OS settings).',
    };
  }

  return {
    primaryEngine: 'browser',
    pickedVoice: picked.voice,
    targetLocale: picked.targetLocale,
    isHindiContent: picked.isHindiContent,
    voiceNotice: picked.warningMessage,
  };
}

export interface SpeakOptions {
  rate?: number;
  volume?: number;
  lang?: SpokenLanguage | string;
  voiceURI?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
  onPause?: () => void;
  onResume?: () => void;
  onBoundary?: (charIndex: number, charLength: number) => void;
  onVoiceNotice?: (notice: string | null) => void;
}

// Module-level strong reference prevents Chromium/Chrome from garbage-collecting active utterances
let activeUtteranceRef: SpeechSynthesisUtterance | null = null;
let chromeKeepAliveTimer: number | null = null;
let pendingDispatchTimer: number | null = null;

function clearBrowserSpeechTimers(): void {
  if (chromeKeepAliveTimer !== null) {
    window.clearInterval(chromeKeepAliveTimer);
    chromeKeepAliveTimer = null;
  }
  if (pendingDispatchTimer !== null) {
    window.clearTimeout(pendingDispatchTimer);
    pendingDispatchTimer = null;
  }
}

export function speakAloud(text: string, options?: SpeakOptions): boolean {
  if (!isSpeechSynthesisSupported() || !text.trim()) {
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    clearBrowserSpeechTimers();

    const wasActive = synth.speaking || synth.pending || synth.paused;
    if (wasActive) {
      synth.cancel();
    }
    if (synth.paused) {
      synth.resume();
    }

    const cleanText = text.trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = Math.max(0.5, Math.min(2.0, options?.rate ?? 1.0));
    utterance.volume = Math.max(0, Math.min(1, options?.volume ?? 1.0));
    utterance.pitch = 1.0;

    const voices = getAvailableVoices();
    const picked = selectBestVoice(
      voices,
      options?.lang ?? 'hinglish',
      cleanText,
      options?.voiceURI
    );

    utterance.lang = picked.targetLocale;
    if (picked.voice) {
      utterance.voice = picked.voice;
    }
    options?.onVoiceNotice?.(picked.warningMessage);

    activeUtteranceRef = utterance;

    utterance.onstart = () => {
      if (activeUtteranceRef !== utterance) return;
      // Guard against Chromium's 15-second silent pause bug on long utterances
      chromeKeepAliveTimer = window.setInterval(() => {
        if (synth.speaking && !synth.paused) {
          synth.resume();
        } else {
          clearBrowserSpeechTimers();
        }
      }, 10000);
      options?.onStart?.();
    };

    utterance.onpause = () => {
      if (activeUtteranceRef !== utterance) return;
      options?.onPause?.();
    };

    utterance.onresume = () => {
      if (activeUtteranceRef !== utterance) return;
      options?.onResume?.();
    };

    utterance.onend = () => {
      if (activeUtteranceRef !== utterance) return;
      clearBrowserSpeechTimers();
      activeUtteranceRef = null;
      options?.onEnd?.();
    };

    utterance.onerror = (event) => {
      if (activeUtteranceRef !== utterance) return;
      clearBrowserSpeechTimers();
      activeUtteranceRef = null;
      const errCode = (event as SpeechSynthesisErrorEvent).error || 'synthesis-failed';
      if (errCode === 'canceled' || errCode === 'interrupted') {
        return;
      }
      options?.onError?.(errCode);
    };

    utterance.onboundary = (event) => {
      if (activeUtteranceRef !== utterance) return;
      if (typeof event.charIndex === 'number') {
        options?.onBoundary?.(event.charIndex, event.charLength ?? 0);
      }
    };

    // Call speak() synchronously inside the user gesture when idle; if cancelling
    // an active utterance, a tiny 15ms yield avoids Chrome dropping the queued speech.
    if (wasActive) {
      pendingDispatchTimer = window.setTimeout(() => {
        pendingDispatchTimer = null;
        if (activeUtteranceRef === utterance) {
          synth.resume();
          synth.speak(utterance);
        }
      }, 15);
    } else {
      synth.speak(utterance);
    }

    return true;
  } catch {
    return false;
  }
}

export function pauseSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.pause();
  } catch {
    // Ignore
  }
}

export function resumeSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.resume();
  } catch {
    // Ignore
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    clearBrowserSpeechTimers();
    activeUtteranceRef = null;
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

