import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  Bot,
  Hand,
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
import ISLPhraseLibrary from '../../components/ISLPhraseLibrary';
import SpeechStatusBar from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import type { ISLPhraseEntry } from '../../sign/islPhraseLibrary';
import { sendUniversalChat } from '../../services/api';
import {
  consumeQueuedSignText,
  translateSentenceToVerifiedSign,
} from '../../services/signBridgeService';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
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

const SIGN_LANGUAGE_META: Record<SignLanguageCode, { name: string; grammar: string }> = {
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
  const speech = useSpeechSynthesis();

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
  const [playbackRunId, setPlaybackRunId] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [isAvatarFullScreen, setIsAvatarFullScreen] = useState(false);
  const [activePhraseId, setActivePhraseId] = useState<string | null>(CURATED_SIGN_PHRASES[0].id);

  // Quick Reply Panel State
  const [savedReplies, setSavedReplies] = useState<string[]>(loadSavedReplies);
  const [customReply, setCustomReply] = useState('');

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
    };
  }, []);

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
        setPlaybackRunId((n) => n + 1);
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
      setPlaybackRunId((n) => n + 1);
      setPlaybackStatus('playing');
    },
    [settings.signLanguage]
  );

  const playISLPhrase = useCallback(
    (phrase: ISLPhraseEntry) => {
      setActivePhraseId(phrase.id);
      setSignError(null);
      setUnsupportedConcepts([]);
      setFallbackNotice(null);
      setSemanticSummary(`${phrase.english} (${phrase.hindi})`);
      const compiled = compileSignSequence(
        phrase.glossIdsByLang[settings.signLanguage],
        phrase.english,
        settings.signLanguage,
        phrase.explanationByLang[settings.signLanguage]
      );
      setSequence(compiled);
      setPlaybackTime(0);
      setPlaybackRunId((n) => n + 1);
      setPlaybackStatus('playing');
    },
    [settings.signLanguage]
  );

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

  const handleSpeakReply = (text: string, id?: string) => {
    const clean = text.trim();
    if (!clean) return;
    void speech.speak(clean, {
      id: id ?? `sign-reply-${clean.slice(0, 12)}`,
      language: settings.speechLanguage,
    });
  };

  const handleSaveCustomReply = () => {
    const clean = customReply.trim();
    if (!clean) return;
    if (!savedReplies.includes(clean)) {
      setSavedReplies((prev) => [clean, ...prev]);
    }
    handleSpeakReply(clean, 'sign-custom-reply');
    setCustomReply('');
  };

  return (
    <div className="space-y-6">
      {/* Header + Avatar Gender + Sign Language Selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#168C24]">
            Sign Communication · {settings.signLanguage}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
            Text & Speech to 3D Sign Language
          </h1>
          <p className="mt-1 text-sm text-[#777D87]">
            Type or speak any sentence to animate it on the 3D sign avatar, or tap Quick Reply to speak aloud.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="3D avatar gender"
            className="flex items-center gap-1 rounded-xl border border-[#E2E8EC] bg-white p-1"
          >
            {(['female', 'male'] as const).map((app) => {
              const active = settings.avatarAppearance === app;
              return (
                <button
                  key={app}
                  type="button"
                  onClick={() => updateSettings({ avatarAppearance: app })}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    active ? 'bg-[#24B32B] text-white' : 'text-[#777D87] hover:text-[#24262B]'
                  }`}
                >
                  {app}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Select sign language"
            className="flex items-center gap-1 rounded-xl border border-[#E2E8EC] bg-white p-1"
          >
            {(['ISL', 'ASL', 'BSL'] as SignLanguageCode[]).map((code) => {
              const active = settings.signLanguage === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateSettings({ signLanguage: code })}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'bg-[#24B32B] text-white' : 'text-[#777D87] hover:text-[#24262B]'
                  }`}
                >
                  {code}
                </button>
              );
            })}
          </div>

          <Link to="/two-way" className="btn-ac btn-ac-secondary btn-ac-sm px-4 text-xs">
            <span>Two-Way Camera Bridge</span>
            <ArrowRight className="h-4 w-4 text-[#168C24]" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Top Split: Free-Form Text/Speech-to-Sign + Articulated 3D Avatar */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_1.05fr] gap-6 items-start">
        {/* Left: Unrestricted Free-Form Sign Translator + Embedded Sign AI Chatbot */}
        <div className="space-y-6">
          <section className="ac-card p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#24262B]">
                Free-Form Text or Speech to {settings.signLanguage}
              </h2>
              <p className="mt-1 text-xs text-[#777D87] leading-relaxed">
                Type, paste, or speak any sentence in English, Hindi, or Hinglish to translate into authentic {settings.signLanguage} grammar.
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
                placeholder='Example: "Kal mujhe hospital jaana hai" or "Where is the nearest railway station?"'
                className="w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:ring-2 focus:ring-[#24B32B]/20 focus:outline-none transition-colors"
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="submit"
                  disabled={!freeFormInput.trim() || isTranslatingSign}
                  className="btn-ac btn-ac-primary flex-1 px-5 text-sm"
                >
                  <Hand className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isTranslatingSign
                      ? `Translating to ${settings.signLanguage}...`
                      : `Translate & Sign (${settings.signLanguage})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSentenceSpeech}
                  disabled={!isSpeechRecognitionSupported() || isTranslatingSign}
                  className={`btn-ac px-4 text-sm ${
                    isListeningSentence ? 'btn-ac-primary' : 'btn-ac-secondary'
                  }`}
                >
                  {isListeningSentence ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#168C24]" />}
                  <span>{isListeningSentence ? 'Stop Mic' : 'Speak'}</span>
                </button>

                <button
                  type="button"
                  disabled={!freeFormInput.trim()}
                  onClick={() => handleSpeakReply(freeFormInput, 'sign-input-tts')}
                  className="btn-ac btn-ac-surface px-4 text-sm"
                >
                  <Volume2 className="h-4 w-4 text-[#168C24]" />
                  <span>Listen</span>
                </button>
              </div>
            </form>

            {/* Open-Ended Natural Example Prompts */}
            <div className="flex flex-wrap gap-2">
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
                  className="rounded-lg border border-[#E2E8EC] bg-[#F2F8FC] px-3 py-1.5 text-xs text-[#24262B] hover:border-[#24B32B] hover:bg-[#E8F6E8] hover:text-[#168C24] text-left transition-colors cursor-pointer"
                >
                  “{ex}”
                </button>
              ))}
            </div>

            {signError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                {signError}
              </p>
            )}

            {fallbackNotice && (
              <p className="rounded-xl border border-[#24B32B]/30 bg-[#E8F6E8] px-3.5 py-2 text-xs text-[#168C24]">
                {fallbackNotice}
              </p>
            )}

            {unsupportedConcepts.length > 0 && (
              <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5 text-xs text-[#24262B] flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#168C24] mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Honest Vocabulary Scope Disclosure</p>
                  <p className="mt-0.5 text-[#777D87]">
                    Fingerspelled or simplified using verified gestures: <strong className="text-[#24262B]">{unsupportedConcepts.join(', ')}</strong>.
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Integrated AI Chatbot inside Sign Module */}
          <section className="ac-card p-6 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Bot className="h-5 w-5 text-[#168C24]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#24262B]">
                  AI Chatbot → Automatic Sign Language
                </h2>
              </div>
              <Link to="/chat" className="text-xs font-semibold text-[#168C24] hover:underline">
                Full AI Chat
              </Link>
            </div>
            <p className="text-xs text-[#777D87]">
              Ask any question here — the AI replies in text, signs it on the 3D avatar, and can speak it aloud.
            </p>

            {signChatMessages.length > 0 && (
              <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                {signChatMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl p-3 text-xs ${
                      m.role === 'user'
                        ? 'bg-[#E8F6E8] text-[#24262B] border border-[#24B32B]/25'
                        : 'bg-[#F2F8FC] text-[#24262B] border border-[#E2E8EC]'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    {m.role === 'assistant' && (
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => void handleTranslateAnySentence(m.content)}
                          className="inline-flex items-center gap-1 font-semibold text-[#168C24] hover:underline cursor-pointer"
                        >
                          <Hand className="h-3.5 w-3.5" />
                          <span>Sign Again</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSpeakReply(m.content, m.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#24262B] hover:text-[#168C24] hover:underline cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-[#24B32B]" />
                          <span>Listen Aloud</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {signChatError && (
              <p role="alert" className="text-xs font-medium text-red-700">{signChatError}</p>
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
                className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3.5 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={!signChatInput.trim() || isSignChatBusy}
                className="btn-ac btn-ac-primary px-4 text-xs"
              >
                <Send className="h-4 w-4" />
                <span>{isSignChatBusy ? '...' : 'Ask & Sign'}</span>
              </button>
            </form>
          </section>
        </div>

        {/* Right: Dark Charcoal 3D Avatar Stage with Complete Controls + Full-Screen */}
        <section
          className={
            isAvatarFullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-[#292B31] p-4'
              : 'ac-card overflow-hidden'
          }
        >
          <div className={`border-b px-5 py-3.5 flex items-center justify-between gap-2 ${isAvatarFullScreen ? 'border-white/10 text-white' : 'border-[#E2E8EC] bg-white text-[#24262B]'}`}>
            <div>
              <h2 className="font-display text-base font-bold">
                {SIGN_LANGUAGE_META[settings.signLanguage].name}
              </h2>
              <p className={`text-xs ${isAvatarFullScreen ? 'text-white/70' : 'text-[#777D87]'}`}>
                {SIGN_LANGUAGE_META[settings.signLanguage].grammar}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAvatarFullScreen((v) => !v)}
              aria-label={isAvatarFullScreen ? 'Exit full-screen avatar' : 'Full-screen 3D avatar'}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                isAvatarFullScreen
                  ? 'bg-[#383B43] text-white hover:bg-[#4A4E59]'
                  : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
              }`}
            >
              {isAvatarFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
          </div>

          <div
            className={`relative w-full bg-[#292B31] ${
              isAvatarFullScreen ? 'flex-1' : 'h-[350px] sm:h-[400px]'
            }`}
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-white/75">
                  Loading 3D sign interpreter...
                </div>
              }
            >
              <SignAvatarStage
                sequence={sequence}
                status={playbackStatus}
                playbackTime={playbackTime}
                playbackRunId={playbackRunId}
                speed={speed}
                cameraPreset="standard"
                isFullScreen={isAvatarFullScreen}
                appearance={settings.avatarAppearance}
                onTimeUpdate={(t) => setPlaybackTime(t)}
                onPlaybackComplete={() => {
                  setPlaybackStatus('idle');
                  setPlaybackTime(0);
                }}
              />
            </Suspense>

            {sequence.items.length > 0 && (
              <div className="absolute left-3 top-3 max-w-[85%] rounded-lg bg-[#292B31]/90 px-3 py-1.5 text-xs font-semibold text-white border border-white/10">
                {sequence.items[Math.max(0, activeSignIndex)]?.gloss ?? sequence.items[0].gloss} ·{' '}
                {sequence.items[Math.max(0, activeSignIndex)]?.label ?? sequence.items[0].label}
              </div>
            )}
          </div>

          {/* Complete 3D Avatar Interaction Controls */}
          <div className="p-4 space-y-3 bg-[#292B31] text-white border-t border-white/10">
            {/* Gloss Timeline Chips */}
            <div className="flex flex-wrap gap-1.5">
              {sequence.items.map((item, idx) => {
                const isCurrent = idx === activeSignIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => jumpToSignIndex(idx)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#24B32B] text-white'
                        : 'bg-[#383B43] text-white/75 hover:bg-[#4A4E59] hover:text-white'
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
                  className="btn-ac btn-ac-dark-outline btn-ac-sm px-2.5"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                {playbackStatus === 'playing' ? (
                  <button
                    type="button"
                    onClick={() => setPlaybackStatus('paused')}
                    className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
                  >
                    <Pause className="h-4 w-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        playbackStatus === 'idle' ||
                        playbackStatus === 'completed' ||
                        playbackTime >= sequence.totalDuration - 0.05
                      ) {
                        setPlaybackTime(0);
                        setPlaybackRunId((n) => n + 1);
                      }
                      setPlaybackStatus('playing');
                    }}
                    className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
                  >
                    <Play className="h-4 w-4" />
                    <span>{playbackStatus === 'paused' ? 'Resume' : 'Play'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => jumpToSignIndex(activeSignIndex + 1)}
                  aria-label="Next sign"
                  className="btn-ac btn-ac-dark-outline btn-ac-sm px-2.5"
                >
                  <SkipForward className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaybackTime(0);
                    setPlaybackRunId((n) => n + 1);
                    setPlaybackStatus('playing');
                  }}
                  aria-label="Replay sequence"
                  className="btn-ac btn-ac-dark-outline btn-ac-sm px-2.5"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaybackStatus('idle');
                    setPlaybackTime(0);
                    setPlaybackRunId((n) => n + 1);
                  }}
                  aria-label="Stop sequence"
                  className="btn-ac btn-ac-dark-outline btn-ac-sm px-2.5"
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-[#383B43] p-0.5">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpeed(s)}
                    className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      speed === s ? 'bg-[#24B32B] text-white' : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/75">
              <div className="space-y-0.5 min-w-0">
                {semanticSummary && (
                  <p className="text-white font-semibold">Meaning: {semanticSummary}</p>
                )}
                <p>{sequence.grammarNote}</p>
              </div>
              {sequence.originalText && (
                <button
                  type="button"
                  onClick={() => handleSpeakReply(sequence.originalText, 'sign-seq-tts')}
                  className="btn-ac btn-ac-dark-outline btn-ac-sm px-3 text-xs shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#24B32B]" />
                  <span>Speak Text</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Live Speech-to-Text Captions */}
      <section className="ac-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#24262B]">
              Live Speech-to-Text Captions
            </h2>
            <p className="text-xs text-[#777D87]">
              Spoken sentences appear instantly as clear captions and trigger the 3D sign interpreter above.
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
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  captionLang === item.code
                    ? 'bg-[#24B32B] text-white'
                    : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleToggleCaptions}
              disabled={!isSpeechRecognitionSupported()}
              className={`btn-ac btn-ac-sm px-4 text-xs ${
                isListeningCaptions ? 'btn-ac-primary' : 'btn-ac-secondary'
              }`}
            >
              {isListeningCaptions ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#168C24]" />}
              <span>{isListeningCaptions ? 'Stop Captions' : 'Start Live Captions'}</span>
            </button>
          </div>
        </div>

        {micError && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {micError}
          </p>
        )}

        <div
          aria-live="polite"
          className="min-h-[100px] rounded-xl border border-[#E2E8EC] bg-[#292B31] p-5 text-white"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#24B32B] mb-1.5">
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
              <span className="text-xs font-semibold text-[#777D87]">
                Recent Captions ({captionHistory.length})
              </span>
              <button
                type="button"
                onClick={() => setCaptionHistory([])}
                className="text-xs font-semibold text-[#777D87] hover:text-[#168C24] cursor-pointer"
              >
                Clear
              </button>
            </div>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[160px] overflow-y-auto">
              {captionHistory.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono text-[10px] text-[#777D87]">{item.timestamp}</span>
                    <p className="mt-0.5 text-sm text-[#24262B]">{item.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSpeakReply(item.text, item.id)}
                    aria-label="Speak caption aloud"
                    className="p-1.5 text-[#168C24] hover:bg-[#E8F6E8] rounded-lg cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Expanded 10-Category Searchable Verified ISL Starter Phrases Library */}
      <ISLPhraseLibrary
        signLanguage={settings.signLanguage}
        activePhraseId={activePhraseId}
        onSelectPhrase={playISLPhrase}
      />

      {/* Quick Reply Panel (Tap to Speak Aloud) */}
      <section className="ac-card p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#24262B]">
            Quick Reply (Tap to Speak Aloud)
          </h2>
          <p className="text-xs text-[#777D87]">
            Tap any phrase or type a custom reply to speak aloud immediately.
          </p>
        </div>

        <SpeechStatusBar />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {savedReplies.map((phrase) => {
            const active = speech.activeText === phrase && (speech.isSpeaking || speech.isLoadingAudio);
            return (
              <div
                key={phrase}
                className={`flex items-center gap-2 rounded-xl border p-1.5 transition-colors ${
                  active
                    ? 'border-[#24B32B] bg-[#E8F6E8]'
                    : 'border-[#E2E8EC] bg-[#F2F8FC] hover:border-[#24B32B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSpeakReply(phrase)}
                  className="flex flex-1 min-h-[44px] items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold text-[#24262B] cursor-pointer"
                >
                  <Volume2 className="h-4 w-4 shrink-0 text-[#24B32B]" aria-hidden="true" />
                  <span>{phrase}</span>
                </button>
                {!DEFAULT_DEAF_REPLIES.includes(phrase) && (
                  <button
                    type="button"
                    onClick={() => setSavedReplies((prev) => prev.filter((p) => p !== phrase))}
                    aria-label={`Remove saved reply ${phrase}`}
                    className="p-2 text-[#777D87] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSpeakReply(customReply, 'sign-custom-reply');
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
            className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:outline-none transition-colors"
          />
          <button
            type="submit"
            disabled={!customReply.trim()}
            className="btn-ac btn-ac-primary px-5 text-sm"
          >
            <Volume2 className="h-4 w-4" />
            <span>Speak Now</span>
          </button>
          <button
            type="button"
            disabled={!customReply.trim()}
            onClick={handleSaveCustomReply}
            className="btn-ac btn-ac-secondary px-4 text-sm"
          >
            <BookmarkPlus className="h-4 w-4 text-[#168C24]" />
            <span>Save & Speak</span>
          </button>
        </form>
      </section>
    </div>
  );
}
