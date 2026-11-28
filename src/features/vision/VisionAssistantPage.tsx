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
import SpeechStatusBar from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { getUiStrings } from '../../i18n/translations';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { askAboutScene, describeScene, extractTextOcr } from '../../services/api';
import {
  captureSampledFrame,
  computeMotionDelta,
  detectPlaceholderVideoFeed,
  getNextCameraDeviceId,
  requestCameraStream,
  stopCameraStream,
  type CameraDeviceInfo,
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
  startSpeechRecognition,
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
  const { settings } = useSettings();
  const t = getUiStrings(settings.appLanguage);
  const speech = useSpeechSynthesis();

  const [visionMode, setVisionMode] = useState<VisionMode>('quick');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('environment');
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [cameraDevices, setCameraDevices] = useState<CameraDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState('');
  const [activeCameraLabel, setActiveCameraLabel] = useState('');
  const [isVirtualCamera, setIsVirtualCamera] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);

  // On-device TensorFlow.js COCO-SSD CV State
  const [cvStatus, setCvStatus] = useState<VisionCvStatus>('idle');
  const [cvLatencyMs, setCvLatencyMs] = useState<number | null>(null);
  const [cvBackend, setCvBackend] = useState<string>('');
  const [detectedObjects, setDetectedObjects] = useState<SpatialObjectSummary[]>([]);
  const [showDebugBoxes, setShowDebugBoxes] = useState(false);
  const [isLowLight, setIsLowLight] = useState(false);

  // Response & Voice State
  const [busyMode, setBusyMode] = useState<VisionMode | 'ask' | null>(null);
  const [latestText, setLatestText] = useState<string>('');
  const [latestAlerts, setLatestAlerts] = useState<string[]>([]);
  const [latestUncertain, setLatestUncertain] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [history, setHistory] = useState<VisionLogEntry[]>([]);

  // Voice Command & Visual Q&A State
  const [questionText, setQuestionText] = useState('');
  const [isListeningCommand, setIsListeningCommand] = useState(false);

  // Smart Continuous Assistance (opt-in, local CV first + deduplication)
  const [autoConsent, setAutoConsent] = useState(false);
  const [autoIntervalSec, setAutoIntervalSec] = useState<5 | 10 | 15>(10);
  const [autoStatus, setAutoStatus] = useState<'stopped' | 'running' | 'paused'>('stopped');
  const [dedupSkipCount, setDedupSkipCount] = useState(0);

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
  const autoFallbackTriedRef = useRef(false);

  busyRef.current = busyMode !== null;

  useEffect(() => {
    return () => {
      stopCameraStream(streamRef.current);
      speechSessionRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.muted = true;
      videoRef.current.playsInline = true;
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraActive, isFullScreen, activeDeviceId]);

  const speakResponse = useCallback(
    (text: string, id = 'vision-latest') => {
      if (!text.trim()) return;
      void speech.speak(text, {
        id,
        language: settings.speechLanguage,
      });
    },
    [settings.speechLanguage, speech]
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
            ? '#DC2626'
            : obj.safetyTier === 'obstacle'
              ? '#D97706'
              : '#24B32B';

        ctx.strokeStyle = stroke;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, w, h);

        const caption = `${obj.label} · ${obj.horizontal} · ${obj.proximity} (${Math.round(obj.confidence * 100)}%)`;
        ctx.font = '600 13px Inter, sans-serif';
        const tw = ctx.measureText(caption).width + 12;
        ctx.fillStyle = 'rgba(41, 43, 49, 0.92)';
        ctx.fillRect(x, Math.max(0, y - 24), tw, 22);
        ctx.fillStyle = '#FFFFFF';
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
    async (mode: CameraFacingMode, preferredDeviceId?: string) => {
      setCameraError(null);
      if (
        streamRef.current &&
        cameraActive &&
        !preferredDeviceId &&
        mode === facingMode &&
        streamRef.current.getVideoTracks().some((t) => t.readyState === 'live')
      ) {
        return;
      }
      stopCameraStream(streamRef.current);
      try {
        const res = await requestCameraStream(mode, preferredDeviceId);
        streamRef.current = res.stream;
        setFacingMode(res.facingMode);
        setCameraDevices(res.devices);
        setActiveDeviceId(res.activeDeviceId);
        setActiveCameraLabel(res.activeLabel);
        setIsVirtualCamera(res.isVirtualCamera);
        setCanSwitchCamera(res.canSwitchCamera);
        setUploadedPreview(null);
        setCameraActive(true);
        if (videoRef.current) {
          videoRef.current.muted = true;
          videoRef.current.playsInline = true;
          videoRef.current.srcObject = res.stream;
          videoRef.current.play().catch(() => {});
        }
        void ensureCvReady();
      } catch (err) {
        setCameraActive(false);
        setCameraError(err instanceof Error ? err.message : 'Unable to start the camera.');
      }
    },
    [cameraActive, ensureCvReady, facingMode]
  );

  const handleSwitchCamera = useCallback(() => {
    const nextId = getNextCameraDeviceId(cameraDevices, activeDeviceId);
    if (nextId) {
      void startCamera(facingMode, nextId);
      return;
    }
    void startCamera(facingMode === 'environment' ? 'user' : 'environment');
  }, [activeDeviceId, cameraDevices, facingMode, startCamera]);

  useEffect(() => {
    if (!cameraActive) {
      autoFallbackTriedRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      const video = videoRef.current;
      if (!video || !detectPlaceholderVideoFeed(video)) return;
      setIsVirtualCamera(true);
      if (!autoFallbackTriedRef.current && cameraDevices.length > 1) {
        const nextReal =
          cameraDevices.find((d) => d.deviceId !== activeDeviceId && !d.isVirtual) ??
          cameraDevices.find((d) => d.deviceId !== activeDeviceId);
        if (nextReal) {
          autoFallbackTriedRef.current = true;
          void startCamera(facingMode, nextReal.deviceId);
        }
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeDeviceId, cameraActive, cameraDevices, facingMode, startCamera]);

  const stopCamera = useCallback(() => {
    setAutoStatus('stopped');
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setActiveCameraLabel('');
    setIsVirtualCamera(false);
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
          if (settings.autoSpeak) speakResponse(output, 'vision-ocr');
          return;
        }

        const { objects, lowLight } = await runLocalCvScan();
        const cvPromptContext = formatDetectionsForPrompt(objects);
        lastSceneSigRef.current = buildSceneSignature(objects);
        lastLumaRef.current = captured.luma;
        lastCloudCallAtRef.current = Date.now();

        try {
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
          if (settings.autoSpeak) speakResponse(res.description, `vision-${mode}`);
        } catch (cloudErr) {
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
            if (settings.autoSpeak) speakResponse(localSummary.text, 'vision-local-cv');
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

      const cmd = parseVisionVoiceCommand(q);
      if (cmd.type === 'stop_camera') {
        stopCamera();
        const ack =
          settings.aiLanguage === 'english'
            ? 'Camera turned off.'
            : 'Camera band kar diya gaya hai.';
        setLatestText(ack);
        if (settings.autoSpeak) speakResponse(ack, 'vision-cmd');
        return;
      }
      if (cmd.type === 'stop_speaking') {
        speech.stop();
        setAutoStatus((s) => (s === 'running' ? 'paused' : s));
        return;
      }
      if (cmd.type === 'repeat') {
        if (latestText) speakResponse(latestText, 'vision-repeat');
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

        const res = await askAboutScene(captured.dataUrl, `${q}${sideHint}`, settings.aiLanguage);
        setLatestText(res.answer);
        setLatestAlerts([]);
        setLatestUncertain(
          res.grounded
            ? null
            : 'Part of this question could not be fully confirmed from this camera angle.'
        );
        appendLog({ kind: 'ask', question: q, result: res.answer, detectedCount: objects.length });
        if (settings.autoSpeak) speakResponse(res.answer, 'vision-ask');
      } catch (err) {
        if (cmd.type === 'side_query' && detectedObjects.length > 0) {
          const localSide = buildSpokenCvSummary(detectedObjects, settings.aiLanguage, {
            filterSide: cmd.side,
          });
          setLatestText(localSide.text);
          if (settings.autoSpeak) speakResponse(localSide.text, 'vision-side');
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
      speech,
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

      if (!hasSceneChangedSignificantly(lastSceneSigRef.current, nextSig, motion)) {
        setDedupSkipCount((c) => c + 1);
        return;
      }

      lastSceneSigRef.current = nextSig;
      lastLumaRef.current = captured.luma;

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
        if (settings.autoSpeak) speakResponse(localUpdate.text, 'vision-continuous');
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
    speech.stop();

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
    <div className="space-y-6">
      {/* Header + Honest Safety Disclosure */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#168C24]">
            {t.nav.vision} ·{' '}
            {settings.appLanguage === 'english'
              ? 'English'
              : settings.appLanguage === 'hindi'
                ? 'हिन्दी'
                : 'Hinglish'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
            {t.vision.title}
          </h1>
          <p className="mt-1 text-sm text-[#777D87]">
            {t.vision.subtitle}
          </p>
        </div>

        <p className="flex items-center gap-2 rounded-xl border border-[#E2E8EC] bg-white px-3.5 py-2.5 text-xs font-medium text-[#777D87] shadow-xs">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#24B32B]" aria-hidden="true" />
          <span>Assistive aid only — never replaces canes, guide dogs, or traffic awareness.</span>
        </p>
      </div>

      {/* Four Vision Modes Selector */}
      <div
        role="group"
        aria-label="Vision Assistant Modes"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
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
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                active
                  ? 'border-[#24B32B] bg-[#E8F6E8] shadow-xs'
                  : 'border-[#E2E8EC] bg-white hover:border-[#24B32B]/50 hover:bg-[#F7FBF7]'
              }`}
            >
              <span className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#24262B]">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    active ? 'bg-[#24B32B] text-white' : 'bg-[#F2F8FC] text-[#168C24]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>{m.label}</span>
              </span>
              <span className="mt-1.5 block text-xs text-[#777D87]">{m.desc}</span>
            </button>
          );
        })}
      </div>

      <canvas ref={captureCanvasRef} className="hidden" aria-hidden="true" />

      <div className="grid grid-cols-1 lg:grid-cols-[1.32fr_0.95fr] gap-6 items-start">
        {/* Left: Dark Charcoal Camera Stage + White Controls */}
        <section
          aria-label="Vision camera viewport"
          className={
            isFullScreen
              ? 'fixed inset-0 z-50 flex flex-col bg-[#292B31] p-4'
              : 'ac-card overflow-hidden'
          }
        >
          <div
            className={`relative w-full overflow-hidden bg-[#292B31] ${
              isFullScreen ? 'flex-1 rounded-2xl' : 'h-[350px] sm:h-[420px]'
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
                className="h-full w-full object-contain bg-[#292B31]"
                onLoad={() => void runLocalCvScan()}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="btn-ac btn-ac-primary h-20 w-20 rounded-2xl"
                  aria-label="Turn on Vision Assistant camera"
                >
                  <Camera className="h-9 w-9" aria-hidden="true" />
                </button>
                <p className="mt-4 font-display text-xl font-bold">Activate AI Camera</p>
                <p className="mt-1 max-w-sm text-sm text-white/75">
                  {settings.appLanguage === 'english'
                    ? 'Detects objects locally and describes your surroundings aloud in clear Hinglish, Hindi, or English.'
                    : settings.appLanguage === 'hindi'
                      ? 'आसपास की वस्तुओं की पहचान करता है और स्पष्ट हिंग्लिश, हिंदी या अंग्रेज़ी में बोलकर बताता है।'
                      : 'Aas-paas ki cheezon ko detect karta hai aur clear Hinglish, Hindi ya English mein bol kar batata hai.'}
                </p>
                <label className="btn-ac btn-ac-dark-outline btn-ac-sm mt-5 cursor-pointer px-4 text-xs">
                  <Upload className="h-4 w-4 text-[#24B32B]" aria-hidden="true" />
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

            {/* Optional Visual Debug Bounding Box Overlay */}
            <canvas
              ref={debugOverlayRef}
              className={`pointer-events-none absolute inset-0 h-full w-full object-contain ${
                showDebugBoxes ? 'opacity-100' : 'opacity-0'
              }`}
              aria-hidden="true"
            />

            {/* Top Status & Camera Controls */}
            <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
              <div className="max-w-[70%] truncate rounded-lg bg-[#292B31]/90 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                {busyMode
                  ? `Running ${busyMode === 'ask' ? 'Visual Q&A' : VISION_MODES.find((m) => m.id === busyMode)?.label}...`
                  : cameraActive
                    ? `${activeCameraLabel || (facingMode === 'environment' ? 'Rear Camera' : 'Front Camera')}${isLowLight ? ' · Low Light' : ''}`
                    : uploadedPreview
                      ? `Photo Ready${isLowLight ? ' · Low Light' : ''}`
                      : 'Camera Off'}
              </div>

              <div className="flex items-center gap-2">
                {cameraActive && canSwitchCamera && (
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    aria-label="Switch camera device"
                    title="Switch to another camera"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#383B43]/90 text-white hover:bg-[#4A4E59] transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                )}
                {cameraActive && (
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Turn off camera"
                    className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#383B43]/90 text-white hover:bg-[#4A4E59] transition-colors cursor-pointer"
                  >
                    <CameraOff className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFullScreen((v) => !v)}
                  aria-label={isFullScreen ? 'Exit full-screen camera' : 'Open full-screen camera'}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#383B43]/90 text-white hover:bg-[#4A4E59] transition-colors cursor-pointer"
                >
                  {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Primary Action Bar + Voice Commands + Continuous Mode */}
          <div className={`p-5 space-y-4 ${isFullScreen ? 'rounded-2xl bg-white mt-3' : 'bg-white'}`}>
            {cameraActive && cameraDevices.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3.5 py-2.5">
                <label
                  htmlFor="vision-camera-select"
                  className="text-xs font-semibold text-[#24262B]"
                >
                  Camera Source ({cameraDevices.length}):
                </label>
                <div className="flex flex-1 min-w-[200px] items-center gap-2">
                  <select
                    id="vision-camera-select"
                    value={activeDeviceId}
                    onChange={(e) => void startCamera(facingMode, e.target.value)}
                    className="h-9 flex-1 rounded-lg border border-[#E2E8EC] bg-white px-3 text-xs text-[#24262B] focus:outline-none focus:ring-2 focus:ring-[#24B32B]/40"
                  >
                    {cameraDevices.map((dev) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        {dev.label}
                        {dev.isVirtual ? ' (Virtual)' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSwitchCamera}
                    className="btn-ac btn-ac-surface btn-ac-sm px-3 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-[#168C24]" />
                    <span>Switch</span>
                  </button>
                </div>
              </div>
            )}

            {cameraActive && isVirtualCamera && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <span>
                  <strong>Virtual camera active ({activeCameraLabel}):</strong> Switch to your built-in webcam above or connect your phone camera.
                </span>
              </div>
            )}

            {cameraError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
                {cameraError}
              </p>
            )}
            {apiError && (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
                {apiError}
              </p>
            )}

            {/* Primary CTA Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void executeVisionMode(visionMode)}
                disabled={busyMode !== null}
                className="btn-ac btn-ac-primary min-h-[54px] px-5 text-sm sm:text-base"
              >
                <Eye className="h-5 w-5" aria-hidden="true" />
                <span>
                  {busyMode ? 'Analyzing...' : `Run ${VISION_MODES.find((m) => m.id === visionMode)?.label}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void executeVisionMode('ocr')}
                disabled={busyMode !== null}
                className="btn-ac btn-ac-secondary min-h-[54px] px-5 text-sm sm:text-base"
              >
                <FileText className="h-5 w-5 text-[#168C24]" aria-hidden="true" />
                <span>Read Text (AI OCR)</span>
              </button>
            </div>

            {/* Voice Commands + Visual Question */}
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
                className={`btn-ac px-4 text-sm shrink-0 ${
                  isListeningCommand ? 'btn-ac-primary' : 'btn-ac-secondary'
                }`}
              >
                {isListeningCommand ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#168C24]" />}
                <span>{isListeningCommand ? 'Listening...' : 'Voice Command'}</span>
              </button>

              <div className="flex flex-1 items-center gap-2 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3 focus-within:border-[#24B32B] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#24B32B]/20 transition-colors">
                <label htmlFor="vision-question-input" className="sr-only">
                  Speak or type a Hindi or English Vision command or question
                </label>
                <input
                  id="vision-question-input"
                  type="text"
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Ask: “Mere saamne kya hai?”, “Left side mein kya hai?”, “Read this label”"
                  className="h-12 w-full bg-transparent text-sm text-[#24262B] placeholder:text-[#777D87] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!questionText.trim() || busyMode !== null}
                  aria-label="Send visual command or question"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#24B32B] text-white hover:bg-[#168C24] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>

            {/* Quick Voice Command Chips */}
            <div className="flex flex-wrap gap-2">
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
                  className="rounded-lg border border-[#E2E8EC] bg-[#F2F8FC] px-3 py-1.5 text-xs font-medium text-[#24262B] hover:border-[#24B32B] hover:bg-[#E8F6E8] hover:text-[#168C24] transition-colors cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>

            {/* Smart Continuous Assistance + Local CV Debug Option */}
            {!isFullScreen && (
              <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#24262B] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoConsent}
                      onChange={(e) => {
                        setAutoConsent(e.target.checked);
                        if (!e.target.checked) setAutoStatus('stopped');
                      }}
                      className="h-4 w-4 accent-[#24B32B]"
                    />
                    <span>Smart Continuous Assistance</span>
                  </label>

                  <div className="flex items-center gap-1.5">
                    {AUTO_INTERVALS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setAutoIntervalSec(sec)}
                        aria-pressed={autoIntervalSec === sec}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          autoIntervalSec === sec
                            ? 'bg-[#24B32B] text-white'
                            : 'border border-[#E2E8EC] bg-white text-[#777D87] hover:text-[#24262B]'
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
                      className="btn-ac btn-ac-primary btn-ac-sm px-3.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{autoStatus === 'paused' ? 'Resume' : 'Start Continuous'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={autoStatus !== 'running'}
                      onClick={() => setAutoStatus('paused')}
                      className="btn-ac btn-ac-surface btn-ac-sm px-3.5 text-xs"
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </button>
                    <button
                      type="button"
                      disabled={autoStatus === 'stopped'}
                      onClick={() => setAutoStatus('stopped')}
                      className="btn-ac btn-ac-surface btn-ac-sm px-3.5 text-xs"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Stop</span>
                    </button>
                    {dedupSkipCount > 0 && (
                      <span className="font-mono text-[11px] text-[#777D87]">
                        {dedupSkipCount} unchanged frames skipped
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8EC] pt-2.5 text-xs text-[#777D87]">
                  <span className="inline-flex items-center gap-1.5 font-mono">
                    <Cpu className="h-3.5 w-3.5 text-[#168C24]" aria-hidden="true" />
                    <span>
                      Local CV (COCO-SSD): {cvStatus}
                      {cvLatencyMs !== null ? ` · ${cvLatencyMs}ms (${cvBackend})` : ''}
                      {detectedObjects.length > 0 ? ` · ${detectedObjects.length} objects` : ''}
                    </span>
                  </span>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-[#24262B]">
                    <input
                      type="checkbox"
                      checked={showDebugBoxes}
                      onChange={(e) => setShowDebugBoxes(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#24B32B]"
                    />
                    <span>Show Detection Boxes</span>
                  </label>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Spoken Visual Guidance + Live Audio Bar + Spatial Summary + History */}
        <aside className="space-y-5">
          <div className="ac-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#24262B]">
                Spoken Visual Guidance
              </h2>
              <Volume2 className="h-5 w-5 text-[#24B32B]" aria-hidden="true" />
            </div>

            {latestAlerts.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-1"
              >
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>Safety Priority Alert</span>
                </p>
                <ul className="list-disc pl-5 text-sm font-medium text-amber-950 space-y-0.5">
                  {latestAlerts.map((alert, idx) => (
                    <li key={idx}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}

            <div
              aria-live="polite"
              className="min-h-[120px] rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-4 text-base text-[#24262B] leading-relaxed"
            >
              {latestText ? (
                <p className="whitespace-pre-wrap">{latestText}</p>
              ) : (
                <p className="text-sm text-[#777D87]">
                  Activate the camera or upload a photo, then tap Run or speak a command like “Mere saamne kya hai?”.
                </p>
              )}
              {latestUncertain && (
                <p className="mt-2.5 border-t border-[#E2E8EC] pt-2 text-xs text-[#777D87]">
                  Note: {latestUncertain}
                </p>
              )}
            </div>

            {/* Global Reusable Speech Status & Controls */}
            <SpeechStatusBar fallbackText={latestText || undefined} />

            {/* Dedicated Repeat & Speech Speed Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8EC] pt-3">
              <button
                type="button"
                disabled={!latestText}
                onClick={() => speakResponse(latestText, 'vision-repeat-btn')}
                className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Speak Description</span>
              </button>

              <div className="flex items-center gap-2.5">
                <label htmlFor="vision-speed" className="text-xs font-medium text-[#777D87]">
                  Speed ({speech.rate.toFixed(1)}x)
                </label>
                <input
                  id="vision-speed"
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={speech.rate}
                  onChange={(e) => speech.setRate(Number(e.target.value))}
                  className="w-28 accent-[#24B32B]"
                />
              </div>
            </div>
          </div>

          {detectedObjects.length > 0 && (
            <div className="ac-card p-5 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-[#24262B]">
                Detected Spatial Objects ({detectedObjects.length})
              </h3>
              <ul className="space-y-1.5 text-xs">
                {detectedObjects.slice(0, 5).map((obj) => (
                  <li
                    key={obj.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8EC] bg-[#F2F8FC] px-3 py-2"
                  >
                    <span className="font-semibold text-[#24262B] capitalize">
                      {obj.label} ({obj.hinglishLabel})
                    </span>
                    <span className="font-mono text-[11px] text-[#168C24]">
                      {obj.horizontal} · ~{obj.proximity}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Recent Observations */}
          <div className="ac-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-[#24262B]">
                Recent Observations ({history.length})
              </h3>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="text-xs font-semibold text-[#777D87] hover:text-[#168C24] transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs text-[#777D87]">
                Scene descriptions, safety alerts, and OCR readings appear here for instant replay.
              </p>
            ) : (
              <ul className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono font-semibold text-[#168C24]">
                        {item.kind} · {item.timestamp}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakResponse(item.result, item.id)}
                        className="inline-flex items-center gap-1 font-semibold text-[#168C24] hover:underline cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Speak</span>
                      </button>
                    </div>
                    {item.question && (
                      <p className="font-semibold text-[#24262B] mb-1">Q: {item.question}</p>
                    )}
                    <p className="text-[#777D87] leading-relaxed">{item.result}</p>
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
