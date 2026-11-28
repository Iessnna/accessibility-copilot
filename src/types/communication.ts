export type SignLanguageCode = 'ASL' | 'ISL' | 'BSL';

export type CommunicationDirection = 'A_TO_B' | 'B_TO_A';

export type FacialExpression =
  | 'neutral'
  | 'smile'
  | 'question_wh'
  | 'question_yn'
  | 'empathetic'
  | 'urgent'
  | 'negation';

export interface FingerPose {
  /** 0 = fully straight, 1 = fully curled into fist */
  curl: number;
  /** -1 = adducted tight, 0 = neutral, 1 = spread wide */
  spread: number;
}

export interface HandShape {
  thumb: FingerPose & {
    /** 0 = beside palm, 1 = opposed across palm */
    opposition: number;
  };
  index: FingerPose;
  middle: FingerPose;
  ring: FingerPose;
  pinky: FingerPose;
}

export interface ArmPose {
  /** Shoulder flexion/extension (rad): negative brings arm forward/up */
  shoulderX: number;
  /** Shoulder abduction/adduction (rad): positive lifts arm away from torso (mirrored for left) */
  shoulderZ: number;
  /** Shoulder internal/external rotation (rad) */
  shoulderY: number;
  /** Elbow bend (rad): 0 = straight, positive = flexed up toward chest/face (0..2.4) */
  elbowFlex: number;
  /** Forearm pronation/supination (rad): 0 = thumb up/neutral, +PI/2 = palm down, -PI/2 = palm up */
  forearmTwist: number;
  /** Wrist flexion/extension (rad) */
  wristX: number;
  /** Wrist ulnar/radial tilt (rad) */
  wristZ: number;
  /** Wrist yaw orientation (rad) */
  wristY: number;
}

export interface HeadTorsoPose {
  headPitch: number; // + nod down, - tilt up
  headYaw: number; // + turn right, - turn left
  headRoll: number; // + tilt right ear down
  torsoLean: number; // + lean forward slightly
  torsoYaw: number; // slight turn
}

export interface FaceRigState {
  browRaise: number; // -1 furrowed, 0 neutral, +1 raised
  browFurrow: number; // 0..1 inward knit
  smile: number; // -1 frown, 0 neutral, +1 warm smile
  mouthOpen: number; // 0..1
  eyeSquint: number; // 0..1
}

export interface AvatarKeyframe {
  /** Normalized progress 0..1 within this sign */
  t: number;
  rightArm: ArmPose;
  leftArm: ArmPose;
  rightHand: string; // key into HANDSHAPES
  leftHand: string; // key into HANDSHAPES
  headTorso?: Partial<HeadTorsoPose>;
  expression?: FacialExpression;
}

export interface ResolvedAvatarPose {
  rightArm: ArmPose;
  leftArm: ArmPose;
  rightHand: HandShape;
  leftHand: HandShape;
  headTorso: HeadTorsoPose;
  face: FaceRigState;
  activeGloss: string | null;
  activeLabel: string | null;
  activeIndex: number;
}

export interface VerifiedSignEntry {
  id: string;
  gloss: string;
  label: string;
  category:
    | 'greeting'
    | 'pronoun'
    | 'question'
    | 'response'
    | 'essential'
    | 'action'
    | 'time'
    | 'place'
    | 'people'
    | 'emotion'
    | 'fingerspell';
  duration: number; // seconds at 1.0x speed
  expression: FacialExpression;
  keyframes: AvatarKeyframe[];
  /** Brief anatomical verification note */
  description: string;
  /** Supported sign languages (all verified core signs work across ASL/ISL/BSL or specify notes) */
  languages: SignLanguageCode[];
}

export interface SignSequenceItem {
  id: string;
  gloss: string;
  label: string;
  isFingerspelled: boolean;
  startTime: number;
  endTime: number;
  duration: number;
  entry: VerifiedSignEntry;
}

export interface CompiledSignSequence {
  signLanguage: SignLanguageCode;
  originalText: string;
  grammarNote: string;
  items: SignSequenceItem[];
  totalDuration: number;
  unmappedTokens: string[];
}

export type PlaybackStatus = 'idle' | 'playing' | 'paused' | 'completed';

export interface TranslateSignResponse {
  signLanguage: SignLanguageCode;
  originalText: string;
  glossIds: string[];
  grammarNote: string;
  semanticSummary?: string;
  unsupportedConcepts?: string[];
  nonManualMarker: FacialExpression;
  source: 'gemini' | 'verified-direct';
}

export interface RecognizeSignResponse {
  recognized: boolean;
  confidence: number;
  message: string;
  glosses: string[];
  nonManualCues: string;
  retryReason?: string;
  signLanguage: SignLanguageCode;
}

export type MessageStatus = 'translating' | 'ready' | 'unrecognized' | 'error';

export interface ConversationMessage {
  id: string;
  direction: CommunicationDirection;
  speaker: 'Person A' | 'Person B';
  text: string;
  signLanguage: SignLanguageCode;
  glossIds?: string[];
  grammarNote?: string;
  nonManualCues?: string;
  confidence?: number;
  status: MessageStatus;
  retryReason?: string;
  timestamp: string;
}
