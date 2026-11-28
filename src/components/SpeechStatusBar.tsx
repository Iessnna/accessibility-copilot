import {
  AlertCircle,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { getUiStrings } from '../i18n/translations';

interface SpeechStatusBarProps {
  /** Optional dark-surface variant (e.g. inside #292B31 charcoal cards) */
  variant?: 'light' | 'dark';
  /** Optional text override to replay if nothing has been spoken yet */
  fallbackText?: string;
  compact?: boolean;
}

export function SoundWaveIcon({ active = false }: { active?: boolean }) {
  return (
    <span className="inline-flex h-4 items-end gap-[2px]" aria-hidden="true">
      <span
        className={`w-[3px] rounded-sm bg-[#24B32B] transition-all ${
          active ? 'h-3.5 animate-pulse' : 'h-1.5 opacity-60'
        }`}
      />
      <span
        className={`w-[3px] rounded-sm bg-[#24B32B] transition-all ${
          active ? 'h-4 animate-pulse [animation-delay:120ms]' : 'h-2.5 opacity-60'
        }`}
      />
      <span
        className={`w-[3px] rounded-sm bg-[#24B32B] transition-all ${
          active ? 'h-2.5 animate-pulse [animation-delay:240ms]' : 'h-1.5 opacity-60'
        }`}
      />
    </span>
  );
}

export default function SpeechStatusBar({
  variant = 'light',
  fallbackText,
  compact = false,
}: SpeechStatusBarProps) {
  const { settings } = useSettings();
  const t = getUiStrings(settings.appLanguage);
  const {
    status,
    isSpeaking,
    isPaused,
    isLoadingAudio,
    activeText,
    error,
    voiceNotice,
    speak,
    pause,
    resume,
    stop,
    repeat,
  } = useSpeechSynthesis();

  const isDark = variant === 'dark';

  const handleReplay = () => {
    if (activeText) {
      void repeat();
    } else if (fallbackText) {
      void speak(fallbackText);
    }
  };

  return (
    <div className="space-y-2" data-testid="speech-status-bar" data-speech-status={status}>
      <div
        className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 ${
          isDark
            ? 'bg-[#383B43] text-white'
            : 'bg-white border border-[#E2E8EC] text-[#24262B] shadow-xs'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              isSpeaking
                ? 'bg-[#24B32B]/15 text-[#24B32B]'
                : isDark
                  ? 'bg-white/10 text-white/80'
                  : 'bg-[#E8F6E8] text-[#168C24]'
            }`}
          >
            {isLoadingAudio ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#24B32B]" />
            ) : isSpeaking ? (
              <SoundWaveIcon active />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className={`text-xs font-semibold ${isDark ? 'text-white' : 'text-[#24262B]'}`}>
              {isLoadingAudio
                ? t.common.loadingVoice
                : isSpeaking
                  ? t.common.speakingAloud
                  : isPaused
                    ? t.common.speechPaused
                    : status === 'COMPLETED'
                      ? t.common.finishedSpeaking
                      : status === 'ERROR'
                        ? t.common.audioUnavailable
                        : t.common.audioReady}
            </p>
            {!compact && voiceNotice && (
              <p className={`text-[11px] truncate ${isDark ? 'text-white/65' : 'text-[#777D87]'}`}>
                {voiceNotice}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpeaking && (
            <button
              type="button"
              onClick={pause}
              className={`btn-ac ${isDark ? 'btn-ac-dark-outline' : 'btn-ac-secondary'} btn-ac-sm px-3 text-xs`}
            >
              <Pause className="h-3.5 w-3.5" />
              <span>{t.common.pause}</span>
            </button>
          )}
          {isPaused && (
            <button
              type="button"
              onClick={resume}
              className="btn-ac btn-ac-primary btn-ac-sm px-3 text-xs"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{t.common.resume}</span>
            </button>
          )}
          {(isSpeaking || isPaused || isLoadingAudio) && (
            <button
              type="button"
              onClick={stop}
              className={`btn-ac ${isDark ? 'btn-ac-dark-outline' : 'btn-ac-secondary'} btn-ac-sm px-3 text-xs`}
            >
              <Square className="h-3.5 w-3.5" />
              <span>{t.common.stop}</span>
            </button>
          )}
          {!isSpeaking && !isPaused && !isLoadingAudio && (activeText || fallbackText) && (
            <button
              type="button"
              onClick={handleReplay}
              className={`btn-ac ${isDark ? 'btn-ac-dark-outline' : 'btn-ac-secondary'} btn-ac-sm px-3 text-xs`}
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#24B32B]" />
              <span>{t.common.replay}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={handleReplay}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            {t.common.retry}
          </button>
        </div>
      )}
    </div>
  );
}
