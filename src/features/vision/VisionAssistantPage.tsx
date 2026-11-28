import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Compass,
  Cpu,
  Eye,
  FileText,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Upload,
  Volume2,
  Zap,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { askAboutScene, describeScene, extractTextOcr } from '../../services/api';
import {
  captureSampledFrame,
  computeMotionDelta,
  requestCameraStream,
  stopCameraStream,
  type CameraFacingMode,
} from '../../services/cameraService';
import {
  detectObjectsLocally,
  estimateFrameBrightness,
  loadLocalObjectDetector,
  type VisionCvStatus,
} from '../../services/visionCvService';
import {
  analyzeDetectedObjects,
  buildSceneSignature,
  buildSpokenCvSummary,
  formatDetectionsForPrompt,
  hasSceneChangedSignificantly,
  parseVisionVoiceCommand,
} from '../../vision/spatialAnalyzer';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  pauseSpeaking,
  resumeSpeaking,
  speakAloud,
  startSpeechRecognition,
  stopSpeaking,
  type SpeechSessionHandle,
} from '../../services/speechService';
import type {
  SpatialObjectSummary,
  VisionLogEntry,
  VisionMode,
} from '../../types/platform';

const AUTO_INTERVALS = [5, 10, 15] as const;

const VISION_MODES: Array<{
  id: VisionMode;
  label: string;
  desc: string;
  icon: typeof Zap;
}> = [
  { id: 'quick', label: 'Quick Describe', desc: 'Short, hazards-first overview', icon: Zap },
  { id: 'explore', label: 'Explore Environment', desc: 'Rich spatial room/street tour', icon: Compass },
  { id: 'ocr', label: 'Read Text', desc: 'Signs, labels, books & menus', icon: FileText },
  { id: 'safety', label: 'Safety Awareness', desc: 'Prioritize obstacles & steps', icon: ShieldAlert },
];

export default function VisionAssistantPage() {
  const { settings, updateSettings } = useSettings();

  const [visionMode, setVisionMode] = useState<VisionMode>('quick');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('environment');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);

  // On-device TensorFlow.js COCO-SSD CV State
  const [cvStatus, setCvStatus] = useState<VisionCvStatus>('idle');
  const [cvLatencyMs, setCvLatencyMs] = useState<number | null>(null);
  const [cvBackend, setCvBackend] = useState<string>('');
  const [detectedObjects, setDetectedObjects] = useState<SpatialObjectSummary[]>([]);
  const [showDebugBoxes, setShowDebugBoxes] = useState(false); // Hidden by default for blind users
  const [isLowLight, setIsLowLight] = useState(false);

  // Response & Voice State
  const [busyMode, setBusyMode] = useState<VisionMode | 'ask' | null>(null);
  const [latestText, setLatestText] = useState<string>('');
  const [latestAlerts, setLatestAlerts] = useState<string[]>([]);
  const [latestUncertain, setLatestUncertain] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [history, setHistory] = useState<VisionLogEntry[]>([]);

  // Voice Command & Visual Q&A State
  const [questionText, setQuestionText] = useState('');
  const [isListeningCommand, setIsListeningCommand] = useState(false);

  // Smart Continuous Assistance (opt-in, local CV first + deduplication)
  const [autoConsent, setAutoConsent] = useState(false);
  const [autoIntervalSec, setAutoIntervalSec] = useState<5 | 10 | 15>(10);
  const [autoStatus, setAutoStatus] = useState<'stopped' | 'running' | 'paused'>('stopped');
  const [dedupSkipCount, setDedupSkipCount] = useState(0);

  // Speech Playback State
  const [speechState, setSpeechState] = useState<'idle' | 'speaking' | 'paused'>('idle');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const uploadedImgRef = useRef<HTMLImageElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const debugOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const speechSessionRef = useRef<SpeechSessionHandle | null>(null);
  const busyRef = useRef(false);
  const lastSceneSigRef = useRef<string>('');
  const lastLumaRef = useRef<Uint8Array | null>(null);
  const lastCloudCallAtRef = useRef<number>(0);

  busyRef.current = busyMode !== null;

  useEffect(() => {
    return () => {
      stopCameraStream(streamRef.current);
      speechSessionRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, isFullScreen]);

  const speakResponse = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      speakAloud(text, {
        lang: settings.speechLanguage,
        rate: settings.speechRate,
        volume: settings.speechVolume,
        voiceURI: settings.voiceURI,
        onStart: () => setSpeechState('speaking'),
        onEnd: () => setSpeechState('idle'),
        onVoiceNotice: (notice) => setVoiceNotice(notice),
      });
    },
    [settings.speechLanguage, settings.speechRate, settings.speechVolume, settings.voiceURI]
  );

  // Draw optional visual debug bounding boxes ONLY when debug toggle is enabled
  const renderDebugOverlay = useCallback(
    (objects: SpatialObjectSummary[], sourceW: number, sourceH: number) => {
      const overlay = debugOverlayRef.current;
      if (!overlay) return;
      const ctx = overlay.getContext('2d');
      if (!ctx) return;

      overlay.width = sourceW;
      overlay.height = sourceH;
      ctx.clearRect(0, 0, sourceW, sourceH);

      if (!showDebugBoxes || objects.length === 0) return;

      for (const obj of objects) {
        const [x, y, w, h] = obj.bbox;
        const stroke =
          obj.safetyTier === 'hazard'
            ? '#FF2D75'
            : obj.safetyTier === 'obstacle'
              ? '#D946EF'
              : '#FF4D9D';

        ctx.strokeStyle = stroke;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);

        const caption = `${obj.label} · ${obj.horizontal} · ${obj.proximity} (${Math.round(obj.confidence * 100)}%)`;
        ctx.font = '600 13px Inter, sans-serif';
        const tw = ctx.measureText(caption).width + 12;
        ctx.fillStyle = 'rgba(9, 9, 11, 0.86)';
        ctx.fillRect(x, Math.max(0, y - 24), tw, 22);
        ctx.fillStyle = '#F7F4F7';
        ctx.fillText(caption, x + 6, Math.max(15, y - 8));
      }
    },
    [showDebugBoxes]
  );

  useEffect(() => {
    if (!showDebugBoxes && debugOverlayRef.current) {
      const ctx = debugOverlayRef.current.getContext('2d');
      ctx?.clearRect(0, 0, debugOverlayRef.current.width, debugOverlayRef.current.height);
    }
  }, [showDebugBoxes]);

  const ensureCvReady = useCallback(async () => {
    if (cvStatus === 'ready') return true;
    setCvStatus('loading');
    try {
      await loadLocalObjectDetector();
      setCvStatus('ready');
      return true;
    } catch {
      setCvStatus('error');
      return false;
    }
  }, [cvStatus]);

  const runLocalCvScan = useCallback(async (): Promise<{
    objects: SpatialObjectSummary[];
    lowLight: boolean;
  }> => {
    const sourceEl = cameraActive ? videoRef.current : uploadedImgRef.current;
    if (!sourceEl) return { objects: [], lowLight: false };

    const width =
      sourceEl instanceof HTMLVideoElement ? sourceEl.videoWidth : sourceEl.naturalWidth;
    const height =
      sourceEl instanceof HTMLVideoElement ? sourceEl.videoHeight : sourceEl.naturalHeight;
    if (!width || !height) return { objects: [], lowLight: false };

    const { isLowLight: dark } = estimateFrameBrightness(sourceEl);
    setIsLowLight(dark);

    const ready = await ensureCvReady();
    if (!ready) return { objects: [], lowLight: dark };

    try {
      const run = await detectObjectsLocally(sourceEl, 10, 0.42);
      setCvLatencyMs(run.latencyMs);
      setCvBackend(run.backend);
      const spatial = analyzeDetectedObjects(run.detections, width, height, 0.42);
      setDetectedObjects(spatial);
      renderDebugOverlay(spatial, width, height);
      return { objects: spatial, lowLight: dark };
    } catch {
      return { objects: [], lowLight: dark };
    }
  }, [cameraActive, ensureCvReady, renderDebugOverlay]);

  const startCamera = useCallback(
    async (mode: CameraFacingMode) => {
      setCameraError(null);
      // Avoid redundant re-initialization if stream is already live in the same facingMode
      if (streamRef.current && cameraActive && mode === facingMode) {
        return;
      }
      stopCameraStream(streamRef.current);
      try {
        const res = await requestCameraStream(mode);
        streamRef.current = res.stream;
        setFacingMode(res.facingMode);
        setCanSwitchCamera(res.canSwitchCamera);
        setUploadedPreview(null);
        setCameraActive(true);
        // Warm up on-device COCO-SSD model asynchronously in background
        void ensureCvReady();
      } catch (err) {
        setCameraActive(false);
        setCameraError(
          err instanceof Error ? err.message : 'Unable to start the camera.'
        );
      }
    },
    [cameraActive, ensureCvReady, facingMode]
  );

  const stopCamera = useCallback(() => {
    setAutoStatus('stopped');
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    setCameraActive(false);
    setIsFullScreen(false);
    setDetectedObjects([]);
  }, []);

  const captureFrameWithLuma = useCallback((): { dataUrl: string; luma: Uint8Array | null } | null => {
    if (cameraActive && videoRef.current && captureCanvasRef.current) {
      const sampled = captureSampledFrame(videoRef.current, captureCanvasRef.current, 768, 0.82);
      if (sampled?.dataUrl) {
        return { dataUrl: sampled.dataUrl, luma: sampled.lumaSample };
      }
    }
    if (uploadedPreview) {
      return { dataUrl: uploadedPreview, luma: null };
    }
    return null;
  }, [cameraActive, uploadedPreview]);

  const appendLog = useCallback(
    (entry: Omit<VisionLogEntry, 'id' | 'timestamp' | 'language'>) => {
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setHistory((prev) => [
        {
          ...entry,
          id: `vis-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: now,
          language: settings.aiLanguage,
        },
        ...prev.slice(0, 14),
      ]);
    },
    [settings.aiLanguage]
  );

  /**
   * Executes the full hybrid pipeline:
   * Camera -> Local COCO-SSD Object Detection -> Spatial Geometry -> Gemini Contextual Fusion -> Natural Hindi/English TTS
   */
  const executeVisionMode = useCallback(
    async (mode: VisionMode) => {
      const captured = captureFrameWithLuma();
      if (!captured) {
        setApiError('Turn on the live camera or upload a photo first so Vision Assistant can see.');
        return;
      }

      setVisionMode(mode);
      setApiError(null);
      setBusyMode(mode);

      try {
        if (mode === 'ocr') {
          const res = await extractTextOcr(captured.dataUrl, settings.aiLanguage);
          const output = res.text || 'No readable text was detected in this view.';
          setLatestText(output);
          setLatestAlerts([]);
          setLatestUncertain(null);
          appendLog({ kind: 'ocr', result: output });
          if (settings.autoSpeak) speakResponse(output);
          return;
        }

        // Step 1: Run on-device COCO-SSD + spatial relative position & proximity analysis
        const { objects, lowLight } = await runLocalCvScan();
        const cvPromptContext = formatDetectionsForPrompt(objects);
        lastSceneSigRef.current = buildSceneSignature(objects);
        lastLumaRef.current = captured.luma;
        lastCloudCallAtRef.current = Date.now();

        try {
          // Step 2: Fuse local CV geometry with Gemini multimodal scene reasoning
          const res = await describeScene(captured.dataUrl, settings.aiLanguage, {
            mode,
            cvContext: cvPromptContext,
            isLowLight: lowLight,
          });
          setLatestText(res.description);
          setLatestAlerts(res.safetyAlerts ?? []);
          setLatestUncertain(
            res.uncertainNote ??
              (lowLight
                ? 'Lighting looks dim—some objects or hazards may not be clearly visible.'
                : null)
          );
          appendLog({
            kind: mode,
            result: res.description,
            safetyAlerts: res.safetyAlerts,
            detectedCount: objects.length,
          });
          if (settings.autoSpeak) speakResponse(res.description);
        } catch (cloudErr) {
          // Honest fallback: if cloud Gemini fails, deliver local COCO-SSD spatial summary + explicit cloud error notice
          if (objects.length > 0) {
            const localSummary = buildSpokenCvSummary(objects, settings.aiLanguage, {
              safetyOnly: mode === 'safety',
            });
            setLatestText(localSummary.text);
            setLatestAlerts(localSummary.alerts);
            setLatestUncertain(
              `Cloud AI scene reasoning was unavailable (${cloudErr instanceof Error ? cloudErr.message : 'network error'}). Showing on-device COCO-SSD spatial guidance only.`
            );
            appendLog({
              kind: 'local-cv',
              result: localSummary.text,
              safetyAlerts: localSummary.alerts,
              detectedCount: objects.length,
            });
            if (settings.autoSpeak) speakResponse(localSummary.text);
          } else {
            throw cloudErr;
          }
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Could not analyze surroundings.');
      } finally {
        setBusyMode(null);
      }
    },
    [
      appendLog,
      captureFrameWithLuma,
      runLocalCvScan,
      settings.aiLanguage,
      settings.autoSpeak,
      speakResponse,
    ]
  );

  const handleAskQuestion = useCallback(
    async (rawQuestion: string) => {
      const q = rawQuestion.trim();
      if (!q) {
        setApiError('Speak a voice command or type a question first.');
        return;
      }

      // Parse natural Hindi / Hinglish / English Vision Voice Commands first!
      const cmd = parseVisionVoiceCommand(q);
      if (cmd.type === 'stop_camera') {
        stopCamera();
        const ack =
          settings.aiLanguage === 'english'
            ? 'Camera turned off.'
            : 'Camera band kar diya gaya hai.';
        setLatestText(ack);
        if (settings.autoSpeak) speakResponse(ack);
        return;
      }
      if (cmd.type === 'stop_speaking') {
        stopSpeaking();
        setSpeechState('idle');
        setAutoStatus((s) => (s === 'running' ? 'paused' : s));
        return;
      }
      if (cmd.type === 'repeat') {
        if (latestText) speakResponse(latestText);
        return;
      }
      if (cmd.type === 'quick_describe') {
        await executeVisionMode('quick');
        return;
      }
      if (cmd.type === 'explore') {
        await executeVisionMode('explore');
        return;
      }
      if (cmd.type === 'read_text') {
        await executeVisionMode('ocr');
        return;
      }
      if (cmd.type === 'safety_check') {
        await executeVisionMode('safety');
        return;
      }

      const captured = captureFrameWithLuma();
      if (!captured) {
        setApiError('Turn on the camera or upload an image before asking a visual question.');
        return;
      }

      setApiError(null);
      setBusyMode('ask');
      try {
        const { objects } = await runLocalCvScan();
        const sideHint =
          cmd.type === 'side_query'
            ? `\nLocal objects on ${cmd.side}: ${formatDetectionsForPrompt(
                objects.filter((o) =>
                  cmd.side === 'left'
                    ? o.horizontal === 'left' || o.horizontal === 'far-left'
                    : o.horizontal === 'right' || o.horizontal === 'far-right'
                )
              )}`
            : '';

        const res = await askAboutScene(
          captured.dataUrl,
          `${q}${sideHint}`,
          settings.aiLanguage
        );
        setLatestText(res.answer);
        setLatestAlerts([]);
        setLatestUncertain(
          res.grounded ? null : 'Part of this question could not be fully confirmed from this camera angle.'
        );
        appendLog({ kind: 'ask', question: q, result: res.answer, detectedCount: objects.length });
        if (settings.autoSpeak) speakResponse(res.answer);
      } catch (err) {
        if (cmd.type === 'side_query' && detectedObjects.length > 0) {
          const localSide = buildSpokenCvSummary(detectedObjects, settings.aiLanguage, {
            filterSide: cmd.side,
          });
          setLatestText(localSide.text);
          if (settings.autoSpeak) speakResponse(localSide.text);
        } else {
          setApiError(err instanceof Error ? err.message : 'Could not answer your visual question.');
        }
      } finally {
        setBusyMode(null);
      }
    },
    [
      appendLog,
      captureFrameWithLuma,
      detectedObjects,
      executeVisionMode,
      latestText,
      runLocalCvScan,
      settings.aiLanguage,
      settings.autoSpeak,
      speakResponse,
      stopCamera,
    ]
  );

  // Smart Continuous Assistance: local COCO-SSD first + frame deduplication + request throttling
  useEffect(() => {
    if (autoStatus !== 'running' || !autoConsent || !cameraActive) return;

    const tick = async () => {
      if (busyRef.current) return;
      const captured = captureFrameWithLuma();
      if (!captured) return;

      const motion = computeMotionDelta(lastLumaRef.current, captured.luma);
      const { objects } = await runLocalCvScan();
      const nextSig = buildSceneSignature(objects);

      // Deduplicate unchanged scenes so we never speak repetitive descriptions or waste API calls
      if (!hasSceneChangedSignificantly(lastSceneSigRef.current, nextSig, motion)) {
        setDedupSkipCount((c) => c + 1);
        return;
      }

      lastSceneSigRef.current = nextSig;
      lastLumaRef.current = captured.luma;

      // Throttle cloud Gemini contextual calls (at most once every 15s during continuous mode);
      // use fast zero-cost local COCO-SSD narration in between!
      const elapsedSinceCloud = Date.now() - lastCloudCallAtRef.current;
      if (elapsedSinceCloud >= Math.max(autoIntervalSec * 1000, 14_000)) {
        await executeVisionMode(visionMode === 'ocr' ? 'quick' : visionMode);
      } else if (objects.length > 0) {
        const localUpdate = buildSpokenCvSummary(objects, settings.aiLanguage, {
          safetyOnly: visionMode === 'safety',
        });
        setLatestText(localUpdate.text);
        setLatestAlerts(localUpdate.alerts);
        appendLog({
          kind: 'local-cv',
          result: localUpdate.text,
          safetyAlerts: localUpdate.alerts,
          detectedCount: objects.length,
        });
        if (settings.autoSpeak) speakResponse(localUpdate.text);
      }
    };

    const id = window.setInterval(() => {
      void tick();
    }, autoIntervalSec * 1000);

    return () => window.clearInterval(id);
  }, [
    appendLog,
    autoConsent,
    autoIntervalSec,
    autoStatus,
    cameraActive,
    captureFrameWithLuma,
    executeVisionMode,
    runLocalCvScan,
    settings.aiLanguage,
    settings.autoSpeak,
    speakResponse,
    visionMode,
  ]);

  const handleToggleVoiceCommand = () => {
    if (isListeningCommand) {
      speechSessionRef.current?.stop();
      setIsListeningCommand(false);
      return;
    }
    setApiError(null);
    stopSpeaking();
    setSpeechState('idle');

    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      onInterim: (t) => setQuestionText(t),
      onFinal: (finalQ) => {
        setQuestionText(finalQ);
        setIsListeningCommand(false);
        void handleAskQuestion(finalQ);
      },
      onError: (msg) => {
        setApiError(msg);
        setIsListeningCommand(false);
      },
      onEnd: () => setIsListeningCommand(false),
    });

    if (session) {
      speechSessionRef.current = session;
      setIsListeningCommand(true);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setApiError('Please select a JPEG, PNG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCamera();
        setUploadedPreview(reader.result);
        setApiError(null);
        void ensureCvReady();
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Header + Honest Safety Disclosure */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold text-[#FF4D9D]">
            Vision Assistant · On-Device COCO-SSD + Gemini · {settings.aiLanguage.toUpperCase()}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
            Intelligent AI Camera & Spatial Companion
          </h1>
        </div>
        <p className="flex items-center gap-2 rounded-xl border border-[#D946EF]/35 bg-[#151419] px-3.5 py-2.5 text-xs font-medium text-[#A6A1AA]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#FF4D9D]" aria-hidden="true" />
          <span>Assistive aid only — never replaces canes, guide dogs, or traffic awareness. Distances are approximate.</span>
        </p>
      </div>

      {/* Four Vision Modes Selector */}
      <div
        role="group"
        aria-label="Vision Assistant Modes"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2.5"
      >
        {VISION_MODES.map((m) => {
          const Icon = m.icon;
          const active = visionMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setVisionMode(m.id)}
              aria-pressed={active}
              className={`btn-3d px-4 py-3 text-left flex-col items-start justify-center gap-0.5 ${
                active ? 'btn-3d-primary' : 'btn-3d-surface'
              }`}
            >
              <span className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{m.label}</span>
              </span>
              <span className={`text-[11px] font-normal ${active ? 'text-white/85' : 'text-[#A6A1AA]'}`}>
                {m.desc}
              </span>
            </button>
          );
        })}
      </div>

      <canvas ref={captureCanvasRef} className="hidden" aria-hidden="true" />

      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-5 items-start">
        {/* Left: Camera Viewport + Hybrid CV + Action Controls */}
        <section
          aria-label="Vision camera viewport"
          className={
            isFullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-[#09090B] p-4'
              : 'liquid-surface overflow-hidden rounded-2xl'
          }
        >
          <div
            className={`relative w-full overflow-hidden bg-[#09090B] ${
              isFullScreen ? 'flex-1 rounded-2xl' : 'h-[360px] sm:h-[430px]'
            }`}
          >
            {cameraActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            ) : uploadedPreview ? (
              <img
                ref={uploadedImgRef}
                src={uploadedPreview}
                alt="Uploaded scene for vision analysis"
                className="h-full w-full object-contain bg-[#09090B]"
                onLoad={() => void runLocalCvScan()}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-[#F7F4F7]">
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="btn-3d btn-3d-primary h-24 w-24 rounded-2xl"
                  aria-label="Turn on Vision Assistant camera"
                >
                  <Camera className="h-11 w-11" aria-hidden="true" />
                </button>
                <p className="mt-4 font-display text-xl font-bold">Activate AI Camera</p>
                <p className="mt-1 max-w-sm text-sm text-[#A6A1AA]">
                  Combines on-device COCO-SSD object detection with Gemini scene understanding and natural Hindi/English speech.
                </p>
                <label className="btn-3d btn-3d-surface btn-3d-sm mt-5 cursor-pointer px-4 text-xs">
                  <Upload className="h-4 w-4 text-[#FF4D9D]" aria-hidden="true" />
                  <span>Upload Scene or Document Photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            )}

            {/* Optional Visual Debug Bounding Box Overlay (OFF by default for blind users) */}
            <canvas
              ref={debugOverlayRef}
              className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
                showDebugBoxes ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden="true"
            />

            {/* Top Status & Camera Controls */}
            <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
              <div className="rounded-lg border border-[#F7F4F7]/15 bg-[#09090B]/85 px-3 py-1.5 text-xs font-semibold text-[#F7F4F7] backdrop-blur-md">
                {busyMode
                  ? `Running ${busyMode === 'ask' ? 'Visual Q&A' : VISION_MODES.find((m) => m.id === busyMode)?.label}...`
                  : cameraActive
                    ? `Live Camera (${facingMode === 'environment' ? 'Rear' : 'Front'})${isLowLight ? ' · Low Light' : ''}`
                    : uploadedPreview
                      ? `Photo Ready${isLowLight ? ' · Low Light' : ''}`
                      : 'Camera Off'}
              </div>

              <div className="flex items-center gap-2">
                {cameraActive && canSwitchCamera && (
                  <button
                    type="button"
                    onClick={() =>
                      void startCamera(facingMode === 'environment' ? 'user' : 'environment')
                    }
                    aria-label="Switch front and rear camera"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F7F4F7]/15 bg-[#151419]/90 text-[#F7F4F7]"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
                {cameraActive && (
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Turn off camera"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F7F4F7]/15 bg-[#151419]/90 text-[#F7F4F7]"
                  >
                    <CameraOff className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFullScreen((v) => !v)}
                  aria-label={isFullScreen ? 'Exit full-screen camera' : 'Open full-screen camera'}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F7F4F7]/15 bg-[#151419]/90 text-[#F7F4F7]"
                >
                  {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Primary Action Bar + Voice Commands + Continuous Mode */}
          <div className={`p-4 space-y-3.5 ${isFullScreen ? 'liquid-panel rounded-2xl mt-3' : ''}`}>
            {cameraError && (
              <p role="alert" className="rounded-xl border border-[#FF2D75]/45 bg-[#FF2D75]/15 px-3.5 py-2.5 text-sm font-medium text-[#F7F4F7]">
                {cameraError}
              </p>
            )}
            {apiError && (
              <p role="alert" className="rounded-xl border border-[#FF2D75]/45 bg-[#FF2D75]/15 px-3.5 py-2.5 text-sm font-medium text-[#F7F4F7]">
                {apiError}
              </p>
            )}

            {/* Primary Tactile 3D CTA Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void executeVisionMode(visionMode)}
                disabled={busyMode !== null}
                className="btn-3d btn-3d-primary min-h-[56px] px-5 text-sm sm:text-base"
              >
                <Eye className="h-5 w-5" aria-hidden="true" />
                <span>
                  Run {VISION_MODES.find((m) => m.id === visionMode)?.label}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void executeVisionMode('ocr')}
                disabled={busyMode !== null}
                className="btn-3d btn-3d-secondary min-h-[56px] px-5 text-sm sm:text-base"
              >
                <FileText className="h-5 w-5 text-[#FF4D9D]" aria-hidden="true" />
                <span>Read Text (AI OCR)</span>
              </button>
            </div>

            {/* Hindi & English Voice Commands + Free-Form Visual Question */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskQuestion(questionText);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <button
                type="button"
                onClick={handleToggleVoiceCommand}
                disabled={!isSpeechRecognitionSupported() || busyMode !== null}
                className={`btn-3d px-4 text-sm shrink-0 ${
                  isListeningCommand ? 'btn-3d-primary' : 'btn-3d-secondary'
                }`}
              >
                {isListeningCommand ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#FF4D9D]" />}
                <span>{isListeningCommand ? 'Listening...' : 'Voice Command'}</span>
              </button>

              <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#F7F4F7]/15 bg-[#09090B] px-3">
                <label htmlFor="vision-question-input" className="sr-only">
                  Speak or type a Hindi or English Vision command or question
                </label>
                <input
                  id="vision-question-input"
                  type="text"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Try: “Mere saamne kya hai?”, “Left side mein kya hai?”, “Is board par kya likha hai?”"
                  className="h-12 w-full bg-transparent text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!questionText.trim() || busyMode !== null}
                  aria-label="Send visual command or question"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FF2D75] text-white disabled:opacity-35"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Quick Voice Command Chips */}
            <div className="flex flex-wrap gap-1.5">
              {[
                'Mere saamne kya hai?',
                'Left side mein kya hai?',
                'Kya mere saamne koi obstacle hai?',
                'Is board par kya likha hai?',
                'Dobara batao',
              ].map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => {
                    setQuestionText(cmd);
                    void handleAskQuestion(cmd);
                  }}
                  className="rounded-lg border border-[#F7F4F7]/10 bg-[#201D24] px-2.5 py-1.5 text-xs font-medium text-[#A6A1AA] hover:border-[#FF4D9D]/50 hover:text-[#F7F4F7]"
                >
                  {cmd}
                </button>
              ))}
            </div>

            {/* Smart Continuous Assistance + Local CV Debug Option */}
            {!isFullScreen && (
              <div className="rounded-xl border border-[#F7F4F7]/10 bg-[#09090B]/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#F7F4F7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoConsent}
                      onChange={(e) => {
                        setAutoConsent(e.target.checked);
                        if (!e.target.checked) setAutoStatus('stopped');
                      }}
                      className="h-4 w-4 accent-[#FF2D75]"
                    />
                    <span>Enable Smart Continuous Assistance (local CV + deduplication)</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    {AUTO_INTERVALS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setAutoIntervalSec(sec)}
                        aria-pressed={autoIntervalSec === sec}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                          autoIntervalSec === sec
                            ? 'bg-[#FF2D75] text-white'
                            : 'bg-[#201D24] text-[#A6A1AA] border border-[#F7F4F7]/10'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                {autoConsent && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!cameraActive || autoStatus === 'running'}
                      onClick={() => setAutoStatus('running')}
                      className="btn-3d btn-3d-primary btn-3d-sm px-3.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{autoStatus === 'paused' ? 'Resume' : 'Start Continuous'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={autoStatus !== 'running'}
                      onClick={() => setAutoStatus('paused')}
                      className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </button>
                    <button
                      type="button"
                      disabled={autoStatus === 'stopped'}
                      onClick={() => setAutoStatus('stopped')}
                      className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Stop</span>
                    </button>
                    {dedupSkipCount > 0 && (
                      <span className="font-mono text-[11px] text-[#A6A1AA]">
                        {dedupSkipCount} unchanged frames skipped
                      </span>
                    )}
                  </div>
                )}

                {/* On-Device CV Engine Status & Optional Visual Debug Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F7F4F7]/8 pt-2.5 text-xs text-[#A6A1AA]">
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Cpu className="h-3.5 w-3.5 text-[#D946EF]" aria-hidden="true" />
                    <span>
                      Local CV (COCO-SSD): {cvStatus}
                      {cvLatencyMs !== null ? ` · ${cvLatencyMs}ms (${cvBackend})` : ''}
                      {detectedObjects.length > 0 ? ` · ${detectedObjects.length} objects` : ''}
                    </span>
                  </span>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-[#A6A1AA]">
                    <input
                      type="checkbox"
                      checked={showDebugBoxes}
                      onChange={(e) => setShowDebugBoxes(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#D946EF]"
                    />
                    <span>Visual Debug Boxes</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Spoken Response Card + Speech Playback Controls + History */}
        <aside className="space-y-4">
          <div className="liquid-surface rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
                Spoken Visual Guidance
              </h2>
              <Volume2 className="h-4 w-4 text-[#FF4D9D]" aria-hidden="true" />
            </div>

            {latestAlerts.length > 0 && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-[#FF2D75]/55 bg-[#FF2D75]/15 p-3.5 space-y-1"
              >
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#FF4D9D]">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>Safety Priority Alert</span>
                </p>
                <ul className="list-disc pl-5 text-sm font-medium text-[#F7F4F7] space-y-0.5">
                  {latestAlerts.map((alert, idx) => (
                    <li key={idx}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}

            <div
              aria-live="polite"
              className="mt-3 min-h-[120px] rounded-xl border border-[#F7F4F7]/10 bg-[#09090B] p-4 text-base text-[#F7F4F7] leading-relaxed"
            >
              {latestText ? (
                <p className="whitespace-pre-wrap">{latestText}</p>
              ) : (
                <p className="text-sm text-[#A6A1AA]">
                  Activate the camera or upload a photo, select a Vision Mode, and tap Run or speak a command like “Mere saamne kya hai?”.
                </p>
              )}
              {latestUncertain && (
                <p className="mt-2.5 border-t border-[#F7F4F7]/10 pt-2 text-xs text-[#A6A1AA]">
                  Uncertainty note: {latestUncertain}
                </p>
              )}
            </div>

            {voiceNotice && (
              <p className="mt-2.5 text-xs text-[#D946EF]">{voiceNotice}</p>
            )}

            {/* Speech Playback Controls */}
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!latestText}
                  onClick={() => speakResponse(latestText)}
                  className="btn-3d btn-3d-primary btn-3d-sm px-3.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Repeat</span>
                </button>
                <button
                  type="button"
                  disabled={speechState !== 'speaking'}
                  onClick={() => {
                    pauseSpeaking();
                    setSpeechState('paused');
                  }}
                  className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
                >
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </button>
                <button
                  type="button"
                  disabled={speechState !== 'paused'}
                  onClick={() => {
                    resumeSpeaking();
                    setSpeechState('speaking');
                  }}
                  className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Resume</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setSpeechState('idle');
                  }}
                  className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Stop</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label htmlFor="vision-speed" className="text-xs font-semibold text-[#A6A1AA]">
                  Speech Speed ({settings.speechRate.toFixed(1)}x)
                </label>
                <input
                  id="vision-speed"
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={settings.speechRate}
                  onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
                  className="w-40 accent-[#FF2D75]"
                />
              </div>
            </div>
          </div>

          {/* Spatial Detections Summary (Clean, accessible text — no raw boxes clutter) */}
          {detectedObjects.length > 0 && (
            <div className="liquid-panel rounded-2xl p-4 space-y-2">
              <h3 className="font-display text-sm font-bold text-[#F7F4F7]">
                Detected Spatial Objects ({detectedObjects.length})
              </h3>
              <ul className="space-y-1.5 text-xs">
                {detectedObjects.slice(0, 5).map((obj) => (
                  <li
                    key={obj.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#F7F4F7]/8 bg-[#09090B]/70 px-3 py-2"
                  >
                    <span className="font-semibold text-[#F7F4F7] capitalize">
                      {obj.label} ({obj.hinglishLabel})
                    </span>
                    <span className="font-mono text-[11px] text-[#A6A1AA]">
                      {obj.horizontal} · ~{obj.proximity}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Recent Observations */}
          <div className="liquid-panel rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-[#F7F4F7]">
                Recent Observations ({history.length})
              </h3>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="text-xs font-semibold text-[#A6A1AA] hover:text-[#FF4D9D]"
                >
                  Clear
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-[#A6A1AA]">
                Scene descriptions, safety alerts, OCR readings, and answers will appear here for easy replay.
              </p>
            ) : (
              <ul className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-[#F7F4F7]/8 bg-[#09090B]/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono font-semibold text-[#FF4D9D]">
                        {item.kind} · {item.timestamp}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakResponse(item.result)}
                        className="font-semibold text-[#D946EF] hover:underline"
                      >
                        Speak
                      </button>
                    </div>
                    {item.question && (
                      <p className="font-semibold text-[#F7F4F7] mb-1">Q: {item.question}</p>
                    )}
                    <p className="text-[#A6A1AA] leading-relaxed">{item.result}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
