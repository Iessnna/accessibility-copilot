import { resolveVerifiedSign } from './signDictionary';
import type { SignLanguageCode } from '../types/communication';

export type ISLPhraseCategoryId =
  | 'basic'
  | 'needs'
  | 'medical'
  | 'food'
  | 'travel'
  | 'education'
  | 'emotions'
  | 'family'
  | 'workplace'
  | 'numbers_time';

export interface ISLCategoryMeta {
  id: ISLPhraseCategoryId;
  label: string;
  shortLabel: string;
  hindiLabel: string;
}

export const ISL_CATEGORIES: ISLCategoryMeta[] = [
  { id: 'basic', label: 'Basic Conversation', shortLabel: 'Basic', hindiLabel: 'बुनियादी बातचीत' },
  { id: 'needs', label: 'Everyday Needs', shortLabel: 'Needs', hindiLabel: 'रोज़मर्रा की ज़रूरतें' },
  { id: 'medical', label: 'Medical & Emergency', shortLabel: 'Medical', hindiLabel: 'चिकित्सा और आपातकाल' },
  { id: 'food', label: 'Food & Restaurant', shortLabel: 'Food', hindiLabel: 'भोजन और पानी' },
  { id: 'travel', label: 'Travel & Directions', shortLabel: 'Travel', hindiLabel: 'यात्रा और दिशा' },
  { id: 'education', label: 'Education', shortLabel: 'Education', hindiLabel: 'शिक्षा' },
  { id: 'emotions', label: 'Emotions', shortLabel: 'Emotions', hindiLabel: 'भावनाएँ' },
  { id: 'family', label: 'Family & Relationships', shortLabel: 'Family', hindiLabel: 'परिवार और रिश्ते' },
  { id: 'workplace', label: 'Workplace & Daily Talk', shortLabel: 'Workplace', hindiLabel: 'कार्यस्थल और संवाद' },
  { id: 'numbers_time', label: 'Numbers, Time & Common', shortLabel: 'Numbers & Time', hindiLabel: 'संख्या और समय' },
];

export interface ISLPhraseEntry {
  id: string;
  category: ISLPhraseCategoryId;
  english: string;
  hindi: string;
  hinglish: string;
  glossIdsByLang: Record<SignLanguageCode, string[]>;
  explanationByLang: Record<SignLanguageCode, string>;
  matchPatterns: string[];
  verified: boolean;
  emergency?: boolean;
}

interface PhraseSeed {
  id: string;
  category: ISLPhraseCategoryId;
  english: string;
  hindi: string;
  hinglish: string;
  isl: string[];
  asl?: string[];
  bsl?: string[];
  note: string;
  patterns?: string[];
  emergency?: boolean;
}

function isGlossVerified(token: string): boolean {
  const clean = token.trim().toUpperCase();
  if (!clean) return false;
  if (/^FS:[A-Z]{2,12}$/.test(clean)) return true;
  return Boolean(resolveVerifiedSign(clean));
}

function buildPhrase(seed: PhraseSeed): ISLPhraseEntry {
  const isl = seed.isl;
  const asl = seed.asl ?? seed.isl;
  const bsl = seed.bsl ?? seed.isl;

  const allGlosses = [...isl, ...asl, ...bsl];
  const verified = allGlosses.length > 0 && allGlosses.every(isGlossVerified);

  const basePatterns = [
    seed.english.toLowerCase().replace(/[?!.,]/g, '').trim(),
    seed.hinglish.toLowerCase().replace(/[?!.,]/g, '').trim(),
    seed.hindi.replace(/[?!.,।]/g, '').trim(),
    ...(seed.patterns ?? []).map((p) => p.toLowerCase().trim()),
  ].filter(Boolean);

  const uniquePatterns = Array.from(new Set(basePatterns));

  return {
    id: seed.id,
    category: seed.category,
    english: seed.english,
    hindi: seed.hindi,
    hinglish: seed.hinglish,
    glossIdsByLang: {
      ISL: isl,
      ASL: asl,
      BSL: bsl,
    },
    explanationByLang: {
      ISL: `ISL: ${seed.note}`,
      ASL: `ASL: ${seed.note}`,
      BSL: `BSL: ${seed.note}`,
    },
    matchPatterns: uniquePatterns,
    verified,
    emergency: seed.emergency,
  };
}

const PHRASE_SEEDS: PhraseSeed[] = [
  /* ==================== A. BASIC CONVERSATION ==================== */
  {
    id: 'hello',
    category: 'basic',
    english: 'Hello',
    hindi: 'नमस्ते',
    hinglish: 'Namaste / Hello',
    isl: ['HELLO'],
    note: 'Open hand greeting moving outward from temple with a warm nod.',
    patterns: ['hi', 'hey', 'namaste', 'namaskar', 'हेलो'],
  },
  {
    id: 'good-morning',
    category: 'basic',
    english: 'Good morning',
    hindi: 'सुप्रभात',
    hinglish: 'Good morning / Suprabhat',
    isl: ['GOOD', 'MORNING'],
    note: 'GOOD forward from chin followed by rising MORNING arm gesture.',
    patterns: ['morning', 'subah'],
  },
  {
    id: 'good-afternoon',
    category: 'basic',
    english: 'Good afternoon',
    hindi: 'शुभ दोपहर',
    hinglish: 'Good afternoon',
    isl: ['GOOD', 'AFTERNOON'],
    note: 'GOOD followed by angled AFTERNOON hand posture.',
    patterns: ['afternoon', 'dopahar'],
  },
  {
    id: 'good-night',
    category: 'basic',
    english: 'Good night',
    hindi: 'शुभ रात्रि',
    hinglish: 'Good night',
    isl: ['GOOD', 'NIGHT'],
    note: 'GOOD followed by curved NIGHT wrist arch over horizon.',
    patterns: ['night', 'shubh ratri'],
  },
  {
    id: 'goodbye',
    category: 'basic',
    english: 'Goodbye',
    hindi: 'अलविदा',
    hinglish: 'Alvida / Bye',
    isl: ['GOODBYE'],
    note: 'Friendly open-palm farewell wave at shoulder level.',
    patterns: ['bye', 'see you', 'alvida', 'बाय'],
  },
  {
    id: 'thank-you',
    category: 'basic',
    english: 'Thank you',
    hindi: 'धन्यवाद',
    hinglish: 'Dhanyavad / Shukriya',
    isl: ['THANK_YOU'],
    note: 'Flat hand moves smoothly outward from chin with an appreciative nod.',
    patterns: ['thanks', 'shukriya', 'dhanyavad', 'शुक्रिया'],
  },
  {
    id: 'you-are-welcome',
    category: 'basic',
    english: 'You are welcome',
    hindi: 'आपका स्वागत है',
    hinglish: 'Aapka swagat hai',
    isl: ['WELCOME'],
    note: 'Open palm sweeps warmly inward in welcome.',
    patterns: ['welcome', 'swagat', 'स्वागत'],
  },
  {
    id: 'please',
    category: 'basic',
    english: 'Please',
    hindi: 'कृपया',
    hinglish: 'Kripya / Please',
    isl: ['PLEASE'],
    note: 'Open flat palm circles gently over chest with a polite expression.',
    patterns: ['kripya', 'kindly'],
  },
  {
    id: 'sorry',
    category: 'basic',
    english: 'Sorry',
    hindi: 'माफ़ कीजिए',
    hinglish: 'Maaf kijiye / Sorry',
    isl: ['SORRY'],
    note: 'Closed A-fist circles over chest with empathetic facial expression.',
    patterns: ['maaf', 'apologize', 'माफ़'],
  },
  {
    id: 'excuse-me',
    category: 'basic',
    english: 'Excuse me',
    hindi: 'क्षमा कीजिए',
    hinglish: 'Excuse me / Suniye',
    isl: ['EXCUSE_ME'],
    note: 'Dominant fingertips brush lightly across open left palm.',
    patterns: ['suniye', 'pardon'],
  },
  {
    id: 'yes',
    category: 'basic',
    english: 'Yes',
    hindi: 'हाँ',
    hinglish: 'Haan / Yes',
    isl: ['YES'],
    note: 'Closed S-hand nods cleanly at wrist paired with an affirmative head nod.',
    patterns: ['haan', 'ji haan', 'yeah', 'जी'],
  },
  {
    id: 'no',
    category: 'basic',
    english: 'No',
    hindi: 'नहीं',
    hinglish: 'Nahi / No',
    isl: ['NO'],
    note: 'Index and middle finger tap thumb shut paired with clear headshake.',
    patterns: ['nahi', 'nahin', 'nope'],
  },
  {
    id: 'okay',
    category: 'basic',
    english: 'Okay',
    hindi: 'ठीक है',
    hinglish: 'Theek hai / Okay',
    isl: ['OKAY'],
    note: 'O-hand opens cleanly into affirmative confirmation with nod.',
    patterns: ['ok', 'theek hai', 'thik hai'],
  },
  {
    id: 'maybe',
    category: 'basic',
    english: 'Maybe',
    hindi: 'शायद',
    hinglish: 'Shayad / Maybe',
    isl: ['MAYBE'],
    note: 'Both flat palms balance alternately up and down in neutral space.',
    patterns: ['shayad', 'perhaps'],
  },
  {
    id: 'how-are-you',
    category: 'basic',
    english: 'How are you?',
    hindi: 'आप कैसे हैं?',
    hinglish: 'Aap kaise hain?',
    isl: ['YOU', 'HOW'],
    note: 'YOU + HOW with furrowed WH-question brows.',
    patterns: ['kaise ho', 'kaisa hai', 'कैसे हैं'],
  },
  {
    id: 'i-am-fine',
    category: 'basic',
    english: 'I am fine',
    hindi: 'मैं ठीक हूँ',
    hinglish: 'Main theek hoon',
    isl: ['I_ME', 'FINE'],
    note: 'I + spread 5-hand thumb taps chest with warm smile.',
    patterns: ['im fine', 'fine', 'theek hoon', 'ठीक हूँ'],
  },
  {
    id: 'what-is-your-name',
    category: 'basic',
    english: 'What is your name?',
    hindi: 'आपका नाम क्या है?',
    hinglish: 'Aapka naam kya hai?',
    isl: ['YOU', 'NAME', 'WHAT'],
    asl: ['YOU', 'NAME', 'WHAT'],
    bsl: ['YOU', 'NAME', 'WHAT'],
    note: 'YOU + NAME + WHAT placing WH-question word at the end.',
    patterns: ['your name', 'naam kya hai', 'नाम क्या है'],
  },
  {
    id: 'nice-to-meet-you',
    category: 'basic',
    english: 'Good to see you',
    hindi: 'आपसे मिलकर अच्छा लगा',
    hinglish: 'Aapse milkar achha laga',
    isl: ['GOOD', 'SEE', 'YOU'],
    note: 'GOOD + SEE + YOU with friendly welcoming smile.',
    patterns: ['nice to meet you', 'milkar achha laga'],
  },
  {
    id: 'i-understand',
    category: 'basic',
    english: 'I understand',
    hindi: 'मैं समझ गया',
    hinglish: 'Main samajh gaya',
    isl: ['I_ME', 'UNDERSTAND'],
    note: 'I + index finger flicks upward near temple with affirmative nod.',
    patterns: ['understand', 'samajh gaya', 'samajh aaya', 'समझ गया'],
  },
  {
    id: 'i-dont-understand',
    category: 'basic',
    english: "I don't understand",
    hindi: 'मुझे समझ नहीं आया',
    hinglish: 'Mujhe samajh nahi aaya',
    isl: ['I_ME', 'UNDERSTAND', 'NO'],
    note: 'I + UNDERSTAND + NO (negation final) paired with clear headshake.',
    patterns: ['dont understand', 'do not understand', 'not understand', 'samajh nahi', 'समझ नहीं'],
  },

  /* ==================== B. EVERYDAY NEEDS ==================== */
  {
    id: 'help',
    category: 'needs',
    english: 'Help',
    hindi: 'मदद',
    hinglish: 'Madad / Help',
    isl: ['HELP'],
    note: 'Thumbs-up A-hand resting on open left palm lifts upward together.',
    patterns: ['madad', 'assist'],
  },
  {
    id: 'i-need-help',
    category: 'needs',
    english: 'I need help',
    hindi: 'मुझे मदद चाहिए',
    hinglish: 'Mujhe madad chahiye',
    isl: ['I_ME', 'HELP', 'NEED'],
    asl: ['I_ME', 'NEED', 'HELP'],
    bsl: ['HELP', 'I_ME', 'NEED'],
    note: 'ISL SOV order (I + HELP + NEED) with earnest brows.',
    patterns: ['need help', 'help me', 'madad chahiye'],
    emergency: true,
  },
  {
    id: 'where-is-bathroom',
    category: 'needs',
    english: 'Where is the bathroom?',
    hindi: 'बाथरूम कहाँ है?',
    hinglish: 'Bathroom kahan hai?',
    isl: ['BATHROOM', 'WHERE'],
    note: 'BATHROOM + WHERE (WH-final) with furrowed questioning brows.',
    patterns: ['bathroom', 'toilet', 'washroom', 'restroom', 'shauchalay'],
  },
  {
    id: 'please-wait',
    category: 'needs',
    english: 'Please wait',
    hindi: 'कृपया इंतज़ार करें',
    hinglish: 'Kripya thoda ruko',
    isl: ['PLEASE', 'WAIT'],
    note: 'PLEASE over chest followed by gentle WAIT fingers.',
    patterns: ['wait', 'hold on', 'thoda ruko', 'intezaar', 'इंतज़ार'],
  },
  {
    id: 'stop',
    category: 'needs',
    english: 'Stop',
    hindi: 'रुको',
    hinglish: 'Ruko / Stop',
    isl: ['STOP'],
    note: 'Dominant flat hand blade chops firmly onto open left palm.',
    patterns: ['ruko', 'ruk jao', 'halt'],
    emergency: true,
  },
  {
    id: 'please-sit',
    category: 'needs',
    english: 'Please sit down',
    hindi: 'कृपया बैठ जाइए',
    hinglish: 'Kripya baith jaiye',
    isl: ['PLEASE', 'SIT'],
    note: 'PLEASE followed by two-handed SIT gesture.',
    patterns: ['sit', 'sit down', 'baith jao', 'बैठिए'],
  },
  {
    id: 'please-open',
    category: 'needs',
    english: 'Please open',
    hindi: 'कृपया खोलिए',
    hinglish: 'Kripya kholiye',
    isl: ['PLEASE', 'OPEN'],
    note: 'PLEASE followed by both flat hands opening smoothly outward.',
    patterns: ['open', 'kholo', 'kholiye', 'खोलो'],
  },
  {
    id: 'please-close',
    category: 'needs',
    english: 'Please close',
    hindi: 'कृपया बंद कीजिए',
    hinglish: 'Kripya band kijiye',
    isl: ['PLEASE', 'CLOSE'],
    note: 'PLEASE followed by both flat hands coming neatly together.',
    patterns: ['close', 'band karo', 'बंद करो'],
  },
  {
    id: 'please-give-me',
    category: 'needs',
    english: 'Please give me',
    hindi: 'कृपया मुझे दीजिए',
    hinglish: 'Kripya mujhe dijiye',
    isl: ['PLEASE', 'I_ME', 'GIVE'],
    asl: ['PLEASE', 'GIVE', 'I_ME'],
    note: 'PLEASE + I + GIVE offering gesture.',
    patterns: ['give me', 'mujhe do', 'dijiye'],
  },
  {
    id: 'i-need-phone',
    category: 'needs',
    english: 'I need a phone',
    hindi: 'मुझे फ़ोन चाहिए',
    hinglish: 'Mujhe phone chahiye',
    isl: ['I_ME', 'PHONE', 'NEED'],
    asl: ['I_ME', 'NEED', 'PHONE'],
    note: 'I + PHONE (Y-handshape at ear) + NEED.',
    patterns: ['need phone', 'phone chahiye', 'call phone'],
  },
  {
    id: 'how-much-money',
    category: 'needs',
    english: 'How much money?',
    hindi: 'कितने पैसे हैं?',
    hinglish: 'Kitne paise hain?',
    isl: ['MONEY', 'HOW'],
    note: 'MONEY tap into palm followed by questioning HOW.',
    patterns: ['how much', 'money', 'price', 'kitne paise', 'पैसे'],
  },
  {
    id: 'i-want-more',
    category: 'needs',
    english: 'I want more',
    hindi: 'मुझे और चाहिए',
    hinglish: 'Mujhe aur chahiye',
    isl: ['I_ME', 'MORE', 'WANT'],
    asl: ['I_ME', 'WANT', 'MORE'],
    note: 'I + MORE fingertips tap + WANT.',
    patterns: ['more', 'aur chahiye', 'और चाहिए'],
  },
  {
    id: 'i-am-finished',
    category: 'needs',
    english: 'I am finished',
    hindi: 'मेरा काम हो गया',
    hinglish: 'Ho gaya / Finished',
    isl: ['I_ME', 'FINISH'],
    note: 'I + both 5-hands flip outward for FINISH.',
    patterns: ['finished', 'done', 'ho gaya', 'ख़त्म'],
  },

  /* ==================== C. MEDICAL & EMERGENCY ==================== */
  {
    id: 'emergency',
    category: 'medical',
    english: 'Emergency! Help!',
    hindi: 'आपातकाल! मदद करें!',
    hinglish: 'Emergency! Bachao!',
    isl: ['EMERGENCY', 'HELP'],
    note: 'Urgent shaking E-hand followed immediately by HELP with wide alert expression.',
    patterns: ['emergency', 'urgent', 'danger', 'bachao', 'आपातकाल'],
    emergency: true,
  },
  {
    id: 'call-doctor',
    category: 'medical',
    english: 'Call a doctor',
    hindi: 'डॉक्टर को बुलाइए',
    hinglish: 'Doctor ko bulaiye',
    isl: ['DOCTOR', 'CALL'],
    asl: ['CALL', 'DOCTOR'],
    note: 'Wrist pulse tap for DOCTOR paired with urgent CALL sign.',
    patterns: ['doctor', 'need doctor', 'डॉक्टर'],
    emergency: true,
  },
  {
    id: 'call-ambulance',
    category: 'medical',
    english: 'Call an ambulance',
    hindi: 'एम्बुलेंस बुलाइए',
    hinglish: 'Ambulance bulaiye',
    isl: ['AMBULANCE', 'CALL'],
    asl: ['CALL', 'AMBULANCE'],
    note: 'Rotating overhead beacon sign for AMBULANCE + CALL.',
    patterns: ['ambulance', 'एम्बुलेंस'],
    emergency: true,
  },
  {
    id: 'call-police',
    category: 'medical',
    english: 'Call the police',
    hindi: 'पुलिस को बुलाइए',
    hinglish: 'Police ko bulaiye',
    isl: ['POLICE', 'CALL'],
    asl: ['CALL', 'POLICE'],
    note: 'Badge C-handshape at upper chest for POLICE + CALL.',
    patterns: ['police', 'पुलिस'],
    emergency: true,
  },
  {
    id: 'take-me-hospital',
    category: 'medical',
    english: 'I need the hospital',
    hindi: 'मुझे अस्पताल जाना है',
    hinglish: 'Mujhe hospital jaana hai',
    isl: ['I_ME', 'HOSPITAL', 'NEED'],
    asl: ['I_ME', 'NEED', 'HOSPITAL'],
    note: 'I + cross trace on shoulder for HOSPITAL + NEED.',
    patterns: ['hospital', 'अस्पताल'],
    emergency: true,
  },
  {
    id: 'i-am-in-pain',
    category: 'medical',
    english: 'I am in pain',
    hindi: 'मुझे दर्द हो रहा है',
    hinglish: 'Mujhe dard ho raha hai',
    isl: ['I_ME', 'PAIN'],
    note: 'I + alternating opposing index fingers for PAIN with empathetic brows.',
    patterns: ['pain', 'hurts', 'dard', 'दर्द'],
    emergency: true,
  },
  {
    id: 'i-am-sick',
    category: 'medical',
    english: 'I feel sick',
    hindi: 'मेरी तबीयत खराब है',
    hinglish: 'Main bimar hoon',
    isl: ['I_ME', 'SICK'],
    note: 'I + middle finger touches forehead & torso for SICK.',
    patterns: ['sick', 'unwell', 'bimar', 'बीमार'],
  },
  {
    id: 'i-need-medicine',
    category: 'medical',
    english: 'I need medicine',
    hindi: 'मुझे दवाई चाहिए',
    hinglish: 'Mujhe dawai chahiye',
    isl: ['I_ME', 'MEDICINE', 'NEED'],
    asl: ['I_ME', 'NEED', 'MEDICINE'],
    note: 'I + circular medicine-mixing palm motion + NEED.',
    patterns: ['medicine', 'dawai', 'dawa', 'दवाई'],
    emergency: true,
  },
  {
    id: 'where-is-hospital',
    category: 'medical',
    english: 'Where is the hospital?',
    hindi: 'अस्पताल कहाँ है?',
    hinglish: 'Hospital kahan hai?',
    isl: ['HOSPITAL', 'WHERE'],
    note: 'HOSPITAL + WHERE with furrowed WH-question brows.',
    patterns: ['hospital kahan'],
  },
  {
    id: 'call-my-family',
    category: 'medical',
    english: 'Please call my family',
    hindi: 'कृपया मेरे परिवार को कॉल करें',
    hinglish: 'Kripya mere parivar ko call karein',
    isl: ['PLEASE', 'I_ME', 'FAMILY', 'CALL'],
    asl: ['PLEASE', 'CALL', 'I_ME', 'FAMILY'],
    note: 'PLEASE + I + FAMILY + CALL with earnest expression.',
    patterns: ['call family', 'parivar ko call'],
    emergency: true,
  },

  /* ==================== D. FOOD & RESTAURANT ==================== */
  {
    id: 'water',
    category: 'food',
    english: 'Water',
    hindi: 'पानी',
    hinglish: 'Paani / Water',
    isl: ['WATER'],
    note: 'W-handshape taps chin twice indicating water.',
    patterns: ['paani', 'pani', 'drinking water'],
  },
  {
    id: 'i-want-water',
    category: 'food',
    english: 'I want water please',
    hindi: 'कृपया मुझे पानी चाहिए',
    hinglish: 'Mujhe paani chahiye',
    isl: ['I_ME', 'WATER', 'WANT', 'PLEASE'],
    asl: ['I_ME', 'WANT', 'WATER', 'PLEASE'],
    note: 'I + WATER + WANT + PLEASE.',
    patterns: ['need water', 'paani chahiye', 'pani do'],
  },
  {
    id: 'food',
    category: 'food',
    english: 'Food',
    hindi: 'खाना',
    hinglish: 'Khana / Food',
    isl: ['FOOD'],
    note: 'Flattened O-hand fingertips tap lightly toward mouth twice.',
    patterns: ['eat', 'khana', 'meal'],
  },
  {
    id: 'i-am-hungry',
    category: 'food',
    english: 'I am hungry',
    hindi: 'मुझे भूख लगी है',
    hinglish: 'Mujhe bhookh lagi hai',
    isl: ['I_ME', 'HUNGRY'],
    note: 'I + C-hand glides downward over center chest for HUNGRY.',
    patterns: ['hungry', 'bhookh', 'bhukh', 'भूख'],
  },
  {
    id: 'i-am-thirsty',
    category: 'food',
    english: 'I am thirsty',
    hindi: 'मुझे प्यास लगी है',
    hinglish: 'Mujhe pyaas lagi hai',
    isl: ['I_ME', 'THIRSTY'],
    note: 'I + index traces gently down throat for THIRSTY.',
    patterns: ['thirsty', 'pyaas', 'pyas', 'प्यास'],
  },
  {
    id: 'i-want-food',
    category: 'food',
    english: 'I want food',
    hindi: 'मुझे खाना चाहिए',
    hinglish: 'Mujhe khana chahiye',
    isl: ['I_ME', 'FOOD', 'WANT'],
    asl: ['I_ME', 'WANT', 'FOOD'],
    note: 'I + FOOD + WANT.',
    patterns: ['want food', 'khana chahiye'],
  },
  {
    id: 'tea-please',
    category: 'food',
    english: 'Tea please',
    hindi: 'कृपया चाय दीजिए',
    hinglish: 'Chai please',
    isl: ['TEA', 'PLEASE'],
    note: 'F-hand dips gently into left O-cup for TEA + PLEASE.',
    patterns: ['tea', 'chai', 'चाय'],
  },
  {
    id: 'coffee-please',
    category: 'food',
    english: 'Coffee please',
    hindi: 'कृपया कॉफ़ी दीजिए',
    hinglish: 'Coffee please',
    isl: ['COFFEE', 'PLEASE'],
    note: 'Stacked S-fists grind in small circle for COFFEE + PLEASE.',
    patterns: ['coffee', 'कॉफ़ी'],
  },
  {
    id: 'drink-something',
    category: 'food',
    english: 'I want a drink',
    hindi: 'मुझे कुछ पीना है',
    hinglish: 'Mujhe kuch peena hai',
    isl: ['I_ME', 'DRINK', 'WANT'],
    asl: ['I_ME', 'WANT', 'DRINK'],
    note: 'I + C-cup tilts toward mouth for DRINK + WANT.',
    patterns: ['drink', 'peena'],
  },
  {
    id: 'food-is-good',
    category: 'food',
    english: 'The food is good',
    hindi: 'खाना बहुत अच्छा है',
    hinglish: 'Khana achha hai',
    isl: ['FOOD', 'GOOD'],
    note: 'FOOD + GOOD with warm appreciative smile.',
    patterns: ['delicious', 'tasty', 'khana achha'],
  },

  /* ==================== E. TRAVEL & DIRECTIONS ==================== */
  {
    id: 'where',
    category: 'travel',
    english: 'Where?',
    hindi: 'कहाँ?',
    hinglish: 'Kahan?',
    isl: ['WHERE'],
    note: 'Upright index shakes side to side with furrowed WH-question brows.',
    patterns: ['kahan', 'kidhar'],
  },
  {
    id: 'come-here',
    category: 'travel',
    english: 'Come here',
    hindi: 'यहाँ आइए',
    hinglish: 'Yahan aao / Idhar aao',
    isl: ['COME', 'HERE'],
    note: 'Beckoning COME gesture + downward HERE palms.',
    patterns: ['come', 'aao', 'idhar aao', 'आओ'],
  },
  {
    id: 'go-straight',
    category: 'travel',
    english: 'Go straight',
    hindi: 'सीधे जाइए',
    hinglish: 'Seedhe jaaiye',
    isl: ['GO', 'STRAIGHT'],
    note: 'Forward GO gesture followed by flat palm gliding STRAIGHT ahead.',
    patterns: ['straight', 'seedhe', 'सीधे'],
  },
  {
    id: 'turn-left',
    category: 'travel',
    english: 'Turn left',
    hindi: 'बाएँ मुड़िए',
    hinglish: 'Baayein mudiye / Left',
    isl: ['GO', 'LEFT'],
    note: 'GO + directional L-hand moving cleanly LEFT.',
    patterns: ['left', 'baayein', 'बाएँ'],
  },
  {
    id: 'turn-right',
    category: 'travel',
    english: 'Turn right',
    hindi: 'दाएँ मुड़िए',
    hinglish: 'Daayein mudiye / Right',
    isl: ['GO', 'RIGHT'],
    note: 'GO + directional hand moving cleanly RIGHT.',
    patterns: ['right', 'daayein', 'दाएँ'],
  },
  {
    id: 'where-is-bus',
    category: 'travel',
    english: 'Where is the bus?',
    hindi: 'बस कहाँ है?',
    hinglish: 'Bus kahan hai?',
    isl: ['BUS', 'WHERE'],
    note: 'Steering-wheel BUS motion + WHERE with furrowed brows.',
    patterns: ['bus', 'bus stop', 'बस'],
  },
  {
    id: 'where-is-train',
    category: 'travel',
    english: 'Where is the train?',
    hindi: 'ट्रेन कहाँ है?',
    hinglish: 'Train kahan hai?',
    isl: ['TRAIN', 'WHERE'],
    note: 'Two-handed sliding rail TRAIN motion + WHERE.',
    patterns: ['train', 'metro', 'station', 'ट्रेन'],
  },
  {
    id: 'i-want-go-home',
    category: 'travel',
    english: 'I want to go home',
    hindi: 'मुझे घर जाना है',
    hinglish: 'Mujhe ghar jaana hai',
    isl: ['I_ME', 'HOME', 'GO', 'WANT'],
    asl: ['I_ME', 'WANT', 'GO', 'HOME'],
    note: 'I + HOME (cheek tap) + GO + WANT.',
    patterns: ['go home', 'ghar jaana', 'घर जाना'],
  },
  {
    id: 'go-outside',
    category: 'travel',
    english: 'Let us go outside',
    hindi: 'चलो बाहर चलें',
    hinglish: 'Chalo bahar chalein',
    isl: ['WE', 'OUTSIDE', 'GO'],
    asl: ['WE', 'GO', 'OUTSIDE'],
    note: 'WE + OUTSIDE pulling-out motion + GO.',
    patterns: ['outside', 'bahar', 'बाहर'],
  },
  {
    id: 'wait-here',
    category: 'travel',
    english: 'Wait here',
    hindi: 'यहाँ इंतज़ार करें',
    hinglish: 'Yahan ruko',
    isl: ['HERE', 'WAIT'],
    asl: ['WAIT', 'HERE'],
    note: 'HERE circling palms + WAIT gesture.',
    patterns: ['yahan ruko', 'stay here'],
  },

  /* ==================== F. EDUCATION ==================== */
  {
    id: 'school',
    category: 'education',
    english: 'School',
    hindi: 'स्कूल / विद्यालय',
    hinglish: 'School',
    isl: ['SCHOOL'],
    note: 'Open flat palms clap neatly twice in chest space.',
    patterns: ['college', 'class', 'स्कूल'],
  },
  {
    id: 'teacher',
    category: 'education',
    english: 'Teacher',
    hindi: 'शिक्षक / टीचर',
    hinglish: 'Teacher / Shikshak',
    isl: ['TEACHER'],
    note: 'Two hands draw knowledge forward from temples + person sweep.',
    patterns: ['shikshak', 'sir', 'madam', 'शिक्षक'],
  },
  {
    id: 'read-book',
    category: 'education',
    english: 'Read the book',
    hindi: 'किताब पढ़िए',
    hinglish: 'Kitaab padhiye',
    isl: ['BOOK', 'READ'],
    asl: ['READ', 'BOOK'],
    note: 'Palms open like a BOOK + V-eyes scan palm for READ.',
    patterns: ['book', 'read', 'kitaab', 'padhna', 'किताब'],
  },
  {
    id: 'please-write',
    category: 'education',
    english: 'Please write it down',
    hindi: 'कृपया लिख दीजिए',
    hinglish: 'Kripya likh dijiye',
    isl: ['PLEASE', 'WRITE'],
    note: 'PLEASE + pinched writing fingers glide across open left palm.',
    patterns: ['write', 'likho', 'likh do', 'लिखो'],
  },
  {
    id: 'i-have-question',
    category: 'education',
    english: 'I have a question',
    hindi: 'मेरा एक सवाल है',
    hinglish: 'Mera ek sawaal hai',
    isl: ['I_ME', 'QUESTION'],
    note: 'I + index traces question mark in air with raised/curious brows.',
    patterns: ['question', 'sawaal', 'sawal', 'सवाल'],
  },
  {
    id: 'please-repeat',
    category: 'education',
    english: 'Please repeat that',
    hindi: 'कृपया दोबारा बताइए',
    hinglish: 'Kripya dobara boliye',
    isl: ['PLEASE', 'REPEAT'],
    note: 'PLEASE + bent hand arcs cleanly into open left palm for REPEAT.',
    patterns: ['repeat', 'again', 'dobara', 'दोबारा'],
  },
  {
    id: 'please-sign-slow',
    category: 'education',
    english: 'Please sign slowly',
    hindi: 'कृपया धीरे साइन करें',
    hinglish: 'Kripya dheere sign karein',
    isl: ['PLEASE', 'SIGN', 'SLOW'],
    note: 'PLEASE + SIGN + calm upward glide along forearm for SLOW.',
    patterns: ['slow', 'slowly', 'dheere', 'धीरे'],
  },
  {
    id: 'i-know',
    category: 'education',
    english: 'I know',
    hindi: 'मुझे पता है',
    hinglish: 'Mujhe pata hai',
    isl: ['I_ME', 'KNOW'],
    note: 'I + fingertips tap temple cleanly for KNOW.',
    patterns: ['know', 'pata hai', 'पता है'],
  },
  {
    id: 'i-dont-know',
    category: 'education',
    english: "I don't know",
    hindi: 'मुझे नहीं पता',
    hinglish: 'Mujhe nahi pata',
    isl: ['I_ME', 'KNOW', 'NO'],
    note: 'I + KNOW + NO paired with clear negative headshake.',
    patterns: ['dont know', 'do not know', 'nahi pata', 'नहीं पता'],
  },
  {
    id: 'let-me-think',
    category: 'education',
    english: 'Let me think',
    hindi: 'मुझे सोचने दीजिए',
    hinglish: 'Mujhe sochne do',
    isl: ['I_ME', 'THINK'],
    note: 'I + index circles gently at temple for THINK.',
    patterns: ['think', 'socho', 'सोच'],
  },

  /* ==================== G. EMOTIONS ==================== */
  {
    id: 'i-am-happy',
    category: 'emotions',
    english: 'I am happy',
    hindi: 'मैं खुश हूँ',
    hinglish: 'Main khush hoon',
    isl: ['I_ME', 'HAPPY'],
    note: 'I + double upward chest brush with bright smile.',
    patterns: ['happy', 'khush', 'खुश'],
  },
  {
    id: 'i-am-sad',
    category: 'emotions',
    english: 'I am sad',
    hindi: 'मैं उदास हूँ',
    hinglish: 'Main udaas hoon',
    isl: ['I_ME', 'SAD'],
    note: 'I + spread palms lower softly in front of face with empathetic expression.',
    patterns: ['sad', 'udaas', 'dukhi', 'उदास'],
  },
  {
    id: 'i-am-angry',
    category: 'emotions',
    english: 'I am angry',
    hindi: 'मुझे गुस्सा आ रहा है',
    hinglish: 'Mujhe gussa aa raha hai',
    isl: ['I_ME', 'ANGRY'],
    note: 'I + curved claw hand draws tense energy outward from face.',
    patterns: ['angry', 'gussa', 'गुस्सा'],
  },
  {
    id: 'i-am-scared',
    category: 'emotions',
    english: 'I am scared',
    hindi: 'मुझे डर लग रहा है',
    hinglish: 'Mujhe dar lag raha hai',
    isl: ['I_ME', 'SCARED'],
    note: 'I + both open hands pull protectively toward center chest.',
    patterns: ['scared', 'afraid', 'fear', 'dar', 'डर'],
  },
  {
    id: 'i-am-worried',
    category: 'emotions',
    english: 'I am worried',
    hindi: 'मैं चिंतित हूँ',
    hinglish: 'Main chintit hoon / Tension hai',
    isl: ['I_ME', 'WORRIED'],
    note: 'I + alternating flat hands cycle near forehead with empathetic brows.',
    patterns: ['worried', 'worry', 'chinta', 'tension', 'चिंता'],
  },
  {
    id: 'i-am-tired',
    category: 'emotions',
    english: 'I am tired',
    hindi: 'मैं थक गया हूँ',
    hinglish: 'Main thak gaya hoon',
    isl: ['I_ME', 'TIRED'],
    note: 'I + cupped hands drop gently at chest with sigh posture.',
    patterns: ['tired', 'thak gaya', 'exhausted', 'थका'],
  },
  {
    id: 'i-like-it',
    category: 'emotions',
    english: 'I like it',
    hindi: 'मुझे यह पसंद है',
    hinglish: 'Mujhe yeh pasand hai',
    isl: ['I_ME', 'LIKE'],
    note: 'I + pinched fingers draw smoothly forward from chest with smile.',
    patterns: ['like', 'pasand', 'पसंद'],
  },
  {
    id: 'very-good',
    category: 'emotions',
    english: 'Very good',
    hindi: 'बहुत अच्छा',
    hinglish: 'Bahut achha',
    isl: ['GOOD'],
    note: 'Flat hand sweeps forward from chin with approving smile.',
    patterns: ['good', 'great', 'achha', 'अच्छा'],
  },
  {
    id: 'not-good',
    category: 'emotions',
    english: 'Bad / Not good',
    hindi: 'खराब / अच्छा नहीं',
    hinglish: 'Kharab / Achha nahi',
    isl: ['BAD'],
    note: 'Hand flips palm-down away from chin with headshake.',
    patterns: ['bad', 'kharab', 'खराब'],
  },
  {
    id: 'i-love-you',
    category: 'emotions',
    english: 'I love you',
    hindi: 'मैं तुमसे प्यार करता हूँ',
    hinglish: 'I love you',
    isl: ['I_LOVE_YOU'],
    note: 'Universal ILY handshape (thumb, index, pinky extended) with warm smile.',
    patterns: ['love you', 'pyaar', 'प्यार'],
  },

  /* ==================== H. FAMILY & RELATIONSHIPS ==================== */
  {
    id: 'my-family',
    category: 'family',
    english: 'My family',
    hindi: 'मेरा परिवार',
    hinglish: 'Mera parivar',
    isl: ['I_ME', 'FAMILY'],
    note: 'I + both F-hands sweep around into a joined family circle.',
    patterns: ['family', 'parivar', 'परिवार'],
  },
  {
    id: 'mother',
    category: 'family',
    english: 'Mother',
    hindi: 'माँ',
    hinglish: 'Maa / Mummy',
    isl: ['MOTHER'],
    note: 'Open 5-hand thumb taps gently at chin with warm expression.',
    patterns: ['mom', 'mummy', 'maa', 'माँ'],
  },
  {
    id: 'father',
    category: 'family',
    english: 'Father',
    hindi: 'पिता / पापा',
    hinglish: 'Papa / Pita ji',
    isl: ['FATHER'],
    note: 'Open 5-hand thumb taps gently at forehead with warm expression.',
    patterns: ['dad', 'papa', 'pita', 'पापा'],
  },
  {
    id: 'my-friend',
    category: 'family',
    english: 'My friend',
    hindi: 'मेरा दोस्त',
    hinglish: 'Mera dost',
    isl: ['I_ME', 'FRIEND'],
    note: 'I + interlocking index fingers turn together for FRIEND.',
    patterns: ['friend', 'dost', 'दोस्त'],
  },
  {
    id: 'we-are-family',
    category: 'family',
    english: 'We are family',
    hindi: 'हम एक परिवार हैं',
    hinglish: 'Hum ek parivar hain',
    isl: ['WE', 'FAMILY'],
    note: 'WE arc across chest + FAMILY circle.',
    patterns: ['we family', 'hum parivar'],
  },
  {
    id: 'love-my-family',
    category: 'family',
    english: 'I love my family',
    hindi: 'मैं अपने परिवार से प्यार करता हूँ',
    hinglish: 'Main apne parivar se pyaar karta hoon',
    isl: ['I_ME', 'FAMILY', 'LOVE'],
    asl: ['I_ME', 'LOVE', 'FAMILY'],
    note: 'I + FAMILY + crossed arms hugging chest for LOVE.',
    patterns: ['love family', 'parivar se pyaar'],
  },
  {
    id: 'who-is-that',
    category: 'family',
    english: 'Who is that?',
    hindi: 'वह कौन हैं?',
    hinglish: 'Woh kaun hain?',
    isl: ['WHO'],
    note: 'Index circles gently near chin with furrowed WH-question brows.',
    patterns: ['who', 'kaun', 'कौन'],
  },

  /* ==================== I. WORKPLACE & EVERYDAY COMMUNICATION ==================== */
  {
    id: 'i-am-at-work',
    category: 'workplace',
    english: 'I am at work',
    hindi: 'मैं काम पर हूँ',
    hinglish: 'Main kaam par hoon',
    isl: ['I_ME', 'WORK'],
    note: 'I + dominant S-fist taps twice on back of left S-wrist for WORK.',
    patterns: ['work', 'office', 'kaam', 'काम'],
  },
  {
    id: 'we-have-meeting',
    category: 'workplace',
    english: 'We have a meeting',
    hindi: 'हमारी मीटिंग है',
    hinglish: 'Hamari meeting hai',
    isl: ['WE', 'MEETING'],
    note: 'WE + both open hands gather cleanly together for MEETING.',
    patterns: ['meeting', 'मीटिंग'],
  },
  {
    id: 'i-am-busy',
    category: 'workplace',
    english: 'I am busy right now',
    hindi: 'मैं अभी व्यस्त हूँ',
    hinglish: 'Main abhi busy hoon',
    isl: ['NOW', 'I_ME', 'BUSY'],
    note: 'NOW + I + B-hand shakes briskly across left wrist for BUSY.',
    patterns: ['busy', 'vyast', 'व्यस्त'],
  },
  {
    id: 'please-speak-slowly',
    category: 'workplace',
    english: 'Please speak slowly',
    hindi: 'कृपया धीरे बोलिए',
    hinglish: 'Kripya dheere boliye',
    isl: ['PLEASE', 'SPEAK', 'SLOW'],
    note: 'PLEASE + SPEAK + SLOW upward glide.',
    patterns: ['speak slowly', 'dheere boliye'],
  },
  {
    id: 'use-sign-language',
    category: 'workplace',
    english: 'Let us use sign language',
    hindi: 'चलो साइन लैंग्वेज में बात करें',
    hinglish: 'Sign language mein baat karein',
    isl: ['WE', 'SIGN'],
    note: 'WE + alternating circular SIGN hands.',
    patterns: ['sign language', 'ishara', 'साइन लैंग्वेज'],
  },
  {
    id: 'call-me-later',
    category: 'workplace',
    english: 'Call me later',
    hindi: 'बाद में कॉल कीजिए',
    hinglish: 'Baad mein call karna',
    isl: ['LATER', 'I_ME', 'CALL'],
    asl: ['CALL', 'I_ME', 'LATER'],
    note: 'LATER L-hand pivot + I + CALL.',
    patterns: ['call later', 'baad mein call'],
  },
  {
    id: 'see-you-tomorrow',
    category: 'workplace',
    english: 'See you tomorrow',
    hindi: 'कल मिलते हैं',
    hinglish: 'Kal milte hain',
    isl: ['TOMORROW', 'SEE', 'YOU'],
    note: 'TOMORROW thumb-arc from cheek + SEE + YOU.',
    patterns: ['tomorrow', 'kal milte', 'कल'],
  },
  {
    id: 'why',
    category: 'workplace',
    english: 'Why?',
    hindi: 'क्यों?',
    hinglish: 'Kyon?',
    isl: ['WHY'],
    note: 'Fingertips draw from temple into Y-hand with furrowed WH-brows.',
    patterns: ['kyon', 'kyun', 'क्यों'],
  },
  {
    id: 'what',
    category: 'workplace',
    english: 'What?',
    hindi: 'क्या?',
    hinglish: 'Kya?',
    isl: ['WHAT'],
    note: 'Both open palms tilt slightly upward with furrowed WH-brows.',
    patterns: ['kya', 'क्या'],
  },

  /* ==================== J. NUMBERS, TIME & COMMON WORDS ==================== */
  {
    id: 'what-time-is-it',
    category: 'numbers_time',
    english: 'What time is it?',
    hindi: 'कितने बजे हैं?',
    hinglish: 'Kitna time hua hai?',
    isl: ['TIME', 'WHAT'],
    note: 'Index taps wrist for TIME + WHAT with furrowed brows.',
    patterns: ['time', 'kitne baje', 'samay', 'समय'],
  },
  {
    id: 'when',
    category: 'numbers_time',
    english: 'When?',
    hindi: 'कब?',
    hinglish: 'Kab?',
    isl: ['WHEN'],
    note: 'Dominant index orbits stationary left index with furrowed brows.',
    patterns: ['kab', 'कब'],
  },
  {
    id: 'now',
    category: 'numbers_time',
    english: 'Now',
    hindi: 'अभी',
    hinglish: 'Abhi / Now',
    isl: ['NOW'],
    note: 'Both Y-hands drop decisively in front of waist for NOW.',
    patterns: ['abhi', 'right now', 'अभी'],
  },
  {
    id: 'today',
    category: 'numbers_time',
    english: 'Today',
    hindi: 'आज',
    hinglish: 'Aaj / Today',
    isl: ['TODAY'],
    note: 'Double downward Y-hand beat for TODAY.',
    patterns: ['aaj', 'आज'],
  },
  {
    id: 'tomorrow',
    category: 'numbers_time',
    english: 'Tomorrow',
    hindi: 'कल (आने वाला)',
    hinglish: 'Kal / Tomorrow',
    isl: ['TOMORROW'],
    note: 'Thumb arcs cleanly forward from cheek for TOMORROW.',
    patterns: ['kal', 'next day'],
  },
  {
    id: 'yesterday',
    category: 'numbers_time',
    english: 'Yesterday',
    hindi: 'कल (बीता हुआ)',
    hinglish: 'Beeta kal / Yesterday',
    isl: ['YESTERDAY'],
    note: 'Thumb arcs cleanly backward along cheek for YESTERDAY.',
    patterns: ['beeta kal', 'last day'],
  },
  {
    id: 'later',
    category: 'numbers_time',
    english: 'Later',
    hindi: 'बाद में',
    hinglish: 'Baad mein / Later',
    isl: ['LATER'],
    note: 'L-hand rotates smoothly forward for LATER.',
    patterns: ['baad mein', 'afterwards', 'बाद में'],
  },
  {
    id: 'num-1',
    category: 'numbers_time',
    english: 'One (1)',
    hindi: 'एक (1)',
    hinglish: 'Ek (1)',
    isl: ['NUM:1'],
    note: 'Number 1 handshape: index extended upright.',
    patterns: ['one', 'ek', '1', 'एक'],
  },
  {
    id: 'num-2',
    category: 'numbers_time',
    english: 'Two (2)',
    hindi: 'दो (2)',
    hinglish: 'Do (2)',
    isl: ['NUM:2'],
    note: 'Number 2 handshape: index and middle extended.',
    patterns: ['two', 'do', '2', 'दो'],
  },
  {
    id: 'num-3',
    category: 'numbers_time',
    english: 'Three (3)',
    hindi: 'तीन (3)',
    hinglish: 'Teen (3)',
    isl: ['NUM:3'],
    note: 'Number 3 handshape: three fingers clearly raised.',
    patterns: ['three', 'teen', '3', 'तीन'],
  },
  {
    id: 'num-4',
    category: 'numbers_time',
    english: 'Four (4)',
    hindi: 'चार (4)',
    hinglish: 'Chaar (4)',
    isl: ['NUM:4'],
    note: 'Number 4 handshape: four fingers extended cleanly.',
    patterns: ['four', 'chaar', '4', 'चार'],
  },
  {
    id: 'num-5',
    category: 'numbers_time',
    english: 'Five (5)',
    hindi: 'पाँच (5)',
    hinglish: 'Paanch (5)',
    isl: ['NUM:5'],
    note: 'Number 5 handshape: all five fingers open and spread.',
    patterns: ['five', 'paanch', '5', 'पाँच'],
  },
  {
    id: 'num-6',
    category: 'numbers_time',
    english: 'Six (6)',
    hindi: 'छह (6)',
    hinglish: 'Chhah (6)',
    isl: ['NUM:6'],
    note: 'Number 6 handshape: thumb touches pinky, three middle fingers raised.',
    patterns: ['six', 'chhah', '6', 'छह'],
  },
  {
    id: 'num-7',
    category: 'numbers_time',
    english: 'Seven (7)',
    hindi: 'सात (7)',
    hinglish: 'Saat (7)',
    isl: ['NUM:7'],
    note: 'Number 7 handshape: thumb touches ring finger.',
    patterns: ['seven', 'saat', '7', 'सात'],
  },
  {
    id: 'num-8',
    category: 'numbers_time',
    english: 'Eight (8)',
    hindi: 'आठ (8)',
    hinglish: 'Aath (8)',
    isl: ['NUM:8'],
    note: 'Number 8 handshape: thumb touches middle finger.',
    patterns: ['eight', 'aath', '8', 'आठ'],
  },
  {
    id: 'num-9',
    category: 'numbers_time',
    english: 'Nine (9)',
    hindi: 'नौ (9)',
    hinglish: 'Nau (9)',
    isl: ['NUM:9'],
    note: 'Number 9 handshape: thumb touches index finger (F-shape).',
    patterns: ['nine', 'nau', '9', 'नौ'],
  },
  {
    id: 'num-10',
    category: 'numbers_time',
    english: 'Ten (10)',
    hindi: 'दस (10)',
    hinglish: 'Das (10)',
    isl: ['TEN'],
    note: 'Number 10: thumbs-up hand rocks briskly side to side.',
    patterns: ['ten', 'das', '10', 'दस'],
  },
  {
    id: 'count-1-to-5',
    category: 'numbers_time',
    english: 'Count 1 to 5',
    hindi: '1 से 5 तक गिनती',
    hinglish: 'Ek se paanch ginti',
    isl: ['NUM:1', 'NUM:2', 'NUM:3', 'NUM:4', 'NUM:5'],
    note: 'Sequential articulated finger counting from 1 through 5.',
    patterns: ['count 1 to 5', 'ginti'],
  },
];

export const ISL_PHRASE_LIBRARY: ISLPhraseEntry[] = PHRASE_SEEDS.map(buildPhrase);

export type ISLPhraseSortMode = 'default' | 'alpha';

export function getEmergencyISLPhrases(): ISLPhraseEntry[] {
  return ISL_PHRASE_LIBRARY.filter((p) => p.emergency);
}

export function searchISLPhrases(
  phrases: ISLPhraseEntry[],
  options: {
    query?: string;
    category?: ISLPhraseCategoryId | 'all' | 'emergency' | 'favorites' | 'recent' | 'frequent';
    sortMode?: ISLPhraseSortMode;
    favoriteIds?: string[];
    recentIds?: string[];
    usageCounts?: Record<string, number>;
  }
): ISLPhraseEntry[] {
  const {
    query = '',
    category = 'all',
    sortMode = 'default',
    favoriteIds = [],
    recentIds = [],
    usageCounts = {},
  } = options;

  const q = query.trim().toLowerCase();
  const favSet = new Set(favoriteIds);
  const recentOrder = new Map<string, number>();
  recentIds.forEach((id, idx) => recentOrder.set(id, idx));

  let list = phrases.filter((item) => {
    if (category === 'emergency' && !item.emergency) return false;
    if (category === 'favorites' && !favSet.has(item.id)) return false;
    if (category === 'recent' && !recentOrder.has(item.id)) return false;
    if (category === 'frequent' && (usageCounts[item.id] ?? 0) <= 0) return false;
    if (
      category !== 'all' &&
      category !== 'emergency' &&
      category !== 'favorites' &&
      category !== 'recent' &&
      category !== 'frequent' &&
      item.category !== category
    ) {
      return false;
    }

    if (!q) return true;

    const haystack = [
      item.english,
      item.hindi,
      item.hinglish,
      ...item.matchPatterns,
      ...item.glossIdsByLang.ISL,
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });

  if (category === 'recent') {
    list = [...list].sort(
      (a, b) => (recentOrder.get(a.id) ?? 999) - (recentOrder.get(b.id) ?? 999)
    );
  } else if (category === 'frequent') {
    list = [...list].sort(
      (a, b) => (usageCounts[b.id] ?? 0) - (usageCounts[a.id] ?? 0)
    );
  } else if (sortMode === 'alpha') {
    list = [...list].sort((a, b) => a.english.localeCompare(b.english));
  }

  return list;
}

/**
 * Audits the entire ISL phrase library to ensure every `verified: true` phrase
 * resolves every single gloss across ISL, ASL, and BSL with zero missing entries.
 */
export function auditISLPhraseLibrary(): {
  ok: boolean;
  totalPhrases: number;
  verifiedPhrases: number;
  coveredCategories: ISLPhraseCategoryId[];
  issues: string[];
} {
  const issues: string[] = [];
  const categoriesSeen = new Set<ISLPhraseCategoryId>();
  let verifiedPhrases = 0;

  for (const phrase of ISL_PHRASE_LIBRARY) {
    categoriesSeen.add(phrase.category);
    if (phrase.verified) {
      verifiedPhrases += 1;
      for (const lang of ['ISL', 'ASL', 'BSL'] as const) {
        const glosses = phrase.glossIdsByLang[lang];
        if (!glosses || glosses.length === 0) {
          issues.push(`${phrase.id} (${lang}) has empty gloss list`);
        }
        for (const gloss of glosses) {
          if (!isGlossVerified(gloss)) {
            issues.push(`${phrase.id} (${lang}) references unverified gloss "${gloss}"`);
          }
        }
      }
    }
  }

  for (const cat of ISL_CATEGORIES) {
    if (!categoriesSeen.has(cat.id)) {
      issues.push(`Category "${cat.id}" has zero phrases`);
    }
  }

  return {
    ok: issues.length === 0,
    totalPhrases: ISL_PHRASE_LIBRARY.length,
    verifiedPhrases,
    coveredCategories: Array.from(categoriesSeen),
    issues,
  };
}
