import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Check,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import {
  DeafSignModeIllustration,
  DyslexiaReadingIllustration,
  MultipleNeedsIllustration,
  OtherAccessibilityIllustration,
  SpeechAssistIllustration,
  VisionModeIllustration,
} from '../../components/AccessibilityIllustrations';
import { SoundWaveIcon } from '../../components/SpeechStatusBar';
import { PWAInstallButton } from '../../components/PWAControls';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { understandSpokenIntent } from '../../services/api';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../../services/speechService';
import { classifyOnboardingIntent } from '../../utils/intentClassifier';
import {
  getUiStrings,
  normalizeAppLanguage,
  type AppUiLanguage,
} from '../../i18n/translations';
import type { AccessibilityProfile, SpokenLanguage } from '../../types/platform';

const GREETINGS: Record<SpokenLanguage, string> = {
  hinglish:
    'Namaste! Welcome to Accessibility Copilot. Aapko kis tarah ki accessibility support chahiye?',
  hindi:
    'नमस्ते! एक्सेसिबिलिटी कोपायलट में आपका स्वागत है। आपको किस प्रकार की सहायता चाहिए?',
  english:
    'Hello! Welcome to Accessibility Copilot. What kind of accessibility support would you like today?',
};

interface ProfileOptionConfig {
  id: AccessibilityProfile;
  title: string;
  subtitle: Record<SpokenLanguage, string>;
  audioIntro: Record<SpokenLanguage, string>;
  Illustration: typeof VisionModeIllustration;
}

const PROFILE_OPTIONS: ProfileOptionConfig[] = [
  {
    id: 'blind',
    title: 'Blind / Low Vision',
    subtitle: {
      hinglish: 'Camera se aas-paas samjhein aur text suniye.',
      hindi: 'कैमरे से आसपास समझें और टेक्स्ट सुनें।',
      english: 'Understand surroundings and read printed text aloud.',
    },
    audioIntro: {
      hinglish:
        'Vision Assistant aapko camera ki madad se aas paas ki cheezein samajhne mein madad karega.',
      hindi:
        'विज़न असिस्टेंट आपको कैमरे की मदद से आसपास की चीज़ें समझने में मदद करेगा।',
      english:
        'Vision Assistant helps you understand objects and printed text around you through your camera.',
    },
    Illustration: VisionModeIllustration,
  },
  {
    id: 'deaf',
    title: 'Deaf / Hard of Hearing',
    subtitle: {
      hinglish: 'Live captions, 3D sign avatar aur two-way dialogue.',
      hindi: 'लाइव कैप्शन, 3D साइन अवतार और दो-तरफा संवाद।',
      english: 'Live captions, 3D sign avatar, and two-way dialogue.',
    },
    audioIntro: {
      hinglish:
        'Sign Communication captions aur sign language ke through communication mein madad karega.',
      hindi:
        'साइन कम्युनिकेशन कैप्शन और साइन लैंग्वेज के ज़रिए संवाद करने में मदद करेगा।',
      english:
        'Sign Communication helps you communicate through live captions and 3D sign language.',
    },
    Illustration: DeafSignModeIllustration,
  },
  {
    id: 'dyslexia',
    title: 'Dyslexia / Reading Difficulties',
    subtitle: {
      hinglish: 'Mushkil text ko simple banayein aur sun kar padhein.',
      hindi: 'मुश्किल टेक्स्ट को आसान बनाएं और सुनकर पढ़ें।',
      english: 'Simplify text, adjust spacing, and listen aloud.',
    },
    audioIntro: {
      hinglish:
        'Reading Assistant mushkil text ko simple banane aur padhne mein madad karega.',
      hindi:
        'रीडिंग असिस्टेंट मुश्किल टेक्स्ट को आसान बनाने और पढ़ने में मदद करेगा।',
      english:
        'Reading Assistant simplifies difficult text and reads it aloud with clear word highlighting.',
    },
    Illustration: DyslexiaReadingIllustration,
  },
  {
    id: 'speech',
    title: 'Speech Assistance',
    subtitle: {
      hinglish: 'Likhein ya quick board se natural awaaz mein bolein.',
      hindi: 'लिखें या क्विक बोर्ड से प्राकृतिक आवाज़ में बोलें।',
      english: 'Type or tap phrases to speak aloud clearly.',
    },
    audioIntro: {
      hinglish:
        'Speech Assistant aapke likhe hue message ko awaaz mein badal kar doosron tak pahunchayega.',
      hindi:
        'स्पीच असिस्टेंट आपके लिखे हुए संदेश को आवाज़ में बदलकर दूसरों तक पहुंचाएगा।',
      english:
        'Speech Assistant turns your typed messages and quick phrases into natural spoken audio.',
    },
    Illustration: SpeechAssistIllustration,
  },
  {
    id: 'multiple',
    title: 'Multiple Accessibility Needs',
    subtitle: {
      hinglish: 'Vision, Sign, Reading, Speech aur AI Chat ek saath.',
      hindi: 'विज़न, साइन, रीडिंग, स्पीच और एआई चैट एक साथ।',
      english: 'Combine multiple assistive tools in one workspace.',
    },
    audioIntro: {
      hinglish:
        'Aap apni zaroorat ke hisaab se kai accessibility features ek saath use kar sakte hain.',
      hindi:
        'आप अपनी ज़रूरत के हिसाब से कई एक्सेसिबिलिटी फ़ीचर्स एक साथ उपयोग कर सकते हैं।',
      english:
        'You can combine multiple accessibility features together in one simple workspace.',
    },
    Illustration: MultipleNeedsIllustration,
  },
  {
    id: 'other',
    title: 'Other Accessibility Needs',
    subtitle: {
      hinglish: 'Contrast, font size aur voice speed customize karein.',
      hindi: 'कॉन्ट्रास्ट, फ़ॉन्ट साइज और आवाज़ की गति सेट करें।',
      english: 'Customize contrast, text size, and voice preferences.',
    },
    audioIntro: {
      hinglish:
        'Settings mein aap contrast, font size aur awaaz apni pasand se set kar sakte hain.',
      hindi:
        'सेटिंग्स में आप कॉन्ट्रास्ट, फ़ॉन्ट साइज और आवाज़ अपनी पसंद से सेट कर सकते हैं।',
      english:
        'You can customize contrast, text size, and voice preferences anytime in Settings.',
    },
    Illustration: OtherAccessibilityIllustration,
  },
];

export default function LandingOnboardingPage() {
  const navigate = useNavigate();
  const { settings, updateSettings, applyMultipleProfiles } = useSettings();
  const speech = useSpeechSynthesis();
  const activeLang = normalizeAppLanguage(settings.appLanguage);
  const t = getUiStrings(activeLang);

  const [selectedProfiles, setSelectedProfiles] = useState<AccessibilityProfile[]>(() =>
    settings.selectedProfiles.length > 0
      ? settings.selectedProfiles
      : settings.selectedProfile
        ? [settings.selectedProfile]
        : []
  );
  const [activeAudioText, setActiveAudioText] = useState<string>(
    GREETINGS[activeLang]
  );
  const [activeAudioTitle, setActiveAudioTitle] = useState<string>(t.landing.welcomeGuide);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const micRef = useRef<SpeechSessionHandle | null>(null);

  useEffect(() => {
    setActiveAudioText(GREETINGS[activeLang]);
    setActiveAudioTitle(t.landing.welcomeGuide);
  }, [activeLang, t.landing.welcomeGuide]);

  useEffect(() => {
    return () => {
      micRef.current?.abort();
    };
  }, []);

  const speakNow = (text: string, title: string, id: string) => {
    setActiveAudioText(text);
    setActiveAudioTitle(title);
    void speech.speak(text, {
      language: settings.speechLanguage,
      id,
    });
  };

  /**
   * Clicking an accessibility card selects it AND immediately triggers spoken audio
   * directly from the user click gesture (stopping any prior utterance cleanly).
   */
  const handleToggleOption = (option: ProfileOptionConfig) => {
    const alreadySelected = selectedProfiles.includes(option.id);
    const next = alreadySelected
      ? selectedProfiles.filter((id) => id !== option.id)
      : [...selectedProfiles, option.id];

    setSelectedProfiles(next);

    const intro = option.audioIntro[activeLang];
    speakNow(intro, t.landing.profileTitles[option.id], `onboarding-${option.id}`);
  };

  const handleContinue = () => {
    speech.stop();
    const chosen = selectedProfiles.length > 0 ? selectedProfiles : (['blind'] as AccessibilityProfile[]);
    const targetRoute = applyMultipleProfiles(chosen);
    navigate(targetRoute);
  };

  const processVoiceAnswer = async (spoken: string) => {
    const clean = spoken.trim();
    if (!clean) return;
    setTranscript(clean);

    const local = classifyOnboardingIntent(clean);
    if (local.profile) {
      const opt = PROFILE_OPTIONS.find((o) => o.id === local.profile);
      setSelectedProfiles((prev) =>
        prev.includes(local.profile!) ? prev : [...prev, local.profile!]
      );
      if (opt) {
        speakNow(opt.audioIntro[activeLang], t.landing.profileTitles[opt.id], `onboarding-${opt.id}`);
      }
      const route = applyMultipleProfiles([local.profile]);
      window.setTimeout(() => navigate(route), 900);
      return;
    }

    try {
      const remote = await understandSpokenIntent(clean, activeLang);
      speakNow(remote.reply, t.landing.welcomeGuide, 'onboarding-voice');
      if (remote.profile) {
        setSelectedProfiles([remote.profile]);
        const route = applyMultipleProfiles([remote.profile]);
        window.setTimeout(() => navigate(route), 900);
      }
    } catch {
      setVoiceError(t.landing.voiceRouteError);
    }
  };

  const handleToggleVoiceAnswer = () => {
    if (isListening) {
      micRef.current?.stop();
      setIsListening(false);
      return;
    }
    setVoiceError(null);
    speech.stop();

    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      onInterim: (t) => setTranscript(t),
      onFinal: (finalT) => {
        setIsListening(false);
        void processVoiceAnswer(finalT);
      },
      onError: (msg) => {
        setVoiceError(msg);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });

    if (session) {
      micRef.current = session;
      setIsListening(true);
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: settings.reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  return (
    <div className="space-y-8 pb-6">
      {/* Main Hero Section: Crisp White Card on Light Canvas */}
      <section
        aria-label="Accessibility Copilot Hero"
        className="surface-card rounded-2xl p-6 sm:p-8 lg:p-10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.12fr_1fr] gap-8 lg:gap-10 items-center">
          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#24262B] leading-[1.1]">
              {t.landing.heroTitle}
            </h1>

            <p className="mt-4 max-w-xl text-base sm:text-lg text-[#777D87] leading-relaxed">
              {t.landing.heroSubtitle}
            </p>

            {/* Primary Green & Secondary Clean White CTAs */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => scrollToSection('accessibility-selection-heading')}
                className="btn-ac btn-ac-primary px-6 text-sm sm:text-base"
              >
                <span>{t.landing.getStarted}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/chat')}
                className="btn-ac btn-ac-surface px-5 text-sm sm:text-base"
              >
                <Bot className="h-4 w-4 text-[#24B32B]" aria-hidden="true" />
                <span>{t.landing.openAiChat}</span>
              </button>
            </div>

            {/* Spoken Language Switcher (Hinglish Default, Hindi, English) + PWA Install */}
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {(
                [
                  { code: 'hinglish' as AppUiLanguage, label: 'Hinglish' },
                  { code: 'hindi' as AppUiLanguage, label: 'हिन्दी (Hindi)' },
                  { code: 'english' as AppUiLanguage, label: 'English' },
                ]
              ).map((opt) => {
                const active = activeLang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() =>
                      updateSettings({
                        appLanguage: opt.code,
                        aiLanguage: opt.code,
                        speechLanguage: opt.code,
                      })
                    }
                    aria-pressed={active}
                    className={`btn-ac btn-ac-sm px-3.5 text-xs ${
                      active ? 'btn-ac-primary' : 'btn-ac-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <PWAInstallButton />
            </div>
          </div>

          {/* Right Hero Visual Showcase: Clean Light Frame so illustration stays crisp in both themes */}
          <div className="keep-light-surface flex items-center justify-center rounded-2xl border border-[#E2E8EC] bg-[#F2F8FC] p-5 sm:p-7">
            <img
              src="/images/accessibility-hero.png"
              alt="Five inclusive figures representing vision, hearing, reading, mobility, and speech accessibility"
              className="w-full h-auto max-h-[300px] object-contain mix-blend-multiply"
              loading="eager"
              decoding="async"
            />
          </div>
        </div>
      </section>

      {/* Dark Charcoal Focus Audio Guide Console (Reference Dark Panel + Green Controls) */}
      <section
        aria-label="Voice and Audio Guide"
        className="surface-charcoal rounded-2xl p-5 sm:p-6"
        data-testid="landing-audio-guide"
        data-speech-status={speech.status}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#383B43] text-[#24B32B]">
              {speech.isLoadingAudio ? (
                <Loader2 className="h-5 w-5 animate-spin text-[#24B32B]" aria-hidden="true" />
              ) : speech.isSpeaking ? (
                <SoundWaveIcon active />
              ) : (
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#7CE582]">
                {activeAudioTitle}
                {' · '}
                {speech.isLoadingAudio
                  ? t.common.loadingVoice
                  : speech.isSpeaking
                    ? t.common.speakingAloud
                    : speech.isPaused
                      ? t.common.speechPaused
                      : speech.status === 'COMPLETED'
                        ? t.landing.statusCompleted
                        : t.landing.statusReady}
              </p>
              <p
                aria-live="polite"
                className="mt-1 font-display text-base sm:text-lg font-semibold text-white leading-snug"
              >
                “{activeAudioText}”
              </p>
              {speech.voiceNotice && (
                <p className="mt-1 text-xs text-white/70">{speech.voiceNotice}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => speakNow(activeAudioText, activeAudioTitle, 'landing-replay')}
              className="btn-ac btn-ac-dark-outline btn-ac-sm px-4 text-xs"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#24B32B] text-white">
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              </span>
              <span>{t.landing.listenReplay}</span>
            </button>

            {speech.isSpeaking && (
              <button
                type="button"
                onClick={speech.pause}
                className="btn-ac btn-ac-dark btn-ac-sm px-3.5 text-xs"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.common.pause}</span>
              </button>
            )}

            {speech.isPaused && (
              <button
                type="button"
                onClick={speech.resume}
                className="btn-ac btn-ac-primary btn-ac-sm px-3.5 text-xs"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.common.resume}</span>
              </button>
            )}

            <button
              type="button"
              onClick={speech.stop}
              disabled={!speech.isSpeaking && !speech.isPaused && !speech.isLoadingAudio}
              className="btn-ac btn-ac-dark btn-ac-sm px-3.5 text-xs"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.landing.stopAudio}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleVoiceAnswer}
              disabled={!isSpeechRecognitionSupported()}
              className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4" aria-hidden="true" />
                  <span>{t.common.listening}</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>{t.landing.answerByVoice}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {(speech.error || transcript || voiceError) && (
          <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
            {speech.error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-500/15 px-3.5 py-2 text-xs text-red-200"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{speech.error}</span>
                </span>
                <button
                  type="button"
                  onClick={() => speakNow(activeAudioText, activeAudioTitle, 'landing-retry')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#24B32B] px-3 py-1 font-semibold text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{t.common.retry}</span>
                </button>
              </div>
            )}
            {transcript && (
              <p className="rounded-xl bg-[#383B43] px-3.5 py-2 text-xs text-white">
                <span className="font-semibold text-[#7CE582]">{t.landing.heard}:</span> “{transcript}”
              </p>
            )}
            {voiceError && (
              <p role="alert" className="text-xs font-medium text-red-300">
                {voiceError}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 6 Clean White Multi-Select Accessibility Cards */}
      <section aria-labelledby="accessibility-selection-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2
              id="accessibility-selection-heading"
              className="font-display text-2xl sm:text-3xl font-bold text-[#24262B]"
            >
              {t.landing.chooseSupportTitle}
            </h2>
            <p className="mt-1 text-sm text-[#777D87]">
              {t.landing.chooseSupportSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="btn-ac btn-ac-primary px-6 text-sm sm:text-base self-start sm:self-auto"
          >
            <span>
              {selectedProfiles.length > 0
                ? t.landing.continueSelected(selectedProfiles.length)
                : t.landing.continueToAssistant}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PROFILE_OPTIONS.map((option) => {
            const IconArt = option.Illustration;
            const isSelected = selectedProfiles.includes(option.id);
            const isThisSpeaking =
              speech.activeId === `onboarding-${option.id}` &&
              (speech.isSpeaking || speech.isLoadingAudio);

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleToggleOption(option)}
                aria-pressed={isSelected}
                data-testid={`profile-card-${option.id}`}
                className={`group flex flex-col items-start justify-between rounded-2xl border p-5 sm:p-6 text-left transition-all tactile-press min-h-[196px] ${
                  isSelected
                    ? 'border-[#24B32B] bg-[#E8F6E8] shadow-sm'
                    : 'border-[#E2E8EC] bg-white hover:border-[#24B32B]/60 shadow-[0_6px_18px_-12px_rgba(36,38,43,0.12)]'
                }`}
              >
                <div className="w-full">
                  <div className="flex items-start justify-between gap-3">
                    <IconArt className="h-12 w-12 shrink-0" />
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        isSelected
                          ? 'bg-[#24B32B] text-white'
                          : 'border border-[#E2E8EC] bg-[#F2F8FC] text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="h-4 w-4" />
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-lg font-bold text-[#24262B]">
                    {t.landing.profileTitles[option.id]}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#777D87] leading-relaxed">
                    {option.subtitle[activeLang]}
                  </p>
                </div>

                <div className="mt-4 flex w-full items-center justify-between border-t border-[#E2E8EC]/80 pt-3 text-xs font-semibold">
                  <span className={isSelected ? 'text-[#168C24]' : 'text-[#777D87]'}>
                    {isThisSpeaking
                      ? t.landing.speakingIntro
                      : isSelected
                        ? t.landing.selected
                        : t.landing.tapToSelect}
                  </span>
                  {isThisSpeaking ? (
                    <SoundWaveIcon active />
                  ) : (
                    <Volume2
                      className={`h-4 w-4 ${isSelected ? 'text-[#24B32B]' : 'text-[#777D87] group-hover:text-[#24B32B]'}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Direct Quick Launchers */}
        <div
          id="quick-feature-launchers"
          className="surface-card rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div>
            <h3 className="font-display text-base font-bold text-[#24262B]">
              {t.landing.openDirectTitle}
            </h3>
            <p className="text-xs text-[#777D87] mt-0.5">
              {t.landing.openDirectSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/vision')}
              className="btn-ac btn-ac-surface btn-ac-sm px-4 text-xs"
            >
              {t.landing.launchVision}
            </button>
            <button
              type="button"
              onClick={() => navigate('/two-way')}
              className="btn-ac btn-ac-surface btn-ac-sm px-4 text-xs"
            >
              {t.landing.launchTwoWay}
            </button>
            <button
              type="button"
              onClick={() => navigate('/reading')}
              className="btn-ac btn-ac-surface btn-ac-sm px-4 text-xs"
            >
              {t.landing.launchReading}
            </button>
            <button
              type="button"
              onClick={() => navigate('/speech')}
              className="btn-ac btn-ac-secondary btn-ac-sm px-4 text-xs"
            >
              {t.landing.launchSpeech}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
