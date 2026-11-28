import { getHandShape, HANDSHAPES } from './handshapes';
import {
  EXPRESSION_RIG,
  resolveVerifiedSign,
  REST_HEAD_TORSO,
  REST_LEFT_ARM,
  REST_RIGHT_ARM,
  VERIFIED_SIGN_DICTIONARY,
} from './signDictionary';
import type {
  ArmPose,
  CompiledSignSequence,
  FaceRigState,
  FacialExpression,
  FingerPose,
  HandShape,
  HeadTorsoPose,
  RecognizeSignResponse,
  ResolvedAvatarPose,
  SignLanguageCode,
  SignSequenceItem,
} from '../types/communication';

export const TRANSITION_LEAD_SECONDS = 0.2;
export const TRANSITION_GAP_SECONDS = 0.2;
export const TRANSITION_TAIL_SECONDS = 0.42;
export const MIN_RECOGNITION_CONFIDENCE = 0.65;

export interface QuickVisualPhrase {
  id: string;
  label: string;
  iconKey: 'hello' | 'thank_you' | 'help' | 'water' | 'bathroom' | 'doctor' | 'yes' | 'no';
  text: string;
  glossIds: string[];
  grammarNote: string;
}

export const QUICK_VISUAL_PHRASES: QuickVisualPhrase[] = [
  {
    id: 'quick-hello',
    label: 'Hello',
    iconKey: 'hello',
    text: 'Hello! How are you?',
    glossIds: ['HELLO', 'YOU', 'HOW'],
    grammarNote: 'Greeting followed by Topic-Comment WH-question with furrowed brows.',
  },
  {
    id: 'quick-thank-you',
    label: 'Thank you',
    iconKey: 'thank_you',
    text: 'Thank you very much.',
    glossIds: ['THANK_YOU', 'GOOD'],
    grammarNote: 'Warm gratitude expression with affirmative nod.',
  },
  {
    id: 'quick-help',
    label: 'Need help',
    iconKey: 'help',
    text: 'Please help me.',
    glossIds: ['PLEASE', 'HELP', 'I_ME'],
    grammarNote: 'Polite request with supportive upward lift and direct pronoun.',
  },
  {
    id: 'quick-water',
    label: 'Water',
    iconKey: 'water',
    text: 'I need water please.',
    glossIds: ['WATER', 'I_ME', 'NEED', 'PLEASE'],
    grammarNote: 'Topic-first sign order emphasizing WATER.',
  },
  {
    id: 'quick-bathroom',
    label: 'Bathroom',
    iconKey: 'bathroom',
    text: 'Where is the bathroom?',
    glossIds: ['BATHROOM', 'WHERE'],
    grammarNote: 'Topic (BATHROOM) + WH-question (WHERE) with lowered brows.',
  },
  {
    id: 'quick-doctor',
    label: 'Doctor',
    iconKey: 'doctor',
    text: 'I need a doctor.',
    glossIds: ['DOCTOR', 'I_ME', 'NEED'],
    grammarNote: 'Medical topic followed by personal need.',
  },
  {
    id: 'quick-yes',
    label: 'Yes',
    iconKey: 'yes',
    text: 'Yes, I understand.',
    glossIds: ['YES', 'I_ME', 'UNDERSTAND'],
    grammarNote: 'Affirmative nod paired with comprehension sign.',
  },
  {
    id: 'quick-no',
    label: 'Wait / No',
    iconKey: 'no',
    text: 'No, please wait.',
    glossIds: ['NO', 'PLEASE', 'WAIT'],
    grammarNote: 'Negation head shake followed by calm wait cue.',
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function lerpArm(a: ArmPose, b: ArmPose, t: number): ArmPose {
  return {
    shoulderX: lerp(a.shoulderX, b.shoulderX, t),
    shoulderZ: lerp(a.shoulderZ, b.shoulderZ, t),
    shoulderY: lerp(a.shoulderY, b.shoulderY, t),
    elbowFlex: lerp(a.elbowFlex, b.elbowFlex, t),
    forearmTwist: lerp(a.forearmTwist, b.forearmTwist, t),
    wristX: lerp(a.wristX, b.wristX, t),
    wristZ: lerp(a.wristZ, b.wristZ, t),
    wristY: lerp(a.wristY, b.wristY, t),
  };
}

function lerpFinger(a: FingerPose, b: FingerPose, t: number): FingerPose {
  return {
    curl: lerp(a.curl, b.curl, t),
    spread: lerp(a.spread, b.spread, t),
  };
}

function lerpHand(a: HandShape, b: HandShape, t: number): HandShape {
  return {
    thumb: {
      curl: lerp(a.thumb.curl, b.thumb.curl, t),
      spread: lerp(a.thumb.spread, b.thumb.spread, t),
      opposition: lerp(a.thumb.opposition, b.thumb.opposition, t),
    },
    index: lerpFinger(a.index, b.index, t),
    middle: lerpFinger(a.middle, b.middle, t),
    ring: lerpFinger(a.ring, b.ring, t),
    pinky: lerpFinger(a.pinky, b.pinky, t),
  };
}

function lerpHeadTorso(a: HeadTorsoPose, b: HeadTorsoPose, t: number): HeadTorsoPose {
  return {
    headPitch: lerp(a.headPitch, b.headPitch, t),
    headYaw: lerp(a.headYaw, b.headYaw, t),
    headRoll: lerp(a.headRoll, b.headRoll, t),
    torsoLean: lerp(a.torsoLean, b.torsoLean, t),
    torsoYaw: lerp(a.torsoYaw, b.torsoYaw, t),
  };
}

function lerpFace(a: FaceRigState, b: FaceRigState, t: number): FaceRigState {
  return {
    browRaise: lerp(a.browRaise, b.browRaise, t),
    browFurrow: lerp(a.browFurrow, b.browFurrow, t),
    smile: lerp(a.smile, b.smile, t),
    mouthOpen: lerp(a.mouthOpen, b.mouthOpen, t),
    eyeSquint: lerp(a.eyeSquint, b.eyeSquint, t),
  };
}

export function getRestPose(): ResolvedAvatarPose {
  return {
    rightArm: { ...REST_RIGHT_ARM },
    leftArm: { ...REST_LEFT_ARM },
    rightHand: getHandShape('RELAXED'),
    leftHand: getHandShape('RELAXED'),
    headTorso: { ...REST_HEAD_TORSO },
    face: { ...EXPRESSION_RIG.neutral },
    activeGloss: null,
    activeLabel: null,
    activeIndex: -1,
  };
}

/**
 * Strictly validates gloss tokens against the verified sign registry (plus A-Z / 0-5 fingerspelling)
 * and compiles a timed animation sequence with smooth inter-sign transitions.
 */
export function compileSignSequence(
  glossIds: string[],
  originalText: string,
  signLanguage: SignLanguageCode,
  grammarNote = ''
): CompiledSignSequence {
  const items: SignSequenceItem[] = [];
  const unmappedTokens: string[] = [];
  let cursor = TRANSITION_LEAD_SECONDS;

  for (const rawToken of glossIds) {
    const trimmed = String(rawToken || '').trim();
    if (!trimmed) continue;

    // Expand explicit fingerspell word tokens like FS:MAYA -> FS:M, FS:A, FS:Y, FS:A
    if (/^FS:[A-Za-z]{2,16}$/i.test(trimmed)) {
      const letters = trimmed.slice(3).toUpperCase().split('');
      for (const letter of letters) {
        const entry = resolveVerifiedSign(`FS:${letter}`);
        if (entry) {
          items.push({
            id: `${entry.id}-${items.length}`,
            gloss: entry.gloss,
            label: entry.label,
            isFingerspelled: true,
            startTime: cursor,
            endTime: cursor + entry.duration,
            duration: entry.duration,
            entry,
          });
          cursor += entry.duration + 0.12; // faster transition between fingerspelled letters
        }
      }
      continue;
    }

    const entry = resolveVerifiedSign(trimmed);
    if (!entry) {
      unmappedTokens.push(trimmed);
      continue;
    }

    const isFingerspelled = entry.category === 'fingerspell';
    items.push({
      id: `${entry.id}-${items.length}`,
      gloss: entry.gloss,
      label: entry.label,
      isFingerspelled,
      startTime: cursor,
      endTime: cursor + entry.duration,
      duration: entry.duration,
      entry,
    });
    cursor += entry.duration + (isFingerspelled ? 0.12 : TRANSITION_GAP_SECONDS);
  }

  const totalDuration =
    items.length > 0
      ? items[items.length - 1].endTime + TRANSITION_TAIL_SECONDS
      : 0;

  return {
    signLanguage,
    originalText,
    grammarNote,
    items,
    totalDuration,
    unmappedTokens,
  };
}

function resolveKeyframePose(
  entry: SignSequenceItem['entry'],
  kfIndex: number,
  activeIndex: number
): ResolvedAvatarPose {
  const kf = entry.keyframes[kfIndex];
  const expr: FacialExpression = kf.expression ?? entry.expression ?? 'neutral';
  return {
    rightArm: kf.rightArm,
    leftArm: kf.leftArm,
    rightHand: getHandShape(kf.rightHand),
    leftHand: getHandShape(kf.leftHand),
    headTorso: {
      ...REST_HEAD_TORSO,
      ...(kf.headTorso ?? {}),
    },
    face: EXPRESSION_RIG[expr] ?? EXPRESSION_RIG.neutral,
    activeGloss: entry.gloss,
    activeLabel: entry.label,
    activeIndex,
  };
}

function interpolatePose(
  from: ResolvedAvatarPose,
  to: ResolvedAvatarPose,
  rawT: number,
  activeMeta: Pick<ResolvedAvatarPose, 'activeGloss' | 'activeLabel' | 'activeIndex'>
): ResolvedAvatarPose {
  const t = easeInOutCubic(rawT);
  return {
    rightArm: lerpArm(from.rightArm, to.rightArm, t),
    leftArm: lerpArm(from.leftArm, to.leftArm, t),
    rightHand: lerpHand(from.rightHand, to.rightHand, t),
    leftHand: lerpHand(from.leftHand, to.leftHand, t),
    headTorso: lerpHeadTorso(from.headTorso, to.headTorso, t),
    face: lerpFace(from.face, to.face, t),
    activeGloss: activeMeta.activeGloss,
    activeLabel: activeMeta.activeLabel,
    activeIndex: activeMeta.activeIndex,
  };
}

/**
 * Samples the exact upper-body, 10-finger, and facial expression pose at `timeSeconds`
 * across an entire compiled sign sequence, including lead-in, inter-sign co-articulation,
 * and gentle return-to-rest tail.
 */
export function sampleSequenceAtTime(
  sequence: CompiledSignSequence | null,
  timeSeconds: number
): ResolvedAvatarPose {
  const rest = getRestPose();
  if (!sequence || sequence.items.length === 0 || timeSeconds <= 0) {
    return rest;
  }

  const clampedTime = Math.min(timeSeconds, sequence.totalDuration);
  const first = sequence.items[0];

  // Lead-in from neutral rest to first keyframe of first sign
  if (clampedTime < first.startTime) {
    const firstPose = resolveKeyframePose(first.entry, 0, 0);
    const ratio = first.startTime > 0 ? clampedTime / first.startTime : 1;
    return interpolatePose(rest, firstPose, ratio, {
      activeGloss: first.gloss,
      activeLabel: first.label,
      activeIndex: 0,
    });
  }

  for (let i = 0; i < sequence.items.length; i++) {
    const item = sequence.items[i];

    // Inside sign `i`
    if (clampedTime >= item.startTime && clampedTime <= item.endTime) {
      const localT = item.duration > 0 ? (clampedTime - item.startTime) / item.duration : 1;
      const kfs = item.entry.keyframes;

      if (kfs.length === 1) {
        return resolveKeyframePose(item.entry, 0, i);
      }

      for (let k = 0; k < kfs.length - 1; k++) {
        const a = kfs[k];
        const b = kfs[k + 1];
        if (localT >= a.t && localT <= b.t) {
          const span = b.t - a.t;
          const segT = span > 0 ? (localT - a.t) / span : 1;
          const poseA = resolveKeyframePose(item.entry, k, i);
          const poseB = resolveKeyframePose(item.entry, k + 1, i);
          return interpolatePose(poseA, poseB, segT, {
            activeGloss: item.gloss,
            activeLabel: item.label,
            activeIndex: i,
          });
        }
      }

      return resolveKeyframePose(item.entry, kfs.length - 1, i);
    }

    // Smooth co-articulation transition between sign `i` and sign `i + 1`
    const next = sequence.items[i + 1];
    if (next && clampedTime > item.endTime && clampedTime < next.startTime) {
      const gap = next.startTime - item.endTime;
      const gapT = gap > 0 ? (clampedTime - item.endTime) / gap : 1;
      const fromPose = resolveKeyframePose(item.entry, item.entry.keyframes.length - 1, i);
      const toPose = resolveKeyframePose(next.entry, 0, i + 1);
      return interpolatePose(fromPose, toPose, gapT, {
        activeGloss: gapT < 0.5 ? item.gloss : next.gloss,
        activeLabel: gapT < 0.5 ? item.label : next.label,
        activeIndex: gapT < 0.5 ? i : i + 1,
      });
    }
  }

  // Smooth tail return from final sign back to exact neutral idle pose
  if (timeSeconds >= sequence.totalDuration) {
    return rest;
  }
  const last = sequence.items[sequence.items.length - 1];
  const lastPose = resolveKeyframePose(
    last.entry,
    last.entry.keyframes.length - 1,
    sequence.items.length - 1
  );
  const tailSpan = sequence.totalDuration - last.endTime;
  const tailT = tailSpan > 0 ? (clampedTime - last.endTime) / tailSpan : 1;
  return interpolatePose(lastPose, rest, tailT, {
    activeGloss: null,
    activeLabel: null,
    activeIndex: -1,
  });
}

/**
 * Enforces strict accuracy gating on AI sign recognition responses.
 * Never fabricates or passes through low-confidence guesses as valid translations.
 */
export function evaluateRecognitionResult(
  raw: Partial<RecognizeSignResponse>,
  signLanguage: SignLanguageCode
): RecognizeSignResponse {
  const confidence =
    typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
      ? Math.max(0, Math.min(1, raw.confidence))
      : 0;
  const message = typeof raw.message === 'string' ? raw.message.trim() : '';
  const glosses = Array.isArray(raw.glosses)
    ? raw.glosses
        .map((g) => String(g).trim().toUpperCase())
        .filter((g) => g.length > 0)
        .slice(0, 16)
    : [];
  const nonManualCues =
    typeof raw.nonManualCues === 'string' ? raw.nonManualCues.trim() : '';

  const isReliable =
    Boolean(raw.recognized) &&
    confidence >= MIN_RECOGNITION_CONFIDENCE &&
    message.length > 0;

  if (!isReliable) {
    return {
      recognized: false,
      confidence,
      message: '',
      glosses: [],
      nonManualCues,
      retryReason:
        (typeof raw.retryReason === 'string' && raw.retryReason.trim()) ||
        'Gesture was not clear enough to translate reliably. Please keep both hands clearly visible and repeat the sign.',
      signLanguage,
    };
  }

  return {
    recognized: true,
    confidence,
    message,
    glosses,
    nonManualCues,
    signLanguage,
  };
}

/**
 * Validates that every handshape referenced across the entire verified dictionary exists in HANDSHAPES.
 */
export function auditDictionaryIntegrity(): { valid: boolean; missingHandshapes: string[] } {
  const missing: string[] = [];
  for (const entry of Object.values(VERIFIED_SIGN_DICTIONARY)) {
    for (const kf of entry.keyframes) {
      if (!HANDSHAPES[kf.rightHand]) {
        missing.push(`${entry.id}.rightHand:${kf.rightHand}`);
      }
      if (!HANDSHAPES[kf.leftHand]) {
        missing.push(`${entry.id}.leftHand:${kf.leftHand}`);
      }
    }
  }
  return { valid: missing.length === 0, missingHandshapes: missing };
}
