import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mic, MicOff, Settings } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { normalizeAppLanguage } from '../i18n/translations';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../services/speechService';
import { matchStartupVoiceOption } from '../utils/voiceAssistantLogic';

/**
 * Compact, unobtrusive always-live Voice Assistant control bar shown on secondary modules
 * whenever Voice Assistant is enabled in Settings.
 * Automatically yields on `/` and `/vision` which run dedicated full voice assistant flows.
 */
export default function LiveVoiceAssistantBar() {
  const { settings } = useSettings();
  const { speak, stop } = useSpeechSynthesis();
  const location = useLocation();
  const navigate = useNavigate();

  const [isListening, setIsListening] = useState(false);
  const [heardText, setHeardText] = useState('');
  const micRef = useRef<SpeechSessionHandle | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const restartListeningTimerRef = useRef<number | null>(null);
  const startListeningRef = useRef<() => void>(() => {});

  const activeLang = normalizeAppLanguage(settings.appLanguage);
  const micSupported = isSpeechRecognitionSupported();
  const shouldHideGlobalAssistant =
    location.pathname === '/' ||
    location.pathname === '/vision' ||
    location.pathname === '/two-way';

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    if (restartListeningTimerRef.current !== null) {
      window.clearTimeout(restartListeningTimerRef.current);
      restartListeningTimerRef.current = null;
    }
    micRef.current?.abort();
    micRef.current = null;
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    if (!micSupported || shouldHideGlobalAssistant || !settings.voiceAssistantEnabled) return;
    micRef.current?.abort();
    micRef.current = null;
    shouldKeepListeningRef.current = true;
    stop();
    setHeardText('');
    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      continuous: true,
      onInterim: (text) => setHeardText(text),
      onFinal: (finalText) => {
        setHeardText(finalText);
        const match = matchStartupVoiceOption(finalText);
        if (match) {
          stopListening();
          void speak(match.confirmation[activeLang], {
            language: settings.speechLanguage,
            id: 'global-voice-route',
          });
          window.setTimeout(() => navigate(match.route), 350);
        } else {
          const retryMsg =
            activeLang === 'hindi'
              ? 'स्पष्ट समझ नहीं आया। बोलें: आसपास देखना है, सुनने बोलने में परेशानी है, या लिखने समझने में समस्या है।'
              : activeLang === 'english'
                ? 'I did not catch that. Say see around me, hearing or speaking help, or reading help.'
                : 'Samajh nahi aaya. Bolein: aas paas dekhna hai, sunne bolne mein pareshani hai, ya likhne samajhne mein problem hai.';
          stopListening();
          void speak(retryMsg, {
            language: settings.speechLanguage,
            id: 'global-voice-retry',
            onEnd: () => startListeningRef.current(),
          }).then((started) => {
            if (!started) startListeningRef.current();
          });
        }
      },
      onError: (message) => {
        if (/permission was denied|not supported/i.test(message)) {
          shouldKeepListeningRef.current = false;
          setHeardText(message);
        }
      },
      onEnd: () => {
        setIsListening(false);
        if (shouldKeepListeningRef.current) {
          restartListeningTimerRef.current = window.setTimeout(() => {
            restartListeningTimerRef.current = null;
            startListeningRef.current();
          }, 250);
        }
      },
    });

    if (session) {
      micRef.current = session;
      setIsListening(true);
    } else {
      shouldKeepListeningRef.current = false;
      setIsListening(false);
    }
  }, [
    activeLang,
    shouldHideGlobalAssistant,
    micSupported,
    navigate,
    settings.speechLanguage,
    settings.voiceAssistantEnabled,
    speak,
    stop,
    stopListening,
  ]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  useEffect(() => {
    if (!settings.voiceAssistantEnabled || shouldHideGlobalAssistant || !micSupported) {
      stopListening();
      return;
    }
    startListening();
    return stopListening;
  }, [
    shouldHideGlobalAssistant,
    location.pathname,
    micSupported,
    settings.voiceAssistantEnabled,
    startListening,
    stopListening,
  ]);

  if (!settings.voiceAssistantEnabled || shouldHideGlobalAssistant) {
    return null;
  }

  const handleToggleListen = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };
  const label =
    activeLang === 'hindi'
      ? isListening
        ? 'सुन रहा है...'
        : 'वॉइस असिस्टेंट लाइव'
      : activeLang === 'english'
        ? isListening
          ? 'Listening...'
          : 'Voice Assistant Live'
        : isListening
          ? 'Sun raha hai...'
          : 'Voice Assistant Live';

  return (
    <div
      data-testid="live-voice-assistant-bar"
      className="fixed bottom-20 right-4 z-30 md:bottom-5 flex items-center gap-2 rounded-2xl border border-[#E2E8EC] bg-[#292B31] px-3.5 py-2 text-white shadow-lg"
    >
      <span
        className={`h-2.5 w-2.5 rounded-full ${
          isListening ? 'bg-[#24B32B] animate-pulse' : 'bg-[#24B32B]'
        }`}
        aria-hidden="true"
      />

      <div className="max-w-[180px] truncate text-xs font-semibold">
        {heardText ? `"${heardText}"` : label}
      </div>

      {micSupported && (
        <button
          type="button"
          onClick={handleToggleListen}
          aria-pressed={isListening}
          aria-label={label}
          className={`flex h-8 w-8 items-center justify-center rounded-xl transition-colors cursor-pointer ${
            isListening
              ? 'bg-red-600 text-white'
              : 'bg-[#24B32B] text-white hover:bg-[#168C24]'
          }`}
        >
          {isListening ? (
            <MicOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      )}

      <Link
        to="/settings"
        aria-label="Voice Assistant Settings"
        title="Turn off in Settings"
        className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#383B43] text-white/80 hover:text-white transition-colors"
      >
        <Settings className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
