import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import {
  BookOpen,
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  FileText,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from 'lucide-react';
import SpeechStatusBar from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { getUiStrings } from '../../i18n/translations';
import {
  defineWord,
  extractTextOcr,
  simplifyText,
  summarizeText,
} from '../../services/api';
import {
  captureSampledFrame,
  requestCameraStream,
  stopCameraStream,
} from '../../services/cameraService';
import { consumeQueuedReadingText } from '../../services/signBridgeService';
import {
  findWordIndexAtCharOffset,
  tokenizeForSpeechHighlight,
} from '../../utils/intentClassifier';
import type { ReadingTheme } from '../../types/platform';

const SAMPLE_PASSAGE =
  'Accessibility technology empowers every individual to participate independently in education, healthcare, and daily communication. By simplifying complex vocabulary and highlighting spoken words in real time, readers with dyslexia can focus calmly without visual fatigue.';

const THEME_STYLES: Record<
  ReadingTheme,
  { bg: string; text: string; border: string; highlight: string; label: string }
> = {
  'warm-cream': {
    bg: 'bg-[#FAF5EB]',
    text: 'text-[#24262B]',
    border: 'border-[#E6DEC8]',
    highlight: 'bg-[#24B32B]/25 text-[#143D17]',
    label: 'Warm Cream',
  },
  'pale-blue': {
    bg: 'bg-[#EEF6FC]',
    text: 'text-[#1E293B]',
    border: 'border-[#CFE0EE]',
    highlight: 'bg-[#24B32B]/25 text-[#143D17]',
    label: 'Pale Blue',
  },
  'dark-mode': {
    bg: 'bg-[#292B31]',
    text: 'text-white',
    border: 'border-[#383B43]',
    highlight: 'bg-[#24B32B] text-white',
    label: 'Charcoal Dark',
  },
};

export default function ReadingAssistantPage() {
  const { settings, updateReading } = useSettings();
  const speech = useSpeechSynthesis();
  const reading = settings.reading;
  const t = getUiStrings(settings.appLanguage);

  const [sourceText, setSourceText] = useState(SAMPLE_PASSAGE);
  const [displayMode, setDisplayMode] = useState<'original' | 'simplified' | 'summary'>('original');
  const [simplifiedText, setSimplifiedText] = useState('');
  const [simplifyLevel, setSimplifyLevel] = useState<'easy' | 'medium'>('easy');
  const [summaryBullets, setSummaryBullets] = useState<string[]>([]);
  const [difficultWords, setDifficultWords] = useState<Array<{ word: string; meaning: string }>>([]);

  const [busyAction, setBusyAction] = useState<'simplify' | 'summarize' | 'ocr' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [activeWordIdx, setActiveWordIdx] = useState(-1);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);

  const [rulerY, setRulerY] = useState(72);

  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [wordDef, setWordDef] = useState<{ simpleDefinition: string; example: string } | null>(null);
  const [definingWord, setDefiningWord] = useState(false);

  // Consume any text sent from Universal AI Chatbot ("Read Mode")
  useEffect(() => {
    const queued = consumeQueuedReadingText();
    if (queued) {
      setSourceText(queued);
      setDisplayMode('original');
      setActiveWordIdx(-1);
      setActiveSentenceIdx(0);
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream(streamRef.current);
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [cameraOpen]);

  const activeText = useMemo(() => {
    if (displayMode === 'simplified' && simplifiedText) return simplifiedText;
    if (displayMode === 'summary' && summaryBullets.length > 0) {
      return summaryBullets.join('\n');
    }
    return sourceText;
  }, [displayMode, simplifiedText, summaryBullets, sourceText]);

  const { tokens, sentences } = useMemo(
    () => tokenizeForSpeechHighlight(activeText),
    [activeText]
  );

  const isReadingThisPage =
    speech.activeId === 'reading-passage' && (speech.isSpeaking || speech.isPaused || speech.isLoadingAudio);

  const progressPct = useMemo(() => {
    if (tokens.length === 0 || activeWordIdx < 0) return 0;
    return Math.min(100, Math.round(((activeWordIdx + 1) / tokens.length) * 100));
  }, [activeWordIdx, tokens.length]);

  const speakFullOrSentence = useCallback(
    (startSentenceIdx?: number) => {
      const targetText =
        typeof startSentenceIdx === 'number' && sentences[startSentenceIdx]
          ? sentences[startSentenceIdx]
          : activeText;
      if (!targetText.trim()) return;

      const baseOffset =
        typeof startSentenceIdx === 'number' && sentences[startSentenceIdx]
          ? Math.max(0, activeText.indexOf(sentences[startSentenceIdx]))
          : 0;

      if (typeof startSentenceIdx === 'number') {
        setActiveSentenceIdx(startSentenceIdx);
      }

      void speech.speak(targetText, {
        id: 'reading-passage',
        language: settings.speechLanguage,
        onBoundary: (charIndex) => {
          const globalOffset = baseOffset + charIndex;
          const idx = findWordIndexAtCharOffset(tokens, globalOffset);
          if (idx >= 0) {
            setActiveWordIdx(idx);
            setActiveSentenceIdx(tokens[idx].sentenceIndex);
          }
        },
        onEnd: () => {
          setActiveWordIdx(-1);
        },
      });
    },
    [activeText, sentences, settings.speechLanguage, speech, tokens]
  );

  const handleSimplify = async (level: 'easy' | 'medium') => {
    if (!sourceText.trim()) return;
    setErrorMsg(null);
    setSimplifyLevel(level);
    setBusyAction('simplify');
    try {
      const res = await simplifyText(sourceText, level, settings.aiLanguage);
      setSimplifiedText(res.simplified);
      setDifficultWords(res.difficultWords ?? []);
      setDisplayMode('simplified');
      setActiveWordIdx(-1);
      setActiveSentenceIdx(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Simplification failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSummarize = async () => {
    if (!sourceText.trim()) return;
    setErrorMsg(null);
    setBusyAction('summarize');
    try {
      const res = await summarizeText(sourceText, settings.aiLanguage);
      setSummaryBullets(res.bullets.length > 0 ? res.bullets : [res.summary]);
      setDisplayMode('summary');
      setActiveWordIdx(-1);
      setActiveSentenceIdx(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Summarization failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    if (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name)) {
      const text = await file.text();
      setSourceText(text.slice(0, 11_000));
      setDisplayMode('original');
      e.target.value = '';
      return;
    }

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result !== 'string') return;
        setBusyAction('ocr');
        try {
          const res = await extractTextOcr(reader.result, settings.aiLanguage);
          if (res.text) {
            setSourceText(res.text);
            setDisplayMode('original');
          } else {
            setErrorMsg('No readable text found in the uploaded image.');
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Image OCR failed.');
        } finally {
          setBusyAction(null);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setErrorMsg('Upload a plain text file (.txt, .md) or an image of a document/page.');
    }
    e.target.value = '';
  };

  const handleToggleCamera = async () => {
    if (cameraOpen) {
      stopCameraStream(streamRef.current);
      streamRef.current = null;
      setCameraOpen(false);
      return;
    }
    setErrorMsg(null);
    try {
      const res = await requestCameraStream('environment');
      streamRef.current = res.stream;
      setCameraOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Camera access failed.');
    }
  };

  const handleCaptureOcr = async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const sampled = captureSampledFrame(videoRef.current, canvasRef.current, 900, 0.86);
    if (!sampled?.dataUrl) return;
    setBusyAction('ocr');
    setErrorMsg(null);
    try {
      const res = await extractTextOcr(sampled.dataUrl, settings.aiLanguage);
      if (res.text) {
        setSourceText(res.text);
        setDisplayMode('original');
        stopCameraStream(streamRef.current);
        streamRef.current = null;
        setCameraOpen(false);
      } else {
        setErrorMsg('No clear text detected. Hold the document steady in good lighting.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Document OCR failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWordClick = async (rawWord: string) => {
    const clean = rawWord.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!clean || clean.length < 2) return;
    setSelectedWord(clean);
    setWordDef(null);

    const localGlossary = difficultWords.find(
      (d) => d.word.toLowerCase() === clean.toLowerCase()
    );
    if (localGlossary) {
      setWordDef({ simpleDefinition: localGlossary.meaning, example: '' });
      return;
    }

    setDefiningWord(true);
    try {
      const res = await defineWord(clean, activeText.slice(0, 260), settings.aiLanguage);
      setWordDef({ simpleDefinition: res.simpleDefinition, example: res.example });
    } catch {
      setWordDef({
        simpleDefinition: 'Dictionary service requires an active Gemini connection.',
        example: '',
      });
    } finally {
      setDefiningWord(false);
    }
  };

  const handleRulerMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!reading.readingRuler) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setRulerY(Math.max(16, Math.min(rect.height - 44, e.clientY - rect.top - 22)));
  };

  const theme = THEME_STYLES[reading.theme];

  return (
    <div className="space-y-6">
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#168C24]">
            {t.reading.eyebrow}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
            {t.reading.title}
          </h1>
          <p className="mt-1 text-sm text-[#777D87]">
            {t.reading.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="btn-ac btn-ac-surface btn-ac-sm cursor-pointer px-4 text-xs">
            <Upload className="h-4 w-4 text-[#168C24]" aria-hidden="true" />
            <span>{t.reading.uploadFile}</span>
            <input
              type="file"
              accept=".txt,.md,text/plain,image/*"
              onChange={(e) => void handleFileUpload(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => void handleToggleCamera()}
            className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
          >
            {cameraOpen ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
            <span>{cameraOpen ? t.reading.closeScanner : t.reading.scanPage}</span>
          </button>
        </div>
      </div>

      {/* Optional Camera Scanner Drawer */}
      {cameraOpen && (
        <div className="ac-card-dark p-5 text-white">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-[240px] w-full rounded-xl object-cover bg-[#1E2025]"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-white/75">
              Point at a book, document, menu, or label, then capture to extract text.
            </p>
            <button
              type="button"
              onClick={() => void handleCaptureOcr()}
              disabled={busyAction === 'ocr'}
              className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
            >
              {busyAction === 'ocr' ? 'Reading Text...' : 'Capture & Read Text'}
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-800">
          {errorMsg}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_0.85fr] gap-6 items-start">
        {/* Left: Input + AI Simplify/Summarize + Dyslexia Reading Canvas */}
        <section className="space-y-5">
          <div className="ac-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="reading-source-input"
                className="font-display text-sm font-bold text-[#24262B]"
              >
                {t.reading.pasteHeading}
              </label>
              <span className="font-mono text-xs text-[#777D87]">
                {sourceText.trim().split(/\s+/).filter(Boolean).length} words
              </span>
            </div>

            <textarea
              id="reading-source-input"
              rows={4}
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value);
                setDisplayMode('original');
              }}
              placeholder="Paste an article, notice, homework, or medicine instructions here..."
              className="w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3.5 text-sm text-[#24262B] placeholder:text-[#777D87] focus:border-[#24B32B] focus:bg-white focus:ring-2 focus:ring-[#24B32B]/20 focus:outline-none transition-colors"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSimplify('easy')}
                disabled={busyAction !== null || !sourceText.trim()}
                className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs sm:text-sm"
              >
                <Sparkles className="h-4 w-4" />
                <span>{busyAction === 'simplify' && simplifyLevel === 'easy' ? '...' : t.reading.simplifyEasy}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSimplify('medium')}
                disabled={busyAction !== null || !sourceText.trim()}
                className="btn-ac btn-ac-secondary btn-ac-sm px-4 text-xs sm:text-sm"
              >
                <FileText className="h-4 w-4 text-[#168C24]" />
                <span>{busyAction === 'simplify' && simplifyLevel === 'medium' ? '...' : t.reading.simplifyMedium}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSummarize()}
                disabled={busyAction !== null || !sourceText.trim()}
                className="btn-ac btn-ac-surface btn-ac-sm px-4 text-xs sm:text-sm"
              >
                <ListChecks className="h-4 w-4 text-[#168C24]" />
                <span>{busyAction === 'summarize' ? '...' : t.reading.summarizePoints}</span>
              </button>

              {displayMode !== 'original' && (
                <button
                  type="button"
                  onClick={() => setDisplayMode('original')}
                  className="btn-ac btn-ac-surface btn-ac-sm px-3 text-xs"
                >
                  {t.reading.showOriginal}
                </button>
              )}
            </div>
          </div>

          {/* Interactive Reading Canvas with Dark Charcoal Audio Toolbar + Synchronized Highlighting */}
          <div className="ac-card overflow-hidden">
            <div className="bg-[#292B31] p-4 space-y-3 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {isReadingThisPage && speech.isSpeaking ? (
                    <button
                      type="button"
                      data-testid="reading-pause-btn"
                      onClick={() => speech.pause()}
                      className="btn-ac btn-ac-dark-outline btn-ac-sm px-4 text-xs"
                    >
                      <Pause className="h-4 w-4" />
                      <span>{t.common.pause}</span>
                    </button>
                  ) : isReadingThisPage && speech.isPaused ? (
                    <button
                      type="button"
                      data-testid="reading-resume-btn"
                      onClick={() => speech.resume()}
                      className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
                    >
                      <Play className="h-4 w-4" />
                      <span>{t.common.resume}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="reading-play-btn"
                      onClick={() => speakFullOrSentence()}
                      className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>{isReadingThisPage && speech.isLoadingAudio ? '...' : t.reading.readAloud}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => speakFullOrSentence(activeSentenceIdx)}
                    aria-label="Repeat current sentence"
                    className="btn-ac btn-ac-dark-outline btn-ac-sm px-3 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-[#24B32B]" />
                    <span>{t.reading.repeat}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="reading-stop-btn"
                    onClick={() => {
                      speech.stop();
                      setActiveWordIdx(-1);
                    }}
                    aria-label="Stop reading aloud"
                    className="btn-ac btn-ac-dark-outline btn-ac-sm px-3 text-xs"
                  >
                    <Square className="h-3.5 w-3.5" />
                    <span>{t.common.stop}</span>
                  </button>
                </div>

                {/* Sentence-by-sentence Navigation */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeSentenceIdx <= 0}
                    onClick={() => speakFullOrSentence(Math.max(0, activeSentenceIdx - 1))}
                    aria-label="Previous sentence"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#383B43] text-white hover:bg-[#4A4E59] disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono text-xs text-white/80">
                    {Math.min(activeSentenceIdx + 1, Math.max(sentences.length, 1))} / {Math.max(sentences.length, 1)}
                  </span>
                  <button
                    type="button"
                    disabled={activeSentenceIdx >= sentences.length - 1}
                    onClick={() =>
                      speakFullOrSentence(Math.min(sentences.length - 1, activeSentenceIdx + 1))
                    }
                    aria-label="Next sentence"
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#383B43] text-white hover:bg-[#4A4E59] disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <SpeechStatusBar variant="dark" fallbackText={activeText} compact />

              {/* Reading Progress Indicator */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#24B32B] transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Dyslexia-Friendly Reading Area */}
            <div
              onMouseMove={handleRulerMove}
              className={`relative min-h-[260px] p-6 sm:p-8 transition-colors ${
                reading.theme !== 'dark-mode' ? 'keep-light-surface' : ''
              } ${theme.bg} ${theme.text} ${
                reading.fontFamily === 'dyslexic' ? 'font-dyslexic' : 'font-reading'
              }`}
              style={{
                fontSize: `${reading.fontSize}px`,
                letterSpacing: `${reading.letterSpacing}em`,
                wordSpacing: `${reading.wordSpacing}em`,
                lineHeight: reading.lineHeight,
              }}
            >
              {reading.readingRuler && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 h-11 border-y border-[#24B32B]/50 bg-[#24B32B]/10 transition-transform duration-75"
                  style={{ top: `${rulerY}px` }}
                />
              )}

              {displayMode === 'summary' && summaryBullets.length > 0 ? (
                <ul className="relative z-10 list-disc space-y-3 pl-6">
                  {summaryBullets.map((bullet, bIdx) => (
                    <li key={bIdx}>{bullet}</li>
                  ))}
                </ul>
              ) : (
                <p className="relative z-10 whitespace-pre-wrap">
                  {tokens.map((tok, i) => {
                    if (tok.isWhitespace) return <span key={i}>{tok.word}</span>;
                    const isActiveWord = i === activeWordIdx;
                    const isFocusedSentence = tok.sentenceIndex === activeSentenceIdx;
                    const dimmed =
                      (reading.lineFocus || reading.paragraphFocus) && !isFocusedSentence;
                    return (
                      <span
                        key={i}
                        onClick={() => void handleWordClick(tok.word)}
                        title="Click for a simple dictionary explanation"
                        className={`cursor-pointer rounded px-0.5 transition-colors ${
                          isActiveWord
                            ? `${theme.highlight} font-semibold`
                            : 'hover:underline decoration-[#24B32B]'
                        } ${dimmed ? 'opacity-35' : 'opacity-100'}`}
                      >
                        {tok.word}
                      </span>
                    );
                  })}
                </p>
              )}

              <p className="relative z-10 mt-6 border-t border-current/15 pt-3 text-xs opacity-70">
                Tip: Click any word above for a plain-language dictionary meaning.
              </p>
            </div>
          </div>

          {/* Clickable Dictionary Box */}
          {selectedWord && (
            <div className="ac-card border-[#24B32B]/40 bg-[#E8F6E8] p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 font-display text-base font-bold text-[#24262B]">
                  <BookOpen className="h-4 w-4 text-[#168C24]" aria-hidden="true" />
                  <span>Dictionary: “{selectedWord}”</span>
                </p>
                <div className="flex items-center gap-3">
                  {wordDef?.simpleDefinition && (
                    <button
                      type="button"
                      onClick={() => void speech.speak(`${selectedWord}. ${wordDef.simpleDefinition}`, { id: 'dict-word' })}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#168C24] hover:underline cursor-pointer"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Listen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedWord(null)}
                    className="text-xs font-semibold text-[#777D87] hover:text-[#24262B] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
              {definingWord ? (
                <p className="mt-2 text-sm text-[#777D87]">Looking up a simple explanation...</p>
              ) : (
                wordDef && (
                  <div className="mt-2 space-y-1 text-sm text-[#24262B]">
                    <p>{wordDef.simpleDefinition}</p>
                    {wordDef.example && (
                      <p className="text-xs text-[#777D87] italic">Example: {wordDef.example}</p>
                    )}
                  </div>
                )
              )}
            </div>
          )}

          {/* Extracted Difficult Words Glossary */}
          {difficultWords.length > 0 && (
            <div className="ac-card p-5">
              <h3 className="font-display text-sm font-bold text-[#24262B] mb-3">
                Key Word Explanations
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {difficultWords.map((item, idx) => (
                  <div key={idx} className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] p-3">
                    <dt className="font-bold text-[#168C24]">{item.word}</dt>
                    <dd className="mt-0.5 text-[#24262B]">{item.meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </section>

        {/* Right: Dyslexia Typography, Focus Tools & Voice Preferences */}
        <aside className="ac-card p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-[#24262B]">
            Reading Display Controls
          </h2>

          {/* Background Presets */}
          <div>
            <p className="text-xs font-semibold text-[#777D87] mb-2">Background Preset</p>
            <div className="grid grid-cols-3 gap-2">
              {(['warm-cream', 'pale-blue', 'dark-mode'] as ReadingTheme[]).map((key) => {
                const active = reading.theme === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updateReading({ theme: key })}
                    aria-pressed={active}
                    className={`rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'ring-2 ring-[#24B32B] border-[#24B32B]'
                        : 'border-[#E2E8EC] opacity-90 hover:opacity-100'
                    } ${THEME_STYLES[key].bg} ${THEME_STYLES[key].text}`}
                  >
                    {THEME_STYLES[key].label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Switcher */}
          <div>
            <p className="text-xs font-semibold text-[#777D87] mb-2">Dyslexia-Friendly Font</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateReading({ fontFamily: 'lexend' })}
                aria-pressed={reading.fontFamily === 'lexend'}
                className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  reading.fontFamily === 'lexend'
                    ? 'bg-[#24B32B] text-white'
                    : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                }`}
              >
                Lexend (Clean)
              </button>
              <button
                type="button"
                onClick={() => updateReading({ fontFamily: 'dyslexic' })}
                aria-pressed={reading.fontFamily === 'dyslexic'}
                className={`rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  reading.fontFamily === 'dyslexic'
                    ? 'bg-[#24B32B] text-white'
                    : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B] hover:border-[#24B32B]'
                }`}
              >
                Wide Dyslexia Mode
              </button>
            </div>
          </div>

          {/* Focus Aids */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#777D87]">Focus Aids</p>
            {[
              { key: 'readingRuler' as const, label: 'Reading Ruler (follows cursor)' },
              { key: 'lineFocus' as const, label: 'Line / Sentence Focus' },
              { key: 'paragraphFocus' as const, label: 'Dim Inactive Sentences' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3.5 py-2.5 text-xs font-semibold text-[#24262B] cursor-pointer hover:border-[#24B32B] transition-colors"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={reading[item.key]}
                  onChange={(e) => updateReading({ [item.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#24B32B]"
                />
              </label>
            ))}
          </div>

          {/* Typography Sliders */}
          <div className="space-y-3 text-[#24262B]">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <label htmlFor="rd-size">Font Size</label>
                <span className="font-mono text-[#168C24]">{reading.fontSize}px</span>
              </div>
              <input
                id="rd-size"
                type="range"
                min={16}
                max={30}
                value={reading.fontSize}
                onChange={(e) => updateReading({ fontSize: Number(e.target.value) })}
                className="w-full accent-[#24B32B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <label htmlFor="rd-letter">Letter Spacing</label>
                <span className="font-mono text-[#168C24]">{reading.letterSpacing.toFixed(2)}em</span>
              </div>
              <input
                id="rd-letter"
                type="range"
                min={0}
                max={0.12}
                step={0.01}
                value={reading.letterSpacing}
                onChange={(e) => updateReading({ letterSpacing: Number(e.target.value) })}
                className="w-full accent-[#24B32B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <label htmlFor="rd-word">Word Spacing</label>
                <span className="font-mono text-[#168C24]">{reading.wordSpacing.toFixed(2)}em</span>
              </div>
              <input
                id="rd-word"
                type="range"
                min={0}
                max={0.35}
                step={0.02}
                value={reading.wordSpacing}
                onChange={(e) => updateReading({ wordSpacing: Number(e.target.value) })}
                className="w-full accent-[#24B32B]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <label htmlFor="rd-line">Line Height</label>
                <span className="font-mono text-[#168C24]">{reading.lineHeight.toFixed(2)}</span>
              </div>
              <input
                id="rd-line"
                type="range"
                min={1.4}
                max={2.3}
                step={0.05}
                value={reading.lineHeight}
                onChange={(e) => updateReading({ lineHeight: Number(e.target.value) })}
                className="w-full accent-[#24B32B]"
              />
            </div>
          </div>

          {/* Speech Speed & Voice Selection */}
          <div className="space-y-3 border-t border-[#E2E8EC] pt-4 text-[#24262B]">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <label htmlFor="rd-speed">Read Aloud Speed</label>
                <span className="font-mono text-[#168C24]">{speech.rate.toFixed(1)}x</span>
              </div>
              <input
                id="rd-speed"
                type="range"
                min={0.6}
                max={1.6}
                step={0.1}
                value={speech.rate}
                onChange={(e) => speech.setRate(Number(e.target.value))}
                className="w-full accent-[#24B32B]"
              />
            </div>

            {speech.voices.length > 0 && (
              <div>
                <label htmlFor="rd-voice" className="block text-xs font-semibold mb-1">
                  Reading Voice
                </label>
                <select
                  id="rd-voice"
                  value={speech.selectedVoiceURI}
                  onChange={(e) => speech.setVoice(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-3 py-2 text-xs text-[#24262B] focus:border-[#24B32B] focus:bg-white focus:outline-none"
                >
                  <option value="">Automatic Best Match ({settings.speechLanguage})</option>
                  {speech.voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
