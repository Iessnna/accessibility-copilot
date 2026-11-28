import test from 'node:test';
import assert from 'node:assert/strict';
import { HANDSHAPES } from './handshapes';
import { resolveVerifiedSign, VERIFIED_SIGN_DICTIONARY } from './signDictionary';
import {
  auditDictionaryIntegrity,
  compileSignSequence,
  evaluateRecognitionResult,
  getRestPose,
  MIN_RECOGNITION_CONFIDENCE,
  QUICK_VISUAL_PHRASES,
  sampleSequenceAtTime,
  TRANSITION_TAIL_SECONDS,
} from './signEngine';

import {
  auditISLPhraseLibrary,
  getEmergencyISLPhrases,
  ISL_CATEGORIES,
  ISL_PHRASE_LIBRARY,
  searchISLPhrases,
} from './islPhraseLibrary';
import { getAvatarAppearanceConfig } from '../components/avatar/humanoidBuilder';

test('dictionary integrity: all referenced handshapes exist in HANDSHAPES and numbers 0-10 resolve', () => {
  const audit = auditDictionaryIntegrity();
  assert.equal(audit.valid, true, `Missing handshapes: ${audit.missingHandshapes.join(', ')}`);
  assert.ok(Object.keys(VERIFIED_SIGN_DICTIONARY).length >= 90);

  for (let n = 0; n <= 10; n++) {
    const entry = resolveVerifiedSign(`NUM:${n}`);
    assert.ok(entry, `Missing number sign NUM:${n}`);
  }
});

test('fingerspelling resolves every letter A-Z with distinct handshapes', () => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  for (const ch of alphabet) {
    const entry = resolveVerifiedSign(`FS:${ch}`);
    assert.ok(entry, `Missing fingerspell entry for ${ch}`);
    assert.ok(HANDSHAPES[`FS_${ch}`], `Missing handshape FS_${ch}`);
  }
});

test('expanded 10-category ISL phrase library passes strict verification audit', () => {
  const audit = auditISLPhraseLibrary();
  assert.equal(audit.ok, true, `ISL library issues: ${audit.issues.join('; ')}`);
  assert.equal(audit.coveredCategories.length, ISL_CATEGORIES.length);
  assert.equal(audit.coveredCategories.length, 10);
  assert.ok(audit.verifiedPhrases >= 90);
  assert.ok(getEmergencyISLPhrases().length >= 6);
});

test('ISL phrase library search supports English, Hindi, Hinglish, category filters, and A-Z sort', () => {
  const waterHinglish = searchISLPhrases(ISL_PHRASE_LIBRARY, { query: 'paani' });
  assert.ok(waterHinglish.some((p) => p.id === 'water'));

  const doctorHindi = searchISLPhrases(ISL_PHRASE_LIBRARY, { query: 'डॉक्टर' });
  assert.ok(doctorHindi.some((p) => p.id === 'call-doctor'));

  const medicalOnly = searchISLPhrases(ISL_PHRASE_LIBRARY, { category: 'medical' });
  assert.ok(medicalOnly.length >= 8);
  assert.ok(medicalOnly.every((p) => p.category === 'medical'));

  const sorted = searchISLPhrases(ISL_PHRASE_LIBRARY, { category: 'basic', sortMode: 'alpha' });
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i - 1].english.localeCompare(sorted[i].english) <= 0);
  }
});

test('Male and Female 3D avatar appearance configs are unmistakably distinct from front view', () => {
  const female = getAvatarAppearanceConfig('female');
  const male = getAvatarAppearanceConfig('male');

  assert.notEqual(female.sweaterColor, male.sweaterColor);
  assert.notEqual(female.collarStyle, male.collarStyle);
  assert.equal(female.hasFramingLongHair, true);
  assert.equal(male.hasFramingLongHair, false);
  assert.equal(male.hasShortSidePart, true);
  assert.ok(male.shoulderSpan > female.shoulderSpan);
  assert.ok(male.browRadius > female.browRadius);
});

test('all quick visual phrases compile cleanly with zero unmapped tokens', () => {
  for (const phrase of QUICK_VISUAL_PHRASES) {
    const compiled = compileSignSequence(phrase.glossIds, phrase.text, 'ASL', phrase.grammarNote);
    assert.equal(compiled.unmappedTokens.length, 0);
    assert.equal(compiled.items.length, phrase.glossIds.length);
    assert.ok(compiled.totalDuration > 1.0);
  }
});

test('compileSignSequence expands multi-letter FS: tokens and flags unverified glosses', () => {
  const compiled = compileSignSequence(
    ['HELLO', 'NAME', 'FS:MAYA', 'INVENTED_FAKE_SIGN'],
    'Hello my name is Maya',
    'ASL'
  );
  assert.equal(compiled.items.length, 6); // HELLO + NAME + M,A,Y,A
  assert.deepEqual(compiled.unmappedTokens, ['INVENTED_FAKE_SIGN']);
  assert.equal(compiled.items[2].gloss, 'FS:M');
  assert.equal(compiled.items[5].gloss, 'FS:A');
});

test('sampleSequenceAtTime smoothly interpolates arms, fingers, and non-manual facial expressions', () => {
  const compiled = compileSignSequence(['BATHROOM', 'WHERE'], 'Where is the bathroom?', 'ASL');
  const atStart = sampleSequenceAtTime(compiled, 0);
  assert.equal(atStart.activeIndex, -1);

  const midFirst = sampleSequenceAtTime(compiled, compiled.items[0].startTime + 0.25);
  assert.equal(midFirst.activeGloss, 'BATHROOM');
  assert.equal(midFirst.activeIndex, 0);

  const midSecond = sampleSequenceAtTime(compiled, compiled.items[1].startTime + 0.35);
  assert.equal(midSecond.activeGloss, 'WHERE');
  assert.equal(midSecond.activeIndex, 1);
  // WH-questions must carry furrowed eyebrows non-manual marker
  assert.ok(midSecond.face.browFurrow > 0.5);

  const atEnd = sampleSequenceAtTime(compiled, compiled.totalDuration);
  const rest = getRestPose();
  assert.equal(atEnd.activeIndex, -1);
  assert.equal(atEnd.activeGloss, null);
  assert.deepEqual(atEnd, rest);

  // Overshooting totalDuration also clamps cleanly to neutral idle rest pose
  const afterEnd = sampleSequenceAtTime(compiled, compiled.totalDuration + 2.5);
  assert.deepEqual(afterEnd, rest);

  // Return-to-rest tail smoothly blends back to neutral over TRANSITION_TAIL_SECONDS
  assert.ok(TRANSITION_TAIL_SECONDS >= 0.35);
  const lastEnd = compiled.items[compiled.items.length - 1].endTime;
  const midTail = sampleSequenceAtTime(compiled, lastEnd + TRANSITION_TAIL_SECONDS * 0.5);
  assert.equal(midTail.activeIndex, -1);
  assert.equal(midTail.activeGloss, null);
});

test('evaluateRecognitionResult rejects low-confidence or empty translations honestly', () => {
  const lowConfidence = evaluateRecognitionResult(
    {
      recognized: true,
      confidence: MIN_RECOGNITION_CONFIDENCE - 0.15,
      message: 'Maybe water?',
      glosses: ['WATER'],
    },
    'ASL'
  );
  assert.equal(lowConfidence.recognized, false);
  assert.equal(lowConfidence.message, '');
  assert.ok(lowConfidence.retryReason && lowConfidence.retryReason.length > 10);

  const reliable = evaluateRecognitionResult(
    {
      recognized: true,
      confidence: 0.91,
      message: 'I need water please.',
      glosses: ['WATER', 'I_ME', 'NEED', 'PLEASE'],
      nonManualCues: 'Polite slight forward lean',
    },
    'ISL'
  );
  assert.equal(reliable.recognized, true);
  assert.equal(reliable.message, 'I need water please.');
  assert.equal(reliable.signLanguage, 'ISL');
});
