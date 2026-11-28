import type { SpokenLanguage } from '../types/platform';

export type AppUiLanguage = 'hinglish' | 'hindi' | 'english';

export function normalizeAppLanguage(lang: string | null | undefined): AppUiLanguage {
  if (lang === 'english') return 'english';
  if (lang === 'hindi') return 'hindi';
  return 'hinglish';
}

export interface UiStrings {
  brandName: string;
  skipToContent: string;
  nav: {
    vision: string;
    twoWay: string;
    avatar: string;
    reading: string;
    speech: string;
    settings: string;
    voiceOn: string;
    muted: string;
    muteSpeechAria: string;
    enableSpeechAria: string;
    openSettingsAria: string;
    languageGroupAria: string;
  };
  common: {
    play: string;
    pause: string;
    resume: string;
    replay: string;
    stop: string;
    speak: string;
    speakNow: string;
    listen: string;
    listening: string;
    retry: string;
    clear: string;
    female: string;
    male: string;
    ready: string;
    loadingVoice: string;
    speakingAloud: string;
    speechPaused: string;
    finishedSpeaking: string;
    audioUnavailable: string;
    audioReady: string;
  };
  landing: {
    heroTitle: string;
    heroSubtitle: string;
    getStarted: string;
    openAiChat: string;
    welcomeGuide: string;
    listenReplay: string;
    stopAudio: string;
    answerByVoice: string;
    heard: string;
    chooseSupportTitle: string;
    chooseSupportSubtitle: string;
    continueToAssistant: string;
    continueSelected: (count: number) => string;
    speakingIntro: string;
    selected: string;
    tapToSelect: string;
    openDirectTitle: string;
    openDirectSubtitle: string;
    launchVision: string;
    launchTwoWay: string;
    launchReading: string;
    launchSpeech: string;
    voiceRouteError: string;
    statusReady: string;
    statusCompleted: string;
    profileTitles: {
      blind: string;
      deaf: string;
      dyslexia: string;
      speech: string;
      multiple: string;
      other: string;
    };
  };
  twoWay: {
    eyebrow: string;
    title: string;
    subtitle: string;
    speakToSign: string;
    personAToB: string;
    cameraToVoice: string;
    personBToA: string;
    serverWarning: string;
    translatingTo: (lang: string) => string;
    speakInputPlaceholder: (lang: string) => string;
    listeningPlaceholder: string;
    voiceUnavailableNote: string;
    quickSignsHeading: string;
    libraryTitle: (lang: string) => string;
    verifyPhraseError: string;
    translationUnavailableError: string;
    loadingAvatar: string;
    idleReady: string;
  };
  avatarStudio: {
    eyebrow: string;
    title: string;
    subtitle: string;
    femaleAvatar: string;
    maleAvatar: string;
    translateHeading: (lang: string) => string;
    translateSubtitle: (lang: string) => string;
    inputPlaceholder: (lang: string) => string;
    signSentence: string;
    translating: string;
    quickStarters: string;
    meaning: string;
    grammar: string;
    noVerifiedSignsError: string;
    translateError: string;
    honestCoverageNote: string;
    honestCoverageSuffix: string;
  };
  settings: {
    title: string;
    subtitle: string;
    resetPreferences: string;
    languageSection: string;
    interfaceLanguage: string;
    aiResponseLanguage: string;
    speechVoiceLanguage: string;
    signLanguageStandard: string;
    hinglishOption: string;
    hindiOption: string;
    englishOption: string;
    voiceSection: string;
    browserVoiceDetection: string;
    nativeHindiReady: string;
    cloudHindiActive: string;
    cloudHindiNote: string;
    liveVoiceAssistant: string;
    liveVoiceAssistantDesc: string;
    autoSpeakResponses: string;
    preferredBrowserVoice: string;
    autoBestVoice: string;
    speechSpeed: string;
    speechVolume: string;
    testVoice: string;
    testHindiVoice: string;
    visualSection: string;
    appearanceTheme: string;
    lightMode: string;
    darkMode: string;
    highContrastMode: string;
    reducedMotion: string;
    globalTextSize: string;
    textNormal: string;
    textLarge: string;
    textXlarge: string;
    interfaceFont: string;
    fontDefault: string;
    fontLexend: string;
    fontDyslexic: string;
    readingTheme: string;
    warmCream: string;
    paleBlue: string;
    charcoalDark: string;
    cameraMicSection: string;
    camera: string;
    microphone: string;
    testCamera: string;
    stopCamera: string;
    testMicrophone: string;
    stopMic: string;
    liveMicLevel: string;
    activeCamera: string;
    profilesPwaSection: string;
    installApp: string;
    installed: string;
    standaloneDesc: string;
    installDesc: string;
    cameraFailError: string;
    micFailError: string;
  };
  vision: {
    title: string;
    subtitle: string;
  };
  reading: {
    eyebrow: string;
    title: string;
    subtitle: string;
    uploadFile: string;
    scanPage: string;
    closeScanner: string;
    pasteHeading: string;
    readAloud: string;
    repeat: string;
    simplifyEasy: string;
    simplifyMedium: string;
    summarizePoints: string;
    showOriginal: string;
  };
  speech: {
    title: string;
    subtitle: string;
    composerLabel: string;
    composerPlaceholder: string;
    speakAloud: string;
    repeat: string;
    quickBoardTitle: string;
    saveCustomTitle: string;
    categoryLabel: string;
    addToBoard: string;
    voiceSettingsTitle: string;
    speechLanguageLabel: string;
  };
  chat: {
    title: string;
    subtitle: string;
    webSearchOn: string;
    webSearchOff: string;
    newChat: string;
    conversations: string;
  };
}

const ENGLISH_STRINGS: UiStrings = {
  brandName: 'Accessibility Copilot',
  skipToContent: 'Skip to main content',
  nav: {
    vision: 'Vision',
    twoWay: 'Two-Way',
    avatar: '3D Avatar',
    reading: 'Reading',
    speech: 'Speech',
    settings: 'Settings',
    voiceOn: 'Voice On',
    muted: 'Muted',
    muteSpeechAria: 'Mute automatic speech',
    enableSpeechAria: 'Enable automatic speech',
    openSettingsAria: 'Open settings',
    languageGroupAria: 'Application language',
  },
  common: {
    play: 'Play',
    pause: 'Pause',
    resume: 'Resume',
    replay: 'Replay',
    stop: 'Stop',
    speak: 'Speak',
    speakNow: 'Speak Now',
    listen: 'Listen',
    listening: 'Listening...',
    retry: 'Retry',
    clear: 'Clear',
    female: 'Female',
    male: 'Male',
    ready: 'Ready',
    loadingVoice: 'Preparing natural voice...',
    speakingAloud: 'Speaking aloud',
    speechPaused: 'Speech paused',
    finishedSpeaking: 'Finished speaking',
    audioUnavailable: 'Audio unavailable',
    audioReady: 'Audio ready',
  },
  landing: {
    heroTitle: 'Accessibility Without Boundaries.',
    heroSubtitle:
      'One simple companion to help everyone see, read, understand, and communicate.',
    getStarted: 'Get Started',
    openAiChat: 'Open AI Chat',
    welcomeGuide: 'Welcome Guide',
    listenReplay: 'Listen / Replay',
    stopAudio: 'Stop Audio',
    answerByVoice: 'Answer by Voice',
    heard: 'Heard',
    chooseSupportTitle: 'Choose Your Accessibility Support',
    chooseSupportSubtitle:
      'Tap any option to select it and hear its spoken guide immediately.',
    continueToAssistant: 'Continue to Assistant',
    continueSelected: (count) => `Continue (${count} Selected)`,
    speakingIntro: 'Speaking intro...',
    selected: 'Selected',
    tapToSelect: 'Tap to Select & Listen',
    openDirectTitle: 'Open Any Module Directly',
    openDirectSubtitle:
      'Jump straight to Vision, Sign, Reading, Speech, or AI Chat anytime.',
    launchVision: 'Vision AI Camera',
    launchTwoWay: 'Two-Way Sign Bridge',
    launchReading: 'Reading Assistant',
    launchSpeech: 'Speech Assistance',
    voiceRouteError:
      'Could not route voice answer automatically. Please choose an option below.',
    statusReady: 'Ready to listen',
    statusCompleted: 'Completed',
    profileTitles: {
      blind: 'Blind / Low Vision',
      deaf: 'Deaf / Hard of Hearing',
      dyslexia: 'Dyslexia / Reading Difficulties',
      speech: 'Speech Assistance',
      multiple: 'Multiple Accessibility Needs',
      other: 'Other Accessibility Needs',
    },
  },
  twoWay: {
    eyebrow: 'Two-Way Sign Communication Bridge',
    title: 'Face-to-Face Sign & Voice Dialogue',
    subtitle:
      'Switch seamlessly between speaking to the 3D sign avatar and signing to the camera for spoken voice output.',
    speakToSign: 'Speak → 3D Sign',
    personAToB: 'Person A to Person B',
    cameraToVoice: 'Camera → Voice',
    personBToA: 'Person B to Person A',
    serverWarning:
      'Custom sentence translation and camera sign recognition require a configured server Gemini API key. Verified quick signs work offline immediately.',
    translatingTo: (lang) => `Translating to ${lang}...`,
    speakInputPlaceholder: (lang) =>
      `Speak or type any sentence to sign in ${lang}...`,
    listeningPlaceholder: 'Listening to your voice...',
    voiceUnavailableNote:
      'Voice input is unavailable in this browser; type any sentence or tap a visual phrase below.',
    quickSignsHeading: 'Instant verified signs · Tap to sign immediately',
    libraryTitle: (lang) => `Quick-Talk Verified ${lang} Library`,
    verifyPhraseError:
      'Could not verify a reliable sign sequence for this phrase. Please try simpler wording.',
    translationUnavailableError: 'Translation service is currently unavailable.',
    loadingAvatar: 'Loading 3D sign interpreter...',
    idleReady: 'Ready to sign',
  },
  avatarStudio: {
    eyebrow: '3D Sign Language Avatar Studio',
    title: 'Articulated 3D Sign Interpreter',
    subtitle:
      'Practice or translate any sentence with distinct male and female 3D sign avatars and speed controls.',
    femaleAvatar: 'Female Avatar',
    maleAvatar: 'Male Avatar',
    translateHeading: (lang) => `Translate Any Speech or Text to ${lang}`,
    translateSubtitle: (lang) =>
      `Type or speak any sentence in Hindi or English to animate verified ${lang} gestures and fingerspelling.`,
    inputPlaceholder: (lang) =>
      `Speak or type any sentence in Hindi or English to sign in ${lang}...`,
    signSentence: 'Sign Sentence',
    translating: 'Translating...',
    quickStarters: 'Quick Sign Starters',
    meaning: 'Meaning',
    grammar: 'Grammar',
    noVerifiedSignsError:
      'No verified signs could be mapped for this phrasing. Try simpler everyday words or pick a verified phrase.',
    translateError: 'Unable to translate text into sign sequence.',
    honestCoverageNote: 'Honest coverage note',
    honestCoverageSuffix:
      'not in the verified 3D sign dictionary (never fabricated).',
  },
  settings: {
    title: 'Settings & Preferences',
    subtitle:
      'Configure Hindi/English language, natural voice, dark mode, display, and device checks.',
    resetPreferences: 'Reset Preferences',
    languageSection: 'Language Settings',
    interfaceLanguage: 'Interface Language',
    aiResponseLanguage: 'AI Response Language',
    speechVoiceLanguage: 'Speech & Voice Language',
    signLanguageStandard: 'Sign Language Standard',
    hinglishOption: 'Hinglish',
    hindiOption: 'हिन्दी (Hindi)',
    englishOption: 'English',
    voiceSection: 'Voice & Hindi Speech Engine',
    browserVoiceDetection: 'Browser Voice Detection',
    nativeHindiReady: 'Native hi-IN Ready',
    cloudHindiActive: 'Gemini Neural Hindi Active',
    cloudHindiNote:
      'No native Hindi (hi-IN) browser voice found on this device. Accessibility Copilot automatically uses natural Indian Hindi cloud speech so audio always works clearly.',
    liveVoiceAssistant: 'Live Voice Assistant (Always Active on Start)',
    liveVoiceAssistantDesc:
      'Automatically greets you when the website opens, asks what help you need, listens for your reply, and guides you in Vision mode.',
    autoSpeakResponses: 'Auto-Speak AI Responses',
    preferredBrowserVoice: 'Preferred Browser Voice',
    autoBestVoice: 'Automatic Best Indian Hindi / English Match',
    speechSpeed: 'Speech Speed',
    speechVolume: 'Speech Volume',
    testVoice: 'Test Voice',
    testHindiVoice: 'Test Hindi (hi-IN)',
    visualSection: 'Visual Accessibility & Appearance',
    appearanceTheme: 'Appearance Theme',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    highContrastMode: 'High-Contrast Mode',
    reducedMotion: 'Reduced Motion',
    globalTextSize: 'Global Text Size',
    textNormal: 'Normal',
    textLarge: 'Large',
    textXlarge: 'Extra Large',
    interfaceFont: 'Interface Font',
    fontDefault: 'Default',
    fontLexend: 'Lexend',
    fontDyslexic: 'Wide Dyslexia',
    readingTheme: 'Reading Theme',
    warmCream: 'Warm Cream',
    paleBlue: 'Pale Blue',
    charcoalDark: 'Charcoal Dark',
    cameraMicSection: 'Camera & Microphone Check',
    camera: 'Camera',
    microphone: 'Microphone',
    testCamera: 'Test Camera',
    stopCamera: 'Stop Camera',
    testMicrophone: 'Test Microphone',
    stopMic: 'Stop Mic',
    liveMicLevel: 'Live Microphone Level',
    activeCamera: 'Active camera',
    profilesPwaSection: 'Quick Profiles & App Install',
    installApp: 'Install App (PWA)',
    installed: 'Installed',
    standaloneDesc: 'Running in standalone app mode.',
    installDesc: 'Install on your home screen for quick offline access.',
    cameraFailError: 'Camera test failed.',
    micFailError: 'Microphone permission was denied or no microphone was detected.',
  },
  vision: {
    title: 'Vision AI Assistant',
    subtitle:
      'Understand surroundings, read printed text, and detect nearby obstacles aloud.',
  },
  reading: {
    eyebrow: 'Reading Assistant · Dyslexia-Friendly Display',
    title: 'Read Comfortably & Listen Aloud',
    subtitle:
      'Paste text or scan a page to simplify wording and listen with synchronized word highlighting.',
    uploadFile: 'Upload Text or Image',
    scanPage: 'Scan Page (OCR)',
    closeScanner: 'Close Scanner',
    pasteHeading: 'Paste or Type Text to Read',
    readAloud: 'Read Aloud',
    repeat: 'Repeat',
    simplifyEasy: 'Simplify (Easy)',
    simplifyMedium: 'Simplify (Medium)',
    summarizePoints: 'Summarize (5 Points)',
    showOriginal: 'Show Original',
  },
  speech: {
    title: 'Speech Assistance',
    subtitle:
      'Type any message in Hindi or English or tap a phrase to speak aloud.',
    composerLabel: 'What would you like to say?',
    composerPlaceholder:
      'Type your sentence in Hindi or English (e.g., नमस्ते, मुझे मदद चाहिए)...',
    speakAloud: 'Speak Aloud',
    repeat: 'Repeat',
    quickBoardTitle: 'Quick Communication Board',
    saveCustomTitle: 'Save a Custom Phrase',
    categoryLabel: 'Category',
    addToBoard: 'Add to Quick Board',
    voiceSettingsTitle: 'Voice Settings',
    speechLanguageLabel: 'Speech Language',
  },
  chat: {
    title: 'AI Accessibility Chatbot',
    subtitle:
      'Ask any question in Hindi or English and listen to answers aloud.',
    webSearchOn: 'Web Search On',
    webSearchOff: 'Web Search Off',
    newChat: 'New Chat',
    conversations: 'Conversations',
  },
};

const HINDI_STRINGS: UiStrings = {
  brandName: 'Accessibility Copilot',
  skipToContent: 'मुख्य सामग्री पर जाएं',
  nav: {
    vision: 'विज़न',
    twoWay: 'दो-तरफा संवाद',
    avatar: '3D अवतार',
    reading: 'पठन सहायक',
    speech: 'बोलने की सहायता',
    settings: 'सेटिंग्स',
    voiceOn: 'आवाज़ चालू',
    muted: 'म्यूट',
    muteSpeechAria: 'स्वचालित आवाज़ बंद करें',
    enableSpeechAria: 'स्वचालित आवाज़ चालू करें',
    openSettingsAria: 'सेटिंग्स खोलें',
    languageGroupAria: 'ऐप की भाषा',
  },
  common: {
    play: 'चलाएं',
    pause: 'रोकें',
    resume: 'फिर शुरू करें',
    replay: 'दोबारा चलाएं',
    stop: 'बंद करें',
    speak: 'बोलें',
    speakNow: 'अभी बोलें',
    listen: 'सुनें',
    listening: 'सुन रहा है...',
    retry: 'पुनः प्रयास करें',
    clear: 'साफ़ करें',
    female: 'महिला',
    male: 'पुरुष',
    ready: 'तैयार',
    loadingVoice: 'प्राकृतिक आवाज़ तैयार हो रही है...',
    speakingAloud: 'बोलकर सुनाया जा रहा है',
    speechPaused: 'आवाज़ रुकी हुई है',
    finishedSpeaking: 'बोलना पूरा हुआ',
    audioUnavailable: 'ऑडियो उपलब्ध नहीं है',
    audioReady: 'ऑडियो तैयार है',
  },
  landing: {
    heroTitle: 'सभी के लिए सरल और सुलभ संवाद।',
    heroSubtitle:
      'देखने, पढ़ने, समझने और संवाद करने के लिए एक सरल और भरोसेमंद साथी।',
    getStarted: 'शुरू करें',
    openAiChat: 'AI चैट खोलें',
    welcomeGuide: 'स्वागत गाइड',
    listenReplay: 'सुनें / दोबारा सुनें',
    stopAudio: 'आवाज़ रोकें',
    answerByVoice: 'आवाज़ से चुनें',
    heard: 'सुना गया',
    chooseSupportTitle: 'अपनी सहायता चुनें',
    chooseSupportSubtitle:
      'किसी भी विकल्प पर टैप करें और तुरंत उसका ऑडियो परिचय सुनें।',
    continueToAssistant: 'आगे बढ़ें',
    continueSelected: (count) => `आगे बढ़ें (${count} चयनित)`,
    speakingIntro: 'परिचय सुनाया जा रहा है...',
    selected: 'चयनित',
    tapToSelect: 'चुनने और सुनने के लिए टैप करें',
    openDirectTitle: 'किसी भी मॉड्यूल को सीधे खोलें',
    openDirectSubtitle:
      'विज़न, साइन, पठन, स्पीच या AI चैट पर तुरंत जाएं।',
    launchVision: 'विज़न AI कैमरा',
    launchTwoWay: 'दो-तरफा साइन संवाद',
    launchReading: 'पठन सहायक',
    launchSpeech: 'बोलने की सहायता',
    voiceRouteError:
      'आवाज़ से विकल्प स्वतः नहीं चुना जा सका। कृपया नीचे से चुनें।',
    statusReady: 'सुनने के लिए तैयार',
    statusCompleted: 'पूर्ण हुआ',
    profileTitles: {
      blind: 'दृष्टिहीन / कम दृष्टि सहायता',
      deaf: 'बधिर / श्रवण सहायता',
      dyslexia: 'डिस्लेक्सिया / पढ़ने में कठिनाई',
      speech: 'बोलने की सहायता',
      multiple: 'एक से अधिक आवश्यकताएं',
      other: 'अन्य एक्सेसिबिलिटी सेटिंग्स',
    },
  },
  twoWay: {
    eyebrow: 'दो-तरफा साइन कम्युनिकेशन ब्रिज',
    title: 'आमने-सामने साइन और आवाज़ संवाद',
    subtitle:
      '3D साइन अवतार के लिए बोलें या लिखें, और कैमरे से साइन दिखाकर आवाज़ में सुनें।',
    speakToSign: 'बोलें → 3D साइन',
    personAToB: 'व्यक्ति A से व्यक्ति B',
    cameraToVoice: 'कैमरा → आवाज़',
    personBToA: 'व्यक्ति B से व्यक्ति A',
    serverWarning:
      'कस्टम वाक्य अनुवाद और कैमरा साइन पहचान के लिए सर्वर Gemini API कुंजी आवश्यक है। सत्यापित त्वरित साइन ऑफ़लाइन भी तुरंत काम करते हैं।',
    translatingTo: (lang) => `${lang} में अनुवाद हो रहा है...`,
    speakInputPlaceholder: (lang) =>
      `${lang} में साइन करने के लिए कोई भी वाक्य बोलें या लिखें...`,
    listeningPlaceholder: 'आपकी आवाज़ सुनी जा रही है...',
    voiceUnavailableNote:
      'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है; नीचे कोई वाक्य लिखें या त्वरित साइन चुनें।',
    quickSignsHeading: 'तुरंत सत्यापित साइन · तुरंत चलाने के लिए टैप करें',
    libraryTitle: (lang) => `त्वरित सत्यापित ${lang} लाइब्रेरी`,
    verifyPhraseError:
      'इस वाक्य के लिए सत्यापित साइन क्रम नहीं मिल सका। कृपया सरल शब्दों का प्रयोग करें।',
    translationUnavailableError: 'अनुवाद सेवा अभी उपलब्ध नहीं है।',
    loadingAvatar: '3D साइन अवतार लोड हो रहा है...',
    idleReady: 'साइन करने के लिए तैयार',
  },
  avatarStudio: {
    eyebrow: '3D साइन लैंग्वेज अवतार स्टूडियो',
    title: '3D साइन लैंग्वेज इंटरप्रेटर',
    subtitle:
      'महिला और पुरुष 3D साइन अवतार तथा गति नियंत्रण के साथ किसी भी वाक्य का अभ्यास या अनुवाद करें।',
    femaleAvatar: 'महिला अवतार',
    maleAvatar: 'पुरुष अवतार',
    translateHeading: (lang) => `किसी भी वाक्य को ${lang} में बदलें`,
    translateSubtitle: (lang) =>
      `सत्यापित ${lang} संकेत और फिंगरस्पेलिंग देखने के लिए हिंदी या अंग्रेज़ी में बोलें या लिखें।`,
    inputPlaceholder: (lang) =>
      `${lang} में साइन देखने के लिए हिंदी या अंग्रेज़ी में वाक्य लिखें या बोलें...`,
    signSentence: 'वाक्य साइन करें',
    translating: 'अनुवाद हो रहा है...',
    quickStarters: 'त्वरित साइन वाक्य',
    meaning: 'अर्थ',
    grammar: 'व्याकरण',
    noVerifiedSignsError:
      'इस वाक्य के लिए कोई सत्यापित साइन नहीं मिला। कृपया सरल शब्दों का प्रयोग करें या नीचे से वाक्य चुनें।',
    translateError: 'वाक्य को साइन क्रम में बदलने में समस्या आई।',
    honestCoverageNote: 'शब्दावली सूचना',
    honestCoverageSuffix:
      'सत्यापित 3D साइन शब्दकोश में उपलब्ध नहीं है (अनुमानित संकेत नहीं बनाए जाते)।',
  },
  settings: {
    title: 'सेटिंग्स और प्राथमिकताएं',
    subtitle:
      'हिंदी/अंग्रेज़ी भाषा, प्राकृतिक आवाज़, डार्क मोड, डिस्प्ले और डिवाइस जांच सेट करें।',
    resetPreferences: 'प्राथमिकताएं रीसेट करें',
    languageSection: 'भाषा सेटिंग्स',
    interfaceLanguage: 'इंटरफ़ेस भाषा',
    aiResponseLanguage: 'AI उत्तर की भाषा',
    speechVoiceLanguage: 'बोलने और आवाज़ की भाषा',
    signLanguageStandard: 'साइन लैंग्वेज मानक',
    hinglishOption: 'Hinglish',
    hindiOption: 'हिन्दी (Hindi)',
    englishOption: 'English',
    voiceSection: 'आवाज़ और हिंदी स्पीच इंजन',
    browserVoiceDetection: 'ब्राउज़र आवाज़ जांच',
    nativeHindiReady: 'नेटिव hi-IN तैयार',
    cloudHindiActive: 'Gemini न्यूरल हिंदी सक्रिय',
    cloudHindiNote:
      'इस डिवाइस पर नेटिव हिंदी (hi-IN) ब्राउज़र आवाज़ नहीं मिली। एक्सेसिबिलिटी कोपायलट स्वचालित रूप से स्पष्ट भारतीय हिंदी क्लाउड आवाज़ का उपयोग करता है।',
    liveVoiceAssistant: 'लाइव वॉइस असिस्टेंट (शुरू होते ही सक्रिय)',
    liveVoiceAssistantDesc:
      'वेबसाइट खुलते ही बोलकर पूछता है कि आपको कैसी मदद चाहिए, आपका जवाब सुनता है और विज़न मोड में स्कैन करके बोलकर बताता है।',
    autoSpeakResponses: 'AI उत्तर अपने-आप बोलें',
    preferredBrowserVoice: 'पसंदीदा ब्राउज़र आवाज़',
    autoBestVoice: 'स्वचालित सर्वश्रेष्ठ भारतीय हिंदी / अंग्रेज़ी आवाज़',
    speechSpeed: 'बोलने की गति',
    speechVolume: 'आवाज़ की मात्रा',
    testVoice: 'आवाज़ जांचें',
    testHindiVoice: 'हिंदी (hi-IN) जांचें',
    visualSection: 'दृश्य एक्सेसिबिलिटी और थीम',
    appearanceTheme: 'ऐप थीम',
    lightMode: 'लाइट मोड',
    darkMode: 'डार्क मोड',
    highContrastMode: 'हाई-कॉन्ट्रास्ट मोड',
    reducedMotion: 'कम एनीमेशन (Reduced Motion)',
    globalTextSize: 'टेक्स्ट का आकार',
    textNormal: 'सामान्य',
    textLarge: 'बड़ा',
    textXlarge: 'अतिरिक्त बड़ा',
    interfaceFont: 'इंटरफ़ेस फ़ॉन्ट',
    fontDefault: 'डिफ़ॉल्ट',
    fontLexend: 'Lexend',
    fontDyslexic: 'डिस्लेक्सिया फ़ॉन्ट',
    readingTheme: 'पठन पृष्ठ थीम',
    warmCream: 'वॉर्म क्रीम',
    paleBlue: 'हल्का नीला',
    charcoalDark: 'चारकोल डार्क',
    cameraMicSection: 'कैमरा और माइक्रोफ़ोन जांच',
    camera: 'कैमरा',
    microphone: 'माइक्रोफ़ोन',
    testCamera: 'कैमरा जांचें',
    stopCamera: 'कैमरा बंद करें',
    testMicrophone: 'माइक जांचें',
    stopMic: 'माइक बंद करें',
    liveMicLevel: 'लाइव माइक्रोफ़ोन स्तर',
    activeCamera: 'सक्रिय कैमरा',
    profilesPwaSection: 'त्वरित प्रोफ़ाइल और ऐप इंस्टॉल',
    installApp: 'ऐप इंस्टॉल करें (PWA)',
    installed: 'इंस्टॉल किया गया',
    standaloneDesc: 'स्टैंडअलोन ऐप मोड में चल रहा है।',
    installDesc: 'त्वरित ऑफ़लाइन उपयोग के लिए होम स्क्रीन पर इंस्टॉल करें।',
    cameraFailError: 'कैमरा जांच विफल रही।',
    micFailError: 'माइक्रोफ़ोन की अनुमति नहीं मिली या माइक्रोफ़ोन उपलब्ध नहीं है।',
  },
  vision: {
    title: 'विज़न AI सहायक',
    subtitle:
      'आसपास के वातावरण को समझें, लिखा हुआ टेक्स्ट पढ़ें और बाधाओं की चेतावनी सुनें।',
  },
  reading: {
    eyebrow: 'पठन सहायक · डिस्लेक्सिया-अनुकूल डिस्प्ले',
    title: 'आराम से पढ़ें और सुनें',
    subtitle:
      'टेक्स्ट पेस्ट करें या पेज स्कैन करें, शब्दों को आसान बनाएं और हाइलाइट के साथ सुनें।',
    uploadFile: 'टेक्स्ट या इमेज अपलोड करें',
    scanPage: 'पेज स्कैन करें (OCR)',
    closeScanner: 'स्कैनर बंद करें',
    pasteHeading: 'पढ़ने के लिए टेक्स्ट लिखें या पेस्ट करें',
    readAloud: 'पढ़कर सुनाएं',
    repeat: 'दोबारा सुनें',
    simplifyEasy: 'सरल करें (आसान)',
    simplifyMedium: 'सरल करें (मध्यम)',
    summarizePoints: 'सारांश (5 बिंदु)',
    showOriginal: 'मूल टेक्स्ट दिखाएं',
  },
  speech: {
    title: 'बोलने की सहायता',
    subtitle:
      'हिंदी या अंग्रेज़ी में कोई भी संदेश लिखें या त्वरित वाक्य पर टैप करके बोलकर सुनाएं।',
    composerLabel: 'आप क्या कहना चाहते हैं?',
    composerPlaceholder:
      'अपना वाक्य हिंदी या अंग्रेज़ी में लिखें (जैसे: नमस्ते, मुझे मदद चाहिए)...',
    speakAloud: 'बोलकर सुनाएं',
    repeat: 'दोबारा बोलें',
    quickBoardTitle: 'त्वरित संवाद बोर्ड',
    saveCustomTitle: 'अपना वाक्य सहेजें',
    categoryLabel: 'श्रेणी',
    addToBoard: 'बोर्ड में जोड़ें',
    voiceSettingsTitle: 'आवाज़ सेटिंग्स',
    speechLanguageLabel: 'बोलने की भाषा',
  },
  chat: {
    title: 'AI एक्सेसिबिलिटी चैटबॉट',
    subtitle:
      'हिंदी या अंग्रेज़ी में कोई भी प्रश्न पूछें और उत्तर को आवाज़ में सुनें।',
    webSearchOn: 'वेब खोज चालू',
    webSearchOff: 'वेब खोज बंद',
    newChat: 'नई चैट',
    conversations: 'बातचीत',
  },
};

const HINGLISH_STRINGS: UiStrings = {
  brandName: 'Accessibility Copilot',
  skipToContent: 'Main content par jaayein',
  nav: {
    vision: 'Vision',
    twoWay: 'Two-Way',
    avatar: '3D Avatar',
    reading: 'Reading',
    speech: 'Speech',
    settings: 'Settings',
    voiceOn: 'Voice On',
    muted: 'Muted',
    muteSpeechAria: 'Auto voice band karein',
    enableSpeechAria: 'Auto voice chalu karein',
    openSettingsAria: 'Settings kholein',
    languageGroupAria: 'App ki bhasha',
  },
  common: {
    play: 'Play',
    pause: 'Pause',
    resume: 'Resume',
    replay: 'Replay',
    stop: 'Stop',
    speak: 'Bolein',
    speakNow: 'Abhi Bolein',
    listen: 'Sunein',
    listening: 'Sun raha hai...',
    retry: 'Retry',
    clear: 'Clear',
    female: 'Female',
    male: 'Male',
    ready: 'Ready',
    loadingVoice: 'Natural voice taiyaar ho rahi hai...',
    speakingAloud: 'Bol kar sunaya ja raha hai',
    speechPaused: 'Awaaz ruki hui hai',
    finishedSpeaking: 'Bolna poora hua',
    audioUnavailable: 'Audio uplabdh nahi hai',
    audioReady: 'Audio ready hai',
  },
  landing: {
    heroTitle: 'Sabhi ke liye aasaan aur smart accessibility.',
    heroSubtitle:
      'Dekhne, padhne, samajhne aur baat karne ke liye ek simple aur bharosemand saathi.',
    getStarted: 'Shuru Karein',
    openAiChat: 'AI Chat Kholein',
    welcomeGuide: 'Welcome Guide',
    listenReplay: 'Sunein / Replay',
    stopAudio: 'Awaaz Rokein',
    answerByVoice: 'Awaaz Se Chunein',
    heard: 'Suna gaya',
    chooseSupportTitle: 'Apni Accessibility Support Chunein',
    chooseSupportSubtitle:
      'Kisi bhi option par tap karein aur turant uska audio intro sunein.',
    continueToAssistant: 'Aage Badhein',
    continueSelected: (count) => `Aage Badhein (${count} Selected)`,
    speakingIntro: 'Intro sunaya ja raha hai...',
    selected: 'Selected',
    tapToSelect: 'Select aur Sunne ke liye Tap karein',
    openDirectTitle: 'Kisi bhi Module ko Seedhe Kholein',
    openDirectSubtitle:
      'Vision, Sign, Reading, Speech ya AI Chat par turant jaayein.',
    launchVision: 'Vision AI Camera',
    launchTwoWay: 'Two-Way Sign Bridge',
    launchReading: 'Reading Assistant',
    launchSpeech: 'Speech Assistance',
    voiceRouteError:
      'Awaaz se option automatically nahi chuna ja saka. Kripya neeche se chunein.',
    statusReady: 'Sunne ke liye ready',
    statusCompleted: 'Poora hua',
    profileTitles: {
      blind: 'Blind / Low Vision Support',
      deaf: 'Deaf / Hard of Hearing',
      dyslexia: 'Dyslexia / Padhne mein Madad',
      speech: 'Speech Assistance',
      multiple: 'Multiple Accessibility Needs',
      other: 'Other Accessibility Settings',
    },
  },
  twoWay: {
    eyebrow: 'Two-Way Sign Communication Bridge',
    title: 'Aamne-Saamne Sign aur Awaaz Samvaad',
    subtitle:
      '3D sign avatar ke liye bolein ya likhein, aur camera par sign dikha kar awaaz mein sunein.',
    speakToSign: 'Bolein → 3D Sign',
    personAToB: 'Person A se Person B',
    cameraToVoice: 'Camera → Awaaz',
    personBToA: 'Person B se Person A',
    serverWarning:
      'Custom sentence translation aur camera sign recognition ke liye server Gemini API key zaroori hai. Verified quick signs offline bhi turant chalte hain.',
    translatingTo: (lang) => `${lang} mein translate ho raha hai...`,
    speakInputPlaceholder: (lang) =>
      `${lang} mein sign karne ke liye koi bhi sentence bolein ya likhein...`,
    listeningPlaceholder: 'Aapki awaaz suni ja rahi hai...',
    voiceUnavailableNote:
      'Is browser mein voice input available nahi hai; neeche sentence type karein ya quick sign tap karein.',
    quickSignsHeading: 'Instant verified signs · Turant chalane ke liye tap karein',
    libraryTitle: (lang) => `Quick-Talk Verified ${lang} Library`,
    verifyPhraseError:
      'Is sentence ke liye verified sign sequence nahi mil saka. Kripya simple shabdon ka istemal karein.',
    translationUnavailableError: 'Translation service abhi available nahi hai.',
    loadingAvatar: '3D sign interpreter load ho raha hai...',
    idleReady: 'Sign karne ke liye ready',
  },
  avatarStudio: {
    eyebrow: '3D Sign Language Avatar Studio',
    title: 'Articulated 3D Sign Interpreter',
    subtitle:
      'Female aur Male 3D sign avatars aur speed controls ke saath kisi bhi sentence ka practice ya translation karein.',
    femaleAvatar: 'Female Avatar',
    maleAvatar: 'Male Avatar',
    translateHeading: (lang) => `Kisi bhi Speech ya Text ko ${lang} mein Badlein`,
    translateSubtitle: (lang) =>
      `Verified ${lang} gestures aur fingerspelling dekhne ke liye Hinglish, Hindi ya English mein bolein ya likhein.`,
    inputPlaceholder: (lang) =>
      `${lang} mein sign dekhne ke liye Hinglish, Hindi ya English mein sentence likhein ya bolein...`,
    signSentence: 'Sign Sentence',
    translating: 'Translate ho raha hai...',
    quickStarters: 'Quick Sign Starters',
    meaning: 'Arth',
    grammar: 'Grammar',
    noVerifiedSignsError:
      'Is sentence ke liye koi verified sign map nahi ho saka. Simple rozmarra ke shabd use karein ya neeche se phrase chunein.',
    translateError: 'Sentence ko sign sequence mein badalne mein samasya aayi.',
    honestCoverageNote: 'Coverage note',
    honestCoverageSuffix:
      'verified 3D sign dictionary mein nahi hai (fake sign nahi banaye jaate).',
  },
  settings: {
    title: 'Settings & Preferences',
    subtitle:
      'Hinglish, Hindi ya English bhasha, natural voice, dark mode, display aur device check set karein.',
    resetPreferences: 'Preferences Reset Karein',
    languageSection: 'Language Settings',
    interfaceLanguage: 'Interface Language',
    aiResponseLanguage: 'AI Response Language',
    speechVoiceLanguage: 'Speech & Voice Language',
    signLanguageStandard: 'Sign Language Standard',
    hinglishOption: 'Hinglish',
    hindiOption: 'हिन्दी (Hindi)',
    englishOption: 'English',
    voiceSection: 'Voice & Indian Speech Engine',
    browserVoiceDetection: 'Browser Voice Detection',
    nativeHindiReady: 'Native hi-IN Ready',
    cloudHindiActive: 'Gemini Neural Hindi Active',
    cloudHindiNote:
      'Is device par native Hindi (hi-IN) browser voice nahi mili. Accessibility Copilot automatically natural Indian cloud speech use karta hai.',
    liveVoiceAssistant: 'Live Voice Assistant (By Default On)',
    liveVoiceAssistantDesc:
      'Website khulte hi bolkar poochta hai ki aapko kis type ki help chahiye, aapka jawab sunta hai aur Vision tab mein scan karke bolkar batata hai.',
    autoSpeakResponses: 'AI Responses Auto-Speak Karein',
    preferredBrowserVoice: 'Preferred Browser Voice',
    autoBestVoice: 'Automatic Best Indian Hindi / English Voice',
    speechSpeed: 'Speech Speed',
    speechVolume: 'Speech Volume',
    testVoice: 'Voice Test Karein',
    testHindiVoice: 'Hindi (hi-IN) Test',
    visualSection: 'Visual Accessibility & Appearance',
    appearanceTheme: 'App Theme',
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    highContrastMode: 'High-Contrast Mode',
    reducedMotion: 'Reduced Motion',
    globalTextSize: 'Text Size',
    textNormal: 'Normal',
    textLarge: 'Large',
    textXlarge: 'Extra Large',
    interfaceFont: 'Interface Font',
    fontDefault: 'Default',
    fontLexend: 'Lexend',
    fontDyslexic: 'Wide Dyslexia',
    readingTheme: 'Reading Theme',
    warmCream: 'Warm Cream',
    paleBlue: 'Pale Blue',
    charcoalDark: 'Charcoal Dark',
    cameraMicSection: 'Camera & Microphone Check',
    camera: 'Camera',
    microphone: 'Microphone',
    testCamera: 'Camera Test Karein',
    stopCamera: 'Camera Band Karein',
    testMicrophone: 'Mic Test Karein',
    stopMic: 'Mic Band Karein',
    liveMicLevel: 'Live Microphone Level',
    activeCamera: 'Active camera',
    profilesPwaSection: 'Quick Profiles & App Install',
    installApp: 'App Install Karein (PWA)',
    installed: 'Installed',
    standaloneDesc: 'Standalone app mode mein chal raha hai.',
    installDesc: 'Quick offline access ke liye home screen par install karein.',
    cameraFailError: 'Camera test fail ho gaya.',
    micFailError: 'Microphone permission deny hui ya microphone detect nahi hua.',
  },
  vision: {
    title: 'Vision AI Assistant',
    subtitle:
      'Aas-paas ke mahaul ko samjhein, likha hua text padhein aur rukawaton ki jankari sunein.',
  },
  reading: {
    eyebrow: 'Reading Assistant · Dyslexia-Friendly Display',
    title: 'Aaram Se Padhein aur Sunein',
    subtitle:
      'Text paste karein ya page scan karein, shabdon ko aasaan banayein aur highlight ke saath sunein.',
    uploadFile: 'Text ya Image Upload Karein',
    scanPage: 'Page Scan Karein (OCR)',
    closeScanner: 'Scanner Band Karein',
    pasteHeading: 'Padhne ke liye Text Likhein ya Paste Karein',
    readAloud: 'Padh kar Sunaayein',
    repeat: 'Dobara Sunein',
    simplifyEasy: 'Aasaan Karein (Easy)',
    simplifyMedium: 'Saral Karein (Medium)',
    summarizePoints: 'Summary (5 Points)',
    showOriginal: 'Original Text Dikhaayein',
  },
  speech: {
    title: 'Speech Assistance',
    subtitle:
      'Hinglish, Hindi ya English mein koi bhi message likhein ya quick phrase tap karke bulwayein.',
    composerLabel: 'Aap kya kehna chahte hain?',
    composerPlaceholder:
      'Apna sentence Hinglish, Hindi ya English mein likhein (e.g., Namaste, mujhe madad chahiye)...',
    speakAloud: 'Bol kar Sunaayein',
    repeat: 'Dobara Bolein',
    quickBoardTitle: 'Quick Communication Board',
    saveCustomTitle: 'Custom Phrase Save Karein',
    categoryLabel: 'Category',
    addToBoard: 'Board mein Jodein',
    voiceSettingsTitle: 'Voice Settings',
    speechLanguageLabel: 'Speech Language',
  },
  chat: {
    title: 'AI Accessibility Chatbot',
    subtitle:
      'Hinglish, Hindi ya English mein koi bhi sawaal poochein aur jawab awaaz mein sunein.',
    webSearchOn: 'Web Search On',
    webSearchOff: 'Web Search Off',
    newChat: 'New Chat',
    conversations: 'Conversations',
  },
};

export const UI_TRANSLATIONS: Record<AppUiLanguage, UiStrings> = {
  hinglish: HINGLISH_STRINGS,
  hindi: HINDI_STRINGS,
  english: ENGLISH_STRINGS,
};

export function getUiStrings(lang: SpokenLanguage | string | null | undefined): UiStrings {
  return UI_TRANSLATIONS[normalizeAppLanguage(lang)];
}
