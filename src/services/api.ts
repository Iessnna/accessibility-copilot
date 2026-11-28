import type {
  RecognizeSignResponse,
  SignLanguageCode,
  TranslateSignResponse,
} from '../types/communication';
import type {
  AccessibilityProfile,
  SpokenLanguage,
  VisionMode,
} from '../types/platform';

export interface ServerHealth {
  ok: boolean;
  geminiConfigured: boolean;
  supportedLanguages: SignLanguageCode[];
  supportedSpokenLanguages: SpokenLanguage[];
  verifiedSignCount: number;
}

async function postJson<T>(
  url: string,
  payload: unknown,
  fallbackError: string,
  signal?: AbortSignal
): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      typeof data?.error === 'string' && data.error.trim()
        ? data.error
        : fallbackError
    );
  }
  return data as T;
}

export async function fetchServerHealth(): Promise<ServerHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error('Could not reach Accessibility Copilot server.');
  }
  return (await res.json()) as ServerHealth;
}

/* ---------- Vision Assistant APIs ---------- */

export interface DescribeSceneResponse {
  description: string;
  safetyAlerts: string[];
  uncertainNote?: string;
  language: SpokenLanguage;
}

export function describeScene(
  image: string,
  language: SpokenLanguage,
  options?: {
    mode?: Exclude<VisionMode, 'ocr'>;
    cvContext?: string;
    isLowLight?: boolean;
    signal?: AbortSignal;
  }
): Promise<DescribeSceneResponse> {
  return postJson<DescribeSceneResponse>(
    '/api/describe',
    {
      image,
      language,
      mode: options?.mode ?? 'quick',
      cvContext: options?.cvContext ?? '',
      isLowLight: Boolean(options?.isLowLight),
    },
    'Could not describe the surroundings right now.',
    options?.signal
  );
}

export interface AskSceneResponse {
  answer: string;
  grounded: boolean;
  language: SpokenLanguage;
}

export function askAboutScene(
  image: string,
  question: string,
  language: SpokenLanguage,
  signal?: AbortSignal
): Promise<AskSceneResponse> {
  return postJson<AskSceneResponse>(
    '/api/ask',
    { image, question, language },
    'Could not answer your visual question right now.',
    signal
  );
}

export interface OcrResponse {
  text: string;
  detectedLanguages?: string[];
  language: SpokenLanguage;
}

export function extractTextOcr(
  image: string,
  language: SpokenLanguage,
  signal?: AbortSignal
): Promise<OcrResponse> {
  return postJson<OcrResponse>(
    '/api/ocr',
    { image, language },
    'Could not extract text from this image.',
    signal
  );
}

/* ---------- Universal AI Chatbot API ---------- */

export interface UniversalChatRequest {
  message: string;
  language: SpokenLanguage;
  profile: AccessibilityProfile | null;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  image?: string;
  enableSearch?: boolean;
}

export interface UniversalChatSource {
  title: string;
  uri: string;
}

export interface UniversalChatResponse {
  reply: string;
  language: SpokenLanguage;
  profile: string;
  searchUsed?: boolean;
  sources?: UniversalChatSource[];
  searchQueries?: string[];
  searchNotice?: string;
}

export function sendUniversalChat(
  payload: UniversalChatRequest,
  signal?: AbortSignal
): Promise<UniversalChatResponse> {
  return postJson<UniversalChatResponse>(
    '/api/chat',
    {
      message: payload.message,
      language: payload.language,
      profile: payload.profile ?? 'other',
      history: payload.history,
      image: payload.image,
      enableSearch: payload.enableSearch ?? true,
    },
    'Universal AI Chatbot could not respond right now.',
    signal
  );
}

/* ---------- Reading Assistant APIs ---------- */

export interface SimplifyTextResponse {
  simplified: string;
  level: 'easy' | 'medium';
  difficultWords: Array<{ word: string; meaning: string }>;
  language: SpokenLanguage;
}

export function simplifyText(
  text: string,
  level: 'easy' | 'medium',
  language: SpokenLanguage,
  signal?: AbortSignal
): Promise<SimplifyTextResponse> {
  return postJson<SimplifyTextResponse>(
    '/api/simplify',
    { text, level, language },
    'Could not simplify the text right now.',
    signal
  );
}

export interface SummarizeTextResponse {
  summary: string;
  bullets: string[];
  language: SpokenLanguage;
}

export function summarizeText(
  text: string,
  language: SpokenLanguage,
  signal?: AbortSignal
): Promise<SummarizeTextResponse> {
  return postJson<SummarizeTextResponse>(
    '/api/summarize',
    { text, language },
    'Could not summarize the text right now.',
    signal
  );
}

export interface DefineWordResponse {
  word: string;
  simpleDefinition: string;
  example: string;
}

export function defineWord(
  word: string,
  context: string,
  language: SpokenLanguage,
  signal?: AbortSignal
): Promise<DefineWordResponse> {
  return postJson<DefineWordResponse>(
    '/api/reading/define',
    { word, context, language },
    'Could not look up this word right now.',
    signal
  );
}

/* ---------- Sign Communication & 3D Avatar APIs ---------- */

export function translateTextToSign(
  text: string,
  signLanguage: SignLanguageCode,
  signal?: AbortSignal
): Promise<TranslateSignResponse> {
  return postJson<TranslateSignResponse>(
    '/api/sign/translate-text',
    { text, signLanguage },
    'Unable to translate message into sign language.',
    signal
  );
}

export function recognizeSignFrames(
  frames: string[],
  signLanguage: SignLanguageCode,
  recentMessages: string[] = [],
  signal?: AbortSignal
): Promise<RecognizeSignResponse> {
  return postJson<RecognizeSignResponse>(
    '/api/sign/recognize',
    { frames, signLanguage, recentMessages },
    'Unable to analyze sign gesture right now.',
    signal
  );
}

export interface SignPhrasesResponse {
  signLanguage: SignLanguageCode;
  vocabularyCount: number;
  limitationNote: string;
  phrases: Array<{
    id: string;
    label: string;
    english?: string;
    hindi?: string;
    hinglish?: string;
    glossIds: string[];
    explanation: string;
    category: string;
    verified?: boolean;
    emergency?: boolean;
  }>;
}

export function fetchVerifiedSignPhrases(
  signLanguage: SignLanguageCode,
  signal?: AbortSignal
): Promise<SignPhrasesResponse> {
  return postJson<SignPhrasesResponse>(
    '/api/sign/phrases',
    { signLanguage },
    'Unable to load verified sign phrases.',
    signal
  );
}

/* ---------- Speech / Onboarding Intent API ---------- */

export interface SpeechUnderstandResponse {
  profile: 'blind' | 'deaf' | 'dyslexia' | 'speech' | 'multiple' | 'other' | null;
  confidence: number;
  reply: string;
  suggestedRoute: string;
}

export function understandSpokenIntent(
  text: string,
  language: SpokenLanguage,
  signal?: AbortSignal
): Promise<SpeechUnderstandResponse> {
  return postJson<SpeechUnderstandResponse>(
    '/api/speech/understand',
    { text, language },
    'Could not understand the voice request.',
    signal
  );
}

/* ---------- Neural Text-to-Speech API (Backend Gemini TTS) ---------- */

export interface NeuralTtsResponse {
  audioBase64: string;
  mimeType: string;
  voiceName: string;
  language: SpokenLanguage;
  cached?: boolean;
}

export function requestNeuralTts(
  text: string,
  language: SpokenLanguage,
  voiceName: string = 'Kore',
  signal?: AbortSignal
): Promise<NeuralTtsResponse> {
  return postJson<NeuralTtsResponse>(
    '/api/tts',
    { text, language, voiceName },
    'Could not generate natural spoken audio right now.',
    signal
  );
}

