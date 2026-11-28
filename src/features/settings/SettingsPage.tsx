import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { PWAInstallButton } from '../../components/PWAControls';
import SpeechStatusBar from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  requestCameraStream,
  stopCameraStream,
  type CameraDeviceInfo,
} from '../../services/cameraService';
import type { SignLanguageCode } from '../../types/communication';
import type {
  AccessibilityProfile,
  FontPreference,
  ReadingTheme,
  SpokenLanguage,
} from '../../types/platform';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { settings, updateSettings, updateReading, applyProfilePreset, resetSettings } =
    useSettings();
  const speech = useSpeechSynthesis();
  const { isInstalled } = usePWAInstall();

  const [camPerm, setCamPerm] = useState<string>('prompt / unknown');
  const [micPerm, setMicPerm] = useState<string>('prompt / unknown');

  const [testingCamera, setTestingCamera] = useState(false);
  const [cameraDevices, setCameraDevices] = useState<CameraDeviceInfo[]>([]);
  const [activeCameraId, setActiveCameraId] = useState('');
  const [activeCameraLabel, setActiveCameraLabel] = useState('');
  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [deviceTestMsg, setDeviceTestMsg] = useState<string | null>(null);

  const testVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((res) => setCamPerm(res.state))
        .catch(() => {});
      navigator.permissions
        .query({ name: 'microphone' as PermissionName })
        .then((res) => setMicPerm(res.state))
        .catch(() => {});
    }

    return () => {
      stopCameraStream(camStreamRef.current);
      stopCameraStream(micStreamRef.current);
      window.cancelAnimationFrame(rafRef.current);
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (testingCamera && testVideoRef.current && camStreamRef.current) {
      testVideoRef.current.srcObject = camStreamRef.current;
      testVideoRef.current.play().catch(() => {});
    }
  }, [testingCamera]);

  const handleToggleCameraTest = async (preferredDeviceId?: string) => {
    if (testingCamera && !preferredDeviceId) {
      stopCameraStream(camStreamRef.current);
      camStreamRef.current = null;
      setTestingCamera(false);
      return;
    }
    setDeviceTestMsg(null);
    stopCameraStream(camStreamRef.current);
    try {
      const res = await requestCameraStream('user', preferredDeviceId);
      camStreamRef.current = res.stream;
      setCameraDevices(res.devices);
      setActiveCameraId(res.activeDeviceId);
      setActiveCameraLabel(res.activeLabel);
      setTestingCamera(true);
      setCamPerm('granted');
      if (testVideoRef.current) {
        testVideoRef.current.srcObject = res.stream;
        testVideoRef.current.play().catch(() => {});
      }
    } catch (err) {
      setCamPerm('denied / unavailable');
      setDeviceTestMsg(err instanceof Error ? err.message : 'Camera test failed.');
    }
  };

  const handleToggleMicTest = async () => {
    if (testingMic) {
      window.cancelAnimationFrame(rafRef.current);
      stopCameraStream(micStreamRef.current);
      micStreamRef.current = null;
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
      setMicLevel(0);
      setTestingMic(false);
      return;
    }
    setDeviceTestMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicPerm('granted');
      setTestingMic(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setMicLevel(Math.min(100, Math.round((sum / data.length) * 1.4)));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setMicPerm('denied / unavailable');
      setDeviceTestMsg('Microphone permission was denied or no microphone was detected.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
            Settings & Preferences
          </h1>
          <p className="mt-1 text-sm text-[#777D87]">
            Configure languages, natural Hindi/English voice, display, and device checks.
          </p>
        </div>
        <button
          type="button"
          onClick={resetSettings}
          className="btn-ac btn-ac-surface btn-ac-sm self-start sm:self-auto px-4 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Preferences</span>
        </button>
      </div>

      <SpeechStatusBar />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Language Settings */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#24262B]">
            Language Settings
          </h2>

          {(
            [
              { key: 'appLanguage' as const, label: 'Interface Language' },
              { key: 'aiLanguage' as const, label: 'AI Response Language' },
              { key: 'speechLanguage' as const, label: 'Speech & Voice Language' },
            ]
          ).map((field) => (
            <div key={field.key}>
              <p className="text-xs font-semibold text-[#777D87] mb-1.5">{field.label}</p>
              <div className="grid grid-cols-3 gap-2">
                {(['hinglish', 'hindi', 'english'] as SpokenLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => updateSettings({ [field.key]: lang })}
                    aria-pressed={settings[field.key] === lang}
                    className={`rounded-xl py-2.5 text-xs font-semibold capitalize transition-colors ${
                      settings[field.key] === lang
                        ? 'bg-[#24B32B] text-white'
                        : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="border-t border-[#E2E8EC] pt-4">
            <p className="text-xs font-semibold text-[#777D87] mb-1.5">
              Sign Language Standard
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['ASL', 'BSL', 'ISL'] as SignLanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateSettings({ signLanguage: code })}
                  aria-pressed={settings.signLanguage === code}
                  className={`rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                    settings.signLanguage === code
                      ? 'bg-[#292B31] text-white'
                      : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Speech & Hindi Voice Diagnostics */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#24262B]">
            Voice & Hindi Speech Engine
          </h2>

          <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#24262B]">Browser Voice Detection</span>
              <span
                className={`font-mono font-semibold ${
                  speech.hindiDiagnostics.hasHindiVoice ? 'text-[#168C24]' : 'text-[#292B31]'
                }`}
              >
                {speech.hindiDiagnostics.hasHindiVoice
                  ? 'Native hi-IN Ready'
                  : 'Gemini Neural Hindi Active'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#777D87]">
              {speech.hindiDiagnostics.hasHindiVoice
                ? speech.hindiDiagnostics.statusMessage
                : 'No native Hindi (hi-IN) browser voice found on this device. Accessibility Copilot automatically uses natural Indian Hindi cloud speech so audio always works clearly.'}
            </p>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 py-3 text-sm font-medium text-[#24262B] cursor-pointer">
            <span>Auto-Speak AI Responses</span>
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(e) => updateSettings({ autoSpeak: e.target.checked })}
              className="h-4 w-4 accent-[#24B32B]"
            />
          </label>

          {speech.voices.length > 0 && (
            <div>
              <label htmlFor="set-voice" className="block text-xs font-semibold text-[#777D87] mb-1.5">
                Preferred Browser Voice
              </label>
              <select
                id="set-voice"
                value={settings.voiceURI}
                onChange={(e) => speech.setVoice(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3 py-2.5 text-xs text-[#24262B] focus:border-[#24B32B] focus:outline-none"
              >
                <option value="">Automatic Best Indian Hindi / English Match</option>
                {speech.voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <div className="flex justify-between text-xs font-semibold text-[#24262B] mb-1">
              <label htmlFor="set-rate">Speech Speed</label>
              <span className="font-mono text-[#168C24]">{settings.speechRate.toFixed(1)}x</span>
            </div>
            <input
              id="set-rate"
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={settings.speechRate}
              onChange={(e) => speech.setRate(Number(e.target.value))}
              className="w-full accent-[#24B32B]"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold text-[#24262B] mb-1">
              <label htmlFor="set-volume">Speech Volume</label>
              <span className="font-mono text-[#168C24]">{Math.round(settings.speechVolume * 100)}%</span>
            </div>
            <input
              id="set-volume"
              type="range"
              min={0.2}
              max={1}
              step={0.1}
              value={settings.speechVolume}
              onChange={(e) => updateSettings({ speechVolume: Number(e.target.value) })}
              className="w-full accent-[#24B32B]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void speech.speak(
                  settings.speechLanguage === 'hinglish'
                    ? 'Namaste! Accessibility Copilot ki aawaz bilkul clear aur natural hai.'
                    : settings.speechLanguage === 'hindi'
                      ? 'नमस्ते! एक्सेसिबिलिटी कोपायलट की हिंदी आवाज़ तैयार है।'
                      : 'Hello! Accessibility Copilot voice output is ready.',
                  { language: settings.speechLanguage, id: 'settings-test-voice' }
                )
              }
              className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
            >
              <Volume2 className="h-4 w-4" />
              <span>Test Voice</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void speech.speak('नमस्ते! आपके सामने रास्ता साफ़ है।', {
                  language: 'hindi',
                  id: 'settings-test-hindi',
                })
              }
              className="btn-ac btn-ac-secondary btn-ac-sm px-4 text-xs"
            >
              <Volume2 className="h-4 w-4 text-[#168C24]" />
              <span>Test Hindi (hi-IN)</span>
            </button>
          </div>
        </section>

        {/* Visual Accessibility */}
        <section className="surface-card rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#24262B]">
            Visual Accessibility
          </h2>

          <label className="flex items-center justify-between rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 py-3 text-sm font-medium text-[#24262B] cursor-pointer">
            <span>High-Contrast Mode</span>
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => updateSettings({ highContrast: e.target.checked })}
              className="h-4 w-4 accent-[#24B32B]"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 py-3 text-sm font-medium text-[#24262B] cursor-pointer">
            <span>Reduced Motion</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-[#24B32B]"
            />
          </label>

          <div>
            <p className="text-xs font-semibold text-[#777D87] mb-1.5">Global Text Size</p>
            <div className="grid grid-cols-3 gap-2">
              {(['normal', 'large', 'xlarge'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateSettings({ textSize: sz })}
                  aria-pressed={settings.textSize === sz}
                  className={`rounded-xl py-2.5 text-xs font-semibold capitalize transition-colors ${
                    settings.textSize === sz
                      ? 'bg-[#24B32B] text-white'
                      : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#777D87] mb-1.5">Interface Font</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'default', label: 'Default' },
                  { id: 'lexend', label: 'Lexend' },
                  { id: 'dyslexic', label: 'Wide Dyslexia' },
                ] as Array<{ id: FontPreference; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateSettings({ fontPreference: f.id })}
                  aria-pressed={settings.fontPreference === f.id}
                  className={`rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                    settings.fontPreference === f.id
                      ? 'bg-[#24B32B] text-white'
                      : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#777D87] mb-1.5">Reading Theme</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'warm-cream', label: 'Warm Cream' },
                  { id: 'pale-blue', label: 'Pale Blue' },
                  { id: 'dark-mode', label: 'Charcoal Dark' },
                ] as Array<{ id: ReadingTheme; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateReading({ theme: t.id })}
                  aria-pressed={settings.reading.theme === t.id}
                  className={`rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                    settings.reading.theme === t.id
                      ? 'bg-[#24B32B] text-white'
                      : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Camera & Microphone + Profile & PWA */}
        <section className="space-y-6">
          <div className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#24262B]">
              Camera & Microphone Check
            </h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5">
                <p className="font-medium text-[#777D87]">Camera</p>
                <p className="mt-0.5 font-mono font-semibold capitalize text-[#24262B]">{camPerm}</p>
              </div>
              <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5">
                <p className="font-medium text-[#777D87]">Microphone</p>
                <p className="mt-0.5 font-mono font-semibold capitalize text-[#24262B]">{micPerm}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleToggleCameraTest()}
                className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
              >
                {testingCamera ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                <span>{testingCamera ? 'Stop Camera' : 'Test Camera'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleMicTest()}
                className="btn-ac btn-ac-secondary btn-ac-sm px-4 text-xs"
              >
                {testingMic ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{testingMic ? 'Stop Mic' : 'Test Microphone'}</span>
              </button>
            </div>

            {testingCamera && (
              <div className="space-y-2.5">
                {cameraDevices.length > 1 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="settings-cam-select" className="text-xs font-semibold text-[#777D87] whitespace-nowrap">
                      Camera:
                    </label>
                    <select
                      id="settings-cam-select"
                      value={activeCameraId}
                      onChange={(e) => void handleToggleCameraTest(e.target.value)}
                      className="h-9 flex-1 rounded-lg border border-[#E2E8EC] bg-[#F2F8FC] px-2.5 text-xs text-[#24262B]"
                    >
                      {cameraDevices.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId}>
                          {dev.label}
                          {dev.isVirtual ? ' (Virtual)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <video
                  ref={testVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-44 w-full rounded-xl bg-[#292B31] object-cover"
                />
                {activeCameraLabel && (
                  <p className="font-mono text-[11px] text-[#777D87]">
                    Active camera: <span className="text-[#24262B]">{activeCameraLabel}</span>
                  </p>
                )}
              </div>
            )}

            {testingMic && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#24262B]">Live Microphone Level</p>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8EC]">
                  <div
                    className="h-full bg-[#24B32B] transition-all duration-75"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
              </div>
            )}

            {deviceTestMsg && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {deviceTestMsg}
              </p>
            )}
          </div>

          <div className="surface-card rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#24262B]">
              Quick Profiles & App Install
            </h2>

            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'blind', label: 'Blind / Vision' },
                  { id: 'deaf', label: 'Deaf / Sign' },
                  { id: 'dyslexia', label: 'Dyslexia / Reading' },
                  { id: 'speech', label: 'Speech Assist' },
                  { id: 'multiple', label: 'Multiple Needs' },
                ] as Array<{ id: AccessibilityProfile; label: string }>
              ).map((prof) => (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => {
                    const route = applyProfilePreset(prof.id);
                    navigate(route);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                    settings.selectedProfile === prof.id
                      ? 'bg-[#24B32B] text-white'
                      : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                  }`}
                >
                  {prof.label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#24262B]">Install App (PWA)</p>
                <p className="mt-0.5 text-xs text-[#777D87]">
                  {isInstalled
                    ? 'Running in standalone app mode.'
                    : 'Install on your home screen for quick offline access.'}
                </p>
              </div>
              {isInstalled ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#168C24]">
                  <CheckCircle2 className="h-4 w-4 text-[#24B32B]" />
                  Installed
                </span>
              ) : (
                <PWAInstallButton />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
