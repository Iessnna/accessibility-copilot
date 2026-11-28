import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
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
  ZoomIn,
} from 'lucide-react';
import type { CameraPreset } from '../../components/avatar/SignAvatarStage';
import { useSettings } from '../../context/SettingsContext';
import { translateSentenceToVerifiedSign } from '../../services/signBridgeService';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../../services/speechService';
import { compileSignSequence } from '../../sign/signEngine';
import { CURATED_SIGN_PHRASES } from '../../utils/intentClassifier';
import type {
  CompiledSignSequence,
  PlaybackStatus,
  SignLanguageCode,
} from '../../types/communication';

const SignAvatarStage = lazy(() => import('../../components/avatar/SignAvatarStage'));

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5] as const;

export default function SignAvatarPage() {
  const { settings, updateSettings } = useSettings();
  const signLanguage = settings.signLanguage;

  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [semanticSummary, setSemanticSummary] = useState<string>('');
  const [unsupportedConcepts, setUnsupportedConcepts] = useState<string[]>([]);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('standard');
  const [isFullScreen, setIsFullScreen] = useState(false);

  const [sequence, setSequence] = useState<CompiledSignSequence>(() =>
    compileSignSequence(
      CURATED_SIGN_PHRASES[3].glossIdsByLang[signLanguage],
      CURATED_SIGN_PHRASES[3].label,
      signLanguage,
      CURATED_SIGN_PHRASES[3].explanationByLang[signLanguage]
    )
  );
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [playbackTime, setPlaybackTime] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [speed, setSpeed] = useState(1);

  const speechRef = useRef<SpeechSessionHandle | null>(null);

  useEffect(() => {
    return () => {
      speechRef.current?.abort();
    };
  }, []);

  const jumpToSignIndex = useCallback(
    (nextIdx: number) => {
      if (!sequence || sequence.items.length === 0) return;
      const clamped = Math.max(0, Math.min(sequence.items.length - 1, nextIdx));
      const target = sequence.items[clamped];
      setActiveIndex(clamped);
      setPlaybackTime(target.startTime + 0.02);
    },
    [sequence]
  );

  const handleTranslate = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setErrorMsg(null);
    setSemanticSummary('');
    setUnsupportedConcepts([]);
    setIsTranslating(true);
    try {
      const result = await translateSentenceToVerifiedSign(clean, signLanguage);
      if (result.sequence.items.length === 0) {
        setErrorMsg(
          'No verified signs could be mapped for this phrasing. Try simpler everyday words or pick a verified phrase.'
        );
        return;
      }
      setSequence(result.sequence);
      setSemanticSummary(result.semanticSummary);
      setUnsupportedConcepts(result.unsupportedConcepts);
      setPlaybackTime(0);
      setActiveIndex(0);
      setStatus('playing');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to translate text into sign sequence.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleToggleMic = () => {
    if (isListening) {
      speechRef.current?.stop();
      setIsListening(false);
      return;
    }
    setErrorMsg(null);
    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      onInterim: (t) => setInputText(t),
      onFinal: (finalText) => {
        setInputText(finalText);
        setIsListening(false);
        void handleTranslate(finalText);
      },
      onError: (m) => {
        setErrorMsg(m);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
    if (session) {
      speechRef.current = session;
      setIsListening(true);
    }
  };

  const activeItem =
    activeIndex >= 0 && sequence.items[activeIndex]
      ? sequence.items[activeIndex]
      : sequence.items[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Header + Appearance & Language Switchers */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FF4D9D]">
            3D Sign Language Avatar Studio
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
            Articulated 3D Sign Interpreter
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Male / Female Interpreter Appearance Toggle */}
          <div
            role="group"
            aria-label="Interpreter appearance"
            className="flex items-center gap-1 rounded-xl border border-[#F7F4F7]/10 bg-[#151419] p-1"
          >
            {(['female', 'male'] as const).map((app) => (
              <button
                key={app}
                type="button"
                onClick={() => updateSettings({ avatarAppearance: app })}
                aria-pressed={settings.avatarAppearance === app}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition-colors ${
                  settings.avatarAppearance === app
                    ? 'bg-[#FF2D75] text-[#F7F4F7]'
                    : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                }`}
              >
                {app} Avatar
              </button>
            ))}
          </div>

          {/* Sign Language Selector */}
          <div
            role="group"
            aria-label="Sign language"
            className="flex items-center gap-1 rounded-xl border border-[#F7F4F7]/10 bg-[#151419] p-1"
          >
            {(['ASL', 'BSL', 'ISL'] as SignLanguageCode[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => updateSettings({ signLanguage: lang })}
                aria-pressed={signLanguage === lang}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  signLanguage === lang
                    ? 'bg-[#FF2D75] text-[#F7F4F7]'
                    : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_0.85fr] gap-5 items-start">
        {/* Main 3D Stage & Full Playback Dock */}
        <section
          className={
            isFullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-[#09090B]'
              : 'liquid-surface overflow-hidden rounded-2xl'
          }
        >
          <div
            className={`relative w-full bg-[#151419] ${
              isFullScreen ? 'flex-1' : 'h-[420px] sm:h-[490px]'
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
                status={status}
                playbackTime={playbackTime}
                speed={speed}
                cameraPreset={cameraPreset}
                isFullScreen={isFullScreen}
                appearance={settings.avatarAppearance}
                onTimeUpdate={(t, _gloss, idx) => {
                  setPlaybackTime(t);
                  if (idx >= 0) setActiveIndex(idx);
                }}
                onPlaybackComplete={() => setStatus('completed')}
              />
            </Suspense>

            {/* Active Sign Indicator */}
            <div className="absolute left-3 top-3 max-w-[72%] rounded-xl border border-[#F7F4F7]/12 bg-[#09090B]/90 px-3.5 py-2 text-[#F7F4F7] shadow">
              <p className="font-mono text-xs font-bold text-[#FF4D9D]">
                {isTranslating
                  ? `Translating to ${signLanguage}...`
                  : activeItem
                    ? `${activeItem.gloss} · ${activeItem.label}`
                    : sequence.originalText}
              </p>
              {activeItem && !isTranslating && (
                <p className="mt-0.5 text-[11px] text-[#A6A1AA] line-clamp-2">
                  {activeItem.entry.description}
                </p>
              )}
            </div>

            {/* Camera Zoom & Fullscreen Controls */}
            <div className="absolute right-3 top-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCameraPreset((prev) =>
                    prev === 'standard' ? 'hands' : prev === 'hands' ? 'wide' : 'standard'
                  )
                }
                aria-label={`Change camera framing (current: ${cameraPreset})`}
                className="btn-3d btn-3d-surface !min-h-[42px] h-10 w-10 p-0"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsFullScreen((v) => !v)}
                aria-label={isFullScreen ? 'Exit full-screen avatar' : 'Open full-screen avatar'}
                className="btn-3d btn-3d-primary !min-h-[42px] h-10 w-10 p-0"
              >
                {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Complete Playback Controls Bar */}
          <div className="border-t border-[#F7F4F7]/10 bg-[#151419] p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {sequence.items.map((item, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => jumpToSignIndex(idx)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                      isCurrent
                        ? 'bg-[#FF2D75] text-[#F7F4F7]'
                        : 'bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {item.gloss}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpToSignIndex(activeIndex - 1)}
                  disabled={activeIndex <= 0}
                  aria-label="Previous sign"
                  className="btn-3d btn-3d-surface !min-h-[42px] h-10 w-10 p-0 disabled:opacity-35"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                {status === 'playing' ? (
                  <button
                    type="button"
                    onClick={() => setStatus('paused')}
                    className="btn-3d btn-3d-surface !min-h-[42px] px-4 text-xs"
                  >
                    <Pause className="h-4 w-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (status === 'completed' || playbackTime >= sequence.totalDuration - 0.05) {
                        setPlaybackTime(0);
                        setActiveIndex(0);
                      }
                      setStatus('playing');
                    }}
                    className="btn-3d btn-3d-primary !min-h-[42px] px-4 text-xs"
                  >
                    <Play className="h-4 w-4" />
                    <span>{status === 'paused' ? 'Resume' : 'Play'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => jumpToSignIndex(activeIndex + 1)}
                  disabled={activeIndex >= sequence.items.length - 1}
                  aria-label="Next sign"
                  className="btn-3d btn-3d-surface !min-h-[42px] h-10 w-10 p-0 disabled:opacity-35"
                >
                  <SkipForward className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaybackTime(0);
                    setActiveIndex(0);
                    setStatus('playing');
                  }}
                  aria-label="Replay sequence"
                  className="btn-3d btn-3d-surface !min-h-[42px] h-10 w-10 p-0"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStatus('idle');
                    setPlaybackTime(0);
                    setActiveIndex(0);
                  }}
                  aria-label="Stop signing"
                  className="btn-3d btn-3d-surface !min-h-[42px] h-10 w-10 p-0"
                >
                  <Square className="h-4 w-4" />
                </button>
              </div>

              <div
                role="group"
                aria-label="Avatar signing speed"
                className="flex items-center gap-1 rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] p-1"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSpeed(opt)}
                    aria-pressed={speed === opt}
                    className={`rounded-lg px-2 py-1 font-mono text-xs font-bold transition-colors ${
                      speed === opt
                        ? 'bg-[#FF2D75] text-[#F7F4F7]'
                        : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {opt}x
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                aria-label="Avatar animation timeline"
                min={0}
                max={Math.max(sequence.totalDuration, 0.1)}
                step={0.02}
                value={Math.min(playbackTime, sequence.totalDuration)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setPlaybackTime(val);
                  const idx = sequence.items.findIndex(
                    (it) => val >= it.startTime && val <= it.endTime
                  );
                  if (idx >= 0) setActiveIndex(idx);
                }}
                className="flex-1 accent-[#FF2D75]"
              />
              <span className="font-mono text-xs tabular-nums text-[#A6A1AA]">
                {playbackTime.toFixed(1)}s / {sequence.totalDuration.toFixed(1)}s
              </span>
            </div>

            {semanticSummary && (
              <p className="text-xs text-[#F7F4F7]/90">
                <strong className="text-[#FF4D9D]">Meaning:</strong> {semanticSummary}
              </p>
            )}
            {sequence.grammarNote && (
              <p className="text-xs text-[#A6A1AA]">
                <strong className="text-[#F7F4F7]">{signLanguage} Grammar:</strong> {sequence.grammarNote}
              </p>
            )}
            {(unsupportedConcepts.length > 0 || sequence.unmappedTokens.length > 0) && (
              <p className="rounded-lg border border-[#D946EF]/35 bg-[#D946EF]/10 px-3 py-2 text-xs text-[#F7F4F7]">
                <strong className="text-[#D946EF]">Honest coverage note:</strong>{' '}
                {Array.from(new Set([...unsupportedConcepts, ...sequence.unmappedTokens])).join(', ')} — not in the verified 3D sign dictionary (never fabricated).
              </p>
            )}
          </div>
        </section>

        {/* Right: Free-Form Speech/Text Translator + Verified Phrase Launcher */}
        <aside className="space-y-4">
          <div className="liquid-surface rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Translate Any Speech or Text to {signLanguage}
            </h2>
            <p className="text-xs leading-relaxed text-[#A6A1AA]">
              Free-form pipeline: Any Sentence → Gemini Semantic Understanding → {signLanguage} Grammar → Verified 3D Skeletal Gestures & Fingerspelling.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTranslate(inputText);
              }}
              className="space-y-2.5"
            >
              <label htmlFor="avatar-studio-input" className="sr-only">
                Enter any sentence to sign on the 3D avatar
              </label>
              <textarea
                id="avatar-studio-input"
                rows={3}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={`Speak or type any sentence in English, Hindi, or Hinglish to sign in ${signLanguage}...`}
                className="w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] p-3 text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA]/75 focus:border-[#FF2D75] focus:outline-none"
              />

              {errorMsg && (
                <p role="alert" className="rounded-xl border border-[#FF2D75]/40 bg-[#FF2D75]/12 px-3 py-2 text-xs font-medium text-[#F7F4F7]">
                  {errorMsg}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={!isSpeechRecognitionSupported() || isTranslating}
                  className={`btn-3d flex-1 px-4 text-sm disabled:opacity-45 ${
                    isListening ? 'btn-3d-secondary' : 'btn-3d-surface'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>{isListening ? 'Listening...' : 'Speak'}</span>
                </button>

                <button
                  type="submit"
                  disabled={!inputText.trim() || isTranslating}
                  className="btn-3d btn-3d-primary flex-1 px-4 text-sm disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                  <span>{isTranslating ? 'Translating...' : 'Sign Sentence'}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="liquid-surface rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-[#F7F4F7] mb-3">
              Instant Verified {signLanguage} Starter Phrases
            </h3>
            <div className="grid grid-cols-2 gap-2 max-h-[290px] overflow-y-auto pr-1">
              {CURATED_SIGN_PHRASES.map((phrase) => (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => {
                    const compiled = compileSignSequence(
                      phrase.glossIdsByLang[signLanguage],
                      phrase.label,
                      signLanguage,
                      phrase.explanationByLang[signLanguage]
                    );
                    setSequence(compiled);
                    setSemanticSummary('');
                    setUnsupportedConcepts([]);
                    setPlaybackTime(0);
                    setActiveIndex(0);
                    setStatus('playing');
                    setErrorMsg(null);
                  }}
                  className="btn-3d btn-3d-surface !min-h-[44px] !justify-start px-3 py-2 text-left text-xs"
                >
                  {phrase.label}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
