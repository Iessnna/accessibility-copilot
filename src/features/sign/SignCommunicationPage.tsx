import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  Bot,
  Hand,
  Info,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { sendUniversalChat } from '../../services/api';
import {
  consumeQueuedSignText,
  translateSentenceToVerifiedSign,
} from '../../services/signBridgeService';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  speakAloud,
  startSpeechRecognition,
  stopSpeaking,
  type SpeechSessionHandle,
} from '../../services/speechService';
import { compileSignSequence } from '../../sign/signEngine';
import {
  CURATED_SIGN_PHRASES,
  matchCuratedSignPhrase,
} from '../../utils/intentClassifier';
import type {
  CompiledSignSequence,
  PlaybackStatus,
  SignLanguageCode,
} from '../../types/communication';
import type { CaptionEntry, CuratedSignPhrase } from '../../types/platform';

const SignAvatarStage = lazy(() => import('../../components/avatar/SignAvatarStage'));

const QUICK_REPLIES_STORAGE_KEY = 'accessibility_copilot_deaf_quick_replies_v1';

const DEFAULT_DEAF_REPLIES = [
  'I need help.',
  'Please wait a moment.',
  'I want water, please.',
  'Please call a doctor.',
  'Thank you very much.',
  'Please speak slowly so captions stay clear.',
];

const SIGN_LANGUAGE_META: Record<
  SignLanguageCode,
  { name: string; grammar: string }
> = {
  ISL: {
    name: 'Indian Sign Language (ISL)',
    grammar: 'Subject-Object-Verb (SOV) order placing verbs and WH-question markers at sentence end.',
  },
  ASL: {
    name: 'American Sign Language (ASL)',
    grammar: 'Time-Topic-Comment syntax with furrowed brows for WH-questions.',
  },
  BSL: {
    name: 'British Sign Language (BSL)',
    grammar: 'Topic-Comment ordering with regional phrasing and distinct question markers.',
  },
};

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5] as const;

function loadSavedReplies(): string[] {
  if (typeof window === 'undefined') return DEFAULT_DEAF_REPLIES;
  try {
    const raw = window.localStorage.getItem(QUICK_REPLIES_STORAGE_KEY);
    if (!raw) return DEFAULT_DEAF_REPLIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_DEAF_REPLIES;
  } catch {
    return DEFAULT_DEAF_REPLIES;
  }
}

export default function SignCommunicationPage() {
  const { settings, updateSettings } = useSettings();

  // Free-Form Unrestricted Text / Speech -> Sign State
  const [freeFormInput, setFreeFormInput] = useState('');
  const [isTranslatingSign, setIsTranslatingSign] = useState(false);
  const [signError, setSignError] = useState<string | null>(null);
  const [unsupportedConcepts, setUnsupportedConcepts] = useState<string[]>([]);
  const [semanticSummary, setSemanticSummary] = useState<string>('');
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [isListeningSentence, setIsListeningSentence] = useState(false);

  // Embedded Universal AI Chatbot inside Sign Module
  const [signChatInput, setSignChatInput] = useState('');
  const [signChatMessages, setSignChatMessages] = useState<
    Array<{ id: string; role: 'user' | 'assistant'; content: string }>
  >([]);
  const [isSignChatBusy, setIsSignChatBusy] = useState(false);
  const [signChatError, setSignChatError] = useState<string | null>(null);

  // Live Captions State
  const [captionLang, setCaptionLang] = useState<'en-IN' | 'hi-IN' | 'en-US'>('hi-IN');
  const [isListeningCaptions, setIsListeningCaptions] = useState(false);
  const [interimCaption, setInterimCaption] = useState('');
  const [captionHistory, setCaptionHistory] = useState<CaptionEntry[]>([]);
  const [micError, setMicError] = useState<string | null>(null);

  // 3D Sign Avatar Playback State
  const [sequence, setSequence] = useState<CompiledSignSequence>(() =>
    compileSignSequence(
      CURATED_SIGN_PHRASES[0].glossIdsByLang[settings.signLanguage],
      CURATED_SIGN_PHRASES[0].label,
      settings.signLanguage,
      CURATED_SIGN_PHRASES[0].explanationByLang[settings.signLanguage]
    )
  );
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [playbackTime, setPlaybackTime] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [isAvatarFullScreen, setIsAvatarFullScreen] = useState(false);
  const [activePhraseId, setActivePhraseId] = useState<string | null>(CURATED_SIGN_PHRASES[0].id);

  // Quick Reply Panel State
  const [savedReplies, setSavedReplies] = useState<string[]>(loadSavedReplies);
  const [customReply, setCustomReply] = useState('');
  const [lastSpokenReply, setLastSpokenReply] = useState<string | null>(null);

  const captionSessionRef = useRef<SpeechSessionHandle | null>(null);
  const sentenceSessionRef = useRef<SpeechSessionHandle | null>(null);
  const translateAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(QUICK_REPLIES_STORAGE_KEY, JSON.stringify(savedReplies));
    } catch {
      // Ignore
    }
  }, [savedReplies]);

  useEffect(() => {
    return () => {
      captionSessionRef.current?.abort();
      sentenceSessionRef.current?.abort();
      translateAbortRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  /**
   * Free-Form Unrestricted Text / Speech -> Semantic Understanding -> Sign Grammar -> Verified 3D Avatar
   */
  const handleTranslateAnySentence = useCallback(
    async (rawSentence: string, overrideLang?: SignLanguageCode) => {
      const clean = rawSentence.trim();
      if (!clean) return;

      const targetLang = overrideLang ?? settings.signLanguage;
      translateAbortRef.current?.abort();
      const controller = new AbortController();
      translateAbortRef.current = controller;

      setIsTranslatingSign(true);
      setSignError(null);
      setUnsupportedConcepts([]);
      setFallbackNotice(null);
      setActivePhraseId(null);

      try {
        const result = await translateSentenceToVerifiedSign(clean, targetLang, controller.signal);
        setSequence(result.sequence);
        setSemanticSummary(result.semanticSummary);
        setUnsupportedConcepts(result.unsupportedConcepts);
        setFallbackNotice(result.usedFallbackNotice ?? null);
        setPlaybackTime(0);
        setPlaybackStatus('playing');
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setSignError(
          err instanceof Error
            ? err.message
            : 'Unable to translate this sentence into sign language right now.'
        );
      } finally {
        setIsTranslatingSign(false);
      }
    },
    [settings.signLanguage]
  );

  // Consume text queued by Universal AI Chatbot's "Show in Sign Language" button
  useEffect(() => {
    const queued = consumeQueuedSignText();
    if (queued) {
      setFreeFormInput(queued);
      void handleTranslateAnySentence(queued);
    }
  }, [handleTranslateAnySentence]);

  const playCuratedStarter = useCallback(
    (phrase: CuratedSignPhrase) => {
      setActivePhraseId(phrase.id);
      setSignError(null);
      setUnsupportedConcepts([]);
      setFallbackNotice(null);
      setSemanticSummary(phrase.label);
      const compiled = compileSignSequence(
        phrase.glossIdsByLang[settings.signLanguage],
        phrase.label,
        settings.signLanguage,
        phrase.explanationByLang[settings.signLanguage]
      );
      setSequence(compiled);
      setPlaybackTime(0);
      setPlaybackStatus('playing');
    },
    [settings.signLanguage]
  );

  // Step Previous / Next sign inside current sequence
  const activeSignIndex = sequence.items.findIndex(
    (it) => playbackTime >= it.startTime && playbackTime < it.endTime
  );

  const jumpToSignIndex = (index: number) => {
    if (sequence.items.length === 0) return;
    const clamped = Math.max(0, Math.min(sequence.items.length - 1, index));
    setPlaybackTime(sequence.items[clamped].startTime + 0.02);
    setPlaybackStatus('paused');
  };

  const handleToggleSentenceSpeech = () => {
    if (isListeningSentence) {
      sentenceSessionRef.current?.stop();
      setIsListeningSentence(false);
      return;
    }
    setSignError(null);
    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      onInterim: (t) => setFreeFormInput(t),
      onFinal: (finalT) => {
        setFreeFormInput(finalT);
        setIsListeningSentence(false);
        void handleTranslateAnySentence(finalT);
      },
      onError: (msg) => {
        setSignError(msg);
        setIsListeningSentence(false);
      },
      onEnd: () => setIsListeningSentence(false),
    });
    if (session) {
      sentenceSessionRef.current = session;
      setIsListeningSentence(true);
    }
  };

  const handleSendSignChat = async () => {
    const clean = signChatInput.trim();
    if (!clean || isSignChatBusy) return;

    setSignChatError(null);
    const userMsg = { id: `su-${Date.now()}`, role: 'user' as const, content: clean };
    const nextHistory = [...signChatMessages, userMsg];
    setSignChatMessages(nextHistory);
    setSignChatInput('');
    setIsSignChatBusy(true);

    try {
      const res = await sendUniversalChat({
        message: clean,
        language: settings.aiLanguage,
        profile: 'deaf',
        history: signChatMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      });
      const botMsg = { id: `sa-${Date.now()}`, role: 'assistant' as const, content: res.reply };
      setSignChatMessages((prev) => [...prev, botMsg]);
      // Automatically convert the AI reply into sign language on the 3D avatar!
      await handleTranslateAnySentence(res.reply);
    } catch (err) {
      setSignChatError(err instanceof Error ? err.message : 'Sign AI Chat could not respond.');
    } finally {
      setIsSignChatBusy(false);
    }
  };

  const handleToggleCaptions = () => {
    if (isListeningCaptions) {
      captionSessionRef.current?.stop();
      setIsListeningCaptions(false);
      setInterimCaption('');
      return;
    }

    setMicError(null);
    const session = startSpeechRecognition({
      lang: captionLang,
      continuous: true,
      onInterim: (text) => setInterimCaption(text),
      onFinal: (finalChunk) => {
        setInterimCaption('');
        const matched = matchCuratedSignPhrase(finalChunk, settings.signLanguage);
        const entry: CaptionEntry = {
          id: `cap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: finalChunk,
          language: captionLang,
          matchedPhraseId: matched?.phrase.id,
          matchedPhraseLabel: matched?.phrase.label,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        };
        setCaptionHistory((prev) => [entry, ...prev.slice(0, 29)]);
        if (matched) {
          playCuratedStarter(matched.phrase);
        } else {
          void handleTranslateAnySentence(finalChunk);
        }
      },
      onError: (msg) => {
        setMicError(msg);
        setIsListeningCaptions(false);
      },
      onEnd: () => setIsListeningCaptions(false),
    });

    if (session) {
      captionSessionRef.current = session;
      setIsListeningCaptions(true);
    }
  };

  const handleSpeakReply = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLastSpokenReply(clean);
    speakAloud(clean, {
      lang: settings.speechLanguage,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      voiceURI: settings.voiceURI,
    });
  };

  const handleSaveCustomReply = () => {
    const clean = customReply.trim();
    if (!clean) return;
    if (!savedReplies.includes(clean)) {
      setSavedReplies((prev) => [clean, ...prev]);
    }
    handleSpeakReply(clean);
    setCustomReply('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Language Selector + Two-Way Bridge */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs font-semibold text-[#FF4D9D]">
            Universal Free-Form Sign Communication · {settings.signLanguage}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
            Any Sentence to Sign Language & AI Bridge
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Select sign language"
            className="flex items-center gap-1 rounded-xl border border-[#F7F4F7]/12 bg-[#151419] p-1"
          >
            {(['ISL', 'ASL', 'BSL'] as SignLanguageCode[]).map((code) => {
              const active = settings.signLanguage === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateSettings({ signLanguage: code })}
                  aria-pressed={active}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#FF2D75] text-white'
                      : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                  }`}
                >
                  {code}
                </button>
              );
            })}
          </div>

          <Link
            to="/two-way"
            className="btn-3d btn-3d-secondary btn-3d-sm px-4 text-xs"
          >
            <span>Two-Way Camera Bridge</span>
            <ArrowRight className="h-4 w-4 text-[#FF4D9D]" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Top Split: Free-Form Text/Speech-to-Sign + Articulated 3D Avatar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_1.05fr] gap-5 items-start">
        {/* Left: Unrestricted Free-Form Sign Translator + Embedded Sign AI Chatbot */}
        <div className="space-y-5">
          <section className="liquid-surface rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
                Free-Form Text or Speech to {settings.signLanguage}
              </h2>
              <p className="mt-0.5 text-xs text-[#A6A1AA]">
                Type, paste, or speak ANY sentence in English, Hindi, or Hinglish. Gemini translates its complete meaning into authentic {settings.signLanguage} grammar using verified gestures.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTranslateAnySentence(freeFormInput);
              }}
              className="space-y-3"
            >
              <label htmlFor="freeform-sign-input" className="sr-only">
                Enter any sentence to translate into sign language
              </label>
              <textarea
                id="freeform-sign-input"
                rows={3}
                value={freeFormInput}
                onChange={(e) => setFreeFormInput(e.target.value)}
                placeholder='Example: "Kal mujhe hospital jaana hai, kya tum mere saath chal sakte ho?" or "Where is the nearest railway station?"'
                className="w-full rounded-xl border border-[#F7F4F7]/15 bg-[#09090B] p-3.5 text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA] focus:border-[#FF2D75] focus:outline-none"
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="submit"
                  disabled={!freeFormInput.trim() || isTranslatingSign}
                  className="btn-3d btn-3d-primary flex-1 px-5 text-sm"
                >
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isTranslatingSign ? `Translating to ${settings.signLanguage}...` : `Translate & Sign (${settings.signLanguage})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSentenceSpeech}
                  disabled={!isSpeechRecognitionSupported() || isTranslatingSign}
                  className={`btn-3d px-4 text-sm ${
                    isListeningSentence ? 'btn-3d-primary' : 'btn-3d-secondary'
                  }`}
                >
                  {isListeningSentence ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#FF4D9D]" />}
                  <span>{isListeningSentence ? 'Stop Mic' : 'Speak'}</span>
                </button>
              </div>
            </form>

            {/* Open-Ended Natural Example Prompts (examples only, not a restriction) */}
            <div className="flex flex-wrap gap-1.5">
              {[
                'Kal mujhe hospital jaana hai, kya tum mere saath chal sakte ho?',
                'Hello, how are you? My name is Rahul.',
                'Please bring me some water, I am feeling unwell.',
              ].map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setFreeFormInput(ex);
                    void handleTranslateAnySentence(ex);
                  }}
                  className="rounded-lg border border-[#F7F4F7]/10 bg-[#201D24] px-2.5 py-1.5 text-xs text-[#A6A1AA] hover:border-[#FF4D9D]/50 hover:text-[#F7F4F7] text-left"
                >
                  “{ex}”
                </button>
              ))}
            </div>

            {signError && (
              <p role="alert" className="rounded-xl border border-[#FF2D75]/50 bg-[#FF2D75]/15 px-3.5 py-2.5 text-xs font-medium text-[#F7F4F7]">
                {signError}
              </p>
            )}

            {fallbackNotice && (
              <p className="rounded-xl border border-[#D946EF]/40 bg-[#D946EF]/12 px-3.5 py-2 text-xs text-[#F7F4F7]">
                {fallbackNotice}
              </p>
            )}

            {unsupportedConcepts.length > 0 && (
              <div className="rounded-xl border border-[#D946EF]/40 bg-[#D946EF]/10 p-3 text-xs text-[#F7F4F7] flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#D946EF] mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">Honest Vocabulary Scope Disclosure</p>
                  <p className="mt-0.5 text-[#A6A1AA]">
                    These concepts were fingerspelled or simplified using verified gestures rather than fabricated: <strong className="text-[#F7F4F7]">{unsupportedConcepts.join(', ')}</strong>.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Integrated AI Chatbot inside Sign Module (Section 6.2 & 6.8) */}
          <section className="liquid-panel rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5 text-[#D946EF]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#F7F4F7]">
                  AI Chatbot → Automatic Sign Language
                </h2>
              </div>
              <Link to="/chat" className="text-xs font-semibold text-[#FF4D9D] hover:underline">
                Full AI Chat
              </Link>
            </div>
            <p className="text-xs text-[#A6A1AA]">
              Ask any question here — the AI answers in natural text and immediately signs the response on the 3D avatar.
            </p>

            {signChatMessages.length > 0 && (
              <div className="space-y-2 max-h-[180px] overflow-y-auto pr-1">
                {signChatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-xs ${
                      m.role === 'user'
                        ? 'bg-[#FF2D75]/20 border border-[#FF2D75]/40 text-[#F7F4F7]'
                        : 'bg-[#09090B] border border-[#F7F4F7]/10 text-[#F7F4F7]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => void handleTranslateAnySentence(m.content)}
                        className="mt-2 inline-flex items-center gap-1 font-semibold text-[#FF4D9D] hover:underline"
                      >
                        <Hand className="h-3.5 w-3.5" />
                        <span>Show in Sign Language Again</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {signChatError && (
              <p role="alert" className="text-xs text-[#FF4D9D]">{signChatError}</p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendSignChat();
              }}
              className="flex gap-2"
            >
              <label htmlFor="sign-embedded-chat" className="sr-only">
                Ask the AI chatbot and see its response in sign language
              </label>
              <input
                id="sign-embedded-chat"
                type="text"
                value={signChatInput}
                onChange={(e) => setSignChatInput(e.target.value)}
                placeholder="Ask anything — reply converts to 3D sign..."
                className="min-h-[48px] flex-1 rounded-xl border border-[#F7F4F7]/15 bg-[#09090B] px-3.5 text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA] focus:border-[#D946EF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!signChatInput.trim() || isSignChatBusy}
                className="btn-3d btn-3d-secondary px-4 text-xs"
              >
                <Send className="h-4 w-4 text-[#FF4D9D]" />
                <span>{isSignChatBusy ? '...' : 'Ask & Sign'}</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right: Articulated 3D Avatar with Complete Controls + Full-Screen */}
        <section
          className={
            isAvatarFullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-[#09090B] p-4'
              : 'liquid-surface overflow-hidden rounded-2xl'
          }
        >
          <div className="border-b border-[#F7F4F7]/10 px-5 py-3.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#F7F4F7]">
                {SIGN_LANGUAGE_META[settings.signLanguage].name}
              </h2>
              <p className="text-xs text-[#A6A1AA]">
                {SIGN_LANGUAGE_META[settings.signLanguage].grammar}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAvatarFullScreen((v) => !v)}
              aria-label={isAvatarFullScreen ? 'Exit full-screen avatar' : 'Full-screen 3D avatar'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] text-[#F7F4F7]"
            >
              {isAvatarFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>

          <div
            className={`relative w-full bg-[#151419] ${
              isAvatarFullScreen ? 'flex-1' : 'h-[350px] sm:h-[400px]'
            }`}
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-[#A6A1AA]">
                  Loading 3D sign interpreter...
                </div>
              }
            >
              <SignAvatarStage
                sequence={sequence}
                status={playbackStatus}
                playbackTime={playbackTime}
                speed={speed}
                cameraPreset="standard"
                isFullScreen={isAvatarFullScreen}
                appearance={settings.avatarAppearance}
                onTimeUpdate={(t) => setPlaybackTime(t)}
                onPlaybackComplete={() => setPlaybackStatus('completed')}
              />
            </Suspense>

            {sequence.items.length > 0 && (
              <div className="absolute left-3 top-3 max-w-[85%] rounded-lg border border-[#F7F4F7]/15 bg-[#09090B]/88 px-3 py-1.5 text-xs font-bold text-[#F7F4F7] backdrop-blur-md">
                {sequence.items[Math.max(0, activeSignIndex)]?.gloss ?? sequence.items[0].gloss} ·{' '}
                {sequence.items[Math.max(0, activeSignIndex)]?.label ?? sequence.items[0].label}
              </div>
            )}
          </div>

          {/* Complete 3D Avatar Interaction Controls (Play, Pause, Resume, Replay, Stop, Prev, Next, Speed) */}
          <div className="p-4 space-y-3 border-t border-[#F7F4F7]/10 bg-[#151419]">
            {/* Gloss Timeline Chips */}
            <div className="flex flex-wrap gap-1.5">
              {sequence.items.map((item, idx) => {
                const isCurrent = idx === activeSignIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToSignIndex(idx)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      isCurrent
                        ? 'bg-[#FF2D75] text-white'
                        : 'bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {item.gloss}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpToSignIndex(Math.max(0, activeSignIndex - 1))}
                  aria-label="Previous sign"
                  className="btn-3d btn-3d-surface btn-3d-sm px-2.5"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                {playbackStatus === 'playing' ? (
                  <button
                    type="button"
                    onClick={() => setPlaybackStatus('paused')}
                    className="btn-3d btn-3d-primary btn-3d-sm px-4 text-xs"
                  >
                    <Pause className="h-4 w-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (playbackStatus === 'completed') setPlaybackTime(0);
                      setPlaybackStatus('playing');
                    }}
                    className="btn-3d btn-3d-primary btn-3d-sm px-4 text-xs"
                  >
                    <Play className="h-4 w-4" />
                    <span>{playbackStatus === 'paused' ? 'Resume' : 'Play'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => jumpToSignIndex(activeSignIndex + 1)}
                  aria-label="Next sign"
                  className="btn-3d btn-3d-surface btn-3d-sm px-2.5"
                >
                  <SkipForward className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaybackTime(0);
                    setPlaybackStatus('playing');
                  }}
                  aria-label="Replay sequence"
                  className="btn-3d btn-3d-surface btn-3d-sm px-2.5"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaybackStatus('idle');
                    setPlaybackTime(0);
                  }}
                  aria-label="Stop sequence"
                  className="btn-3d btn-3d-surface btn-3d-sm px-2.5"
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-[#F7F4F7]/10 bg-[#09090B] p-0.5">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold ${
                      speed === s ? 'bg-[#FF2D75] text-white' : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-[#A6A1AA] space-y-1">
              {semanticSummary && (
                <p className="text-[#F7F4F7] font-medium">Meaning: {semanticSummary}</p>
              )}
              <p>{sequence.grammarNote}</p>
            </div>
          </div>
        </section>
      </div>

      {/* Live Speech-to-Text Captions */}
      <section className="liquid-surface rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Live Speech-to-Text Captions
            </h2>
            <p className="text-xs text-[#A6A1AA]">
              Spoken sentences appear instantly as high-contrast captions and automatically trigger the 3D sign interpreter above.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { code: 'hi-IN', label: 'हिन्दी / Hinglish' },
                { code: 'en-IN', label: 'English (IN)' },
                { code: 'en-US', label: 'English (US)' },
              ] as const
            ).map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setCaptionLang(item.code)}
                aria-pressed={captionLang === item.code}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  captionLang === item.code
                    ? 'bg-[#FF2D75] text-white'
                    : 'bg-[#201D24] text-[#A6A1AA] border border-[#F7F4F7]/10'
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleToggleCaptions}
              disabled={!isSpeechRecognitionSupported()}
              className={`btn-3d btn-3d-sm px-4 text-xs ${
                isListeningCaptions ? 'btn-3d-primary' : 'btn-3d-secondary'
              }`}
            >
              {isListeningCaptions ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#FF4D9D]" />}
              <span>{isListeningCaptions ? 'Stop Captions' : 'Start Live Captions'}</span>
            </button>
          </div>
        </div>

        {micError && (
          <p role="alert" className="rounded-xl bg-[#FF2D75]/15 px-3.5 py-2 text-xs text-[#F7F4F7]">
            {micError}
          </p>
        )}

        <div
          aria-live="polite"
          className="min-h-[100px] rounded-xl border border-[#F7F4F7]/12 bg-[#09090B] p-5 text-[#F7F4F7]"
        >
          <p className="font-mono text-[11px] text-[#FF4D9D] mb-1.5">
            {isListeningCaptions ? 'Live Transcript Active' : 'Caption Display'}
          </p>
          <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
            {interimCaption ||
              captionHistory[0]?.text ||
              'Tap “Start Live Captions” and have the speaker talk naturally.'}
          </p>
        </div>

        {captionHistory.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#A6A1AA]">
                Recent Captions ({captionHistory.length})
              </span>
              <button
                type="button"
                onClick={() => setCaptionHistory([])}
                className="text-xs font-semibold text-[#A6A1AA] hover:text-[#FF4D9D]"
              >
                Clear
              </button>
            </div>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[160px] overflow-y-auto">
              {captionHistory.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-[#F7F4F7]/8 bg-[#09090B]/70 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono text-[10px] text-[#A6A1AA]">{item.timestamp}</span>
                  <p className="mt-0.5 text-sm text-[#F7F4F7]">{item.text}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Instant Verified Starter Library (Optional Fast-Access Grid, NOT a restriction) */}
      <section className="liquid-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Instant Offline Verified Phrases ({CURATED_SIGN_PHRASES.length})
            </h2>
            <p className="text-xs text-[#A6A1AA]">
              Works offline without AI latency; for any custom sentence, use the Free-Form translator above.
            </p>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-[#A6A1AA]">
            <Info className="h-3.5 w-3.5 text-[#D946EF]" aria-hidden="true" />
            <span>63 verified skeletal signs + A–Z fingerspelling</span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
          {CURATED_SIGN_PHRASES.map((phrase) => {
            const active = activePhraseId === phrase.id;
            return (
              <button
                key={phrase.id}
                type="button"
                onClick={() => playCuratedStarter(phrase)}
                aria-pressed={active}
                className={`tactile-press flex min-h-[58px] flex-col items-start justify-between rounded-xl border p-3 text-left ${
                  active
                    ? 'border-[#FF2D75] bg-[#FF2D75] text-white'
                    : 'border-[#F7F4F7]/10 bg-[#09090B]/80 text-[#F7F4F7] hover:border-[#FF4D9D]/50'
                }`}
              >
                <span className="font-display text-sm font-bold leading-tight">
                  {phrase.label}
                </span>
                <span className={`mt-1 font-mono text-[10px] ${active ? 'text-white/85' : 'text-[#A6A1AA]'}`}>
                  {phrase.glossIdsByLang[settings.signLanguage].join(' · ')}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Reply Panel (Tap to Speak Aloud) */}
      <section className="liquid-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Quick Reply (Tap to Speak Aloud)
            </h2>
            <p className="text-xs text-[#A6A1AA]">
              Deaf or non-speaking users can tap any phrase or type a custom reply to speak aloud naturally.
            </p>
          </div>
          {lastSpokenReply && (
            <button
              type="button"
              onClick={() => stopSpeaking()}
              className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
            >
              Stop Voice
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {savedReplies.map((phrase) => (
            <div
              key={phrase}
              className="flex items-center gap-2 rounded-xl border border-[#F7F4F7]/10 bg-[#09090B]/70 p-2"
            >
              <button
                type="button"
                onClick={() => handleSpeakReply(phrase)}
                className="flex flex-1 min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-[#F7F4F7] hover:bg-[#201D24]"
              >
                <Volume2 className="h-4 w-4 shrink-0 text-[#FF4D9D]" aria-hidden="true" />
                <span>{phrase}</span>
              </button>
              {!DEFAULT_DEAF_REPLIES.includes(phrase) && (
                <button
                  type="button"
                  onClick={() => setSavedReplies((prev) => prev.filter((p) => p !== phrase))}
                  aria-label={`Remove saved reply ${phrase}`}
                  className="p-2 text-[#A6A1AA] hover:text-[#FF4D9D]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSpeakReply(customReply);
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <label htmlFor="deaf-quick-reply-input" className="sr-only">
            Type a custom quick reply to speak aloud
          </label>
          <input
            id="deaf-quick-reply-input"
            type="text"
            value={customReply}
            onChange={(e) => setCustomReply(e.target.value)}
            placeholder="Type a custom response to speak aloud..."
            className="min-h-[48px] flex-1 rounded-xl border border-[#F7F4F7]/15 bg-[#09090B] px-4 text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA]"
          />
          <button
            type="submit"
            disabled={!customReply.trim()}
            className="btn-3d btn-3d-primary px-5 text-sm"
          >
            <Volume2 className="h-4 w-4" />
            <span>Speak Now</span>
          </button>
          <button
            type="button"
            disabled={!customReply.trim()}
            onClick={handleSaveCustomReply}
            className="btn-3d btn-3d-surface px-4 text-sm"
          >
            <BookmarkPlus className="h-4 w-4 text-[#D946EF]" />
            <span>Save & Speak</span>
          </button>
        </form>
      </section>
    </div>
  );
}
