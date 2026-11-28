import { useCallback, useEffect, useRef, useState } from 'react';
import AvatarPanel from '../../components/AvatarPanel';
import CameraSignPanel from '../../components/CameraSignPanel';
import ConversationTimeline from '../../components/ConversationTimeline';
import { SignToVoiceIcon, SpeakToSignIcon } from '../../components/VisualIcons';
import { useSettings } from '../../context/SettingsContext';
import { fetchServerHealth, translateTextToSign } from '../../services/api';
import { speakAloud, stopSpeaking } from '../../services/speechService';
import {
  compileSignSequence,
  QUICK_VISUAL_PHRASES,
  type QuickVisualPhrase,
} from '../../sign/signEngine';
import type {
  CommunicationDirection,
  CompiledSignSequence,
  ConversationMessage,
  PlaybackStatus,
  RecognizeSignResponse,
  SignLanguageCode,
} from '../../types/communication';

const SIGN_LANGUAGES: { code: SignLanguageCode; name: string }[] = [
  { code: 'ASL', name: 'American Sign Language' },
  { code: 'BSL', name: 'British Sign Language' },
  { code: 'ISL', name: 'Indian Sign Language' },
];

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function TwoWaySignPage() {
  const { settings, updateSettings } = useSettings();
  const signLanguage = settings.signLanguage;

  const [direction, setDirection] = useState<CommunicationDirection>('A_TO_B');
  const [isAvatarFullScreen, setIsAvatarFullScreen] = useState(false);
  const [isCameraFullScreen, setIsCameraFullScreen] = useState(false);

  const [sequence, setSequence] = useState<CompiledSignSequence | null>(() =>
    compileSignSequence(
      QUICK_VISUAL_PHRASES[0].glossIds,
      QUICK_VISUAL_PHRASES[0].text,
      signLanguage,
      QUICK_VISUAL_PHRASES[0].grammarNote
    )
  );
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [playbackTime, setPlaybackTime] = useState(0);
  const [activeGloss, setActiveGloss] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [serverReady, setServerReady] = useState<boolean | null>(null);

  const translateAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetchServerHealth()
      .then((health) => {
        if (active) setServerReady(health.geminiConfigured);
      })
      .catch(() => {
        if (active) setServerReady(false);
      });
    return () => {
      active = false;
      stopSpeaking();
      translateAbortRef.current?.abort();
    };
  }, []);

  const speakWithPrefs = useCallback(
    (txt: string) => {
      if (!txt) return;
      speakAloud(txt, {
        lang: settings.speechLanguage,
        rate: settings.speechRate,
        volume: settings.speechVolume,
        voiceURI: settings.voiceURI,
      });
    },
    [settings.speechLanguage, settings.speechRate, settings.speechVolume, settings.voiceURI]
  );

  const startSequencePlayback = useCallback(
    (compiled: CompiledSignSequence, messageId?: string) => {
      setDirection('A_TO_B');
      setIsCameraFullScreen(false);
      setSequence(compiled);
      setPlaybackTime(0);
      setActiveGloss(compiled.items[0]?.gloss ?? null);
      setActiveIndex(compiled.items.length > 0 ? 0 : -1);
      setPlaybackStatus('playing');
      if (messageId) {
        setActiveMessageId(messageId);
      }
    },
    []
  );

  const handlePersonASubmit = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      translateAbortRef.current?.abort();
      const controller = new AbortController();
      translateAbortRef.current = controller;

      const msgId = createId('msg-a');
      const timestamp = formatTimeNow();

      setTranslationError(null);
      setIsTranslating(true);
      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          direction: 'A_TO_B',
          speaker: 'Person A',
          text,
          signLanguage,
          status: 'translating',
          timestamp,
        },
      ]);

      try {
        const translated = await translateTextToSign(text, signLanguage, controller.signal);
        const compiled = compileSignSequence(
          translated.glossIds,
          text,
          translated.signLanguage,
          translated.grammarNote
        );

        if (compiled.items.length === 0) {
          throw new Error(
            'Could not verify a reliable sign sequence for this phrase. Please try simpler wording.'
          );
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  glossIds: compiled.items.map((item) => item.gloss),
                  grammarNote: compiled.grammarNote,
                  status: 'ready',
                }
              : m
          )
        );
        startSequencePlayback(compiled, msgId);
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        const msg =
          err instanceof Error
            ? err.message
            : 'Translation service is currently unavailable.';
        setTranslationError(msg);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                  ...m,
                  status: 'error',
                  retryReason: msg,
                }
              : m
          )
        );
      } finally {
        setIsTranslating(false);
      }
    },
    [signLanguage, startSequencePlayback]
  );

  const handleTriggerQuickPhrase = useCallback(
    (phrase: QuickVisualPhrase) => {
      setTranslationError(null);
      const compiled = compileSignSequence(
        phrase.glossIds,
        phrase.text,
        signLanguage,
        phrase.grammarNote
      );
      const msgId = createId('msg-a');
      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          direction: 'A_TO_B',
          speaker: 'Person A',
          text: phrase.text,
          signLanguage,
          glossIds: compiled.items.map((i) => i.gloss),
          grammarNote: compiled.grammarNote,
          status: 'ready',
          timestamp: formatTimeNow(),
        },
      ]);
      startSequencePlayback(compiled, msgId);
    },
    [signLanguage, startSequencePlayback]
  );

  const handleRecognizedSign = useCallback(
    (result: RecognizeSignResponse) => {
      const msgId = createId('msg-b');
      const timestamp = formatTimeNow();

      if (!result.recognized) {
        setMessages((prev) => [
          ...prev,
          {
            id: msgId,
            direction: 'B_TO_A',
            speaker: 'Person B',
            text: '',
            signLanguage: result.signLanguage,
            confidence: result.confidence,
            status: 'unrecognized',
            retryReason: result.retryReason,
            timestamp,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: msgId,
          direction: 'B_TO_A',
          speaker: 'Person B',
          text: result.message,
          signLanguage: result.signLanguage,
          glossIds: result.glosses,
          nonManualCues: result.nonManualCues,
          confidence: result.confidence,
          status: 'ready',
          timestamp,
        },
      ]);
      setActiveMessageId(msgId);

      if (settings.autoSpeak && result.message) {
        speakWithPrefs(result.message);
      }
    },
    [settings.autoSpeak, speakWithPrefs]
  );

  const handlePlay = useCallback(() => {
    if (!sequence || sequence.items.length === 0) return;
    if (playbackStatus === 'completed' || playbackTime >= sequence.totalDuration - 0.05) {
      setPlaybackTime(0);
    }
    setPlaybackStatus('playing');
  }, [playbackStatus, playbackTime, sequence]);

  const handlePause = useCallback(() => setPlaybackStatus('paused'), []);

  const handleReplay = useCallback(() => {
    if (!sequence || sequence.items.length === 0) return;
    setPlaybackTime(0);
    setActiveGloss(sequence.items[0]?.gloss ?? null);
    setActiveIndex(0);
    setPlaybackStatus('playing');
  }, [sequence]);

  const handleStop = useCallback(() => {
    setPlaybackStatus('idle');
    setPlaybackTime(0);
    setActiveGloss(null);
    setActiveIndex(-1);
  }, []);

  const handleSeek = useCallback(
    (time: number) => {
      if (!sequence) return;
      const clamped = Math.max(0, Math.min(sequence.totalDuration, time));
      setPlaybackTime(clamped);
      const foundIdx = sequence.items.findIndex(
        (item) => clamped >= item.startTime && clamped <= item.endTime
      );
      setActiveIndex(foundIdx);
      setActiveGloss(foundIdx >= 0 ? sequence.items[foundIdx].gloss : null);
    },
    [sequence]
  );

  const handleTimeUpdate = useCallback(
    (time: number, gloss: string | null, idx: number) => {
      setPlaybackTime(time);
      setActiveGloss(gloss);
      setActiveIndex(idx);
    },
    []
  );

  const handlePlaybackComplete = useCallback(() => {
    setPlaybackStatus('completed');
    setActiveGloss(null);
    setActiveIndex(-1);
  }, []);

  const handleReplayMessageOnAvatar = useCallback(
    (msg: ConversationMessage) => {
      if (!msg.glossIds || msg.glossIds.length === 0) return;
      const compiled = compileSignSequence(
        msg.glossIds,
        msg.text,
        msg.signLanguage,
        msg.grammarNote ?? ''
      );
      if (compiled.items.length > 0) {
        startSequencePlayback(compiled, msg.id);
      }
    },
    [startSequencePlayback]
  );

  const handleSpeakMessage = useCallback(
    (msg: ConversationMessage) => {
      if (msg.text) speakWithPrefs(msg.text);
    },
    [speakWithPrefs]
  );

  const recentTextContext = messages
    .filter((m) => m.status === 'ready' && m.text)
    .slice(-3)
    .map((m) => `${m.speaker}: ${m.text}`);

  return (
    <div className="space-y-5">
      {/* Compact Header + Sign Language Selector */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#FF4D9D]">
            Two-Way Sign Communication Bridge
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
            Face-to-Face Sign & Voice Dialogue
          </h1>
        </div>

        <nav
          aria-label="Sign language standard"
          className="flex items-center gap-1 rounded-xl border border-[#F7F4F7]/10 bg-[#151419] p-1 self-start sm:self-auto"
        >
          {SIGN_LANGUAGES.map((lang) => {
            const active = signLanguage === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => updateSettings({ signLanguage: lang.code })}
                aria-pressed={active}
                title={lang.name}
                className={`h-9 min-w-[44px] rounded-lg px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#FF2D75] text-[#F7F4F7]'
                    : 'text-[#A6A1AA] hover:text-[#F7F4F7]'
                }`}
              >
                {lang.code}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Visual-First Two-Way Direction Switch */}
      <div
        role="tablist"
        aria-label="Choose who is communicating"
        className="grid grid-cols-2 gap-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={direction === 'A_TO_B'}
          onClick={() => {
            setDirection('A_TO_B');
            setIsAvatarFullScreen(false);
            setIsCameraFullScreen(false);
          }}
          className={`btn-3d !min-h-[76px] flex-col sm:flex-row sm:!justify-start gap-2 sm:gap-3.5 px-3 sm:px-6 py-3 text-center sm:text-left ${
            direction === 'A_TO_B' ? 'btn-3d-primary' : 'btn-3d-surface'
          }`}
        >
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              direction === 'A_TO_B'
                ? 'bg-[#F7F4F7]/18 text-[#F7F4F7]'
                : 'bg-[#FF2D75]/15 text-[#FF4D9D]'
            }`}
          >
            <SpeakToSignIcon className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm sm:text-lg font-bold leading-tight whitespace-nowrap">
              Speak → 3D Sign
            </span>
            <span
              className={`mt-0.5 block text-[11px] sm:text-xs whitespace-nowrap ${
                direction === 'A_TO_B' ? 'text-[#F7F4F7]/85' : 'text-[#A6A1AA]'
              }`}
            >
              Person A to Person B
            </span>
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={direction === 'B_TO_A'}
          onClick={() => {
            setDirection('B_TO_A');
            setIsAvatarFullScreen(false);
            setIsCameraFullScreen(false);
          }}
          className={`btn-3d !min-h-[76px] flex-col sm:flex-row sm:!justify-start gap-2 sm:gap-3.5 px-3 sm:px-6 py-3 text-center sm:text-left ${
            direction === 'B_TO_A' ? 'btn-3d-secondary' : 'btn-3d-surface'
          }`}
        >
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              direction === 'B_TO_A'
                ? 'bg-[#F7F4F7]/18 text-[#F7F4F7]'
                : 'bg-[#D946EF]/15 text-[#D946EF]'
            }`}
          >
            <SignToVoiceIcon className="h-6 w-6" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm sm:text-lg font-bold leading-tight whitespace-nowrap">
              Camera → Voice
            </span>
            <span
              className={`mt-0.5 block text-[11px] sm:text-xs whitespace-nowrap ${
                direction === 'B_TO_A' ? 'text-[#F7F4F7]/85' : 'text-[#A6A1AA]'
              }`}
            >
              Person B to Person A
            </span>
          </span>
        </button>
      </div>

      {serverReady === false && (
        <div
          role="status"
          className="rounded-xl border border-[#D946EF]/40 bg-[#D946EF]/12 px-4 py-3 text-sm text-[#F7F4F7]"
        >
          Custom sentence translation and camera sign recognition require a configured server Gemini API key. Verified quick signs work offline immediately.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.48fr)_minmax(340px,0.82fr)] items-start gap-5">
        <div>
          {direction === 'A_TO_B' ? (
            <AvatarPanel
              signLanguage={signLanguage}
              sequence={sequence}
              status={playbackStatus}
              playbackTime={playbackTime}
              activeGloss={activeGloss}
              activeIndex={activeIndex}
              speed={speed}
              isTranslating={isTranslating}
              errorMessage={translationError}
              isFullScreen={isAvatarFullScreen}
              appearance={settings.avatarAppearance}
              onToggleFullScreen={() => setIsAvatarFullScreen((v) => !v)}
              onPlay={handlePlay}
              onPause={handlePause}
              onReplay={handleReplay}
              onStop={handleStop}
              onSeek={handleSeek}
              onSpeedChange={setSpeed}
              onTimeUpdate={handleTimeUpdate}
              onPlaybackComplete={handlePlaybackComplete}
              onSubmitText={handlePersonASubmit}
              onTriggerQuickPhrase={handleTriggerQuickPhrase}
            />
          ) : (
            <CameraSignPanel
              signLanguage={signLanguage}
              isFullScreen={isCameraFullScreen}
              recentMessages={recentTextContext}
              onToggleFullScreen={() => setIsCameraFullScreen((v) => !v)}
              onRecognizedMessage={handleRecognizedSign}
              onSpeakText={speakWithPrefs}
            />
          )}
        </div>

        <ConversationTimeline
          messages={messages}
          activeMessageId={activeMessageId}
          onReplayAvatar={handleReplayMessageOnAvatar}
          onSpeakMessage={handleSpeakMessage}
          onClearHistory={() => {
            setMessages([]);
            setActiveMessageId(null);
          }}
        />
      </div>
    </div>
  );
}
