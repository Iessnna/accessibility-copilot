import type { SpokenLanguage } from '../types/platform';

export type StartupOptionId = 'vision' | 'hearing_speech' | 'dyslexia';

export interface StartupAssistantOption {
  id: StartupOptionId;
  number: 1 | 2 | 3;
  route: '/vision' | '/two-way' | '/reading';
  title: Record<SpokenLanguage, string>;
  question: Record<SpokenLanguage, string>;
  actionLabel: Record<SpokenLanguage, string>;
  confirmation: Record<SpokenLanguage, string>;
}

export const STARTUP_ASSISTANT_OPTIONS: StartupAssistantOption[] = [
  {
    id: 'vision',
    number: 1,
    route: '/vision',
    title: {
      hinglish: 'Aas-Paas Ki Cheezein Dekhni Hain',
      hindi: 'आसपास की चीज़ें देखनी हैं',
      english: 'See Things Around Me',
    },
    question: {
      hinglish: 'Kya aapko apne aas-paas ki cheezein dekhni hain?',
      hindi: 'क्या आपको अपने आसपास की चीज़ें देखनी हैं?',
      english: 'Do you want to see and understand things around you?',
    },
    actionLabel: {
      hinglish: 'Vision Camera Kholein',
      hindi: 'विज़न कैमरा खोलें',
      english: 'Open Vision Camera',
    },
    confirmation: {
      hinglish: 'Theek hai, Vision tab khol raha hoon.',
      hindi: 'ठीक है, विज़न टैब खोल रहा हूँ।',
      english: 'Okay, opening the Vision tab now.',
    },
  },
  {
    id: 'hearing_speech',
    number: 2,
    route: '/two-way',
    title: {
      hinglish: 'Sunne aur Bolne Mein Pareshani Hai',
      hindi: 'सुनने और बोलने में परेशानी है',
      english: 'Hearing or Speaking Difficulty',
    },
    question: {
      hinglish: 'Kya aapko sunne aur bolne mein pareshani hai?',
      hindi: 'क्या आपको सुनने और बोलने में परेशानी है?',
      english: 'Do you have difficulty hearing or speaking?',
    },
    actionLabel: {
      hinglish: 'Two-Way Sign & Voice Kholein',
      hindi: 'दो-तरफा साइन और आवाज़ खोलें',
      english: 'Open Two-Way Sign & Voice',
    },
    confirmation: {
      hinglish: 'Theek hai, Sunne aur Bolne ki sahayata ke liye Two-Way Communication khol raha hoon.',
      hindi: 'ठीक है, सुनने और बोलने की सहायता के लिए दो-तरफा संवाद खोल रहा हूँ।',
      english: 'Okay, opening Two-Way Sign and Voice Communication.',
    },
  },
  {
    id: 'dyslexia',
    number: 3,
    route: '/reading',
    title: {
      hinglish: 'Likhne aur Samajhne Mein Problem Hai',
      hindi: 'लिखने और समझने में समस्या है',
      english: 'Writing or Understanding Difficulty',
    },
    question: {
      hinglish: 'Kya aapko likhne aur samajhne mein problem aati hai?',
      hindi: 'क्या आपको लिखने और समझने में समस्या आती है?',
      english: 'Do you have difficulty writing, reading, or understanding text?',
    },
    actionLabel: {
      hinglish: 'Reading & Dyslexia Support Kholein',
      hindi: 'पठन और डिस्लेक्सिया सहायता खोलें',
      english: 'Open Reading & Dyslexia Support',
    },
    confirmation: {
      hinglish: 'Theek hai, Likhne aur Samajhne mein madad ke liye Reading Assistant khol raha hoon.',
      hindi: 'ठीक है, लिखने और समझने में मदद के लिए पठन सहायक खोल रहा हूँ।',
      english: 'Okay, opening the Reading and Dyslexia Assistant.',
    },
  },
];

export const STARTUP_VOICE_PROMPT: Record<SpokenLanguage, string> = {
  hinglish:
    'Namaste! Accessibility Copilot mein aapka swagat hai. Aapko kis type ki help chahiye? Pehla, kya aapko apne aas-paas ki cheezein dekhni hain? Dusra, kya aapko sunne aur bolne mein pareshani hai? Tisra, kya aapko likhne aur samajhne mein problem aati hai? Kripya apna jawab bolein ya neeche se option chunein.',
  hindi:
    'नमस्ते! एक्सेसिबिलिटी कोपायलट में आपका स्वागत है। आपको किस प्रकार की मदद चाहिए? पहला, क्या आपको अपने आसपास की चीज़ें देखनी हैं? दूसरा, क्या आपको सुनने और बोलने में परेशानी है? तीसरा, क्या आपको लिखने और समझने में समस्या आती है? कृपया अपना जवाब बोलें या नीचे से विकल्प चुनें।',
  english:
    'Hello! Welcome to Accessibility Copilot. What kind of help do you need? First, do you want to see things around you? Second, do you have difficulty hearing or speaking? Third, do you have difficulty writing or understanding text? Please speak your answer or select an option below.',
};

export const VISION_ENTRY_PROMPTS = {
  cameraReady: {
    hinglish:
      'Camera chalu ho gaya hai. Aapko jo scan karna hai, camera uski taraf karein aur Scan Karein button dabayein ya bolein Scan karo.',
    hindi:
      'कैमरा चालू हो गया है। आपको जो स्कैन करना है, कैमरा उसकी तरफ करें और स्कैन करें बटन दबाएं या बोलें स्कैन करो।',
    english:
      'Camera is now active. Point your camera at whatever you want to scan, then press Scan Now or say Scan.',
  } as Record<SpokenLanguage, string>,
  cameraUnavailable: {
    hinglish:
      'Camera access nahi mila. Aap Photo Upload button se photo chunein ya Retry Camera dabayein.',
    hindi:
      'कैमरा एक्सेस नहीं मिला। आप फोटो अपलोड बटन से फोटो चुनें या कैमरा पुनः प्रयास करें दबाएं।',
    english:
      'Camera access is unavailable. You can upload a photo to scan or tap Retry Camera.',
  } as Record<SpokenLanguage, string>,
};

const STARTUP_MATCH_RULES: Array<{
  id: StartupOptionId;
  keywords: string[];
}> = [
  {
    id: 'vision',
    keywords: [
      'aas paas',
      'aas-paas',
      'aaspaas',
      'dekhni',
      'dekhna',
      'dekhne',
      'chize dekh',
      'cheezein dekh',
      'cheeze dekh',
      'chije dekh',
      'dikhai',
      'camera',
      'vision',
      'scan',
      'blind',
      'low vision',
      'see around',
      'things around',
      'surroundings',
      'pehla',
      'pehle',
      'first',
      'option 1',
      'number 1',
      'ek number',
      'आसपास',
      'आस-पास',
      'देखनी',
      'देखना',
      'दिखाई',
      'कैमरा',
      'विज़न',
      'स्कैन',
      'पहला',
    ],
  },
  {
    id: 'hearing_speech',
    keywords: [
      'sunne',
      'sunna',
      'sunai',
      'bolne',
      'bolna',
      'bol nahi',
      'sun nahi',
      'sunne aur bolne',
      'pareshani',
      'deaf',
      'hearing',
      'sign language',
      'sign',
      'two way',
      'two-way',
      'speech',
      'speaking',
      'cannot hear',
      'cannot speak',
      'mute',
      'dusra',
      'doosra',
      'second',
      'option 2',
      'number 2',
      'do number',
      'सुनने',
      'सुनाई',
      'बोलने',
      'परेशानी',
      'बधिर',
      'साइन',
      'दूसरा',
    ],
  },
  {
    id: 'dyslexia',
    keywords: [
      'likhne',
      'likhna',
      'samajhne',
      'samajhna',
      'likhne aur samajhne',
      'padhne',
      'padhna',
      'dyslexia',
      'reading',
      'writing',
      'understand',
      'understanding',
      'text problem',
      'tisra',
      'teesra',
      'third',
      'option 3',
      'number 3',
      'teen number',
      'लिखने',
      'समझने',
      'पढ़ने',
      'डिस्लेक्सिया',
      'तीसरा',
    ],
  },
];

/**
 * Matches a spoken or typed user response to one of the 3 core startup assistant options.
 */
export function matchStartupVoiceOption(utterance: string): StartupAssistantOption | null {
  const clean = utterance.trim().toLowerCase();
  if (!clean) return null;

  // Handle single-digit or exact number responses cleanly
  if (/^(1|one|ek|एक)$/i.test(clean)) {
    return STARTUP_ASSISTANT_OPTIONS[0];
  }
  if (/^(2|two|do|दो)$/i.test(clean)) {
    return STARTUP_ASSISTANT_OPTIONS[1];
  }
  if (/^(3|three|teen|तीन)$/i.test(clean)) {
    return STARTUP_ASSISTANT_OPTIONS[2];
  }

  let bestId: StartupOptionId | null = null;
  let bestScore = 0;

  for (const rule of STARTUP_MATCH_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (clean.includes(kw)) {
        score += kw.includes(' ') ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = rule.id;
    }
  }

  if (!bestId || bestScore === 0) return null;
  return STARTUP_ASSISTANT_OPTIONS.find((opt) => opt.id === bestId) ?? null;
}

export type SimpleVisionVoiceIntent =
  | { type: 'scan'; requestLabel: string }
  | { type: 'ask'; question: string }
  | { type: 'repeat' }
  | { type: 'stop' };

/**
 * Interprets spoken input inside the Vision tab into a scan, specific question, repeat, or stop action.
 */
export function matchVisionVoiceCommand(
  utterance: string,
  language: SpokenLanguage
): SimpleVisionVoiceIntent {
  const clean = utterance.trim();
  const lower = clean.toLowerCase();

  if (
    /\b(stop|ruk|ruko|band|chup|silence|quiet)\b/i.test(lower) ||
    lower.includes('रुक') ||
    lower.includes('बंद') ||
    lower.includes('चुप')
  ) {
    return { type: 'stop' };
  }

  if (
    /\b(repeat|dobara|phir se batao|again|once more)\b/i.test(lower) ||
    lower.includes('दोबारा') ||
    lower.includes('फिर से बताओ')
  ) {
    return { type: 'repeat' };
  }

  // Generic scan commands -> full surroundings scan
  const isGenericScan =
    /^(scan|scan karo|scan karein|scan now|describe|aas paas kya hai|mere saamne kya hai|saamne kya hai|kya hai|what is around me|what is in front of me|tell me what you see|dekho|batao)$/i.test(
      lower
    ) ||
    lower === 'स्कैन' ||
    lower === 'स्कैन करो' ||
    lower === 'स्कैन करें' ||
    lower === 'मेरे सामने क्या है' ||
    lower === 'आसपास क्या है';

  if (isGenericScan || (!clean && true)) {
    const defaultLabel: Record<SpokenLanguage, string> = {
      hinglish: 'Aas-paas ki cheezein scan karein',
      hindi: 'आसपास की चीज़ें स्कैन करें',
      english: 'Scan surroundings',
    };
    return {
      type: 'scan',
      requestLabel: clean || defaultLabel[language],
    };
  }

  return {
    type: 'ask',
    question: clean,
  };
}

/**
 * Builds the spoken voice report after a Vision scan:
 * First echoes what the user asked/requested to scan, then reads the accurate scan result aloud.
 */
export function buildVisionSpokenReport(params: {
  userRequest: string;
  isSpecificQuestion: boolean;
  description: string;
  language: SpokenLanguage;
}): string {
  const cleanDesc = params.description.trim();
  const cleanReq = params.userRequest.trim();

  if (!cleanDesc) return '';

  if (params.isSpecificQuestion && cleanReq) {
    if (params.language === 'hindi') {
      return `आपने पूछा था: ${cleanReq}। स्कैन के अनुसार: ${cleanDesc}`;
    }
    if (params.language === 'english') {
      return `You asked: ${cleanReq}. Based on the scan: ${cleanDesc}`;
    }
    return `Aapne poocha tha: ${cleanReq}. Scan ke hisaab se: ${cleanDesc}`;
  }

  if (params.language === 'hindi') {
    return `आपने आसपास की चीज़ें स्कैन करने को कहा था। स्कैन के अनुसार: ${cleanDesc}`;
  }
  if (params.language === 'english') {
    return `You asked to scan your surroundings. Based on the scan: ${cleanDesc}`;
  }
  return `Aapne aas-paas ki cheezein scan karne ko kaha tha. Scan ke hisaab se: ${cleanDesc}`;
}
