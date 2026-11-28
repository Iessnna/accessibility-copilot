import type {
  AccessibilityProfile,
  CuratedSignPhrase,
  SpokenLanguage,
} from '../types/platform';
import type { SignLanguageCode } from '../types/communication';
import { ISL_PHRASE_LIBRARY } from '../sign/islPhraseLibrary';

export interface IntentMatchResult {
  profile: AccessibilityProfile | null;
  confidence: number;
  route: string;
  confirmationText: Record<SpokenLanguage, string>;
}

const PROFILE_PATTERNS: Array<{
  profile: AccessibilityProfile;
  route: string;
  keywords: string[];
  confirmationText: Record<SpokenLanguage, string>;
}> = [
  {
    profile: 'blind',
    route: '/vision',
    keywords: [
      'blind',
      'vision',
      'low vision',
      'cannot see',
      'cant see',
      'dikhai nahi',
      'dekh nahi',
      'andh',
      'aankh',
      'nazar',
      'दिखाई नहीं',
      'देख नहीं',
      'आँख',
      'दृष्टि',
      'surroundings',
      'describe',
    ],
    confirmationText: {
      hinglish: 'Vision Assistant shuru kar rahe hain. Voice guidance on ho gaya hai.',
      hindi: 'विज़न असिस्टेंट शुरू किया जा रहा है। वॉयस गाइडेंस चालू है।',
      english: 'Opening Vision Assistant with voice guidance enabled.',
    },
  },
  {
    profile: 'deaf',
    route: '/sign',
    keywords: [
      'deaf',
      'hard of hearing',
      'hearing',
      'sign language',
      'cannot hear',
      'cant hear',
      'sunai nahi',
      'sun nahi',
      'bahra',
      'ishara',
      'सुनाई नहीं',
      'सुन नहीं',
      'साइन लैंग्वेज',
      'बहरा',
      'captions',
    ],
    confirmationText: {
      hinglish: 'Sign Communication aur Live Captions khol rahe hain.',
      hindi: 'साइन कम्युनिकेशन और लाइव कैप्शन खोला जा रहा है।',
      english: 'Opening Sign Communication with live captions and visual sign tools.',
    },
  },
  {
    profile: 'dyslexia',
    route: '/reading',
    keywords: [
      'dyslexia',
      'reading',
      'read',
      'padhne',
      'padh nahi',
      'padhai',
      'पढ़ने',
      'पढ़ नहीं',
      'डिस्लेक्सिया',
      'simplify',
      'book',
      'text difficulty',
    ],
    confirmationText: {
      hinglish: 'Reading Assistant khol rahe hain, Lexend reading font ke saath.',
      hindi: 'रीडिंग असिस्टेंट खोला जा रहा है, आसान पढ़ने के फ़ॉन्ट के साथ।',
      english: 'Opening Reading Assistant with dyslexia-friendly display settings.',
    },
  },
  {
    profile: 'speech',
    route: '/speech',
    keywords: [
      'speech',
      'cannot speak',
      'cant speak',
      'non-speaking',
      'non speaking',
      'mute',
      'bol nahi',
      'bolne',
      'awaaz',
      'बोल नहीं',
      'बोलने',
      'आवाज़',
      'talk',
      'voice board',
    ],
    confirmationText: {
      hinglish: 'Speech Assistance khol rahe hain. Aap tap ya type karke bol sakte hain.',
      hindi: 'स्पीच असिस्टेंस खोला जा रहा है। आप टैप या टाइप करके बोल सकते हैं।',
      english: 'Opening Speech Assistance with quick voice phrases and text-to-speech.',
    },
  },
  {
    profile: 'other',
    route: '/settings',
    keywords: [
      'other',
      'settings',
      'custom',
      'manual',
      'configure',
      'sab',
      'all',
      'अन्य',
      'सेटिंग',
    ],
    confirmationText: {
      hinglish: 'Accessibility Settings khol rahe hain jahan aap sab customize kar sakte hain.',
      hindi: 'एक्सेसिबिलिटी सेटिंग्स खोली जा रही हैं जहाँ आप सब कस्टमाइज़ कर सकते हैं।',
      english: 'Opening Accessibility Settings so you can configure your preferences.',
    },
  },
];

/**
 * Classifies spoken or typed onboarding answers in Hinglish, Hindi, or English
 * into the appropriate accessibility profile without fabricating guesses.
 */
export function classifyOnboardingIntent(utterance: string): IntentMatchResult {
  const normalized = utterance.trim().toLowerCase();
  if (!normalized) {
    return {
      profile: null,
      confidence: 0,
      route: '/',
      confirmationText: {
        hinglish: 'Kripya dobara bolein ya neeche se ek option chunein.',
        hindi: 'कृपया दोबारा बोलें या नीचे से एक विकल्प चुनें।',
        english: 'Please speak again or choose one of the five options below.',
      },
    };
  }

  let best: (typeof PROFILE_PATTERNS)[number] | null = null;
  let bestScore = 0;

  for (const item of PROFILE_PATTERNS) {
    let score = 0;
    for (const kw of item.keywords) {
      if (normalized.includes(kw)) {
        score += kw.includes(' ') ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  if (!best || bestScore === 0) {
    return {
      profile: null,
      confidence: 0,
      route: '/',
      confirmationText: {
        hinglish: 'Mujhe clear samajh nahi aaya. Aap neeche se apni zaroorat select kar sakte hain.',
        hindi: 'मुझे स्पष्ट समझ नहीं आया। आप नीचे से अपनी आवश्यकता चुन सकते हैं।',
        english: 'I did not catch a specific mode. Please select an option below.',
      },
    };
  }

  return {
    profile: best.profile,
    confidence: Math.min(0.98, 0.72 + bestScore * 0.1),
    route: best.route,
    confirmationText: best.confirmationText,
  };
}

/**
 * Curated multi-language phrase library with distinct language-specific
 * grammar ordering and notes for ASL, BSL, and ISL (never conflating them).
 */
export const CURATED_SIGN_PHRASES: CuratedSignPhrase[] = [
  {
    id: 'hello',
    label: 'Hello',
    glossIdsByLang: { ASL: ['HELLO'], BSL: ['HELLO'], ISL: ['HELLO'] },
    matchPatterns: ['hello', 'hi', 'namaste', 'hey', 'नमस्ते', 'हेलो'],
    explanationByLang: {
      ASL: 'ASL: Open B-hand salute moving outward from the temple with a warm smile.',
      BSL: 'BSL: Open palm wave from shoulder height with friendly eye contact.',
      ISL: 'ISL: Greeting gesture at chest/forehead space accompanied by a warm nod.',
    },
    category: 'greeting',
  },
  {
    id: 'thank-you',
    label: 'Thank you',
    glossIdsByLang: { ASL: ['THANK_YOU'], BSL: ['THANK_YOU'], ISL: ['THANK_YOU'] },
    matchPatterns: ['thank you', 'thanks', 'shukriya', 'dhanyavad', 'धन्यवाद', 'शुक्रिया'],
    explanationByLang: {
      ASL: 'ASL: Flat hand touches chin and moves smoothly forward toward the recipient.',
      BSL: 'BSL: Fingertips leave the chin moving outward with an appreciative expression.',
      ISL: 'ISL: Open hand moves gracefully outward from chin/chest with a polite head nod.',
    },
    category: 'greeting',
  },
  {
    id: 'help',
    label: 'Help',
    glossIdsByLang: { ASL: ['HELP'], BSL: ['HELP'], ISL: ['HELP'] },
    matchPatterns: ['help', 'madad', 'मदद'],
    explanationByLang: {
      ASL: 'ASL: Dominant thumbs-up A-hand resting on open left palm lifts upward together.',
      BSL: 'BSL: Supportive upward palm lift indicating assistance.',
      ISL: 'ISL: Two-handed lifting support sign in neutral chest space.',
    },
    category: 'need',
  },
  {
    id: 'i-need-help',
    label: 'I need help',
    glossIdsByLang: {
      ASL: ['I_ME', 'NEED', 'HELP'],
      BSL: ['HELP', 'I_ME', 'NEED'],
      ISL: ['I_ME', 'HELP', 'NEED'],
    },
    matchPatterns: ['i need help', 'need help', 'help me', 'mujhe madad chahiye', 'मुझे मदद चाहिए'],
    explanationByLang: {
      ASL: 'ASL (SVO/Topic): I + NEED + HELP with earnest, slightly concerned brows.',
      BSL: 'BSL (Topic-Comment): HELP + I + NEED foregrounding the request first.',
      ISL: 'ISL (SOV): I + HELP + NEED placing the verb at the end.',
    },
    category: 'urgent',
  },
  {
    id: 'yes',
    label: 'Yes',
    glossIdsByLang: { ASL: ['YES'], BSL: ['YES'], ISL: ['YES'] },
    matchPatterns: ['yes', 'haan', 'ji haan', 'हाँ', 'जी'],
    explanationByLang: {
      ASL: 'ASL: Closed S-fist nods cleanly up and down at the wrist with a head nod.',
      BSL: 'BSL: Affirmative hand nod paired with clear head nodding.',
      ISL: 'ISL: Affirmative gesture paired with clear downward head nod.',
    },
    category: 'response',
  },
  {
    id: 'no',
    label: 'No',
    glossIdsByLang: { ASL: ['NO'], BSL: ['NO'], ISL: ['NO'] },
    matchPatterns: ['no', 'nahi', 'nahin', 'नहीं'],
    explanationByLang: {
      ASL: 'ASL: Index and middle finger snap shut against thumb with a clear headshake.',
      BSL: 'BSL: Sideways negative hand sweep accompanied by a headshake.',
      ISL: 'ISL: Negative palm wave accompanied by an unmistakable side-to-side headshake.',
    },
    category: 'response',
  },
  {
    id: 'please',
    label: 'Please',
    glossIdsByLang: { ASL: ['PLEASE'], BSL: ['PLEASE'], ISL: ['PLEASE'] },
    matchPatterns: ['please', 'kripya', 'कृपया'],
    explanationByLang: {
      ASL: 'ASL: Open flat palm circles gently over the center of the chest.',
      BSL: 'BSL: Polite chest-to-outward palm motion with soft smile.',
      ISL: 'ISL: Polite chest circular gesture with warm facial expression.',
    },
    category: 'greeting',
  },
  {
    id: 'sorry',
    label: 'Sorry',
    glossIdsByLang: { ASL: ['SORRY'], BSL: ['SORRY'], ISL: ['SORRY'] },
    matchPatterns: ['sorry', 'maaf', 'excuse me', 'माफ़'],
    explanationByLang: {
      ASL: 'ASL: Closed A-fist circles over the chest with an empathetic facial expression.',
      BSL: 'BSL: Apologetic circular chest motion paired with empathetic brows.',
      ISL: 'ISL: Apology sign over chest paired with slight forward head tilt.',
    },
    category: 'response',
  },
  {
    id: 'water',
    label: 'Water',
    glossIdsByLang: { ASL: ['WATER'], BSL: ['WATER'], ISL: ['WATER'] },
    matchPatterns: ['water', 'paani', 'pani', 'पानी'],
    explanationByLang: {
      ASL: 'ASL: W-handshape (3 extended fingers) taps gently at the chin twice.',
      BSL: 'BSL: Cupped drinking motion toward chin/mouth area.',
      ISL: 'ISL: Drinking/water gesture near chin with clear mouthing.',
    },
    category: 'need',
  },
  {
    id: 'food',
    label: 'Food',
    glossIdsByLang: { ASL: ['FOOD'], BSL: ['FOOD'], ISL: ['FOOD'] },
    matchPatterns: ['food', 'eat', 'hungry', 'khana', 'bhookh', 'खाना'],
    explanationByLang: {
      ASL: 'ASL: Flattened O-hand fingertips tap lightly toward the mouth twice.',
      BSL: 'BSL: Bunched fingertips move toward mouth indicating eating/food.',
      ISL: 'ISL: Bunched fingertips move gently toward mouth twice.',
    },
    category: 'need',
  },
  {
    id: 'doctor',
    label: 'Doctor',
    glossIdsByLang: { ASL: ['DOCTOR'], BSL: ['DOCTOR'], ISL: ['DOCTOR'] },
    matchPatterns: ['doctor', 'hospital', 'medical', 'dawai', 'डॉक्टर'],
    explanationByLang: {
      ASL: 'ASL: Dominant bent hand taps the inside pulse point of the opposite wrist.',
      BSL: 'BSL: Fingers tap the opposite inner wrist pulse point.',
      ISL: 'ISL: Pulse-check tap on the inner left wrist indicating medical doctor.',
    },
    category: 'urgent',
  },
  {
    id: 'where',
    label: 'Where?',
    glossIdsByLang: { ASL: ['WHERE'], BSL: ['WHERE'], ISL: ['WHERE'] },
    matchPatterns: ['where', 'kahan', 'kidhar', 'कहाँ'],
    explanationByLang: {
      ASL: 'ASL: Upright index finger shakes side to side with furrowed WH-question brows.',
      BSL: 'BSL: Questioning hand motion paired with furrowed WH-question brows.',
      ISL: 'ISL: Open questioning motion placed at end of sentence with furrowed brows.',
    },
    category: 'question',
  },
  {
    id: 'how-are-you',
    label: 'How are you?',
    glossIdsByLang: {
      ASL: ['YOU', 'HOW'],
      BSL: ['YOU', 'HOW'],
      ISL: ['YOU', 'HOW'],
    },
    matchPatterns: ['how are you', 'kaise ho', 'kaisa hai', 'कैसे हैं'],
    explanationByLang: {
      ASL: 'ASL (Topic-Comment): YOU + HOW with furrowed WH-brows.',
      BSL: 'BSL: YOU + HOW accompanied by leaning slightly forward.',
      ISL: 'ISL (WH-final): YOU + HOW with clear questioning brow furrow.',
    },
    category: 'greeting',
  },
  {
    id: 'emergency',
    label: 'Emergency',
    glossIdsByLang: {
      ASL: ['EMERGENCY', 'HELP'],
      BSL: ['EMERGENCY', 'HELP'],
      ISL: ['EMERGENCY', 'HELP'],
    },
    matchPatterns: ['emergency', 'urgent', 'danger', 'bachao', 'आपातकाल'],
    explanationByLang: {
      ASL: 'ASL: Urgent shaking E-handshape followed immediately by HELP with wide alert expression.',
      BSL: 'BSL: Urgent warning sign followed by HELP with clear urgent facial expression.',
      ISL: 'ISL: Urgent alert sign paired with HELP and focused eye contact.',
    },
    category: 'urgent',
  },
  {
    id: 'stop',
    label: 'Stop',
    glossIdsByLang: { ASL: ['STOP'], BSL: ['STOP'], ISL: ['STOP'] },
    matchPatterns: ['stop', 'ruko', 'ruk jao', 'रुको'],
    explanationByLang: {
      ASL: 'ASL: Dominant flat hand blade chops firmly down onto the open left palm.',
      BSL: 'BSL: Firm stopping palm motion with clear decisive expression.',
      ISL: 'ISL: Clear stop palm gesture held firmly in chest space.',
    },
    category: 'urgent',
  },
  {
    id: 'wait',
    label: 'Wait',
    glossIdsByLang: { ASL: ['WAIT'], BSL: ['WAIT'], ISL: ['WAIT'] },
    matchPatterns: ['wait', 'hold on', 'intezaar', 'thoda ruko', 'इंतज़ार'],
    explanationByLang: {
      ASL: 'ASL: Both open hands wiggle fingers lightly upward in front of the chest.',
      BSL: 'BSL: Both hands gently gesture pause/wait in front of torso.',
      ISL: 'ISL: Calm pausing gesture with open palms facing forward/upward.',
    },
    category: 'response',
  },
  {
    id: 'come-here',
    label: 'Come here',
    glossIdsByLang: { ASL: ['COME'], BSL: ['COME'], ISL: ['COME'] },
    matchPatterns: ['come here', 'come', 'aao', 'idhar aao', 'आओ'],
    explanationByLang: {
      ASL: 'ASL: Index fingers beckon smoothly inward toward the body.',
      BSL: 'BSL: Welcoming inward hand beckon toward the signer.',
      ISL: 'ISL: Clear inward beckoning motion toward the signer.',
    },
    category: 'need',
  },
  {
    id: 'understand',
    label: 'I understand',
    glossIdsByLang: {
      ASL: ['I_ME', 'UNDERSTAND'],
      BSL: ['I_ME', 'UNDERSTAND'],
      ISL: ['I_ME', 'UNDERSTAND'],
    },
    matchPatterns: ['i understand', 'understand', 'samajh gaya', 'samajh aaya', 'समझ गया'],
    explanationByLang: {
      ASL: 'ASL: I + index finger flicks upward near temple with an affirmative nod.',
      BSL: 'BSL: I + temple realization gesture with a confident nod.',
      ISL: 'ISL: I + realization gesture at forehead paired with an affirmative nod.',
    },
    category: 'response',
  },
  {
    id: 'dont-understand',
    label: "I don't understand",
    glossIdsByLang: {
      ASL: ['I_ME', 'UNDERSTAND', 'NO'],
      BSL: ['I_ME', 'UNDERSTAND', 'NO'],
      ISL: ['I_ME', 'UNDERSTAND', 'NO'],
    },
    matchPatterns: [
      "don't understand",
      'do not understand',
      'not understand',
      'samajh nahi',
      'समझ नहीं',
    ],
    explanationByLang: {
      ASL: 'ASL: I + UNDERSTAND + NO with furrowed brows and headshake negation.',
      BSL: 'BSL: I + UNDERSTAND + NO with clear negative headshake.',
      ISL: 'ISL (Negation-final): I + UNDERSTAND + NO with headshake.',
    },
    category: 'response',
  },
];

/**
 * Matches a live caption or typed utterance against the curated language-specific
 * sign phrase library, preferring longer exact phrase matches first.
 */
export function matchCuratedSignPhrase(
  input: string,
  signLanguage: SignLanguageCode
): {
  phrase: CuratedSignPhrase;
  glossIds: string[];
  explanation: string;
} | null {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return null;

  let bestPhrase: CuratedSignPhrase | null = null;
  let bestLen = 0;

  const combined: CuratedSignPhrase[] = [
    ...CURATED_SIGN_PHRASES,
    ...ISL_PHRASE_LIBRARY.map((item) => ({
      id: item.id,
      label: item.english,
      glossIdsByLang: item.glossIdsByLang,
      matchPatterns: item.matchPatterns,
      explanationByLang: item.explanationByLang,
      category: (item.emergency
        ? 'urgent'
        : item.category === 'basic'
          ? 'greeting'
          : item.category === 'travel' || item.category === 'education'
            ? 'question'
            : 'need') as CuratedSignPhrase['category'],
    })),
  ];

  for (const phrase of combined) {
    for (const pattern of phrase.matchPatterns) {
      if (pattern.length < 2) continue;
      if (normalized.includes(pattern) && pattern.length > bestLen) {
        bestLen = pattern.length;
        bestPhrase = phrase;
      }
    }
  }

  if (!bestPhrase) return null;
  return {
    phrase: bestPhrase,
    glossIds: bestPhrase.glossIdsByLang[signLanguage],
    explanation: bestPhrase.explanationByLang[signLanguage],
  };
}

export interface WordToken {
  word: string;
  start: number;
  end: number;
  sentenceIndex: number;
  isWhitespace: boolean;
}

/**
 * Splits text into word tokens with exact character offsets so SpeechSynthesis
 * `onboundary` (charIndex) highlights the exact currently spoken word.
 */
export function tokenizeForSpeechHighlight(text: string): {
  tokens: WordToken[];
  sentences: string[];
} {
  const sentences = text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const tokens: WordToken[] = [];
  const regex = /(\s+|[^\s]+)/g;
  let match: RegExpExecArray | null;
  let currentSentence = 0;

  while ((match = regex.exec(text)) !== null) {
    const chunk = match[0];
    const start = match.index;
    const end = start + chunk.length;
    const isWhitespace = /^\s+$/.test(chunk);
    tokens.push({
      word: chunk,
      start,
      end,
      sentenceIndex: currentSentence,
      isWhitespace,
    });
    if (!isWhitespace && /[.!?।]$/.test(chunk)) {
      currentSentence += 1;
    }
  }

  return { tokens, sentences: sentences.length > 0 ? sentences : text.trim() ? [text.trim()] : [] };
}

/**
 * Finds the active token index corresponding to a SpeechSynthesis `charIndex`.
 */
export function findWordIndexAtCharOffset(tokens: WordToken[], charIndex: number): number {
  if (charIndex < 0 || tokens.length === 0) return -1;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.isWhitespace) continue;
    if (charIndex >= tok.start && charIndex < tok.end) {
      return i;
    }
    if (tok.start > charIndex) {
      return i;
    }
  }
  return -1;
}
