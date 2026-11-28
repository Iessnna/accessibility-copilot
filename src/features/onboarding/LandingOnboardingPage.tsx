import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  Check,
  Mic,
  MicOff,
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
import { PWAInstallButton } from '../../components/PWAControls';
import { useSettings } from '../../context/SettingsContext';
import { understandSpokenIntent } from '../../services/api';
import {
  inspectHindiVoiceSupport,
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  speakAloud,
  startSpeechRecognition,
  stopSpeaking,
  subscribeToVoicesChanged,
  type SpeechSessionHandle,
} from '../../services/speechService';
import { classifyOnboardingIntent } from '../../utils/intentClassifier';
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
  shortTag: string;
  subtitle: Record<SpokenLanguage, string>;
  audioIntro: Record<SpokenLanguage, string>;
  Illustration: typeof VisionModeIllustration;
}

const PROFILE_OPTIONS: ProfileOptionConfig[] = [
  {
    id: 'blind',
    title: 'Blind / Low Vision',
    shortTag: 'AI Camera + Spatial Audio',
    subtitle: {
      hinglish: 'Camera aur object detection se aas-paas samjhein, text padhwayein aur voice se sawaal poochein.',
      hindi: 'कैमरे और ऑब्जेक्ट डिटेक्शन से आसपास समझें, टेक्स्ट पढ़वाएं और आवाज़ से सवाल पूछें।',
      english: 'Understand surroundings with on-device computer vision + Gemini, OCR reading, and voice commands.',
    },
    audioIntro: {
      hinglish:
        'Vision Assistant aapko camera ki madad se aas paas ki cheezein samajhne aur unki jaankari sunne mein madad karega.',
      hindi:
        'विज़न असिस्टेंट आपको कैमरे की मदद से आसपास की चीज़ें समझने और उनकी जानकारी सुनने में मदद करेगा।',
      english:
        'Vision Assistant helps you understand objects, obstacles, and printed text around you through your camera with spoken guidance.',
    },
    Illustration: VisionModeIllustration,
  },
  {
    id: 'deaf',
    title: 'Deaf / Hard of Hearing',
    shortTag: 'Free-Form Sign + 3D Avatar',
    subtitle: {
      hinglish: 'Koi bhi sentence sign language mein dekhein, live captions paayein aur two-way sign bridge use karein.',
      hindi: 'कोई भी वाक्य साइन लैंग्वेज में देखें, लाइव कैप्शन पाएं और दो-तरफा साइन ब्रिज इस्तेमाल करें।',
      english: 'Convert any sentence into verified ASL/BSL/ISL signs on a 3D avatar, live captions, and two-way video dialogue.',
    },
    audioIntro: {
      hinglish:
        'Sign Communication aapki baat ko captions aur sign language ke through samajhne aur communicate karne mein madad karega.',
      hindi:
        'साइन कम्युनिकेशन आपकी बात को कैप्शन और साइन लैंग्वेज के ज़रिए समझने और संवाद करने में मदद करेगा।',
      english:
        'Sign Communication helps you communicate through live captions, free-form sign language translation, and a 3D signing avatar.',
    },
    Illustration: DeafSignModeIllustration,
  },
  {
    id: 'dyslexia',
    title: 'Dyslexia / Reading Difficulties',
    shortTag: 'Lexend + Simplify + Word Sync',
    subtitle: {
      hinglish: 'Mushkil text ko simple banayein, summarize karein, reading ruler aur synced word highlighting paayein.',
      hindi: 'मुश्किल टेक्स्ट को आसान बनाएं, सारांश देखें, रीडिंग रूलर और शब्द हाइलाइट के साथ सुनें।',
      english: 'Simplify dense writing, generate 5-point summaries, read with Lexend spacing, reading ruler, and word-synced audio.',
    },
    audioIntro: {
      hinglish:
        'Reading Assistant mushkil text ko simple banane, padhne aur samajhne mein madad karega.',
      hindi:
        'रीडिंग असिस्टेंट मुश्किल टेक्स्ट को आसान बनाने, पढ़ने और समझने में मदद करेगा।',
      english:
        'Reading Assistant simplifies difficult text, highlights words aloud in sync, and adapts spacing for comfortable reading.',
    },
    Illustration: DyslexiaReadingIllustration,
  },
  {
    id: 'speech',
    title: 'Speech Assistance',
    shortTag: 'Expressive TTS + Quick Board',
    subtitle: {
      hinglish: 'Likhein ya quick board par tap karein — aapki baat natural Hindi ya English awaaz mein boli jayegi.',
      hindi: 'लिखें या क्विक बोर्ड पर टैप करें — आपकी बात प्राकृतिक हिंदी या अंग्रेज़ी आवाज़ में बोली जाएगी।',
      english: 'Type or tap visual phrases to speak naturally aloud in Hindi, Hinglish, or English with saved custom phrases.',
    },
    audioIntro: {
      hinglish:
        'Speech Assistant aapke likhe hue message ko natural awaaz mein bolkar doosron tak pahunchayega.',
      hindi:
        'स्पीच असिस्टेंट आपके लिखे हुए संदेश को प्राकृतिक आवाज़ में बोलकर दूसरों तक पहुंचाएगा।',
      english:
        'Speech Assistant speaks your typed messages and quick communication phrases aloud in a clear, natural voice.',
    },
    Illustration: SpeechAssistIllustration,
  },
  {
    id: 'multiple',
    title: 'Multiple Accessibility Needs',
    shortTag: 'Combined Multi-Modal Setup',
    subtitle: {
      hinglish: 'Vision, Sign, Reading, Speech aur Universal AI Chatbot sabhi features ek saath configure karein.',
      hindi: 'विज़न, साइन, रीडिंग, स्पीच और यूनिवर्सल एआई चैटबॉट सभी सुविधाएं एक साथ उपयोग करें।',
      english: 'Combine multiple accessibility modes at once and access Vision, Sign, Reading, Speech, and Universal AI Chat together.',
    },
    audioIntro: {
      hinglish:
        'Aap apni zaroorat ke hisaab se kai accessibility features ek saath use kar sakte hain.',
      hindi:
        'आप अपनी ज़रूरत के हिसाब से कई एक्सेसिबिलिटी फ़ीचर्स एक साथ उपयोग कर सकते हैं।',
      english:
        'You can select multiple accessibility modes together and use all assistive tools seamlessly from one unified workspace.',
    },
    Illustration: MultipleNeedsIllustration,
  },
  {
    id: 'other',
    title: 'Other Accessibility Needs',
    shortTag: 'Custom Contrast + Voice + Font',
    subtitle: {
      hinglish: 'High contrast, text size, voice speed, reduced motion aur sabhi AI tools apni pasand se set karein.',
      hindi: 'हाई कॉन्ट्रास्ट, टेक्स्ट साइज, आवाज़ की गति और सभी विकल्प अपनी पसंद से सेट करें।',
      english: 'Personalize high contrast, text scaling, Hindi/English voices, reduced motion, and explore every tool freely.',
    },
    audioIntro: {
      hinglish:
        'Settings mein aap apni pasand ke hisaab se contrast, font size, awaaz aur sabhi accessibility options set kar sakte hain.',
      hindi:
        'सेटिंग्स में आप अपनी पसंद के अनुसार कॉन्ट्रास्ट, फ़ॉन्ट साइज, आवाज़ और सभी एक्सेसिबिलिटी विकल्प सेट कर सकते हैं।',
      english:
        'You can customize contrast, text size, voice speed, language, and reduced motion preferences directly in Settings.',
    },
    Illustration: OtherAccessibilityIllustration,
  },
];

export default function LandingOnboardingPage() {
  const navigate = useNavigate();
  const { settings, updateSettings, applyMultipleProfiles } = useSettings();

  const [selectedProfiles, setSelectedProfiles] = useState<AccessibilityProfile[]>(() =>
    settings.selectedProfiles.length > 0
      ? settings.selectedProfiles
      : settings.selectedProfile
        ? [settings.selectedProfile]
        : []
  );
  const [activeAudioText, setActiveAudioText] = useState<string>(
    GREETINGS[settings.appLanguage]
  );
  const [activeAudioTitle, setActiveAudioTitle] = useState<string>('Welcome Guide');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [hindiVoiceStatus, setHindiVoiceStatus] = useState(() => inspectHindiVoiceSupport());

  const speechRef = useRef<SpeechSessionHandle | null>(null);

  useEffect(() => {
    const refresh = () => setHindiVoiceStatus(inspectHindiVoiceSupport());
    refresh();
    return subscribeToVoicesChanged(refresh);
  }, []);

  useEffect(() => {
    setActiveAudioText(GREETINGS[settings.appLanguage]);
    setActiveAudioTitle('Welcome Guide');
  }, [settings.appLanguage]);

  useEffect(() => {
    return () => {
      speechRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const speakNow = (text: string, title: string) => {
    setActiveAudioText(text);
    setActiveAudioTitle(title);
    if (!settings.autoSpeak) {
      setIsSpeaking(false);
      return;
    }
    stopSpeaking();
    speakAloud(text, {
      lang: settings.speechLanguage,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      voiceURI: settings.voiceURI,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onVoiceNotice: (notice) => setVoiceNotice(notice),
    });
  };

  const handleStopAudio = () => {
    stopSpeaking();
    setIsSpeaking(false);
  };

  const handleReplayAudio = () => {
    if (!activeAudioText) return;
    stopSpeaking();
    speakAloud(activeAudioText, {
      lang: settings.speechLanguage,
      rate: settings.speechRate,
      volume: settings.speechVolume,
      voiceURI: settings.voiceURI,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onVoiceNotice: (notice) => setVoiceNotice(notice),
    });
  };

  /**
   * Audio-Enabled Multi-Selection Rule (Section 8.2 & 8.3):
   * - Plays the spoken intro immediately on user activation (click or keyboard Enter/Space).
   * - Stops previous audio cleanly with zero overlap.
   * - Never auto-plays on page load or hover alone.
   */
  const handleToggleOption = (option: ProfileOptionConfig) => {
    const alreadySelected = selectedProfiles.includes(option.id);
    const next = alreadySelected
      ? selectedProfiles.filter((id) => id !== option.id)
      : [...selectedProfiles, option.id];

    setSelectedProfiles(next);

    const intro = option.audioIntro[settings.appLanguage];
    speakNow(intro, option.title);
  };

  const handleContinue = () => {
    stopSpeaking();
    setIsSpeaking(false);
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
        speakNow(opt.audioIntro[settings.appLanguage], opt.title);
      }
      const route = applyMultipleProfiles([local.profile]);
      window.setTimeout(() => navigate(route), 900);
      return;
    }

    try {
      const remote = await understandSpokenIntent(clean, settings.appLanguage);
      speakNow(remote.reply, 'Voice Assistant');
      if (remote.profile) {
        setSelectedProfiles([remote.profile]);
        const route = applyMultipleProfiles([remote.profile]);
        window.setTimeout(() => navigate(route), 900);
      }
    } catch {
      setVoiceError('Could not route voice answer automatically. Please select one or more options below.');
    }
  };

  const handleToggleVoiceAnswer = () => {
    if (isListening) {
      speechRef.current?.stop();
      setIsListening(false);
      return;
    }
    setVoiceError(null);
    handleStopAudio();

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
      speechRef.current = session;
      setIsListening(true);
    }
  };

  return (
    <div className="space-y-8 pb-6">
      {/* Liquid Retina Hero + Audio Guide Bar */}
      <section className="liquid-surface rounded-2xl p-5 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-[1.22fr_0.95fr] gap-8 items-center">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-4 text-xs font-mono text-[#FF4D9D]">
              <span>Generative AI for a Better World</span>
              <span aria-hidden="true" className="text-[#A6A1AA]">·</span>
              <span className="text-[#A6A1AA]">Vision · AI Chat · Sign · Reading · Speech</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[#F7F4F7] leading-[1.08]">
              Technology That Understands You.
            </h1>

            <p className="mt-4 max-w-xl text-base sm:text-lg text-[#A6A1AA] leading-relaxed">
              Your intelligent accessibility companion. Select one or more needs below to hear an instant spoken introduction in natural Hindi, Hinglish, or English.
            </p>

            {/* Spoken Language Switcher + Quick Entry to Universal AI Chat */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              {(
                [
                  { code: 'hinglish', label: 'Hinglish' },
                  { code: 'hindi', label: 'हिन्दी (Hindi)' },
                  { code: 'english', label: 'English (IN)' },
                ] as const
              ).map((opt) => {
                const active = settings.appLanguage === opt.code;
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
                    className={`btn-3d btn-3d-sm px-4 text-xs sm:text-sm ${
                      active ? 'btn-3d-primary' : 'btn-3d-surface'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}

              <PWAInstallButton />
            </div>
          </div>

          {/* Interactive Audio Introduction & Voice Selection Console */}
          <div className="liquid-panel rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-semibold text-[#D946EF]">
                  Audio Guide · {activeAudioTitle}
                </p>
                <p
                  aria-live="polite"
                  className="mt-2 font-display text-lg sm:text-xl font-bold text-[#F7F4F7] leading-snug"
                >
                  “{activeAudioText}”
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#201D24] text-[#FF4D9D]">
                <Volume2 className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>

            {/* Explicit Replay & Stop Audio Controls */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleReplayAudio}
                className="btn-3d btn-3d-surface btn-3d-sm px-4 text-xs"
              >
                <RotateCcw className="h-4 w-4 text-[#FF4D9D]" aria-hidden="true" />
                <span>Replay Audio</span>
              </button>
              <button
                type="button"
                onClick={handleStopAudio}
                disabled={!isSpeaking}
                className="btn-3d btn-3d-surface btn-3d-sm px-4 text-xs"
              >
                <Square className="h-3.5 w-3.5 text-[#A6A1AA]" aria-hidden="true" />
                <span>Stop Audio</span>
              </button>
            </div>

            {/* Voice Intent & Direct Universal Chat Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleToggleVoiceAnswer}
                disabled={!isSpeechRecognitionSupported()}
                className={`btn-3d px-4 text-sm ${
                  isListening ? 'btn-3d-secondary' : 'btn-3d-primary'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-4 w-4" aria-hidden="true" />
                    <span>Listening... Tap Stop</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>Answer by Voice</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => navigate('/chat')}
                className="btn-3d btn-3d-secondary px-4 text-sm"
              >
                <Bot className="h-4 w-4 text-[#D946EF]" aria-hidden="true" />
                <span>Open AI Chatbot</span>
              </button>
            </div>

            {transcript && (
              <p className="rounded-xl border border-[#F7F4F7]/10 bg-[#09090B] px-3.5 py-2 text-xs text-[#F7F4F7]">
                <span className="font-semibold text-[#FF4D9D]">Heard:</span> “{transcript}”
              </p>
            )}

            {voiceError && (
              <p role="alert" className="text-xs font-medium text-[#FF4D9D]">
                {voiceError}
              </p>
            )}

            <p className="text-[11px] text-[#A6A1AA] border-t border-[#F7F4F7]/10 pt-3">
              {voiceNotice || hindiVoiceStatus.statusMessage}
            </p>
          </div>
        </div>
      </section>

      {/* 6 Visually Distinctive Multi-Select Accessibility Cards */}
      <section aria-labelledby="accessibility-selection-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2
              id="accessibility-selection-heading"
              className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]"
            >
              Choose Your Accessibility Support
            </h2>
            <p className="mt-1 text-sm text-[#A6A1AA]">
              Tap or activate any option with your keyboard to select it and hear its spoken introduction. You can choose multiple options.
            </p>
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="btn-3d btn-3d-primary px-6 text-sm sm:text-base self-start sm:self-auto"
          >
            <span>
              {selectedProfiles.length > 0
                ? `Continue (${selectedProfiles.length} Selected)`
                : 'Continue to Assistant'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PROFILE_OPTIONS.map((option) => {
            const IconArt = option.Illustration;
            const isSelected = selectedProfiles.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleToggleOption(option)}
                aria-pressed={isSelected}
                className={`group flex flex-col items-start justify-between rounded-2xl p-5 sm:p-6 text-left transition-all tactile-press min-h-[215px] ${
                  isSelected
                    ? 'border-2 border-[#FF2D75] bg-gradient-to-b from-[#2A1724] to-[#17121B] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_12px_28px_-14px_rgba(255,45,117,0.55)]'
                    : 'liquid-surface hover:border-[#FF4D9D]/50'
                }`}
              >
                <div className="w-full">
                  <div className="flex items-start justify-between gap-3">
                    <IconArt className="h-14 w-14 shrink-0" />
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                        isSelected
                          ? 'border-[#FF2D75] bg-[#FF2D75] text-white'
                          : 'border-[#F7F4F7]/15 bg-[#09090B]/60 text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Check className="h-4 w-4" />
                    </span>
                  </div>

                  <p className="mt-4 font-mono text-xs text-[#FF4D9D]">
                    {option.shortTag}
                  </p>
                  <h3 className="mt-1 font-display text-xl font-bold text-[#F7F4F7]">
                    {option.title}
                  </h3>
                  <p className="mt-2 text-sm text-[#A6A1AA] leading-relaxed">
                    {option.subtitle[settings.appLanguage]}
                  </p>
                </div>

                <div className="mt-5 flex w-full items-center justify-between border-t border-[#F7F4F7]/10 pt-3 text-xs font-semibold">
                  <span className={isSelected ? 'text-[#FF4D9D]' : 'text-[#A6A1AA]'}>
                    {isSelected ? 'Selected · Audio Intro Played' : 'Tap to Select & Hear Intro'}
                  </span>
                  <Volume2
                    className={`h-4 w-4 ${isSelected ? 'text-[#FF4D9D]' : 'text-[#A6A1AA] group-hover:text-[#F7F4F7]'}`}
                    aria-hidden="true"
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Direct Quick Launchers for Returning Users */}
        <div className="liquid-panel rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-[#F7F4F7]">
              Jump Straight Into Any Tool
            </h3>
            <p className="text-xs text-[#A6A1AA] mt-0.5">
              Returning users never have to repeat onboarding — open any module directly anytime.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/vision')}
              className="btn-3d btn-3d-surface btn-3d-sm px-4 text-xs"
            >
              Vision AI Camera
            </button>
            <button
              type="button"
              onClick={() => navigate('/chat')}
              className="btn-3d btn-3d-secondary btn-3d-sm px-4 text-xs"
            >
              Universal AI Chat
            </button>
            <button
              type="button"
              onClick={() => navigate('/two-way')}
              className="btn-3d btn-3d-surface btn-3d-sm px-4 text-xs"
            >
              Two-Way Sign Bridge
            </button>
            <button
              type="button"
              onClick={() => navigate('/avatar')}
              className="btn-3d btn-3d-surface btn-3d-sm px-4 text-xs"
            >
              3D Sign Studio
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
