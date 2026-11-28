import type { SignLanguageCode } from './communication';

export type SpokenLanguage = 'hinglish' | 'hindi' | 'english';

export type AccessibilityProfile =
  | 'blind'
  | 'deaf'
  | 'dyslexia'
  | 'speech'
  | 'multiple'
  | 'other';

export type ThemeMode = 'light' | 'dark';

export type AvatarAppearance = 'female' | 'male';

export type ReadingTheme = 'warm-cream' | 'pale-blue' | 'dark-mode';

export type FontPreference = 'default' | 'lexend' | 'dyslexic';

export type VisionMode = 'quick' | 'explore' | 'ocr' | 'safety';

export interface ReadingPreferences {
  fontFamily: 'lexend' | 'dyslexic';
  fontSize: number; // 16..30 px
  letterSpacing: number; // 0..0.12 em
  wordSpacing: number; // 0..0.35 em
  lineHeight: number; // 1.4..2.3
  theme: ReadingTheme;
  readingRuler: boolean;
  lineFocus: boolean;
  paragraphFocus: boolean;
}

export interface AppSettings {
  appLanguage: SpokenLanguage;
  aiLanguage: SpokenLanguage;
  speechLanguage: SpokenLanguage;
  signLanguage: SignLanguageCode;
  avatarAppearance: AvatarAppearance;
  themeMode: ThemeMode;
  voiceURI: string;
  speechRate: number; // 0.6..1.6
  speechVolume: number; // 0.2..1.0
  autoSpeak: boolean;
  voiceAssistantEnabled: boolean;
  highContrast: boolean;
  textSize: 'normal' | 'large' | 'xlarge';
  fontPreference: FontPreference;
  lineSpacing: 'normal' | 'relaxed' | 'loose';
  reducedMotion: boolean;
  selectedProfile: AccessibilityProfile | null;
  selectedProfiles: AccessibilityProfile[];
  onboardingCompleted: boolean;
  reading: ReadingPreferences;
}

export type SpeechBoardCategory =
  | 'Basic Needs'
  | 'Food & Water'
  | 'Medical Assistance'
  | 'Emotions'
  | 'Emergency'
  | 'Everyday Conversation';

export interface SavedSpeechPhrase {
  id: string;
  text: string;
  category: SpeechBoardCategory;
  isCustom?: boolean;
}

export type HorizontalZone =
  | 'far-left'
  | 'left'
  | 'front'
  | 'right'
  | 'far-right';

export type VerticalZone = 'above' | 'middle' | 'below';

export type ProximityBand = 'near' | 'medium' | 'far';

export type SafetyTier = 'hazard' | 'obstacle' | 'person' | 'context';

export interface RawDetectionBox {
  label: string;
  score: number;
  bbox: [number, number, number, number]; // [x, y, width, height] in pixels
}

export interface SpatialObjectSummary {
  id: string;
  label: string;
  hindiLabel: string;
  hinglishLabel: string;
  confidence: number;
  bbox: [number, number, number, number];
  horizontal: HorizontalZone;
  vertical: VerticalZone;
  proximity: ProximityBand;
  safetyTier: SafetyTier;
  priorityScore: number;
  areaRatio: number;
}

export interface VisionLogEntry {
  id: string;
  kind: 'quick' | 'explore' | 'ocr' | 'safety' | 'ask' | 'local-cv';
  question?: string;
  result: string;
  safetyAlerts?: string[];
  detectedCount?: number;
  timestamp: string;
  language: SpokenLanguage;
}

export interface CaptionEntry {
  id: string;
  text: string;
  language: string;
  matchedPhraseId?: string;
  matchedPhraseLabel?: string;
  timestamp: string;
}

export interface CuratedSignPhrase {
  id: string;
  label: string;
  glossIdsByLang: Record<SignLanguageCode, string[]>;
  matchPatterns: string[];
  explanationByLang: Record<SignLanguageCode, string>;
  category: 'greeting' | 'response' | 'need' | 'question' | 'urgent';
}

export interface ChatSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imagePreview?: string;
  timestamp: string;
  language?: SpokenLanguage;
  searchUsed?: boolean;
  sources?: ChatSource[];
  searchNotice?: string;
}

export interface ChatConversation {
  id: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
}

export interface HindiVoiceDiagnostics {
  hasHindiVoice: boolean;
  hasIndianEnglishVoice: boolean;
  recommendedHindiVoiceName: string | null;
  recommendedIndianEnglishVoiceName: string | null;
  totalVoices: number;
  statusMessage: string;
}
