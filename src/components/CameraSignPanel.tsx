import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  captureSampledFrame,
  computeMotionDelta,
  requestCameraStream,
  stopCameraStream,
  type CameraFacingMode,
} from '../services/cameraService';
import { recognizeSignFrames } from '../services/api';
import type {
  RecognizeSignResponse,
  SignLanguageCode,
} from '../types/communication';

type RecognitionState = 'off' | 'preview' | 'recording' | 'paused' | 'analyzing';

interface CameraSignPanelProps {
  signLanguage: SignLanguageCode;
  isFullScreen: boolean;
  recentMessages: string[];
  onToggleFullScreen: () => void;
  onRecognizedMessage: (result: RecognizeSignResponse) => void;
  onSpeakText: (text: string) => void;
}

const SAMPLE_INTERVAL_MS = 520;
const MAX_BUFFER_FRAMES = 6;
const MIN_MOTION_DELTA = 3.2;

export default function CameraSignPanel({
  signLanguage,
  isFullScreen,
  recentMessages,
  onToggleFullScreen,
  onRecognizedMessage,
  onSpeakText,
}: CameraSignPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sampleTimerRef = useRef<number | null>(null);
  const framesBufferRef = useRef<string[]>([]);
  const lastLumaRef = useRef<Uint8Array | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<RecognitionState>('off');
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('user');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [sampledCount, setSampledCount] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<RecognizeSignResponse | null>(null);

  const clearSamplingLoop = useCallback(() => {
    if (sampleTimerRef.current !== null) {
      window.clearInterval(sampleTimerRef.current);
      sampleTimerRef.current = null;
    }
  }, []);

  const stopAllCamera = useCallback(() => {
    clearSamplingLoop();
    abortRef.current?.abort();
    abortRef.current = null;
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    framesBufferRef.current = [];
    lastLumaRef.current = null;
    setSampledCount(0);
    setCameraState('off');
  }, [clearSamplingLoop]);

  useEffect(() => {
    return () => {
      stopAllCamera();
    };
  }, [stopAllCamera]);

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

  const attachStream = useCallback(async (stream: MediaStream) => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      // Autoplay will settle once user interacts
    }
  }, []);

  const activateCamera = useCallback(
    async (requestedMode: CameraFacingMode = facingMode, autoStartRecording = false) => {
      setCameraError(null);
      try {
        if (streamRef.current && requestedMode === facingMode) {
          await attachStream(streamRef.current);
          setCameraState(autoStartRecording ? 'recording' : 'preview');
          return;
        }
        stopCameraStream(streamRef.current);
        const res = await requestCameraStream(requestedMode);
        streamRef.current = res.stream;
        setFacingMode(res.facingMode);
        setCanSwitchCamera(res.canSwitchCamera);
        await attachStream(res.stream);
        setCameraState(autoStartRecording ? 'recording' : 'preview');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start camera.';
        setCameraError(msg);
        setCameraState('off');
      }
    },
    [attachStream, facingMode]
  );

  const analyzeBufferedFrames = useCallback(
    async (frames: string[]) => {
      if (frames.length === 0) return;
      clearSamplingLoop();
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setCameraState('analyzing');
      setCameraError(null);

      try {
        const result = await recognizeSignFrames(
          frames,
          signLanguage,
          recentMessages,
          controller.signal
        );
        setLastResult(result);
        onRecognizedMessage(result);
        setCameraState(streamRef.current ? 'preview' : 'off');
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Sign analysis failed.';
        setCameraError(msg);
        setCameraState(streamRef.current ? 'preview' : 'off');
      } finally {
        framesBufferRef.current = [];
        lastLumaRef.current = null;
        setSampledCount(0);
      }
    },
    [clearSamplingLoop, onRecognizedMessage, recentMessages, signLanguage]
  );

  const startRecognition = useCallback(async () => {
    setLastResult(null);
    setCameraError(null);
    if (!streamRef.current) {
      await activateCamera(facingMode, true);
    } else {
      setCameraState('recording');
    }
  }, [activateCamera, facingMode]);

  useEffect(() => {
    if (cameraState !== 'recording') {
      clearSamplingLoop();
      return;
    }

    framesBufferRef.current = [];
    lastLumaRef.current = null;
    setSampledCount(0);

    const captureTick = () => {
      const video = videoRef.current;
      if (!video) return;
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
      }
      const captured = captureSampledFrame(video, captureCanvasRef.current);
      if (!captured) return;

      const delta = computeMotionDelta(lastLumaRef.current, captured.lumaSample);
      if (framesBufferRef.current.length === 0 || delta >= MIN_MOTION_DELTA) {
        framesBufferRef.current.push(captured.dataUrl);
        lastLumaRef.current = captured.lumaSample;
        setSampledCount(framesBufferRef.current.length);
      }

      if (framesBufferRef.current.length >= MAX_BUFFER_FRAMES) {
        const snapshot = [...framesBufferRef.current];
        void analyzeBufferedFrames(snapshot);
      }
    };

    captureTick();
    sampleTimerRef.current = window.setInterval(captureTick, SAMPLE_INTERVAL_MS);

    return () => {
      clearSamplingLoop();
    };
  }, [analyzeBufferedFrames, cameraState, clearSamplingLoop]);

  const handlePauseRecognition = () => {
    clearSamplingLoop();
    setCameraState('paused');
  };

  const handleResumeRecognition = () => {
    setCameraState('recording');
  };

  const handleStopAndInterpret = () => {
    clearSamplingLoop();
    if (framesBufferRef.current.length > 0) {
      const snapshot = [...framesBufferRef.current];
      void analyzeBufferedFrames(snapshot);
    } else {
      setCameraState(streamRef.current ? 'preview' : 'off');
    }
  };

  const handleSwitchCamera = async () => {
    const nextMode: CameraFacingMode = facingMode === 'user' ? 'environment' : 'user';
    const wasRecording = cameraState === 'recording';
    clearSamplingLoop();
    await activateCamera(nextMode, wasRecording);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 6);
    if (files.length === 0) return;
    setCameraError(null);
    setLastResult(null);

    const dataUrls: string[] = [];
    for (const file of files) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        setCameraError('Please select JPEG, PNG, or WebP sign photos.');
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read selected image.'));
        reader.readAsDataURL(file);
      });
      dataUrls.push(dataUrl);
    }
    e.target.value = '';
    await analyzeBufferedFrames(dataUrls);
  };

  const isCameraActive = cameraState !== 'off';

  return (
    <section
      aria-label="Person B to Person A Live Camera Sign Recognition"
      className={
        isFullScreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#09090B]'
          : 'flex flex-col gap-4'
      }
    >
      {/* Live Camera Viewfinder */}
      <div
        className={
          isFullScreen
            ? 'relative flex-1 w-full overflow-hidden bg-[#09090B]'
            : 'relative h-[430px] sm:h-[490px] lg:h-[520px] w-full overflow-hidden rounded-2xl border border-[#F7F4F7]/12 bg-[#09090B]'
        }
        data-testid="camera-sign-stage"
        data-camera-state={cameraState}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`h-full w-full object-cover ${
            facingMode === 'user' ? '-scale-x-100' : ''
          } ${isCameraActive ? 'opacity-100' : 'opacity-0'}`}
        />

        {/* Visual Framing Guide for Person B's hands & face when camera is active */}
        {isCameraActive && (
          <div className="pointer-events-none absolute inset-6 sm:inset-10 rounded-2xl border-2 border-dashed border-[#FF4D9D]/45" />
        )}

        {/* Camera Off Landing State: Giant, unmistakable visual Camera button (zero reading required) */}
        {!isCameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-[#F7F4F7]">
            <button
              type="button"
              onClick={() => void activateCamera('user', false)}
              aria-label="Activate camera for sign language"
              className="btn-3d btn-3d-primary h-32 w-32 flex-col rounded-2xl"
            >
              <Camera className="h-14 w-14" strokeWidth={1.8} />
            </button>
            <h2 className="mt-5 font-display text-2xl font-bold text-[#F7F4F7]">
              Turn On Camera
            </h2>
            <p className="mt-1.5 max-w-sm text-sm text-[#A6A1AA]">
              Sign clearly in front of the lens ({signLanguage}). Translated speech plays aloud automatically.
            </p>

            {/* Secondary image-frame upload option when no webcam is present */}
            <div className="mt-6">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleFileUpload}
                className="sr-only"
                id="sign-frame-upload"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-3d btn-3d-surface !min-h-[46px] px-4 text-sm whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                <span>Analyze Sign Photos</span>
              </button>
            </div>
          </div>
        )}

        {/* Top-Left Large Visual Status Indicator */}
        <div className="absolute top-4 left-4 right-28 flex items-center gap-2">
          {cameraState === 'recording' && (
            <div className="inline-flex items-center gap-2.5 rounded-xl bg-[#FF2D75] px-4 py-2 text-sm font-bold text-[#F7F4F7]">
              <span className="h-3 w-3 rounded-sm bg-[#F7F4F7]" aria-hidden="true" />
              <span>Capturing Signs · {sampledCount}/{MAX_BUFFER_FRAMES}</span>
            </div>
          )}
          {cameraState === 'paused' && (
            <div className="inline-flex items-center gap-2 rounded-xl bg-[#D946EF] px-4 py-2 text-sm font-bold text-[#F7F4F7]">
              <Pause className="h-4 w-4" />
              <span>Paused</span>
            </div>
          )}
          {cameraState === 'analyzing' && (
            <div className="inline-flex items-center gap-2.5 rounded-xl border border-[#FF2D75]/50 bg-[#09090B]/92 px-4 py-2 text-sm font-bold text-[#F7F4F7]">
              <span className="h-4 w-4 rounded-full border-2 border-[#FF4D9D] border-t-transparent animate-spin" />
              <span>Interpreting {signLanguage}...</span>
            </div>
          )}
          {cameraState === 'preview' && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#F7F4F7]/15 bg-[#09090B]/88 px-3.5 py-2 text-sm font-semibold text-[#F7F4F7]">
              <Camera className="h-4 w-4 text-[#FF4D9D]" />
              <span>Camera Ready · {signLanguage}</span>
            </div>
          )}
        </div>

        {/* Top-Right Camera Utility Controls: Switch Camera + Full-Screen */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          {isCameraActive && canSwitchCamera && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              aria-label="Switch front or rear camera"
              className="btn-3d btn-3d-surface !min-h-[48px] h-12 w-12 p-0"
            >
              <RefreshCw className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleFullScreen}
            aria-label={isFullScreen ? 'Exit full-screen camera' : 'Open full-screen camera'}
            className="btn-3d btn-3d-surface !min-h-[48px] h-12 w-12 p-0"
          >
            {isFullScreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>

        {/* Analyzing Visual Progress Ring Overlay */}
        {cameraState === 'analyzing' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#09090B]/60">
            <div className="flex flex-col items-center rounded-2xl border border-[#F7F4F7]/15 bg-[#151419]/96 px-8 py-6 text-[#F7F4F7]">
              <div className="h-14 w-14 rounded-full border-4 border-[#FF2D75] border-t-transparent animate-spin" />
              <p className="mt-4 font-display text-lg font-bold">Reading Gesture Sequence</p>
            </div>
          </div>
        )}

        {/* Bottom Visual-First Recognition Control Bar (Large Touch Targets >= 56px) */}
        {isCameraActive && (
          <div className="absolute bottom-4 left-4 right-4">
            <div className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-3 rounded-2xl border border-[#F7F4F7]/12 bg-[#151419]/94 p-3">
              {cameraState === 'preview' && (
                <button
                  type="button"
                  onClick={startRecognition}
                  aria-label="Start sign recognition"
                  className="btn-3d btn-3d-primary h-14 min-w-[190px] px-6 text-base whitespace-nowrap"
                >
                  <Play className="h-5 w-5 fill-current" />
                  <span>Start Signing</span>
                </button>
              )}

              {cameraState === 'recording' && (
                <>
                  <button
                    type="button"
                    onClick={handleStopAndInterpret}
                    aria-label="Stop signing and translate now"
                    className="btn-3d btn-3d-primary h-14 min-w-[175px] px-5 text-base whitespace-nowrap"
                  >
                    <Square className="h-5 w-5 fill-current" />
                    <span>Translate Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePauseRecognition}
                    aria-label="Pause sign recognition"
                    className="btn-3d btn-3d-secondary h-14 w-14 p-0"
                  >
                    <Pause className="h-6 w-6" />
                  </button>
                </>
              )}

              {cameraState === 'paused' && (
                <>
                  <button
                    type="button"
                    onClick={handleResumeRecognition}
                    aria-label="Resume sign recognition"
                    className="btn-3d btn-3d-primary h-14 min-w-[155px] px-5 text-base whitespace-nowrap"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    <span>Resume</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStopAndInterpret}
                    aria-label="Finish and translate"
                    className="btn-3d btn-3d-secondary h-14 px-5 text-base whitespace-nowrap"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    <span>Finish</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={stopAllCamera}
                aria-label="Turn off camera"
                className="btn-3d btn-3d-surface h-14 w-14 p-0"
              >
                <CameraOff className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Recognition Result / Honest Low-Confidence Retry Feedback */}
      {!isFullScreen && (
        <div className="liquid-surface rounded-2xl p-4">
          {cameraError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FF2D75]/40 bg-[#FF2D75]/10 p-3.5"
            >
              <p className="text-sm font-medium text-[#F7F4F7]">{cameraError}</p>
              <button
                type="button"
                onClick={() => void activateCamera('user', false)}
                className="btn-3d btn-3d-surface !min-h-[44px] px-4 text-sm whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Try Again</span>
              </button>
            </div>
          ) : lastResult && !lastResult.recognized ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D946EF]/40 bg-[#D946EF]/10 p-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#D946EF]/25 text-[#F7F4F7]">
                  <RotateCcw className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-display text-base font-bold text-[#F7F4F7]">
                    Gesture Not Clear — Please Sign Again
                  </p>
                  <p className="mt-0.5 text-sm text-[#A6A1AA]">
                    {lastResult.retryReason}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={startRecognition}
                className="btn-3d btn-3d-primary !min-h-[48px] px-5 text-sm whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Repeat Sign</span>
              </button>
            </div>
          ) : lastResult && lastResult.recognized ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-[#FF4D9D] font-semibold">
                  <span>Recognized ({signLanguage})</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(lastResult.confidence * 100)}% confidence
                  </span>
                </div>
                <p className="mt-1 font-display text-xl font-bold text-[#F7F4F7]">
                  “{lastResult.message}”
                </p>
                {lastResult.glosses.length > 0 && (
                  <p className="mt-1 font-mono text-xs text-[#A6A1AA]">
                    {lastResult.glosses.join(' · ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSpeakText(lastResult.message)}
                aria-label="Speak translated message aloud again"
                className="btn-3d btn-3d-primary !min-h-[48px] px-4 text-sm whitespace-nowrap"
              >
                <Volume2 className="h-5 w-5" />
                <span>Speak Aloud</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 text-sm text-[#A6A1AA]">
              <span>
                Start the camera and tap <strong className="text-[#F7F4F7]">Start Signing</strong>. Up to 6 temporal frames are analyzed together for accurate hand and facial interpretation.
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
