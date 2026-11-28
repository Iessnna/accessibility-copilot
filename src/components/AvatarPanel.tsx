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
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../services/speechService';
import type {
  CompiledSignSequence,
  PlaybackStatus,
  SignLanguageCode,
} from '../types/communication';

// Lazy-load the 3D avatar renderer so initial bundle stays lean and responsive
const SignAvatarStage = lazy(() => import('./avatar/SignAvatarStage'));

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5] as const;

interface AvatarPanelProps {
  signLanguage: SignLanguageCode;
  sequence: CompiledSignSequence | null;
  status: PlaybackStatus;
  playbackTime: number;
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
}

export default function AvatarPanel({
  signLanguage,
  sequence,
  status,
  playbackTime,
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
}: AvatarPanelProps) {
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('standard');
  const speechSessionRef = useRef<SpeechSessionHandle | null>(null);

  const speechSupported = isSpeechRecognitionSupported();

  // Escape exits full-screen avatar view cleanly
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

  // Clean up speech recognition if component unmounts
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
  }, [isListening, onSubmitText]);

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
          ? 'fixed inset-0 z-50 flex flex-col bg-[#09090B]'
          : 'flex flex-col gap-4'
      }
    >
      {/* 3D Signing Avatar Stage */}
      <div
        className={
          isFullScreen
            ? 'relative flex-1 w-full overflow-hidden'
            : 'relative h-[430px] sm:h-[490px] lg:h-[520px] w-full overflow-hidden rounded-2xl border border-[#F7F4F7]/12 bg-[#151419]'
        }
      >
        <Suspense
          fallback={
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#151419] text-[#A6A1AA]">
              <div className="h-10 w-10 rounded-full border-2 border-[#FF2D75] border-t-transparent animate-spin" />
              <p className="mt-3 text-sm font-medium">Loading 3D sign interpreter...</p>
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
            appearance={appearance}
            onTimeUpdate={onTimeUpdate}
            onPlaybackComplete={onPlaybackComplete}
          />
        </Suspense>

        {/* Minimal Top-Left Active Sign Overlay (Solid/RGBA, NO backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 right-16 flex flex-wrap items-center gap-3">
          {isTranslating ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#FF2D75]/40 bg-[#09090B]/92 px-3.5 py-2 text-sm font-semibold text-[#F7F4F7]">
              <span className="h-3.5 w-3.5 rounded-full border-2 border-[#FF2D75] border-t-transparent animate-spin" />
              <span>Translating to {signLanguage}...</span>
            </div>
          ) : activeGloss ? (
            <div className="rounded-xl border border-[#F7F4F7]/14 bg-[#09090B]/90 px-4 py-2 text-[#F7F4F7]">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-base font-bold tracking-wide text-[#FF4D9D]">
                  {activeGloss}
                </span>
                {activeSignEntry && (
                  <span className="text-sm text-[#F7F4F7]/90">
                    {activeSignEntry.label}
                  </span>
                )}
              </div>
            </div>
          ) : sequence && sequence.items.length > 0 ? (
            <div className="rounded-xl border border-[#F7F4F7]/14 bg-[#09090B]/88 px-3.5 py-2 text-sm text-[#F7F4F7]">
              <span className="font-medium">{sequence.originalText}</span>
            </div>
          ) : null}
        </div>

        {/* Top-Right Framing & Full-Screen Controls (No backdrop-blur over WebGL) */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          <button
            type="button"
            onClick={cycleCameraPreset}
            aria-label={`Change avatar zoom (current: ${cameraPreset})`}
            title="Toggle hand close-up view"
            className="btn-3d btn-3d-surface !min-h-[44px] h-11 w-11 p-0"
          >
            <ZoomIn className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onToggleFullScreen}
            aria-label={isFullScreen ? 'Exit full-screen avatar' : 'Open full-screen avatar'}
            className="btn-3d btn-3d-primary !min-h-[44px] h-11 w-11 p-0"
          >
            {isFullScreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>

        {/* Bottom Consolidated Playback Dock (Solid dark surface, no backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-4">
          <div className="mx-auto max-w-3xl rounded-2xl border border-[#F7F4F7]/14 bg-[#151419]/96 px-3.5 py-3 shadow-lg">
            {/* Gloss Sequence Timeline Strip */}
            {sequence && sequence.items.length > 0 && (
              <div className="mb-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {sequence.items.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSeek(item.startTime)}
                      className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-xs transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#FF2D75] text-[#F7F4F7] font-bold'
                          : 'bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                      }`}
                    >
                      {item.gloss}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Playback Scrub Bar + Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {status === 'playing' ? (
                  <button
                    type="button"
                    onClick={onPause}
                    aria-label="Pause signing"
                    className="btn-3d btn-3d-surface !min-h-[44px] px-4 text-sm whitespace-nowrap"
                  >
                    <Pause className="h-4 w-4" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onPlay}
                    disabled={!sequence || sequence.items.length === 0}
                    aria-label={status === 'paused' ? 'Resume signing' : 'Play signing'}
                    className="btn-3d btn-3d-primary !min-h-[44px] px-4 text-sm disabled:opacity-40 whitespace-nowrap"
                  >
                    <Play className="h-4 w-4" />
                    <span>{status === 'paused' ? 'Resume' : 'Play'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReplay}
                  disabled={!sequence || sequence.items.length === 0}
                  aria-label="Replay sign sequence"
                  className="btn-3d btn-3d-surface !min-h-[44px] h-11 w-11 p-0 disabled:opacity-40"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onStop}
                  disabled={!sequence || (status === 'idle' && playbackTime === 0)}
                  aria-label="Stop signing"
                  className="btn-3d btn-3d-surface !min-h-[44px] h-11 w-11 p-0 disabled:opacity-40"
                >
                  <Square className="h-4 w-4" />
                </button>
              </div>

              {/* Progress scrubber */}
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
                  className="h-2 w-full cursor-pointer accent-[#FF2D75] disabled:opacity-40"
                />
                <span className="font-mono text-xs tabular-nums text-[#A6A1AA] whitespace-nowrap">
                  {playbackTime.toFixed(1)}s / {(sequence?.totalDuration ?? 0).toFixed(1)}s
                </span>
              </div>

              {/* Speed Selector */}
              <div
                className="flex items-center gap-1 rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] p-1"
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
                    className={`h-9 min-w-[38px] rounded-lg px-2 font-mono text-xs tabular-nums transition-colors whitespace-nowrap ${
                      speed === opt
                        ? 'bg-[#FF2D75] text-[#F7F4F7] font-bold'
                        : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {opt}x
                  </button>
                ))}
              </div>
            </div>

            {progressRatio > 0 && sequence?.grammarNote && !isFullScreen && (
              <p className="mt-2 text-xs text-[#A6A1AA] truncate">
                {signLanguage} grammar · {sequence.grammarNote}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Person A Input Composer & Visual Quick Phrases (Hidden during full-screen avatar focus) */}
      {!isFullScreen && (
        <div className="liquid-surface flex flex-col gap-3 rounded-2xl p-4">
          <form onSubmit={handleFormSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={isListening ? 'Stop microphone listening' : 'Speak into microphone'}
              className={`btn-3d h-14 sm:w-40 shrink-0 px-4 text-sm whitespace-nowrap ${
                isListening ? 'btn-3d-secondary' : 'btn-3d-primary'
              }`}
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              <span>{isListening ? 'Listening...' : 'Speak Now'}</span>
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
                    ? 'Listening to your voice...'
                    : `Speak or type any sentence to sign in ${signLanguage}...`
                }
                maxLength={500}
                className="h-14 w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] px-4 pr-14 text-base text-[#F7F4F7] placeholder:text-[#A6A1AA]/80 focus:border-[#FF2D75] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || isTranslating}
                aria-label="Translate message to 3D sign avatar"
                className="absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-lg bg-[#FF2D75] text-[#F7F4F7] hover:bg-[#FF4D9D] disabled:opacity-35 transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>

          {(speechError || errorMessage) && (
            <div
              role="alert"
              className="rounded-xl border border-[#FF2D75]/40 bg-[#FF2D75]/12 px-3.5 py-2.5 text-sm text-[#F7F4F7]"
            >
              {speechError ?? errorMessage}
            </div>
          )}

          {!speechSupported && !speechError && (
            <p className="text-xs text-[#A6A1AA]">
              Voice input is unavailable in this browser; type any sentence or tap a visual phrase below.
            </p>
          )}

          {/* One-tap Visual Verified Phrases */}
          <div>
            <p className="mb-2 text-xs font-semibold text-[#A6A1AA]">
              Instant verified signs · Tap to sign immediately
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUICK_VISUAL_PHRASES.map((phrase) => (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => onTriggerQuickPhrase(phrase)}
                  className="btn-3d btn-3d-surface !min-h-[52px] !justify-start gap-2.5 px-3 py-2 text-left text-sm"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FF2D75]/14 text-[#FF4D9D] border border-[#FF2D75]/25">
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
