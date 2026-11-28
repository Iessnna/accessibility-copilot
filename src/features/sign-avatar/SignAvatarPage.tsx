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
  Volume2,
  ZoomIn,
} from 'lucide-react';
import type { CameraPreset } from '../../components/avatar/SignAvatarStage';
import ISLPhraseLibrary from '../../components/ISLPhraseLibrary';
import SpeechStatusBar from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { getUiStrings } from '../../i18n/translations';
import { translateSentenceToVerifiedSign } from '../../services/signBridgeService';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../../services/speechService';
import { compileSignSequence } from '../../sign/signEngine';
import type { ISLPhraseEntry } from '../../sign/islPhraseLibrary';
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
  const speech = useSpeechSynthesis();
  const signLanguage = settings.signLanguage;
  const t = getUiStrings(settings.appLanguage);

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
  const [playbackRunId, setPlaybackRunId] = useState(0);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [activePhraseId, setActivePhraseId] = useState<string | null>(CURATED_SIGN_PHRASES[3].id);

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
        setErrorMsg(t.avatarStudio.noVerifiedSignsError);
        return;
      }
      setSequence(result.sequence);
      setSemanticSummary(result.semanticSummary);
      setUnsupportedConcepts(result.unsupportedConcepts);
      setActivePhraseId(null);
      setPlaybackTime(0);
      setActiveIndex(0);
      setPlaybackRunId((n) => n + 1);
      setStatus('playing');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.avatarStudio.translateError);
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSelectISLPhrase = (phrase: ISLPhraseEntry) => {
    const compiled = compileSignSequence(
      phrase.glossIdsByLang[signLanguage],
      phrase.english,
      signLanguage,
      phrase.explanationByLang[signLanguage]
    );
    setSequence(compiled);
    setSemanticSummary(`${phrase.english} (${phrase.hindi})`);
    setUnsupportedConcepts([]);
    setActivePhraseId(phrase.id);
    setPlaybackTime(0);
    setActiveIndex(0);
    setPlaybackRunId((n) => n + 1);
    setStatus('playing');
    setErrorMsg(null);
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
    <div className="space-y-6">
      {/* Header + Appearance & Language Switchers */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#168C24]">
            {t.avatarStudio.eyebrow}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
            {t.avatarStudio.title}
          </h1>
          <p className="mt-1 text-sm text-[#777D87]">
            {t.avatarStudio.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Interpreter appearance"
            className="flex items-center gap-1 rounded-xl border border-[#E2E8EC] bg-white p-1"
          >
            {(['female', 'male'] as const).map((app) => (
              <button
                key={app}
                type="button"
                data-testid={`studio-gender-${app}`}
                onClick={() => updateSettings({ avatarAppearance: app })}
                aria-pressed={settings.avatarAppearance === app}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  settings.avatarAppearance === app
                    ? 'bg-[#24B32B] text-white'
                    : 'text-[#777D87] hover:text-[#24262B]'
                }`}
              >
                {app === 'female' ? t.avatarStudio.femaleAvatar : t.avatarStudio.maleAvatar}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Sign language"
            className="flex items-center gap-1 rounded-xl border border-[#E2E8EC] bg-white p-1"
          >
            {(['ASL', 'BSL', 'ISL'] as SignLanguageCode[]).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => updateSettings({ signLanguage: lang })}
                aria-pressed={signLanguage === lang}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  signLanguage === lang
                    ? 'bg-[#24B32B] text-white'
                    : 'text-[#777D87] hover:text-[#24262B]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_0.85fr] gap-6 items-start">
        {/* Main Dark Charcoal 3D Stage & Playback Dock */}
        <section
          className={
            isFullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-[#292B31]'
              : 'ac-card overflow-hidden'
          }
        >
          <div
            className={`relative w-full bg-[#292B31] ${
              isFullScreen ? 'flex-1' : 'h-[420px] sm:h-[490px]'
            }`}
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-white/75">
                  {t.twoWay.loadingAvatar}
                </div>
              }
            >
              <SignAvatarStage
                sequence={sequence}
                status={status}
                playbackTime={playbackTime}
                playbackRunId={playbackRunId}
                speed={speed}
                cameraPreset={cameraPreset}
                isFullScreen={isFullScreen}
                appearance={settings.avatarAppearance}
                onTimeUpdate={(tSec, _gloss, idx) => {
                  setPlaybackTime(tSec);
                  setActiveIndex(idx);
                }}
                onPlaybackComplete={() => {
                  setStatus('idle');
                  setPlaybackTime(0);
                  setActiveIndex(-1);
                }}
              />
            </Suspense>

            {/* Active Sign Indicator */}
            <div className="absolute left-3.5 top-3.5 max-w-[72%] rounded-xl bg-[#292B31]/90 border border-white/10 px-3.5 py-2 text-white">
              <p className="font-mono text-xs font-semibold text-[#24B32B]">
                {isTranslating
                  ? t.twoWay.translatingTo(signLanguage)
                  : status === 'idle'
                    ? sequence.originalText
                    : activeItem
                      ? `${activeItem.gloss} · ${activeItem.label}`
                      : sequence.originalText}
              </p>
              {activeItem && !isTranslating && status !== 'idle' && (
                <p className="mt-0.5 text-[11px] text-white/75 line-clamp-2">
                  {activeItem.entry.description}
                </p>
              )}
            </div>

            {/* Camera Zoom & Fullscreen Controls */}
            <div className="absolute right-3.5 top-3.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCameraPreset((prev) =>
                    prev === 'standard' ? 'hands' : prev === 'hands' ? 'wide' : 'standard'
                  )
                }
                aria-label={`Change camera framing (current: ${cameraPreset})`}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#383B43] text-white hover:bg-[#4A4E59] transition-colors cursor-pointer"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsFullScreen((v) => !v)}
                aria-label={isFullScreen ? 'Exit full-screen avatar' : 'Open full-screen avatar'}
                className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#24B32B] text-white hover:bg-[#168C24] transition-colors cursor-pointer"
              >
                {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Complete Playback Controls Bar */}
          <div className="border-t border-white/10 bg-[#292B31] p-4 sm:p-5 space-y-3.5 text-white">
            <div className="flex flex-wrap items-center gap-1.5">
              {sequence.items.map((item, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => jumpToSignIndex(idx)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer ${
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

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => jumpToSignIndex(activeIndex - 1)}
                  disabled={activeIndex <= 0}
                  aria-label="Previous sign"
                  className="btn-ac btn-ac-dark-outline btn-ac-sm h-10 w-10 p-0"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                {status === 'playing' ? (
                  <button
                    type="button"
                    data-testid="studio-pause-btn"
                    onClick={() => setStatus('paused')}
                    className="btn-ac btn-ac-dark-outline btn-ac-sm px-4 text-xs"
                  >
                    <Pause className="h-4 w-4" />
                    <span>{t.common.pause}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="studio-play-btn"
                    onClick={() => {
                      if (
                        status === 'idle' ||
                        status === 'completed' ||
                        playbackTime >= sequence.totalDuration - 0.05
                      ) {
                        setPlaybackTime(0);
                        setActiveIndex(0);
                        setPlaybackRunId((n) => n + 1);
                      }
                      setStatus('playing');
                    }}
                    className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
                  >
                    <Play className="h-4 w-4" />
                    <span>{status === 'paused' ? t.common.resume : t.common.play}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => jumpToSignIndex(activeIndex + 1)}
                  disabled={activeIndex >= sequence.items.length - 1}
                  aria-label="Next sign"
                  className="btn-ac btn-ac-dark-outline btn-ac-sm h-10 w-10 p-0"
                >
                  <SkipForward className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  data-testid="studio-replay-btn"
                  onClick={() => {
                    setPlaybackTime(0);
                    setActiveIndex(0);
                    setPlaybackRunId((n) => n + 1);
                    setStatus('playing');
                  }}
                  aria-label="Replay sequence"
                  title={t.common.replay}
                  className="btn-ac btn-ac-dark-outline btn-ac-sm h-10 w-10 p-0"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  data-testid="studio-stop-btn"
                  onClick={() => {
                    setStatus('idle');
                    setPlaybackTime(0);
                    setActiveIndex(-1);
                    setPlaybackRunId((n) => n + 1);
                  }}
                  aria-label="Stop signing"
                  title={t.common.stop}
                  className="btn-ac btn-ac-dark-outline btn-ac-sm h-10 w-10 p-0"
                >
                  <Square className="h-4 w-4" />
                </button>

                {sequence.originalText && (
                  <button
                    type="button"
                    onClick={() =>
                      void speech.speak(sequence.originalText, {
                        id: 'avatar-studio-speak',
                        language: settings.speechLanguage,
                      })
                    }
                    className="btn-ac btn-ac-dark-outline btn-ac-sm px-3 text-xs"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#24B32B]" />
                    <span>{t.common.speak}</span>
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Avatar signing speed"
                className="flex items-center gap-1 rounded-xl bg-[#383B43] p-1"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSpeed(opt)}
                    aria-pressed={speed === opt}
                    className={`rounded-lg px-2 py-1 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                      speed === opt ? 'bg-[#24B32B] text-white' : 'text-white/75 hover:text-white'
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
                className="flex-1 accent-[#24B32B]"
              />
              <span className="font-mono text-xs tabular-nums text-white/75">
                {playbackTime.toFixed(1)}s / {sequence.totalDuration.toFixed(1)}s
              </span>
            </div>

            {semanticSummary && (
              <p className="text-xs text-white/90">
                <strong className="text-[#24B32B]">{t.avatarStudio.meaning}:</strong> {semanticSummary}
              </p>
            )}
            {sequence.grammarNote && (
              <p className="text-xs text-white/75">
                <strong className="text-white">{signLanguage} {t.avatarStudio.grammar}:</strong> {sequence.grammarNote}
              </p>
            )}
            {(unsupportedConcepts.length > 0 || sequence.unmappedTokens.length > 0) && (
              <p className="rounded-xl bg-[#383B43] px-3.5 py-2 text-xs text-white/85">
                <strong className="text-[#24B32B]">{t.avatarStudio.honestCoverageNote}:</strong>{' '}
                {Array.from(new Set([...unsupportedConcepts, ...sequence.unmappedTokens])).join(', ')} — {t.avatarStudio.honestCoverageSuffix}
              </p>
            )}
          </div>
        </section>

        {/* Right: Free-Form Speech/Text Translator + Quick Starters */}
        <aside className="space-y-5">
          <SpeechStatusBar fallbackText={sequence.originalText} />

          <div className="ac-card p-5 space-y-3.5">
            <h2 className="font-display text-lg font-bold text-[#24262B]">
              {t.avatarStudio.translateHeading(signLanguage)}
            </h2>
            <p className="text-xs leading-relaxed text-[#777D87]">
              {t.avatarStudio.translateSubtitle(signLanguage)}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleTranslate(inputText);
              }}
              className="space-y-3"
            >
              <label htmlFor="avatar-studio-input" className="sr-only">
                Enter any sentence to sign on the 3D avatar
              </label>
              <textarea
                id="avatar-studio-input"
                rows={3}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={t.avatarStudio.inputPlaceholder(signLanguage)}
                className="w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:outline-none transition-colors"
              />

              {errorMsg && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-800">
                  {errorMsg}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={!isSpeechRecognitionSupported() || isTranslating}
                  className={`btn-ac flex-1 px-4 text-sm ${
                    isListening ? 'btn-ac-primary' : 'btn-ac-secondary'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#168C24]" />}
                  <span>{isListening ? t.common.listening : t.common.speak}</span>
                </button>

                <button
                  type="submit"
                  disabled={!inputText.trim() || isTranslating}
                  className="btn-ac btn-ac-primary flex-1 px-4 text-sm"
                >
                  <Send className="h-4 w-4" />
                  <span>{isTranslating ? t.avatarStudio.translating : t.avatarStudio.signSentence}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="ac-card p-5">
            <h3 className="font-display text-sm font-bold text-[#24262B] mb-3">
              {t.avatarStudio.quickStarters}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {CURATED_SIGN_PHRASES.slice(0, 8).map((phrase) => (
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
                    setActivePhraseId(phrase.id);
                    setPlaybackTime(0);
                    setActiveIndex(0);
                    setPlaybackRunId((n) => n + 1);
                    setStatus('playing');
                    setErrorMsg(null);
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                    activePhraseId === phrase.id
                      ? 'border-[#24B32B] bg-[#E8F6E8] text-[#168C24]'
                      : 'border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B] hover:bg-[#E8F6E8]'
                  }`}
                >
                  {phrase.label}
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Full Searchable 10-Category Verified ISL Library */}
      <ISLPhraseLibrary
        signLanguage={signLanguage}
        activePhraseId={activePhraseId}
        onSelectPhrase={handleSelectISLPhrase}
        compact
      />
    </div>
  );
}
