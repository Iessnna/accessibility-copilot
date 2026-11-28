import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  Camera,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Hand,
  ImagePlus,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import SpeechStatusBar, { SoundWaveIcon } from '../../components/SpeechStatusBar';
import { useSettings } from '../../context/SettingsContext';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis';
import { getUiStrings } from '../../i18n/translations';
import { sendUniversalChat } from '../../services/api';
import {
  captureSampledFrame,
  requestCameraStream,
  stopCameraStream,
} from '../../services/cameraService';
import {
  queueTextForReadingAssistant,
  queueTextForSignAvatar,
} from '../../services/signBridgeService';
import {
  isSpeechRecognitionSupported,
  mapSpokenLanguageToBcp47,
  startSpeechRecognition,
  type SpeechSessionHandle,
} from '../../services/speechService';
import type {
  AccessibilityProfile,
  ChatConversation,
  ChatMessage,
} from '../../types/platform';

const CHAT_STORAGE_KEY = 'accessibility_copilot_universal_chat_v1';

const PROFILE_LABELS: Record<AccessibilityProfile, string> = {
  blind: 'Blind / Voice-First',
  deaf: 'Deaf / Sign-Ready',
  dyslexia: 'Dyslexia / Plain Language',
  speech: 'Speech Assist',
  multiple: 'Multi-Need Balanced',
  other: 'General Companion',
};

function createEmptyConversation(): ChatConversation {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Conversation',
    createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    messages: [],
  };
}

function loadConversations(): ChatConversation[] {
  if (typeof window === 'undefined') return [createEmptyConversation()];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [createEmptyConversation()];
    const parsed = JSON.parse(raw) as ChatConversation[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return [createEmptyConversation()];
  } catch {
    return [createEmptyConversation()];
  }
}

export default function UniversalChatPage() {
  const navigate = useNavigate();
  const { settings, updateSettings } = useSettings();
  const speech = useSpeechSynthesis();
  const t = getUiStrings(settings.appLanguage);

  const [conversations, setConversations] = useState<ChatConversation[]>(loadConversations);
  const [activeId, setActiveId] = useState<string>(() => loadConversations()[0]?.id ?? '');
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [enableSearch, setEnableSearch] = useState(true);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraErr, setCameraErr] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const micRef = useRef<SpeechSessionHandle | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeId) ?? conversations[0];

  useEffect(() => {
    try {
      const compact = conversations.slice(0, 12).map((c) => ({
        ...c,
        messages: c.messages.slice(-24).map((m) => ({ ...m, imagePreview: undefined })),
      }));
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors
    }
  }, [conversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: settings.reducedMotion ? 'auto' : 'smooth' });
  }, [activeConversation?.messages.length, isGenerating, settings.reducedMotion]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      micRef.current?.abort();
      stopCameraStream(streamRef.current);
    };
  }, []);

  const speakMessage = useCallback(
    (msg: ChatMessage) => {
      const speechId = `chat-${msg.id}`;
      if (speech.activeId === speechId && speech.isSpeaking) {
        speech.pause();
        return;
      }
      if (speech.activeId === speechId && speech.isPaused) {
        speech.resume();
        return;
      }
      void speech.speak(msg.content, {
        language: msg.language ?? settings.speechLanguage,
        id: speechId,
      });
    },
    [settings.speechLanguage, speech]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      opts?: { image?: string | null; isRegenerate?: boolean; baseMessages?: ChatMessage[] }
    ) => {
      const clean = rawText.trim();
      const img = opts?.image ?? attachedImage;
      if (!clean && !img) return;
      if (!activeConversation) return;

      setChatError(null);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const priorMessages = opts?.baseMessages ?? activeConversation.messages;

      let updatedMessages = priorMessages;
      if (!opts?.isRegenerate) {
        const userMsg: ChatMessage = {
          id: `u-${Date.now()}`,
          role: 'user',
          content: clean || 'Please explain this image.',
          imagePreview: img ?? undefined,
          timestamp: now,
          language: settings.aiLanguage,
        };
        updatedMessages = [...priorMessages, userMsg];

        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id
              ? {
                  ...c,
                  title:
                    c.messages.length === 0
                      ? (clean || 'Image Question').slice(0, 38)
                      : c.title,
                  messages: updatedMessages,
                }
              : c
          )
        );
        setInputText('');
        setAttachedImage(null);
      }

      setIsGenerating(true);

      try {
        const historyPayload = updatedMessages
          .slice(0, -1)
          .slice(-12)
          .map((m) => ({ role: m.role, content: m.content }));

        const res = await sendUniversalChat(
          {
            message: clean || 'Explain this image clearly.',
            language: settings.aiLanguage,
            profile: settings.selectedProfile ?? 'other',
            history: historyPayload,
            image: img ?? undefined,
            enableSearch,
          },
          controller.signal
        );

        const aiMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          language: res.language,
          searchUsed: res.searchUsed,
          sources: Array.isArray(res.sources) ? res.sources : undefined,
          searchNotice: res.searchNotice,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id
              ? { ...c, messages: [...updatedMessages, aiMsg] }
              : c
          )
        );

        if (settings.autoSpeak) {
          void speech.speak(res.reply, {
            language: res.language ?? settings.speechLanguage,
            id: `chat-${aiMsg.id}`,
          });
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setChatError(
          err instanceof Error
            ? err.message
            : 'AI Chatbot could not complete this request.'
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [
      activeConversation,
      attachedImage,
      enableSearch,
      settings.aiLanguage,
      settings.autoSpeak,
      settings.selectedProfile,
      settings.speechLanguage,
      speech,
    ]
  );

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
  };

  const handleRegenerate = () => {
    if (!activeConversation || isGenerating) return;
    const msgs = [...activeConversation.messages];
    if (msgs.length === 0) return;
    if (msgs[msgs.length - 1].role === 'assistant') {
      msgs.pop();
    }
    const lastUser = msgs[msgs.length - 1];
    if (!lastUser || lastUser.role !== 'user') return;

    setConversations((prev) =>
      prev.map((c) => (c.id === activeConversation.id ? { ...c, messages: msgs } : c))
    );
    void sendMessage(lastUser.content, {
      image: lastUser.imagePreview ?? null,
      isRegenerate: true,
      baseMessages: msgs,
    });
  };

  const handleNewConversation = () => {
    abortRef.current?.abort();
    speech.stop();
    setIsGenerating(false);
    setChatError(null);
    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
  };

  const handleClearHistory = () => {
    abortRef.current?.abort();
    speech.stop();
    setIsGenerating(false);
    const fresh = createEmptyConversation();
    setConversations([fresh]);
    setActiveId(fresh.id);
    setChatError(null);
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Fallback ignore
    }
  };

  const handleShowInSign = (text: string) => {
    queueTextForSignAvatar(text);
    navigate('/sign');
  };

  const handleOpenInReading = (text: string) => {
    queueTextForReadingAssistant(text);
    navigate('/reading');
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      micRef.current?.stop();
      setIsListening(false);
      return;
    }
    setChatError(null);
    speech.stop();
    const session = startSpeechRecognition({
      lang: mapSpokenLanguageToBcp47(settings.speechLanguage),
      onInterim: (t) => setInputText(t),
      onFinal: (finalT) => {
        setInputText(finalT);
        setIsListening(false);
      },
      onError: (msg) => {
        setChatError(msg);
        setIsListening(false);
      },
      onEnd: () => setIsListening(false),
    });
    if (session) {
      micRef.current = session;
      setIsListening(true);
    }
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setChatError('Please choose a JPEG, PNG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
        setChatError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openCameraSnapshot = async () => {
    setCameraErr(null);
    setCameraModalOpen(true);
    try {
      const res = await requestCameraStream('environment');
      streamRef.current = res.stream;
      if (videoRef.current) {
        videoRef.current.srcObject = res.stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      setCameraErr(err instanceof Error ? err.message : 'Unable to open camera.');
    }
  };

  const closeCameraSnapshot = () => {
    stopCameraStream(streamRef.current);
    streamRef.current = null;
    setCameraModalOpen(false);
  };

  const captureCameraForChat = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    const frame = captureSampledFrame(videoRef.current, canvas, 768, 0.82);
    if (frame?.dataUrl) {
      setAttachedImage(frame.dataUrl);
    }
    closeCameraSnapshot();
  };

  const activeProfile: AccessibilityProfile = settings.selectedProfile ?? 'other';

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#24262B]">
            {t.chat.title}
          </h1>
          <p className="mt-1 text-sm text-[#777D87]">
            {t.chat.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEnableSearch((v) => !v)}
            aria-pressed={enableSearch}
            data-testid="toggle-web-search"
            className={`btn-ac btn-ac-sm px-3.5 text-xs ${
              enableSearch ? 'btn-ac-secondary' : 'btn-ac-surface'
            }`}
          >
            <Globe className={`h-4 w-4 ${enableSearch ? 'text-[#168C24]' : 'text-[#777D87]'}`} aria-hidden="true" />
            <span>{enableSearch ? t.chat.webSearchOn : t.chat.webSearchOff}</span>
          </button>

          <label htmlFor="chat-profile-mode" className="sr-only">
            Response accessibility style
          </label>
          <select
            id="chat-profile-mode"
            value={activeProfile}
            onChange={(e) =>
              updateSettings({ selectedProfile: e.target.value as AccessibilityProfile })
            }
            className="h-10 rounded-xl border border-[#E2E8EC] bg-white px-3.5 text-xs font-semibold text-[#24262B] focus:border-[#24B32B] focus:outline-none"
          >
            {(Object.keys(PROFILE_LABELS) as AccessibilityProfile[]).map((k) => (
              <option key={k} value={k}>
                {PROFILE_LABELS[k]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNewConversation}
            className="btn-ac btn-ac-primary btn-ac-sm px-4 text-xs"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t.chat.newChat}</span>
          </button>

          <button
            type="button"
            onClick={handleClearHistory}
            className="btn-ac btn-ac-surface btn-ac-sm px-3.5 text-xs"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{t.common.clear}</span>
          </button>
        </div>
      </div>

      {/* Live Speech Status Bar when audio is active or has an error */}
      {(speech.isSpeaking || speech.isPaused || speech.isLoadingAudio || speech.error) && (
        <SpeechStatusBar />
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[250px_1fr] gap-5 items-start">
        {/* Conversation History Sidebar */}
        <aside className="surface-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm font-bold text-[#24262B]">
              {t.chat.conversations} ({conversations.length})
            </h2>
          </div>

          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
            {conversations.map((conv) => {
              const selected = conv.id === activeConversation?.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveId(conv.id)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[#24B32B] bg-[#E8F6E8] text-[#24262B]'
                      : 'border-transparent bg-[#F2F8FC] text-[#777D87] hover:border-[#E2E8EC] hover:text-[#24262B]'
                  }`}
                >
                  <span className="block truncate text-xs font-bold text-[#24262B]">{conv.title}</span>
                  <span className="mt-0.5 block text-[11px] text-[#777D87]">
                    {conv.messages.length} messages · {conv.createdAt}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Conversation Panel */}
        <section className="surface-card flex flex-col rounded-2xl overflow-hidden min-h-[560px]">
          <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-7 max-h-[540px]">
            {activeConversation && activeConversation.messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E8F6E8] text-[#168C24]">
                  <Bot className="h-7 w-7" aria-hidden="true" />
                </div>
                <h2 className="mt-4 font-display text-xl font-bold text-[#24262B]">
                  Koi bhi sawaal poochein
                </h2>
                <p className="mt-1.5 max-w-md text-sm text-[#777D87]">
                  Ask anything in Hindi, Hinglish, or English, or attach an image. Every reply can be heard aloud or signed on the 3D avatar.
                </p>

                <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-2xl">
                  {[
                    'Explain gravity in simple Hindi',
                    'AI aur Machine Learning mein kya antar hai?',
                    'Give me 3 easy tips for comfortable reading',
                    'What is Indian Sign Language?',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 py-2.5 text-xs font-semibold text-[#24262B] transition-colors hover:border-[#24B32B] hover:bg-[#E8F6E8] hover:text-[#168C24]"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeConversation?.messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLastAssistant =
                  !isUser && idx === activeConversation.messages.length - 1;
                const speechId = `chat-${msg.id}`;
                const isThisSpeaking = speech.activeId === speechId && speech.isSpeaking;
                const isThisPaused = speech.activeId === speechId && speech.isPaused;

                return (
                  <article
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                        isUser
                          ? 'bg-[#292B31] text-white'
                          : 'border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B]'
                      }`}
                    >
                      {msg.imagePreview && (
                        <img
                          src={msg.imagePreview}
                          alt="Attached user image"
                          className="mb-2.5 max-h-48 rounded-xl object-contain"
                        />
                      )}
                      <p className="whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                        {msg.content}
                      </p>

                      {!isUser && msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 border-t border-[#E2E8EC] pt-2.5 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#168C24]">
                            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Verified Web Sources</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((src) => (
                              <a
                                key={src.uri}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#E2E8EC] bg-white px-2.5 py-1 text-xs text-[#24262B] hover:border-[#24B32B] transition-colors"
                              >
                                <span className="truncate max-w-[200px]">{src.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-[#777D87]" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      <p
                        className={`mt-1.5 font-mono text-[11px] ${
                          isUser ? 'text-white/70' : 'text-[#777D87]'
                        }`}
                      >
                        {isUser ? 'You' : 'Accessibility Copilot'} · {msg.timestamp}
                      </p>
                    </div>

                    {/* Working Audio & Cross-Module Actions on Every AI Reply */}
                    {!isUser && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakMessage(msg)}
                          data-testid={`chat-speak-${msg.id}`}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isThisSpeaking || isThisPaused
                              ? 'bg-[#24B32B] text-white'
                              : 'border border-[#24B32B] bg-[#E8F6E8] text-[#168C24] hover:bg-[#D8F0D8]'
                          }`}
                        >
                          {isThisSpeaking ? (
                            <>
                              <Pause className="h-3.5 w-3.5" />
                              <span>Pause</span>
                              <SoundWaveIcon active />
                            </>
                          ) : isThisPaused ? (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              <span>Resume</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>

                        {(isThisSpeaking || isThisPaused) && (
                          <button
                            type="button"
                            onClick={speech.stop}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#24262B] hover:border-[#24B32B]"
                          >
                            <Square className="h-3 w-3" />
                            <span>Stop</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleShowInSign(msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#24262B] hover:border-[#24B32B] hover:text-[#168C24] transition-colors"
                        >
                          <Hand className="h-3.5 w-3.5 text-[#24B32B]" />
                          <span>Sign</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenInReading(msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#24262B] hover:border-[#24B32B] hover:text-[#168C24] transition-colors"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#777D87]" />
                          <span>Read Mode</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopy(msg)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#777D87] hover:text-[#24262B] transition-colors"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-[#24B32B]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        {isLastAssistant && !isGenerating && (
                          <button
                            type="button"
                            onClick={handleRegenerate}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#777D87] hover:text-[#24262B] transition-colors"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Regenerate</span>
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}

            {isGenerating && (
              <div className="flex items-center gap-3 rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] px-4 py-3 text-sm text-[#24262B]">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#24B32B] border-t-transparent" />
                <span>Thinking in {settings.aiLanguage}...</span>
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8EC] bg-white px-3 py-1 text-xs font-semibold text-[#24262B]"
                >
                  <Square className="h-3 w-3" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {chatError && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                {chatError}
              </p>
            )}
            <div ref={endRef} />
          </div>

          {/* Dark Charcoal Multimodal Composer Footer */}
          <div className="border-t border-[#383B43] bg-[#292B31] p-4 space-y-3">
            {attachedImage && (
              <div className="flex items-center gap-3 rounded-xl bg-[#383B43] p-2.5">
                <img
                  src={attachedImage}
                  alt="Preview to send with question"
                  className="h-14 w-14 rounded-lg object-cover"
                />
                <span className="text-xs font-medium text-white">
                  Image attached — ask anything about it
                </span>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  aria-label="Remove attached image"
                  className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(inputText);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  disabled={!isSpeechRecognitionSupported() || isGenerating}
                  aria-label={isListening ? 'Stop voice input' : 'Speak your question'}
                  className={`btn-ac px-3.5 ${
                    isListening ? 'btn-ac-primary' : 'btn-ac-dark'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#24B32B]" />}
                  <span className="text-xs">{isListening ? 'Listening' : 'Voice'}</span>
                </button>

                <label
                  className="btn-ac btn-ac-dark px-3.5 cursor-pointer"
                  aria-label="Attach image to ask AI"
                >
                  <ImagePlus className="h-4 w-4 text-[#7CE582]" aria-hidden="true" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => void openCameraSnapshot()}
                  aria-label="Capture camera photo for chat"
                  className="btn-ac btn-ac-dark px-3.5"
                >
                  <Camera className="h-4 w-4 text-white/85" aria-hidden="true" />
                </button>
              </div>

              <label htmlFor="universal-chat-input" className="sr-only">
                Ask Accessibility Copilot anything
              </label>
              <input
                id="universal-chat-input"
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask anything in Hindi, Hinglish, or English..."
                className="min-h-[46px] flex-1 rounded-xl border border-white/10 bg-[#383B43] px-4 text-sm text-white placeholder:text-white/55 focus:border-[#24B32B] focus:outline-none"
              />

              <button
                type="submit"
                disabled={isGenerating || (!inputText.trim() && !attachedImage)}
                className="btn-ac btn-ac-primary px-5 text-sm"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Camera Snapshot Modal */}
      {cameraModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Capture photo for AI Chatbot"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#292B31]/75 backdrop-blur-xs p-4"
        >
          <div className="surface-card w-full max-w-lg rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#24262B]">
                Capture Camera Photo
              </h2>
              <button
                type="button"
                onClick={closeCameraSnapshot}
                aria-label="Close camera capture"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E8EC] bg-[#F2F8FC] text-[#24262B]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {cameraErr ? (
              <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{cameraErr}</p>
            ) : (
              <div className="overflow-hidden rounded-xl bg-[#292B31] aspect-video">
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              </div>
            )}
            <div className="flex justify-end gap-2.5">
              <button type="button" onClick={closeCameraSnapshot} className="btn-ac btn-ac-surface px-4 text-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(cameraErr)}
                onClick={captureCameraForChat}
                className="btn-ac btn-ac-primary px-5 text-sm"
              >
                Use Photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
