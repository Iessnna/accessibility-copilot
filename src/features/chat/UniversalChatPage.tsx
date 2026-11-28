import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  Camera,
  Check,
  Copy,
  Hand,
  ImagePlus,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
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
  speakAloud,
  startSpeechRecognition,
  stopSpeaking,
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

  const [conversations, setConversations] = useState<ChatConversation[]>(loadConversations);
  const [activeId, setActiveId] = useState<string>(() => loadConversations()[0]?.id ?? '');
  const [inputText, setInputText] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Quick camera snapshot for multimodal chat
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraErr, setCameraErr] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const speechRef = useRef<SpeechSessionHandle | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeId) ?? conversations[0];

  useEffect(() => {
    try {
      // Persist text history cleanly (strip large base64 previews from storage to stay under quota)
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
      speechRef.current?.abort();
      stopCameraStream(streamRef.current);
      stopSpeaking();
    };
  }, []);

  const speakMessage = useCallback(
    (text: string) => {
      speakAloud(text, {
        lang: settings.speechLanguage,
        rate: settings.speechRate,
        volume: settings.speechVolume,
        voiceURI: settings.voiceURI,
        onVoiceNotice: (notice) => setVoiceNotice(notice),
      });
    },
    [settings.speechLanguage, settings.speechRate, settings.speechVolume, settings.voiceURI]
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
          },
          controller.signal
        );

        const aiMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          language: res.language,
        };

        setConversations((prev) =>
          prev.map((c) =>
            c.id === activeConversation.id
              ? { ...c, messages: [...updatedMessages, aiMsg] }
              : c
          )
        );

        if (settings.autoSpeak) {
          speakMessage(res.reply);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        setChatError(
          err instanceof Error
            ? err.message
            : 'Universal AI Chatbot could not complete this request.'
        );
      } finally {
        setIsGenerating(false);
      }
    },
    [
      activeConversation,
      attachedImage,
      settings.aiLanguage,
      settings.autoSpeak,
      settings.selectedProfile,
      speakMessage,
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
    setIsGenerating(false);
    setChatError(null);
    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
  };

  const handleClearHistory = () => {
    abortRef.current?.abort();
    setIsGenerating(false);
    stopSpeaking();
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
      speechRef.current?.stop();
      setIsListening(false);
      return;
    }
    setChatError(null);
    stopSpeaking();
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
      speechRef.current = session;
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
          <p className="font-mono text-xs font-semibold text-[#FF4D9D]">
            Universal AI Companion · {settings.aiLanguage.toUpperCase()} · {PROFILE_LABELS[activeProfile]}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-[#F7F4F7]">
            Ask Anything — Unrestricted Multimodal AI
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="chat-profile-mode" className="sr-only">
            Response accessibility style
          </label>
          <select
            id="chat-profile-mode"
            value={activeProfile}
            onChange={(e) =>
              updateSettings({ selectedProfile: e.target.value as AccessibilityProfile })
            }
            className="h-11 rounded-xl border border-[#F7F4F7]/15 bg-[#151419] px-3 text-xs font-semibold text-[#F7F4F7]"
          >
            {(Object.keys(PROFILE_LABELS) as AccessibilityProfile[]).map((k) => (
              <option key={k} value={k}>
                Mode: {PROFILE_LABELS[k]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNewConversation}
            className="btn-3d btn-3d-primary btn-3d-sm px-4 text-xs"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={handleClearHistory}
            className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Clear All</span>
          </button>
        </div>
      </div>

      {voiceNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#D946EF]/40 bg-[#D946EF]/12 px-4 py-2.5 text-xs text-[#F7F4F7] flex items-center justify-between gap-3"
        >
          <span>{voiceNotice}</span>
          <button
            type="button"
            onClick={() => setVoiceNotice(null)}
            aria-label="Dismiss voice notice"
            className="text-[#A6A1AA] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Split Workspace: History Sidebar + Active Chat Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
        {/* Conversation History Sidebar */}
        <aside className="liquid-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#F7F4F7]">
              Conversations ({conversations.length})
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
                      ? 'border-[#FF2D75] bg-[#FF2D75]/15 text-[#F7F4F7]'
                      : 'border-[#F7F4F7]/8 bg-[#201D24]/70 text-[#A6A1AA] hover:border-[#F7F4F7]/20 hover:text-[#F7F4F7]'
                  }`}
                >
                  <span className="block truncate text-xs font-bold">{conv.title}</span>
                  <span className="mt-0.5 block text-[11px] opacity-75">
                    {conv.messages.length} messages · {conv.createdAt}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Conversation Panel */}
        <section className="liquid-surface flex flex-col rounded-2xl overflow-hidden min-h-[580px]">
          {/* Messages Thread */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6 max-h-[540px]">
            {activeConversation && activeConversation.messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#FF2D75]/40 bg-[#FF2D75]/15 text-[#FF4D9D]">
                  <Bot className="h-8 w-8" aria-hidden="true" />
                </div>
                <h2 className="mt-4 font-display text-xl font-bold text-[#F7F4F7]">
                  Koi bhi sawaal poochein — Hindi, Hinglish ya English mein
                </h2>
                <p className="mt-1.5 max-w-lg text-sm text-[#A6A1AA]">
                  Ask science, everyday questions, translations, document explanations, or attach a photo. Any reply can be spoken aloud, shown on the 3D Sign Avatar, or sent to Reading Assistant.
                </p>

                <div className="mt-6 flex flex-wrap justify-center gap-2 max-w-2xl">
                  {[
                    'Explain gravity in simple Hindi',
                    'AI aur Machine Learning mein kya antar hai?',
                    'Translate "Kal mujhe doctor ke paas jaana hai" into polite English',
                    'Give me 3 easy tips to focus while reading long articles',
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="btn-3d btn-3d-surface btn-3d-sm px-3.5 text-xs font-medium text-[#F7F4F7]"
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
                return (
                  <article
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3.5 ${
                        isUser
                          ? 'bg-[#FF2D75] text-white shadow-[0_8px_20px_-10px_rgba(255,45,117,0.6)]'
                          : 'border border-[#F7F4F7]/10 bg-[#151419] text-[#F7F4F7]'
                      }`}
                    >
                      {msg.imagePreview && (
                        <img
                          src={msg.imagePreview}
                          alt="Attached user image"
                          className="mb-2.5 max-h-48 rounded-xl border border-white/15 object-contain"
                        />
                      )}
                      <p className="whitespace-pre-wrap text-sm sm:text-base leading-relaxed">
                        {msg.content}
                      </p>
                      <p
                        className={`mt-1.5 font-mono text-[11px] ${
                          isUser ? 'text-white/75' : 'text-[#A6A1AA]'
                        }`}
                      >
                        {isUser ? 'You' : 'Accessibility Copilot'} · {msg.timestamp}
                      </p>
                    </div>

                    {/* Cross-Module Accessibility Actions on AI Replies */}
                    {!isUser && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => speakMessage(msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7F4F7]/12 bg-[#201D24] px-2.5 py-1.5 text-xs font-semibold text-[#F7F4F7] hover:border-[#FF4D9D]"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-[#FF4D9D]" />
                          <span>Listen</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShowInSign(msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D946EF]/35 bg-[#D946EF]/15 px-2.5 py-1.5 text-xs font-semibold text-[#F7F4F7] hover:border-[#D946EF]"
                        >
                          <Hand className="h-3.5 w-3.5 text-[#D946EF]" />
                          <span>Show in Sign Language</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenInReading(msg.content)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7F4F7]/12 bg-[#201D24] px-2.5 py-1.5 text-xs font-semibold text-[#F7F4F7] hover:border-[#FF4D9D]"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#A6A1AA]" />
                          <span>Read Mode</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopy(msg)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7F4F7]/12 bg-[#201D24] px-2.5 py-1.5 text-xs font-semibold text-[#A6A1AA] hover:text-[#F7F4F7]"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-[#FF4D9D]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        {isLastAssistant && !isGenerating && (
                          <button
                            type="button"
                            onClick={handleRegenerate}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F7F4F7]/12 bg-[#201D24] px-2.5 py-1.5 text-xs font-semibold text-[#A6A1AA] hover:text-[#F7F4F7]"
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
              <div className="flex items-center gap-3 rounded-2xl border border-[#FF2D75]/30 bg-[#151419] px-4 py-3 text-sm text-[#F7F4F7]">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#FF4D9D] border-t-transparent" />
                <span>Thinking in {settings.aiLanguage}...</span>
                <button
                  type="button"
                  onClick={handleStopGeneration}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#F7F4F7]/15 bg-[#201D24] px-3 py-1 text-xs font-semibold text-[#F7F4F7]"
                >
                  <Square className="h-3 w-3" />
                  <span>Stop</span>
                </button>
              </div>
            )}

            {chatError && (
              <p
                role="alert"
                className="rounded-xl border border-[#FF2D75]/50 bg-[#FF2D75]/15 px-4 py-3 text-sm font-medium text-[#F7F4F7]"
              >
                {chatError}
              </p>
            )}
            <div ref={endRef} />
          </div>

          {/* Multimodal Composer Footer */}
          <div className="border-t border-[#F7F4F7]/10 bg-[#151419] p-4 space-y-3">
            {attachedImage && (
              <div className="flex items-center gap-3 rounded-xl border border-[#FF2D75]/35 bg-[#201D24] p-2.5">
                <img
                  src={attachedImage}
                  alt="Preview to send with question"
                  className="h-14 w-14 rounded-lg object-cover"
                />
                <span className="text-xs font-medium text-[#F7F4F7]">
                  Image attached — ask anything about it (e.g. “Explain this in simple Hindi”)
                </span>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  aria-label="Remove attached image"
                  className="ml-auto flex h-8 w-8 items-center justify-center rounded-lg bg-[#09090B] text-[#A6A1AA] hover:text-white"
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
                  className={`btn-3d px-3.5 ${
                    isListening ? 'btn-3d-primary' : 'btn-3d-secondary'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span className="text-xs">{isListening ? 'Listening' : 'Voice'}</span>
                </button>

                <label
                  className="btn-3d btn-3d-surface px-3.5 cursor-pointer"
                  aria-label="Attach image to ask AI"
                >
                  <ImagePlus className="h-4 w-4 text-[#FF4D9D]" aria-hidden="true" />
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
                  className="btn-3d btn-3d-surface px-3.5"
                >
                  <Camera className="h-4 w-4 text-[#D946EF]" aria-hidden="true" />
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
                className="min-h-[48px] flex-1 rounded-xl border border-[#F7F4F7]/15 bg-[#09090B] px-4 text-sm text-[#F7F4F7] placeholder:text-[#A6A1AA] focus:border-[#FF2D75] focus:outline-none"
              />

              <button
                type="submit"
                disabled={isGenerating || (!inputText.trim() && !attachedImage)}
                className="btn-3d btn-3d-primary px-5 text-sm"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Camera Snapshot Modal for Multimodal Chat */}
      {cameraModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Capture photo for AI Chatbot"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="liquid-surface w-full max-w-lg rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F7F4F7]">
                Capture Camera Context
              </h2>
              <button
                type="button"
                onClick={closeCameraSnapshot}
                aria-label="Close camera capture"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#201D24] text-[#F7F4F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {cameraErr ? (
              <p className="rounded-xl bg-[#FF2D75]/15 p-3 text-sm text-[#F7F4F7]">{cameraErr}</p>
            ) : (
              <div className="overflow-hidden rounded-xl bg-black aspect-video">
                <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
              </div>
            )}
            <div className="flex justify-end gap-2.5">
              <button type="button" onClick={closeCameraSnapshot} className="btn-3d btn-3d-surface px-4 text-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(cameraErr)}
                onClick={captureCameraForChat}
                className="btn-3d btn-3d-primary px-5 text-sm"
              >
                Use Snapshot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
