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
import { useSettings } from '../../context/SettingsContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { requestCameraStream, stopCameraStream } from '../../services/cameraService';
import {
  getAvailableVoices,
  inspectHindiVoiceSupport,
  speakAloud,
  subscribeToVoicesChanged,
} from '../../services/speechService';
import type { SignLanguageCode } from '../../types/communication';
import type {
  AccessibilityProfile,
  FontPreference,
  HindiVoiceDiagnostics,
  ReadingTheme,
  SpokenLanguage,
} from '../../types/platform';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { settings, updateSettings, updateReading, applyProfilePreset, resetSettings } =
    useSettings();
  const { isInstalled } = usePWAInstall();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [hindiDiag, setHindiDiag] = useState<HindiVoiceDiagnostics>(() =>
    inspectHindiVoiceSupport()
  );
  const [camPerm, setCamPerm] = useState<string>('prompt / unknown');
  const [micPerm, setMicPerm] = useState<string>('prompt / unknown');

  const [testingCamera, setTestingCamera] = useState(false);
  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [deviceTestMsg, setDeviceTestMsg] = useState<string | null>(null);

  const testVideoRef = useRef<HTMLVideoElement | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const loadVoices = () => {
      setVoices(getAvailableVoices());
      setHindiDiag(inspectHindiVoiceSupport());
    };
    loadVoices();
    const unsub = subscribeToVoicesChanged(loadVoices);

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
      unsub();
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

  const handleToggleCameraTest = async () => {
    if (testingCamera) {
      stopCameraStream(camStreamRef.current);
      camStreamRef.current = null;
      setTestingCamera(false);
      return;
    }
    setDeviceTestMsg(null);
    try {
      const res = await requestCameraStream('user');
      camStreamRef.current = res.stream;
      setTestingCamera(true);
      setCamPerm('granted');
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
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FF4D9D]">
            Settings & Accessibility Preferences
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
            Personalize Accessibility Copilot
          </h1>
        </div>
        <button
          type="button"
          onClick={resetSettings}
          className="btn-3d btn-3d-surface !min-h-[44px] self-start sm:self-auto px-4 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset All Preferences</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Language Settings */}
        <section className="liquid-surface rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
            Language Settings
          </h2>

          {(
            [
              { key: 'appLanguage' as const, label: 'Application Interface Language' },
              { key: 'aiLanguage' as const, label: 'AI Response Language' },
              { key: 'speechLanguage' as const, label: 'Speech & Voice Language' },
            ]
          ).map((field) => (
            <div key={field.key}>
              <p className="text-xs font-semibold text-[#A6A1AA] mb-1.5">{field.label}</p>
              <div className="grid grid-cols-3 gap-2">
                {(['hinglish', 'hindi', 'english'] as SpokenLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => updateSettings({ [field.key]: lang })}
                    aria-pressed={settings[field.key] === lang}
                    className={`rounded-xl py-2 text-xs font-bold capitalize transition-colors ${
                      settings[field.key] === lang
                        ? 'bg-[#FF2D75] text-[#F7F4F7]'
                        : 'border border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>
          ))}

          <div className="border-t border-[#F7F4F7]/10 pt-4">
            <p className="text-xs font-semibold text-[#A6A1AA] mb-1.5">
              Sign Language Standard (Separate from Spoken Language)
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(['ASL', 'BSL', 'ISL'] as SignLanguageCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => updateSettings({ signLanguage: code })}
                  aria-pressed={settings.signLanguage === code}
                  className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                    settings.signLanguage === code
                      ? 'bg-[#D946EF] text-[#F7F4F7]'
                      : 'border border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Speech Settings + Live Indian Hindi Voice Diagnostics */}
        <section className="liquid-surface rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
            Speech & Indian Hindi Voice Diagnostics
          </h2>

          {/* Live Hindi / Indian English Voice Detection Card */}
          <div className="rounded-xl border border-[#F7F4F7]/12 bg-[#201D24] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F7F4F7]">Browser Voice Engine Status</span>
              <span
                className={`font-mono font-bold ${
                  hindiDiag.hasHindiVoice ? 'text-emerald-400' : 'text-[#FF4D9D]'
                }`}
              >
                {hindiDiag.hasHindiVoice
                  ? 'Native hi-IN Ready'
                  : hindiDiag.hasIndianEnglishVoice
                    ? 'en-IN Fallback'
                    : 'No hi-IN Voice Installed'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#A6A1AA]">{hindiDiag.statusMessage}</p>
            {(hindiDiag.recommendedHindiVoiceName || hindiDiag.recommendedIndianEnglishVoiceName) && (
              <p className="font-mono text-[11px] text-[#FF4D9D]">
                Preferred voice:{' '}
                {hindiDiag.recommendedHindiVoiceName ?? hindiDiag.recommendedIndianEnglishVoiceName}
              </p>
            )}
          </div>

          <label className="flex items-center justify-between rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] px-4 py-3 text-sm font-semibold text-[#F7F4F7] cursor-pointer">
            <span>Auto-Speak AI Responses & Translations</span>
            <input
              type="checkbox"
              checked={settings.autoSpeak}
              onChange={(e) => updateSettings({ autoSpeak: e.target.checked })}
              className="h-4 w-4 accent-[#FF2D75]"
            />
          </label>

          {voices.length > 0 && (
            <div>
              <label htmlFor="set-voice" className="block text-xs font-semibold text-[#A6A1AA] mb-1.5">
                Preferred System Voice
              </label>
              <select
                id="set-voice"
                value={settings.voiceURI}
                onChange={(e) => updateSettings({ voiceURI: e.target.value })}
                className="w-full rounded-xl border border-[#F7F4F7]/15 bg-[#201D24] px-3 py-2.5 text-xs text-[#F7F4F7]"
              >
                <option value="">Automatic Best Indian Hindi / English Match</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="text-[#F7F4F7]">
            <div className="flex justify-between text-xs font-semibold mb-1">
              <label htmlFor="set-rate">Speech Speed</label>
              <span className="font-mono text-[#A6A1AA]">{settings.speechRate.toFixed(1)}x</span>
            </div>
            <input
              id="set-rate"
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={settings.speechRate}
              onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
              className="w-full accent-[#FF2D75]"
            />
          </div>

          <div className="text-[#F7F4F7]">
            <div className="flex justify-between text-xs font-semibold mb-1">
              <label htmlFor="set-volume">Speech Volume</label>
              <span className="font-mono text-[#A6A1AA]">{Math.round(settings.speechVolume * 100)}%</span>
            </div>
            <input
              id="set-volume"
              type="range"
              min={0.2}
              max={1}
              step={0.1}
              value={settings.speechVolume}
              onChange={(e) => updateSettings({ speechVolume: Number(e.target.value) })}
              className="w-full accent-[#D946EF]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                speakAloud(
                  settings.speechLanguage === 'hinglish'
                    ? 'Namaste! Accessibility Copilot ki aawaz bilkul clear aur natural hai.'
                    : settings.speechLanguage === 'hindi'
                      ? 'नमस्ते! एक्सेसिबिलिटी कोपायलट की हिंदी आवाज़ तैयार है।'
                      : 'Hello! Accessibility Copilot voice output is ready.',
                  {
                    lang: settings.speechLanguage,
                    rate: settings.speechRate,
                    volume: settings.speechVolume,
                    voiceURI: settings.voiceURI,
                  }
                )
              }
              className="btn-3d btn-3d-primary !min-h-[44px] px-4 text-xs"
            >
              <Volume2 className="h-4 w-4" />
              <span>Test Voice Output</span>
            </button>

            <button
              type="button"
              onClick={() =>
                speakAloud('नमस्ते! आपके सामने रास्ता साफ़ है।', {
                  lang: 'hindi',
                  rate: settings.speechRate,
                  volume: settings.speechVolume,
                })
              }
              className="btn-3d btn-3d-surface !min-h-[44px] px-4 text-xs"
            >
              <Volume2 className="h-4 w-4 text-[#FF4D9D]" />
              <span>Test Hindi (hi-IN)</span>
            </button>
          </div>
        </section>

        {/* Visual Accessibility */}
        <section className="liquid-surface rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
            Visual Accessibility
          </h2>

          <label className="flex items-center justify-between rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] px-4 py-3 text-sm font-semibold text-[#F7F4F7] cursor-pointer">
            <span>High-Contrast Mode</span>
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => updateSettings({ highContrast: e.target.checked })}
              className="h-4 w-4 accent-[#FF2D75]"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] px-4 py-3 text-sm font-semibold text-[#F7F4F7] cursor-pointer">
            <span>Reduced Motion (Disable Transitions)</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-[#FF2D75]"
            />
          </label>

          <div>
            <p className="text-xs font-semibold text-[#A6A1AA] mb-1.5">Global Text Size</p>
            <div className="grid grid-cols-3 gap-2">
              {(['normal', 'large', 'xlarge'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateSettings({ textSize: sz })}
                  aria-pressed={settings.textSize === sz}
                  className={`rounded-xl py-2 text-xs font-bold uppercase transition-colors ${
                    settings.textSize === sz
                      ? 'bg-[#FF2D75] text-[#F7F4F7]'
                      : 'border border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#A6A1AA] mb-1.5">Interface Font</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'default', label: 'Manrope / Inter' },
                  { id: 'lexend', label: 'Lexend' },
                  { id: 'dyslexic', label: 'Wide Dyslexia' },
                ] as Array<{ id: FontPreference; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateSettings({ fontPreference: f.id })}
                  aria-pressed={settings.fontPreference === f.id}
                  className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                    settings.fontPreference === f.id
                      ? 'bg-[#FF2D75] text-[#F7F4F7]'
                      : 'border border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-[#A6A1AA] mb-1.5">Reading Theme Preset</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'warm-cream', label: 'Warm Cream' },
                  { id: 'pale-blue', label: 'Pale Blue' },
                  { id: 'dark-mode', label: 'Dark Mode' },
                ] as Array<{ id: ReadingTheme; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => updateReading({ theme: t.id })}
                  aria-pressed={settings.reading.theme === t.id}
                  className={`rounded-xl py-2 text-xs font-bold transition-colors ${
                    settings.reading.theme === t.id
                      ? 'bg-[#FF2D75] text-[#F7F4F7]'
                      : 'border border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Camera & Microphone + Profile & PWA */}
        <section className="space-y-5">
          <div className="liquid-surface rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Camera & Microphone Diagnostics
            </h2>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] p-3">
                <p className="font-semibold text-[#A6A1AA]">Camera Status</p>
                <p className="mt-0.5 font-mono font-bold capitalize text-[#F7F4F7]">{camPerm}</p>
              </div>
              <div className="rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] p-3">
                <p className="font-semibold text-[#A6A1AA]">Microphone Status</p>
                <p className="mt-0.5 font-mono font-bold capitalize text-[#F7F4F7]">{micPerm}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleToggleCameraTest()}
                className="btn-3d btn-3d-primary !min-h-[44px] px-4 text-xs"
              >
                {testingCamera ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
                <span>{testingCamera ? 'Stop Camera Test' : 'Test Camera'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleMicTest()}
                className="btn-3d btn-3d-secondary !min-h-[44px] px-4 text-xs"
              >
                {testingMic ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{testingMic ? 'Stop Mic Test' : 'Test Microphone'}</span>
              </button>
            </div>

            {testingCamera && (
              <video
                ref={testVideoRef}
                autoPlay
                playsInline
                muted
                className="h-40 w-full rounded-xl bg-black object-cover"
              />
            )}

            {testingMic && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#F7F4F7]">Live Microphone Input Level</p>
                <div className="h-3 w-full overflow-hidden rounded-full bg-[#201D24]">
                  <div
                    className="h-full bg-[#FF2D75] transition-all duration-75"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
              </div>
            )}

            {deviceTestMsg && (
              <p role="alert" className="text-xs font-medium text-[#FF4D9D]">
                {deviceTestMsg}
              </p>
            )}
          </div>

          <div className="liquid-surface rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
              Accessibility Profiles & App Installation (PWA)
            </h2>

            {settings.selectedProfiles.length > 0 && (
              <p className="text-xs text-[#A6A1AA]">
                Active onboarding selections:{' '}
                <strong className="text-[#FF4D9D] capitalize">
                  {settings.selectedProfiles.join(', ')}
                </strong>
              </p>
            )}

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
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    settings.selectedProfile === prof.id
                      ? 'border-[#FF2D75] bg-[#FF2D75] text-[#F7F4F7]'
                      : 'border-[#F7F4F7]/12 bg-[#201D24] text-[#A6A1AA] hover:text-[#F7F4F7]'
                  }`}
                >
                  {prof.label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-[#F7F4F7]/10 bg-[#201D24] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#F7F4F7]">Progressive Web App (PWA)</p>
                <p className="mt-0.5 text-xs text-[#A6A1AA]">
                  {isInstalled
                    ? 'Running in installed standalone app mode.'
                    : 'Install Accessibility Copilot on your home screen for offline cached access.'}
                </p>
              </div>
              {isInstalled ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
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
