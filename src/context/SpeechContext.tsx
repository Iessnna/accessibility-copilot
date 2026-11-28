import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSettings } from './SettingsContext';
import { requestNeuralTts } from '../services/api';
import {
  decideSpeechEngineStrategy,
  getAvailableVoices,
  inspectHindiVoiceSupport,
  isSpeechSynthesisSupported,
  pauseSpeaking as browserPause,
  resumeSpeaking as browserResume,
  speakAloud as browserSpeak,
  stopSpeaking as browserStop,
  subscribeToVoicesChanged,
  type SpeechEngineMode,
  type SpeechStatus,
} from '../services/speechService';
import type { HindiVoiceDiagnostics, SpokenLanguage } from '../types/platform';

export interface GlobalSpeakOptions {
  language?: SpokenLanguage;
  id?: string;
  rate?: number;
  volume?: number;
  voiceURI?: string;
  engineMode?: SpeechEngineMode;
  onStart?: () => void;
  onEnd?: () => void;
  onBoundary?: (charIndex: number, charLength: number) => void;
  onError?: (message: string) => void;
}

export interface SpeechSynthesisContextValue {
  speak: (text: string, languageOrOptions?: SpokenLanguage | GlobalSpeakOptions) => Promise<boolean>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  repeat: () => Promise<boolean>;
  setRate: (rate: number) => void;
  setVoice: (voiceURI: string) => void;
  clearError: () => void;
  status: SpeechStatus;
  isSpeaking: boolean;
  isPaused: boolean;
  isLoadingAudio: boolean;
  isSupported: boolean;
  activeId: string | null;
  activeText: string;
  activeLanguage: SpokenLanguage;
  activeEngine: 'browser' | 'gemini-tts' | null;
  error: string | null;
  voiceNotice: string | null;
  voices: SpeechSynthesisVoice[];
  hindiDiagnostics: HindiVoiceDiagnostics;
  rate: number;
  selectedVoiceURI: string;
  boundaryCharIndex: number;
  boundaryCharLength: number;
}

const SpeechContext = createContext<SpeechSynthesisContextValue | null>(null);

// Minimal 44-byte silent WAV data URI used strictly to unlock HTMLAudioElement inside a user click gesture
const SILENT_UNLOCK_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function base64ToAudioBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function SpeechProvider({ children }: { children: ReactNode }) {
  const { settings, updateSettings } = useSettings();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getAvailableVoices());
  const [status, setStatus] = useState<SpeechStatus>('IDLE');
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeText, setActiveText] = useState('');
  const [activeLanguage, setActiveLanguage] = useState<SpokenLanguage>(settings.speechLanguage);
  const [activeEngine, setActiveEngine] = useState<'browser' | 'gemini-tts' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [boundaryCharIndex, setBoundaryCharIndex] = useState(-1);
  const [boundaryCharLength, setBoundaryCharLength] = useState(0);

  const browserSupported = isSpeechSynthesisSupported();

  // Persistent HTMLAudioElement unlocked synchronously on user gesture
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const tokenRef = useRef(0);
  const lastRequestRef = useRef<{ text: string; options: GlobalSpeakOptions } | null>(null);
  const activeEngineRef = useRef<'browser' | 'gemini-tts' | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof window === 'undefined') return null;
    if (!audioElRef.current) {
      audioElRef.current = new Audio();
      audioElRef.current.preload = 'auto';
    }
    return audioElRef.current;
  }, []);

  const revokeObjectUrl = useCallback(() => {
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  // Load and monitor browser voices reliably across Chrome, Safari, Edge, Firefox
  useEffect(() => {
    if (!browserSupported) return;
    const syncVoices = () => {
      const next = getAvailableVoices();
      if (next.length > 0) {
        setVoices(next);
      }
    };
    syncVoices();
    const unsub = subscribeToVoicesChanged(syncVoices);
    // Short fallback poll for browsers where getVoices() populates asynchronously without firing voiceschanged
    let polls = 0;
    const pollId = window.setInterval(() => {
      polls += 1;
      const next = getAvailableVoices();
      if (next.length > 0 || polls >= 8) {
        if (next.length > 0) setVoices(next);
        window.clearInterval(pollId);
      }
    }, 250);
    return () => {
      unsub();
      window.clearInterval(pollId);
    };
  }, [browserSupported]);

  const hindiDiagnostics = useMemo(() => inspectHindiVoiceSupport(voices), [voices]);

  const stopInternal = useCallback(
    (nextStatus: SpeechStatus = 'IDLE') => {
      tokenRef.current += 1;
      clearWatchdog();
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;

      browserStop();

      const audio = audioElRef.current;
      if (audio) {
        audio.onplay = null;
        audio.onpause = null;
        audio.onended = null;
        audio.onerror = null;
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore already stopped audio
        }
      }
      revokeObjectUrl();

      activeEngineRef.current = null;
      setActiveEngine(null);
      setIsLoadingAudio(false);
      setStatus(nextStatus);
      setBoundaryCharIndex(-1);
      setBoundaryCharLength(0);
      if (nextStatus === 'IDLE') {
        setActiveId(null);
      }
    },
    [clearWatchdog, revokeObjectUrl]
  );

  // Clean up on full provider unmount only
  useEffect(() => {
    return () => {
      stopInternal('IDLE');
    };
  }, [stopInternal]);

  const playViaGeminiTts = useCallback(
    async (
      cleanText: string,
      lang: SpokenLanguage,
      rate: number,
      volume: number,
      token: number,
      opts: GlobalSpeakOptions
    ): Promise<boolean> => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsLoadingAudio(true);
      setActiveEngine('gemini-tts');
      activeEngineRef.current = 'gemini-tts';

      try {
        const result = await requestNeuralTts(cleanText, lang, 'Kore', controller.signal);
        if (tokenRef.current !== token) return false;

        const audio = ensureAudioElement();
        if (!audio) {
          throw new Error('Audio playback element is unavailable in this browser.');
        }

        revokeObjectUrl();
        const url = base64ToAudioBlobUrl(result.audioBase64, result.mimeType);
        activeObjectUrlRef.current = url;

        audio.src = url;
        audio.playbackRate = Math.max(0.6, Math.min(1.8, rate));
        audio.volume = Math.max(0, Math.min(1, volume));

        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (ok: boolean) => {
            if (!settled) {
              settled = true;
              resolve(ok);
            }
          };

          audio.onplay = () => {
            if (tokenRef.current !== token) return;
            setIsLoadingAudio(false);
            setStatus('SPEAKING');
            setError(null);
            opts.onStart?.();
            finish(true);
          };

          audio.onpause = () => {
            if (tokenRef.current !== token) return;
            if (!audio.ended && audio.currentTime > 0) {
              setStatus('PAUSED');
            }
          };

          audio.onended = () => {
            if (tokenRef.current !== token) return;
            setIsLoadingAudio(false);
            setStatus('COMPLETED');
            setActiveEngine(null);
            activeEngineRef.current = null;
            revokeObjectUrl();
            opts.onEnd?.();
            finish(true);
          };

          audio.onerror = () => {
            if (tokenRef.current !== token) return;
            const msg = 'Audio playback could not start on this device. Tap Retry to listen.';
            setIsLoadingAudio(false);
            setStatus('ERROR');
            setError(msg);
            setActiveEngine(null);
            activeEngineRef.current = null;
            revokeObjectUrl();
            opts.onError?.(msg);
            finish(false);
          };

          audio
            .play()
            .then(() => {
              if (tokenRef.current !== token) {
                audio.pause();
                finish(false);
              }
            })
            .catch(() => {
              if (tokenRef.current !== token) {
                finish(false);
                return;
              }
              const msg = 'Your browser paused automatic audio playback. Tap the button again to listen.';
              setIsLoadingAudio(false);
              setStatus('ERROR');
              setError(msg);
              setActiveEngine(null);
              activeEngineRef.current = null;
              opts.onError?.(msg);
              finish(false);
            });
        });
      } catch (err) {
        if (tokenRef.current !== token) return false;
        if (err instanceof DOMException && err.name === 'AbortError') return false;

        // If Gemini TTS fails (e.g. offline) and browser speech is supported, try browser speech directly
        if (browserSupported) {
          setIsLoadingAudio(false);
          const started = browserSpeak(cleanText, {
            lang,
            rate,
            volume,
            voiceURI: opts.voiceURI ?? settingsRef.current.voiceURI,
            onStart: () => {
              if (tokenRef.current !== token) return;
              setActiveEngine('browser');
              activeEngineRef.current = 'browser';
              setStatus('SPEAKING');
              setError(null);
              opts.onStart?.();
            },
            onEnd: () => {
              if (tokenRef.current !== token) return;
              setStatus('COMPLETED');
              setActiveEngine(null);
              activeEngineRef.current = null;
              opts.onEnd?.();
            },
            onBoundary: (idx, len) => {
              if (tokenRef.current !== token) return;
              setBoundaryCharIndex(idx);
              setBoundaryCharLength(len);
              opts.onBoundary?.(idx, len);
            },
            onError: () => {
              if (tokenRef.current !== token) return;
              const msg =
                'Speech playback is unavailable right now. Check your device audio or install a Hindi voice pack.';
              setStatus('ERROR');
              setError(msg);
              opts.onError?.(msg);
            },
          });
          if (started) return true;
        }

        const friendly =
          err instanceof Error && err.message
            ? err.message
            : 'Could not start spoken audio right now. Please tap Retry.';
        setIsLoadingAudio(false);
        setStatus('ERROR');
        setError(friendly);
        setActiveEngine(null);
        activeEngineRef.current = null;
        opts.onError?.(friendly);
        return false;
      }
    },
    [browserSupported, ensureAudioElement, revokeObjectUrl]
  );

  const speak = useCallback(
    async (
      text: string,
      languageOrOptions?: SpokenLanguage | GlobalSpeakOptions
    ): Promise<boolean> => {
      const cleanText = text.trim();
      if (!cleanText) return false;

      const opts: GlobalSpeakOptions =
        typeof languageOrOptions === 'string'
          ? { language: languageOrOptions }
          : languageOrOptions ?? {};

      const lang: SpokenLanguage = opts.language ?? settingsRef.current.speechLanguage;
      const rate = Math.max(0.5, Math.min(2.0, opts.rate ?? settingsRef.current.speechRate));
      const volume = Math.max(0, Math.min(1, opts.volume ?? settingsRef.current.speechVolume));
      const voiceURI = opts.voiceURI ?? settingsRef.current.voiceURI;

      // Unlock the reusable HTMLAudioElement synchronously inside the user interaction
      const audio = ensureAudioElement();
      if (audio && audio.paused) {
        try {
          audio.src = SILENT_UNLOCK_WAV;
          const p = audio.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        } catch {
          // Ignore unlock failure
        }
      }

      // Stop any previous speech cleanly before starting the new utterance
      stopInternal('IDLE');
      const token = tokenRef.current;

      lastRequestRef.current = { text: cleanText, options: { ...opts, language: lang, rate, volume, voiceURI } };
      setActiveText(cleanText);
      setActiveLanguage(lang);
      setActiveId(opts.id ?? null);
      setError(null);
      setBoundaryCharIndex(-1);
      setBoundaryCharLength(0);

      const liveVoices = getAvailableVoices();
      const effectiveVoices = liveVoices.length > 0 ? liveVoices : voices;
      if (liveVoices.length > 0 && liveVoices.length !== voices.length) {
        setVoices(liveVoices);
      }

      const strategy = decideSpeechEngineStrategy({
        voices: effectiveVoices,
        preferredLang: lang,
        text: cleanText,
        preferredVoiceURI: voiceURI,
        browserSupported,
        engineMode: opts.engineMode ?? 'auto',
      });

      setVoiceNotice(strategy.voiceNotice);

      if (strategy.primaryEngine === 'gemini') {
        return playViaGeminiTts(cleanText, lang, rate, volume, token, opts);
      }

      // Try Browser Web Speech API synchronously inside the click gesture, with automatic
      // neural TTS fallback if the browser speech engine stays silent or fails to start.
      let browserStarted = false;
      setActiveEngine('browser');
      activeEngineRef.current = 'browser';

      const dispatched = browserSpeak(cleanText, {
        lang,
        rate,
        volume,
        voiceURI,
        onVoiceNotice: (notice) => {
          if (tokenRef.current === token && notice) {
            setVoiceNotice(notice);
          }
        },
        onStart: () => {
          if (tokenRef.current !== token) return;
          browserStarted = true;
          clearWatchdog();
          setIsLoadingAudio(false);
          setStatus('SPEAKING');
          setError(null);
          opts.onStart?.();
        },
        onPause: () => {
          if (tokenRef.current !== token) return;
          setStatus('PAUSED');
        },
        onResume: () => {
          if (tokenRef.current !== token) return;
          setStatus('SPEAKING');
        },
        onEnd: () => {
          if (tokenRef.current !== token) return;
          clearWatchdog();
          setStatus('COMPLETED');
          setActiveEngine(null);
          activeEngineRef.current = null;
          setBoundaryCharIndex(-1);
          setBoundaryCharLength(0);
          opts.onEnd?.();
        },
        onBoundary: (idx, len) => {
          if (tokenRef.current !== token) return;
          setBoundaryCharIndex(idx);
          setBoundaryCharLength(len);
          opts.onBoundary?.(idx, len);
        },
        onError: () => {
          if (tokenRef.current !== token) return;
          clearWatchdog();
          if (!browserStarted) {
            void playViaGeminiTts(cleanText, lang, rate, volume, token, opts);
          } else {
            const msg = 'Speech playback stopped unexpectedly. Tap Retry to listen again.';
            setStatus('ERROR');
            setError(msg);
            opts.onError?.(msg);
          }
        },
      });

      if (!dispatched) {
        return playViaGeminiTts(cleanText, lang, rate, volume, token, opts);
      }

      // Real startup watchdog: if the browser fails to emit `onstart` within 900ms,
      // seamlessly switch to backend Gemini Neural TTS so the user actually hears audio.
      watchdogTimerRef.current = window.setTimeout(() => {
        if (tokenRef.current !== token || browserStarted) return;
        browserStop();
        setVoiceNotice(
          lang === 'english'
            ? 'Device speech engine did not respond. Playing via natural Gemini voice.'
            : 'Browser Hindi voice did not respond. Playing via natural Gemini Hindi voice.'
        );
        void playViaGeminiTts(cleanText, lang, rate, volume, token, opts);
      }, 900);

      return true;
    },
    [browserSupported, clearWatchdog, ensureAudioElement, playViaGeminiTts, stopInternal, voices]
  );

  const pause = useCallback(() => {
    if (status !== 'SPEAKING') return;
    if (activeEngineRef.current === 'gemini-tts') {
      const audio = audioElRef.current;
      if (audio && !audio.paused) {
        audio.pause();
        setStatus('PAUSED');
      }
      return;
    }
    if (activeEngineRef.current === 'browser') {
      browserPause();
      setStatus('PAUSED');
    }
  }, [status]);

  const resume = useCallback(() => {
    if (status !== 'PAUSED') return;
    if (activeEngineRef.current === 'gemini-tts') {
      const audio = audioElRef.current;
      if (audio && audio.paused) {
        audio
          .play()
          .then(() => setStatus('SPEAKING'))
          .catch(() => {
            setStatus('ERROR');
            setError('Could not resume audio. Tap Replay to listen.');
          });
      }
      return;
    }
    if (activeEngineRef.current === 'browser') {
      browserResume();
      setStatus('SPEAKING');
    }
  }, [status]);

  const stop = useCallback(() => {
    stopInternal('IDLE');
  }, [stopInternal]);

  const repeat = useCallback(async (): Promise<boolean> => {
    const last = lastRequestRef.current;
    if (!last || !last.text) return false;
    return speak(last.text, last.options);
  }, [speak]);

  const setRate = useCallback(
    (nextRate: number) => {
      const clamped = Math.max(0.6, Math.min(1.6, nextRate));
      updateSettings({ speechRate: clamped });
      if (audioElRef.current && activeEngineRef.current === 'gemini-tts') {
        audioElRef.current.playbackRate = clamped;
      }
    },
    [updateSettings]
  );

  const setVoice = useCallback(
    (voiceURI: string) => {
      updateSettings({ voiceURI });
    },
    [updateSettings]
  );

  const clearError = useCallback(() => {
    setError(null);
    if (status === 'ERROR') {
      setStatus('IDLE');
    }
  }, [status]);

  const value = useMemo<SpeechSynthesisContextValue>(
    () => ({
      speak,
      pause,
      resume,
      stop,
      repeat,
      setRate,
      setVoice,
      clearError,
      status,
      isSpeaking: status === 'SPEAKING',
      isPaused: status === 'PAUSED',
      isLoadingAudio,
      isSupported: browserSupported || true, // Always supported via Browser Web Speech + Backend Gemini TTS
      activeId,
      activeText,
      activeLanguage,
      activeEngine,
      error,
      voiceNotice,
      voices,
      hindiDiagnostics,
      rate: settings.speechRate,
      selectedVoiceURI: settings.voiceURI,
      boundaryCharIndex,
      boundaryCharLength,
    }),
    [
      speak,
      pause,
      resume,
      stop,
      repeat,
      setRate,
      setVoice,
      clearError,
      status,
      isLoadingAudio,
      browserSupported,
      activeId,
      activeText,
      activeLanguage,
      activeEngine,
      error,
      voiceNotice,
      voices,
      hindiDiagnostics,
      settings.speechRate,
      settings.voiceURI,
      boundaryCharIndex,
      boundaryCharLength,
    ]
  );

  return <SpeechContext.Provider value={value}>{children}</SpeechContext.Provider>;
}

export function useSpeechSynthesis(): SpeechSynthesisContextValue {
  const ctx = useContext(SpeechContext);
  if (!ctx) {
    throw new Error('useSpeechSynthesis must be used inside SpeechProvider');
  }
  return ctx;
}
