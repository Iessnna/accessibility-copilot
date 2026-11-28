import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyOnboardingIntent,
  CURATED_SIGN_PHRASES,
  findWordIndexAtCharOffset,
  matchCuratedSignPhrase,
  tokenizeForSpeechHighlight,
} from './intentClassifier.ts';
import { resolveVerifiedSign } from '../sign/signDictionary.ts';
import {
  analyzeDetectedObjects,
  buildSceneSignature,
  buildSpokenCvSummary,
  hasSceneChangedSignificantly,
  parseVisionVoiceCommand,
} from '../vision/spatialAnalyzer.ts';
import {
  detectSpeechLocale,
  inspectHindiVoiceSupport,
  selectBestVoice,
  type VoiceLike,
} from '../services/speechService.ts';

test('onboarding intent classifier understands Hinglish, Hindi, and English utterances', () => {
  const blindHi = classifyOnboardingIntent('Mujhe dikhai nahi deta');
  assert.equal(blindHi.profile, 'blind');
  assert.equal(blindHi.route, '/vision');

  const deafEn = classifyOnboardingIntent('I am deaf and use sign language');
  assert.equal(deafEn.profile, 'deaf');
  assert.equal(deafEn.route, '/sign');

  const dysHi = classifyOnboardingIntent('Mujhe padhne mein difficulty hoti hai');
  assert.equal(dysHi.profile, 'dyslexia');
  assert.equal(dysHi.route, '/reading');

  const speechEn = classifyOnboardingIntent('I cannot speak properly');
  assert.equal(speechEn.profile, 'speech');
  assert.equal(speechEn.route, '/speech');

  const unknown = classifyOnboardingIntent('random unrelated weather comment');
  assert.equal(unknown.profile, null);
  assert.equal(unknown.confidence, 0);
});

test('all curated sign phrases map to verified signs across ASL, BSL, and ISL with distinct grammar', () => {
  assert.ok(CURATED_SIGN_PHRASES.length >= 19);
  for (const phrase of CURATED_SIGN_PHRASES) {
    for (const lang of ['ASL', 'BSL', 'ISL'] as const) {
      const glosses = phrase.glossIdsByLang[lang];
      assert.ok(glosses.length > 0, `Empty glosses for ${phrase.id} in ${lang}`);
      for (const g of glosses) {
        assert.ok(
          resolveVerifiedSign(g),
          `Unverified sign gloss "${g}" in curated phrase "${phrase.id}" (${lang})`
        );
      }
      assert.ok(phrase.explanationByLang[lang].startsWith(lang));
    }
  }

  const asl = matchCuratedSignPhrase('I need help right now', 'ASL');
  const bsl = matchCuratedSignPhrase('I need help right now', 'BSL');
  const isl = matchCuratedSignPhrase('I need help right now', 'ISL');
  assert.deepEqual(asl?.glossIds, ['I_ME', 'NEED', 'HELP']);
  assert.deepEqual(bsl?.glossIds, ['HELP', 'I_ME', 'NEED']);
  assert.deepEqual(isl?.glossIds, ['I_ME', 'HELP', 'NEED']);
});

test('speech highlight tokenizer maps SpeechSynthesis charIndex accurately to words', () => {
  const sample = 'Hello friend. Welcome to Accessibility Copilot!';
  const { tokens, sentences } = tokenizeForSpeechHighlight(sample);
  assert.equal(sentences.length, 2);

  const idxHello = findWordIndexAtCharOffset(tokens, 0);
  assert.equal(tokens[idxHello]?.word, 'Hello');

  const welcomeOffset = sample.indexOf('Welcome');
  const idxWelcome = findWordIndexAtCharOffset(tokens, welcomeOffset);
  assert.equal(tokens[idxWelcome]?.word, 'Welcome');
  assert.equal(tokens[idxWelcome]?.sentenceIndex, 1);

  const copilotOffset = sample.indexOf('Copilot');
  const idxCopilot = findWordIndexAtCharOffset(tokens, copilotOffset + 2);
  assert.equal(tokens[idxCopilot]?.word, 'Copilot!');
});

test('CV spatial analyzer ranks nearby hazards ahead of distant objects and avoids invented metric distances', () => {
  const detections = analyzeDetectedObjects(
    [
      { label: 'book', score: 0.85, bbox: [500, 220, 40, 40] },
      { label: 'chair', score: 0.82, bbox: [240, 200, 220, 250] },
      { label: 'car', score: 0.91, bbox: [40, 120, 140, 120] },
      { label: 'bottle', score: 0.2, bbox: [10, 10, 20, 20] }, // below minConfidence
    ],
    640,
    480
  );

  assert.equal(detections.length, 3);
  // Chair directly in front & near or car hazard prioritized above distant book
  assert.notEqual(detections[0].label, 'book');
  const chair = detections.find((d) => d.label === 'chair');
  assert.equal(chair?.horizontal, 'front');
  assert.equal(chair?.proximity, 'near');

  const hinglish = buildSpokenCvSummary(detections, 'hinglish');
  assert.ok(hinglish.text.includes('kursi'));
  assert.ok(!/\b\d+\s*(meters?|metres?|feet|ft|m)\b/i.test(hinglish.text));
  assert.ok(hinglish.alerts.length >= 1);

  const sig1 = buildSceneSignature(detections);
  assert.equal(hasSceneChangedSignificantly(sig1, sig1, 2), false);
  assert.equal(hasSceneChangedSignificantly(sig1, 'EMPTY', 2), true);
});

test('Vision voice command parser handles Hindi, Hinglish, and English commands plus open-ended questions', () => {
  assert.equal(parseVisionVoiceCommand('Mere saamne kya hai?').type, 'quick_describe');
  assert.equal(parseVisionVoiceCommand('Aas paas kya ho raha hai?').type, 'explore');
  assert.equal(parseVisionVoiceCommand('Left side mein kya hai?').type, 'side_query');
  assert.equal(parseVisionVoiceCommand('Kya mere saamne koi obstacle hai?').type, 'safety_check');
  assert.equal(parseVisionVoiceCommand('Is board par kya likha hai?').type, 'read_text');
  assert.equal(parseVisionVoiceCommand('Dobara batao').type, 'repeat');
  assert.equal(parseVisionVoiceCommand('Ruk jao').type, 'stop_speaking');
  assert.equal(parseVisionVoiceCommand('Camera band karo').type, 'stop_camera');

  const openQ = parseVisionVoiceCommand('What color is the shirt the person is wearing?');
  assert.equal(openQ.type, 'ask_question');
});

test('Natural Hindi/Hinglish voice selector prefers hi-IN Indian voices and never silently mistakes US English for Hindi', () => {
  assert.equal(detectSpeechLocale('Aapke baayi taraf ek kursi rakhi hui hai', 'hinglish').targetLocale, 'hi-IN');
  assert.equal(detectSpeechLocale('नमस्ते, आपको कैसी मदद चाहिए?', 'english').targetLocale, 'hi-IN');

  const mixedVoices: VoiceLike[] = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'samantha' },
    { name: 'Google US English', lang: 'en-US', voiceURI: 'gus' },
    { name: 'Google हिन्दी', lang: 'hi-IN', voiceURI: 'ghi' },
    { name: 'Microsoft Neerja Online', lang: 'en-IN', voiceURI: 'neerja' },
  ];

  const pickedHi = selectBestVoice(mixedVoices, 'hinglish', 'Aapke saamne ek vyakti khada hai');
  assert.equal(pickedHi.voice?.voiceURI, 'ghi');
  assert.equal(pickedHi.hasNativeMatch, true);
  assert.equal(pickedHi.warningMessage, null);

  // When hi-IN is NOT installed, refuse to select en-US Samantha silently and emit honest notice
  const usOnlyVoices: VoiceLike[] = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'samantha' },
  ];
  const fallbackHi = selectBestVoice(usOnlyVoices, 'hindi', 'नमस्ते');
  assert.equal(fallbackHi.voice, null);
  assert.equal(fallbackHi.hasNativeMatch, false);
  assert.ok(fallbackHi.warningMessage && fallbackHi.warningMessage.includes('hi-IN'));

  const diag = inspectHindiVoiceSupport(mixedVoices);
  assert.equal(diag.hasHindiVoice, true);
  assert.equal(diag.recommendedHindiVoiceName, 'Google हिन्दी');
});
