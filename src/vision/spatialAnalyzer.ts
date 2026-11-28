import type {
  HorizontalZone,
  ProximityBand,
  RawDetectionBox,
  SafetyTier,
  SpatialObjectSummary,
  SpokenLanguage,
  VerticalZone,
} from '../types/platform';

const LABEL_TRANSLATIONS: Record<string, { hindi: string; hinglish: string }> = {
  person: { hindi: 'व्यक्ति', hinglish: 'vyakti' },
  bicycle: { hindi: 'साइकिल', hinglish: 'bicycle' },
  car: { hindi: 'कार', hinglish: 'car' },
  motorcycle: { hindi: 'मोटरसाइकिल', hinglish: 'motorcycle' },
  bus: { hindi: 'बस', hinglish: 'bus' },
  truck: { hindi: 'ट्रक', hinglish: 'truck' },
  'traffic light': { hindi: 'ट्रैफिक लाइट', hinglish: 'traffic light' },
  'stop sign': { hindi: 'स्टॉप साइन', hinglish: 'stop sign' },
  bench: { hindi: 'बेंच', hinglish: 'bench' },
  dog: { hindi: 'कुत्ता', hinglish: 'dog' },
  cat: { hindi: 'बिल्ली', hinglish: 'cat' },
  backpack: { hindi: 'बैग', hinglish: 'bag' },
  umbrella: { hindi: 'छाता', hinglish: 'chhata' },
  handbag: { hindi: 'हैंडबैग', hinglish: 'handbag' },
  suitcase: { hindi: 'सूटकेस', hinglish: 'suitcase' },
  chair: { hindi: 'कुर्सी', hinglish: 'kursi' },
  couch: { hindi: 'सोफा', hinglish: 'sofa' },
  'potted plant': { hindi: 'गमला', hinglish: 'plant' },
  bed: { hindi: 'बिस्तर', hinglish: 'bed' },
  'dining table': { hindi: 'मेज़', hinglish: 'table' },
  tv: { hindi: 'टीवी स्क्रीन', hinglish: 'TV screen' },
  laptop: { hindi: 'लैपटॉप', hinglish: 'laptop' },
  'cell phone': { hindi: 'मोबाइल फोन', hinglish: 'mobile phone' },
  book: { hindi: 'किताब', hinglish: 'kitaab' },
  bottle: { hindi: 'बोतल', hinglish: 'bottle' },
  cup: { hindi: 'कप', hinglish: 'cup' },
  'fire hydrant': { hindi: 'फायर हाइड्रेंट', hinglish: 'fire hydrant' },
  'parking meter': { hindi: 'पार्किंग मीटर', hinglish: 'parking meter' },
  stairs: { hindi: 'सीढ़ियां', hinglish: 'seedhiyan' },
  door: { hindi: 'दरवाज़ा', hinglish: 'darwaza' },
};

const HAZARD_CLASSES = new Set([
  'car',
  'motorcycle',
  'bus',
  'truck',
  'bicycle',
  'traffic light',
  'stop sign',
  'fire hydrant',
  'stairs',
]);

const OBSTACLE_CLASSES = new Set([
  'chair',
  'dining table',
  'couch',
  'bench',
  'suitcase',
  'backpack',
  'potted plant',
  'bed',
  'dog',
  'cat',
  'door',
]);

export function classifySafetyTier(label: string): SafetyTier {
  const norm = label.toLowerCase().trim();
  if (HAZARD_CLASSES.has(norm)) return 'hazard';
  if (OBSTACLE_CLASSES.has(norm)) return 'obstacle';
  if (norm === 'person') return 'person';
  return 'context';
}

/**
 * Computes honest relative horizontal position, vertical zone, and approximate
 * visual proximity from normalized 2D bounding-box geometry.
 * Never fabricates calibrated metric distances in metres or feet.
 */
export function analyzeDetectedObjects(
  detections: RawDetectionBox[],
  frameWidth: number,
  frameHeight: number,
  minConfidence = 0.42
): SpatialObjectSummary[] {
  const safeW = Math.max(1, frameWidth);
  const safeH = Math.max(1, frameHeight);
  const frameArea = safeW * safeH;

  const summaries: SpatialObjectSummary[] = [];

  detections.forEach((det, idx) => {
    if (!det || det.score < minConfidence) return;
    const [x, y, w, h] = det.bbox;
    if (w <= 0 || h <= 0) return;

    const cx = (x + w / 2) / safeW;
    const cy = (y + h / 2) / safeH;
    const bottomY = (y + h) / safeH;
    const areaRatio = Math.min(1, (w * h) / frameArea);

    let horizontal: HorizontalZone = 'front';
    if (cx < 0.22) horizontal = 'far-left';
    else if (cx < 0.39) horizontal = 'left';
    else if (cx <= 0.61) horizontal = 'front';
    else if (cx <= 0.78) horizontal = 'right';
    else horizontal = 'far-right';

    let vertical: VerticalZone = 'middle';
    if (cy < 0.3) vertical = 'above';
    else if (cy > 0.72) vertical = 'below';

    // Approximate relative distance band using area ratio & lower ground plane cue
    let proximity: ProximityBand = 'far';
    if (areaRatio >= 0.17 || (areaRatio >= 0.09 && bottomY >= 0.82)) {
      proximity = 'near';
    } else if (areaRatio >= 0.045 || bottomY >= 0.68) {
      proximity = 'medium';
    }

    const normLabel = det.label.toLowerCase().trim();
    const translated = LABEL_TRANSLATIONS[normLabel] ?? {
      hindi: normLabel,
      hinglish: normLabel,
    };

    const safetyTier = classifySafetyTier(normLabel);
    const tierWeight =
      safetyTier === 'hazard'
        ? 45
        : safetyTier === 'obstacle'
          ? 32
          : safetyTier === 'person'
            ? 24
            : 10;
    const proxWeight = proximity === 'near' ? 35 : proximity === 'medium' ? 18 : 6;
    const frontWeight = horizontal === 'front' ? 18 : horizontal === 'left' || horizontal === 'right' ? 9 : 4;

    summaries.push({
      id: `${normLabel}-${idx}`,
      label: normLabel,
      hindiLabel: translated.hindi,
      hinglishLabel: translated.hinglish,
      confidence: Math.round(det.score * 100) / 100,
      bbox: det.bbox,
      horizontal,
      vertical,
      proximity,
      safetyTier,
      priorityScore: tierWeight + proxWeight + frontWeight + Math.round(det.score * 10),
      areaRatio: Math.round(areaRatio * 1000) / 1000,
    });
  });

  return summaries.sort((a, b) => b.priorityScore - a.priorityScore);
}

function positionPhrase(
  horizontal: HorizontalZone,
  vertical: VerticalZone,
  lang: SpokenLanguage
): string {
  const verticalSuffix =
    vertical === 'above'
      ? lang === 'hindi'
        ? ' ऊपर की तरफ'
        : lang === 'hinglish'
          ? ' upar ki taraf'
          : ' above'
      : vertical === 'below'
        ? lang === 'hindi'
          ? ' नीचे ज़मीन के पास'
          : lang === 'hinglish'
            ? ' neeche zameen ke paas'
            : ' low near the ground'
        : '';

  if (lang === 'hindi') {
    const map: Record<HorizontalZone, string> = {
      'far-left': 'आपके बाईं तरफ',
      left: 'आपके हल्का बाईं तरफ',
      front: 'आपके बिल्कुल सामने',
      right: 'आपके हल्का दाईं तरफ',
      'far-right': 'आपके दाईं तरफ',
    };
    return `${map[horizontal]}${verticalSuffix}`;
  }

  if (lang === 'hinglish') {
    const map: Record<HorizontalZone, string> = {
      'far-left': 'Aapke baayi taraf',
      left: 'Aapke halka left side mein',
      front: 'Aapke bilkul saamne',
      right: 'Aapke halka right side mein',
      'far-right': 'Aapke daayi taraf',
    };
    return `${map[horizontal]}${verticalSuffix}`;
  }

  const map: Record<HorizontalZone, string> = {
    'far-left': 'On your left',
    left: 'Slightly to your left',
    front: 'Directly in front of you',
    right: 'Slightly to your right',
    'far-right': 'On your right',
  };
  return `${map[horizontal]}${verticalSuffix}`;
}

function proximityPhrase(prox: ProximityBand, lang: SpokenLanguage): string {
  if (lang === 'hindi') {
    if (prox === 'near') return 'काफी नज़दीक';
    if (prox === 'medium') return 'थोड़ी दूरी पर';
    return 'आगे दूर';
  }
  if (lang === 'hinglish') {
    if (prox === 'near') return 'kaafi nazdeek';
    if (prox === 'medium') return 'thodi door';
    return 'aage door';
  }
  if (prox === 'near') return 'very close';
  if (prox === 'medium') return 'at medium distance';
  return 'farther ahead';
}

/**
 * Generates concise, natural, safety-prioritized spoken guidance directly from
 * local computer-vision detections (used for low-latency Continuous Assistance
 * and as structured grounding context passed to Gemini).
 */
export function buildSpokenCvSummary(
  objects: SpatialObjectSummary[],
  language: SpokenLanguage,
  options?: { safetyOnly?: boolean; filterSide?: 'left' | 'right' | 'front' }
): { text: string; alerts: string[] } {
  let filtered = objects;
  if (options?.filterSide === 'left') {
    filtered = objects.filter((o) => o.horizontal === 'left' || o.horizontal === 'far-left');
  } else if (options?.filterSide === 'right') {
    filtered = objects.filter((o) => o.horizontal === 'right' || o.horizontal === 'far-right');
  } else if (options?.filterSide === 'front') {
    filtered = objects.filter((o) => o.horizontal === 'front');
  }

  if (options?.safetyOnly) {
    filtered = filtered.filter(
      (o) => o.safetyTier === 'hazard' || o.safetyTier === 'obstacle' || o.proximity === 'near'
    );
  }

  if (filtered.length === 0) {
    if (language === 'hindi') {
      return {
        text: 'अभी कैमरे में कोई स्पष्ट वस्तु या बाधा नहीं दिख रही है। कृपया कैमरा धीरे-धीरे घुमाएं।',
        alerts: [],
      };
    }
    if (language === 'hinglish') {
      return {
        text: 'Abhi camera mein koi clear object ya obstacle nahi dikh raha hai. Kripya camera dheere se ghumayein.',
        alerts: [],
      };
    }
    return {
      text: 'No clear objects or obstacles are detected in this view right now. Pan the camera slowly or check lighting.',
      alerts: [],
    };
  }

  const top = filtered.slice(0, 3);
  const alerts: string[] = [];
  const sentences: string[] = [];

  for (const item of top) {
    const pos = positionPhrase(item.horizontal, item.vertical, language);
    const prox = proximityPhrase(item.proximity, language);
    const isUrgent =
      (item.safetyTier === 'hazard' || item.safetyTier === 'obstacle') &&
      (item.proximity === 'near' || item.horizontal === 'front');

    let line = '';
    if (language === 'hindi') {
      const prefix = isUrgent ? 'सावधान! ' : '';
      line = `${prefix}${pos} ${prox} एक ${item.hindiLabel} दिख रहा है।`;
    } else if (language === 'hinglish') {
      const prefix = isUrgent ? 'Saavdhaan! ' : '';
      line = `${prefix}${pos} ${prox} ek ${item.hinglishLabel} dikh raha hai.`;
    } else {
      const prefix = isUrgent ? 'Caution: ' : '';
      line = `${prefix}${pos}, ${prox}, there appears to be a ${item.label}.`;
    }
    sentences.push(line);
    if (isUrgent) {
      alerts.push(line);
    }
  }

  return {
    text: sentences.join(' '),
    alerts,
  };
}

/**
 * Formats detected CV objects into compact structured context for Gemini
 * multimodal reasoning so Gemini fuses local CV geometry with holistic scene semantics.
 */
export function formatDetectionsForPrompt(objects: SpatialObjectSummary[]): string {
  if (objects.length === 0) {
    return 'Local COCO-SSD object detector found no high-confidence standard objects in this frame.';
  }
  return objects
    .slice(0, 8)
    .map(
      (o) =>
        `- ${o.label} (position: ${o.horizontal}/${o.vertical}, approx distance: ${o.proximity}, tier: ${o.safetyTier}, confidence: ${Math.round(o.confidence * 100)}%)`
    )
    .join('\n');
}

/**
 * Builds a stable scene signature for frame deduplication in Continuous Assistance.
 */
export function buildSceneSignature(objects: SpatialObjectSummary[]): string {
  if (objects.length === 0) return 'EMPTY';
  return objects
    .slice(0, 4)
    .map((o) => `${o.label}:${o.horizontal}:${o.proximity}`)
    .join('|');
}

export function hasSceneChangedSignificantly(
  prevSignature: string,
  nextSignature: string,
  motionDelta: number
): boolean {
  if (!prevSignature) return true;
  if (prevSignature !== nextSignature) return true;
  return motionDelta >= 16;
}

export type VisionVoiceCommandAction =
  | { type: 'quick_describe' }
  | { type: 'explore' }
  | { type: 'read_text' }
  | { type: 'safety_check' }
  | { type: 'side_query'; side: 'left' | 'right' | 'front'; rawQuestion: string }
  | { type: 'repeat' }
  | { type: 'stop_speaking' }
  | { type: 'stop_camera' }
  | { type: 'ask_question'; question: string };

/**
 * Parses natural Hindi (Devanagari & Roman), Hinglish, and English voice commands
 * for Vision Assistant without restricting the user to a closed command list.
 */
export function parseVisionVoiceCommand(utterance: string): VisionVoiceCommandAction {
  const raw = utterance.trim();
  const lower = raw.toLowerCase();

  if (/(camera\s*band|band\s*karo\s*camera|stop\s*camera|turn\s*off\s*camera|कैमरा\s*बंद)/.test(lower)) {
    return { type: 'stop_camera' };
  }
  if (/(ruk\s*jao|chup|stop\s*speaking|quiet|pause|रुक\s*जाओ|चुप)/.test(lower)) {
    return { type: 'stop_speaking' };
  }
  if (/(dobara\s*batao|phir\s*se\s*batao|repeat|say\s*again|दोबारा\s*बताओ|फिर\s*से)/.test(lower)) {
    return { type: 'repeat' };
  }
  if (
    /(kya\s*likha|board\s*par|padh\s*kar|read\s*(the\s*)?(text|sign|board|label|menu)|ocr|क्या\s*लिखा|पढ़कर)/.test(
      lower
    )
  ) {
    return { type: 'read_text' };
  }
  if (
    /(obstacle|khatra|safe|raasta\s*saaf|seedhi|stairs|danger|block|बाधा|खतरा|सुरक्षित)/.test(
      lower
    )
  ) {
    return { type: 'safety_check' };
  }
  if (/(left\s*side|baayi|baayein|left\s*mein|बाईं|बाएं)/.test(lower)) {
    return { type: 'side_query', side: 'left', rawQuestion: raw };
  }
  if (/(right\s*side|daayi|daayein|right\s*mein|दाईं|दाएं)/.test(lower)) {
    return { type: 'side_query', side: 'right', rawQuestion: raw };
  }
  if (/(aas\s*paas|detail|explore|poora\s*batao|around\s*me|आस\s*पास|विस्तार)/.test(lower)) {
    return { type: 'explore' };
  }
  if (
    /(mere\s*saamne\s*kya|saamne\s*kya\s*hai|what('?s|\s+is)\s+in\s+front|describe|मेरे\s*सामने\s*क्या)/.test(
      lower
    )
  ) {
    return { type: 'quick_describe' };
  }

  return { type: 'ask_question', question: raw };
}
