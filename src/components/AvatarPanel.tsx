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
  Square,
  ZoomIn,
} from 'lucide-react';
import type { CameraPreset } from './avatar/SignAvatarStage';
import { QuickPhraseIcon } from './VisualIcons';
import { QUICK_VISUAL_PHRASES, type QuickVisualPhrase } from '../sign/signEngine';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../services/speechService';
import { useSettings } from '../context/SettingsContext';
import { getUiStrings } from '../i18n/translations';
import type {
  CompiledSignSequence,
  PlaybackStatus,
  SignLanguageCode,
} from '../types/communication';

const SignAvatarStage = lazy(() => import('./avatar/SignAvatarStage'));

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5] as const;

interface AvatarPanelProps {
  signLanguage: SignLanguageCode;
  sequence: CompiledSignSequence | null;
  status: PlaybackStatus;
  playbackTime: number;
  playbackRunId?: number;
  activeGloss: string | null;
  activeIndex: number;
  speed: number;
  isTranslating: boolean;
  errorMessage: string | null;
  isFullScreen: boolean;
  onToggleFullScreen: () => void;
  onPlay: () => void;
  onPause: () => void;
  onReplay: () => void;
  onStop: () => void;
  onSeek: (time: number) => void;
  onSpeedChange: (speed: number) => void;
  onTimeUpdate: (time: number, activeGloss: string | null, activeIndex: number) => void;
  onPlaybackComplete: () => void;
  onSubmitText: (text: string) => Promise<void>;
  onTriggerQuickPhrase: (phrase: QuickVisualPhrase) => void;
  appearance?: 'female' | 'male';
  onAppearanceChange?: (appearance: 'female' | 'male') => void;
}

export default function AvatarPanel({
  signLanguage,
  sequence,
  status,
  playbackTime,
  playbackRunId = 0,
  activeGloss,
  activeIndex,
  speed,
  isTranslating,
  errorMessage,
  isFullScreen,
  onToggleFullScreen,
  onPlay,
  onPause,
  onReplay,
  onStop,
  onSeek,
  onSpeedChange,
  onTimeUpdate,
  onPlaybackComplete,
  onSubmitText,
  onTriggerQuickPhrase,
  appearance = 'female',
  onAppearanceChange,
}: AvatarPanelProps) {
  const { settings } = useSettings();
  const t = getUiStrings(settings.appLanguage);
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('standard');
  const speechSessionRef = useRef<SpeechSessionHandle | null>(null);

  const speechSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    if (!isFullScreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onToggleFullScreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreen, onToggleFullScreen]);

  useEffect(() => {
    return () => {
      speechSessionRef.current?.abort();
    };
  }, []);

  const handleToggleMic = useCallback(() => {
    if (isListening) {
      speechSessionRef.current?.stop();
      setIsListening(false);
      return;
    }

    setSpeechError(null);
    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      onInterim: (transcript) => {
        setInputText(transcript);
      },
      onFinal: (finalText) => {
        setInputText(finalText);
        void onSubmitText(finalText);
      },
      onError: (msg) => {
        setSpeechError(msg);
        setIsListening(false);
      },
      onEnd: () => {
        setIsListening(false);
        speechSessionRef.current = null;
      },
    });

    if (session) {
      speechSessionRef.current = session;
      setIsListening(true);
    }
  }, [isListening, onSubmitText, settings.speechLanguage]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputText.trim();
    if (!cleaned || isTranslating) return;
    setSpeechError(null);
    await onSubmitText(cleaned);
    setInputText('');
  };

  const progressRatio =
    sequence && sequence.totalDuration > 0
      ? Math.min(1, Math.max(0, playbackTime / sequence.totalDuration))
      : 0;

  const activeSignEntry =
    sequence && activeIndex >= 0 ? sequence.items[activeIndex] ?? null : null;

  const cycleCameraPreset = () => {
    setCameraPreset((prev) =>
      prev === 'standard' ? 'hands' : prev === 'hands' ? 'wide' : 'standard'
    );
  };

  return (
    <section
      aria-label="Person A to Person B 3D Sign Language Avatar"
      className={
        isFullScreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#292B31]'
          : 'flex flex-col gap-4'
      }
    >
      {/* Dark Charcoal 3D Signing Avatar Stage */}
      <div
        className={
          isFullScreen
            ? 'relative flex-1 w-full overflow-hidden bg-[#292B31]'
            : 'relative h-[430px] sm:h-[490px] lg:h-[520px] w-full overflow-hidden rounded-2xl border border-[#E2E8EC] bg-[#292B31] shadow-sm'
        }
      >
        <Suspense
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#292B31] text-white/75">
              <div className="h-10 w-10 rounded-full border-2 border-[#24B32B] border-t-transparent animate-spin" />
              <p className="mt-3 text-sm font-medium">{t.twoWay.loadingAvatar}</p>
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
            appearance={appearance}
            onTimeUpdate={onTimeUpdate}
            onPlaybackComplete={onPlaybackComplete}
          />
        </Suspense>

        {/* Minimal Top-Left Active Sign Overlay (Solid RGBA, no backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 right-16 flex flex-wrap items-center gap-3">
          {isTranslating ? (
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#292B31]/92 border border-white/10 px-3.5 py-2 text-sm font-medium text-white">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-[#24B32B] border-t-transparent animate-spin" />
              <span>{t.twoWay.translatingTo(signLanguage)}</span>
            </div>
          ) : activeGloss ? (
            <div className="rounded-xl bg-[#292B31]/90 border border-white/10 px-4 py-2 text-white">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-base font-bold tracking-wide text-[#24B32B]">
                  {activeGloss}
                </span>
                {activeSignEntry && (
                  <span className="text-sm text-white/90">{activeSignEntry.label}</span>
                )}
              </div>
            </div>
          ) : sequence && sequence.items.length > 0 ? (
            <div className="rounded-xl bg-[#292B31]/88 border border-white/10 px-3.5 py-2 text-sm text-white">
              <span className="font-medium">{sequence.originalText}</span>
            </div>
          ) : null}
        </div>

        {/* Top-Right Gender Switcher, Framing & Full-Screen Controls */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          {onAppearanceChange && (
            <div
              className="flex items-center gap-1 rounded-xl bg-[#383B43]/95 p-1"
              role="group"
              aria-label="3D avatar gender"
            >
              {(['female', 'male'] as const).map((gender) => (
                <button
                  key={gender}
                  type="button"
                  onClick={() => onAppearanceChange(gender)}
                  aria-pressed={appearance === gender}
                  className={`h-9 rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    appearance === gender
                      ? 'bg-[#24B32B] text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {gender === 'female' ? t.common.female : t.common.male}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={cycleCameraPreset}
            aria-label={`Change avatar zoom (current: ${cameraPreset})`}
            title="Toggle hand close-up view"
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#383B43] text-white hover:bg-[#4A4E59] transition-colors cursor-pointer"
          >
            <ZoomIn className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onToggleFullScreen}
            aria-label={isFullScreen ? 'Exit full-screen avatar' : 'Open full-screen avatar'}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#24B32B] text-white hover:bg-[#168C24] transition-colors cursor-pointer"
          >
            {isFullScreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>

        {/* Bottom Consolidated Playback Dock */}
        <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-4">
          <div className="mx-auto max-w-3xl rounded-2xl bg-[#292B31]/95 border border-white/10 px-3.5 py-3 shadow-lg">
            {sequence && sequence.items.length > 0 && (
              <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {sequence.items.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSeek(item.startTime)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap cursor-pointer ${
                        isActive
                          ? 'bg-[#24B32B] text-white font-semibold'
                          : 'bg-[#383B43] text-white/75 hover:bg-[#4A4E59] hover:text-white'
                      }`}
                    >
                      {item.gloss}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {status === 'playing' ? (
                  <button
                    type="button"
                    onClick={onPause}
                    data-testid="avatar-pause-btn"
                    aria-label={t.common.pause}
                    className="btn-ac btn-ac-dark-outline btn-ac-sm px-4 text-sm whitespace-nowrap"
                  >
                    <Pause className="h-4 w-4" />
                    <span>{t.common.pause}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPlay}
                    data-testid="avatar-play-btn"
                    disabled={!sequence || sequence.items.length === 0}
                    aria-label={status === 'paused' ? t.common.resume : t.common.play}
                    className="btn-ac btn-ac-primary btn-ac-sm px-4 text-sm whitespace-nowrap"
                  >
                    <Play className="h-4 w-4" />
                    <span>{status === 'paused' ? t.common.resume : t.common.play}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReplay}
                  data-testid="avatar-replay-btn"
                  disabled={!sequence || sequence.items.length === 0}
                  aria-label="Replay sign sequence"
                  title={t.common.replay}
                  className="btn-ac btn-ac-dark-outline btn-ac-sm h-10 w-10 p-0"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onStop}
                  data-testid="avatar-stop-btn"
                  disabled={!sequence || (status === 'idle' && playbackTime === 0)}
                  aria-label="Stop signing"
                  title={t.common.stop}
                  className="btn-ac btn-ac-dark-outline btn-ac-sm h-10 w-10 p-0"
                >
                  <Square className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-1 min-w-[120px] items-center gap-2.5">
                <input
                  type="range"
                  min={0}
                  max={sequence?.totalDuration || 1}
                  step={0.02}
                  value={sequence ? playbackTime : 0}
                  disabled={!sequence || sequence.totalDuration === 0}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Signing playback progress"
                  className="h-2 w-full cursor-pointer accent-[#24B32B] disabled:opacity-40"
                />
                <span
                  data-testid="avatar-time-display"
                  className="font-mono text-xs tabular-nums text-white/75 whitespace-nowrap"
                >
                  {playbackTime.toFixed(1)}s / {(sequence?.totalDuration ?? 0).toFixed(1)}s
                </span>
              </div>

              <div
                className="flex items-center gap-1 rounded-xl bg-[#383B43] p-1"
                role="group"
                aria-label="Signing playback speed"
              >
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSpeedChange(opt)}
                    aria-label={`Set speed to ${opt}x`}
                    aria-pressed={speed === opt}
                    className={`h-8 min-w-[36px] rounded-lg px-2 font-mono text-xs tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                      speed === opt
                        ? 'bg-[#24B32B] text-white font-semibold'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {opt}x
                  </button>
                ))}
              </div>
            </div>

            {progressRatio > 0 && sequence?.grammarNote && !isFullScreen && (
              <p className="mt-2 text-xs text-white/70 truncate">
                {signLanguage} grammar · {sequence.grammarNote}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Person A White Input Composer & Visual Quick Phrases */}
      {!isFullScreen && (
        <div className="ac-card flex flex-col gap-4 p-5">
          <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={isListening ? 'Stop microphone listening' : 'Speak into microphone'}
              className={`btn-ac h-14 sm:w-40 shrink-0 px-4 text-sm whitespace-nowrap ${
                isListening ? 'btn-ac-dark' : 'btn-ac-primary'
              }`}
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              <span>{isListening ? t.common.listening : t.common.speakNow}</span>
            </button>

            <div className="relative flex flex-1 items-center">
              <label htmlFor="person-a-message-input" className="sr-only">
                Type a message to translate into {signLanguage}
              </label>
              <input
                id="person-a-message-input"
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  isListening
                    ? t.twoWay.listeningPlaceholder
                    : t.twoWay.speakInputPlaceholder(signLanguage)
                }
                maxLength={500}
                className="h-14 w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 pr-14 text-base text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:ring-2 focus:ring-[#24B32B]/20 focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isTranslating}
                aria-label="Translate message to 3D sign avatar"
                className="absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-lg bg-[#24B32B] text-white hover:bg-[#168C24] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>

          {(speechError || errorMessage) && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              {speechError ?? errorMessage}
            </div>
          )}

          {!speechSupported && !speechError && (
            <p className="text-xs text-[#777D87]">
              {t.twoWay.voiceUnavailableNote}
            </p>
          )}

          {/* One-tap Visual Verified Phrases */}
          <div>
            <p className="mb-2.5 text-xs font-semibold text-[#777D87]">
              {t.twoWay.quickSignsHeading}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_VISUAL_PHRASES.map((phrase) => (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => onTriggerQuickPhrase(phrase)}
                  className="flex min-h-[52px] items-center gap-2.5 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3 py-2 text-left text-sm font-semibold text-[#24262B] hover:border-[#24B32B] hover:bg-[#E8F6E8] hover:text-[#168C24] transition-colors cursor-pointer"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E8F6E8] text-[#168C24]">
                    <QuickPhraseIcon iconKey={phrase.iconKey} className="h-5 w-5" />
                  </span>
                  <span className="truncate">{phrase.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
