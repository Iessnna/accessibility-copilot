import { translateTextToSign } from './api';
import { compileSignSequence } from '../sign/signEngine';
import { matchCuratedSignPhrase } from '../utils/intentClassifier';
import type {
  CompiledSignSequence,
  SignLanguageCode,
  TranslateSignResponse,
} from '../types/communication';

export interface UnifiedSignTranslationResult {
  sequence: CompiledSignSequence;
  response: TranslateSignResponse;
  unsupportedConcepts: string[];
  semanticSummary: string;
  usedFallbackNotice?: string;
}

/**
 * Shared Free-Form Text/Speech -> Sign Language Translation Service.
 * Used across Universal AI Chatbot ("Show in Sign Language"), Free-Form Sign Communication,
 * Two-Way Sign Bridge, and 3D Avatar Studio so sign translation logic is never duplicated.
 *
 * Pipeline:
 * 1) Full-sentence semantic & grammatical translation via server-side Gemini (/api/sign/translate-text)
 *    for ANY arbitrary English, Hindi, or Hinglish sentence.
 * 2) Compiles ONLY verified dictionary entries + explicit A-Z fingerspelling (never fabricates signs).
 * 3) If an exact curated phrase matches and the server is offline/unconfigured, allows honest
 *    curated verified playback while reporting the network/API limitation clearly.
 */
export async function translateSentenceToVerifiedSign(
  sentence: string,
  signLanguage: SignLanguageCode,
  signal?: AbortSignal
): Promise<UnifiedSignTranslationResult> {
  const clean = sentence.trim();
  if (!clean) {
    throw new Error('Please enter or speak a sentence to translate into sign language.');
  }

  try {
    const res = await translateTextToSign(clean, signLanguage, signal);
    const sequence = compileSignSequence(
      res.glossIds,
      clean,
      signLanguage,
      res.grammarNote
    );

    const unsupported = Array.from(
      new Set([
        ...(res.unsupportedConcepts ?? []),
        ...sequence.unmappedTokens,
      ])
    );

    return {
      sequence,
      response: res,
      unsupportedConcepts: unsupported,
      semanticSummary: res.semanticSummary || clean,
    };
  } catch (err) {
    // Only use exact curated verified match if server is unreachable, and surface honest notice
    const exactCurated = matchCuratedSignPhrase(clean, signLanguage);
    if (exactCurated && clean.length <= 42) {
      const sequence = compileSignSequence(
        exactCurated.glossIds,
        clean,
        signLanguage,
        exactCurated.explanation
      );
      return {
        sequence,
        response: {
          signLanguage,
          originalText: clean,
          glossIds: exactCurated.glossIds,
          grammarNote: exactCurated.explanation,
          semanticSummary: exactCurated.phrase.label,
          unsupportedConcepts: [],
          nonManualMarker: 'neutral',
          source: 'verified-direct',
        },
        unsupportedConcepts: [],
        semanticSummary: exactCurated.phrase.label,
        usedFallbackNotice:
          'Live AI translator was unavailable, so the exact verified starter phrase was played.',
      };
    }

    throw err instanceof Error
      ? err
      : new Error('Unable to translate this sentence into sign language right now.');
  }
}

const PENDING_SIGN_STORAGE_KEY = 'accessibility_copilot_pending_sign_text_v1';
const PENDING_READING_STORAGE_KEY = 'accessibility_copilot_pending_reading_text_v1';

export function queueTextForSignAvatar(text: string): void {
  try {
    window.sessionStorage.setItem(PENDING_SIGN_STORAGE_KEY, text.trim());
  } catch {
    // Ignore storage errors
  }
}

export function consumeQueuedSignText(): string | null {
  try {
    const val = window.sessionStorage.getItem(PENDING_SIGN_STORAGE_KEY);
    if (val) {
      window.sessionStorage.removeItem(PENDING_SIGN_STORAGE_KEY);
      return val;
    }
  } catch {
    // Ignore
  }
  return null;
}

export function queueTextForReadingAssistant(text: string): void {
  try {
    window.sessionStorage.setItem(PENDING_READING_STORAGE_KEY, text.trim());
  } catch {
    // Ignore
  }
}

export function consumeQueuedReadingText(): string | null {
  try {
    const val = window.sessionStorage.getItem(PENDING_READING_STORAGE_KEY);
    if (val) {
      window.sessionStorage.removeItem(PENDING_READING_STORAGE_KEY);
      return val;
    }
  } catch {
    // Ignore
  }
  return null;
}
