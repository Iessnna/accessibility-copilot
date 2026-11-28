import { ArrowLeftRight, Play, RotateCcw, Trash2, Volume2 } from 'lucide-react';
import { SignToVoiceIcon, SpeakToSignIcon } from './VisualIcons';
import type { ConversationMessage } from '../types/communication';

interface ConversationTimelineProps {
  messages: ConversationMessage[];
  activeMessageId: string | null;
  onReplayAvatar: (msg: ConversationMessage) => void;
  onSpeakMessage: (msg: ConversationMessage) => void;
  onClearHistory: () => void;
}

export default function ConversationTimeline({
  messages,
  activeMessageId,
  onReplayAvatar,
  onSpeakMessage,
  onClearHistory,
}: ConversationTimelineProps) {
  return (
    <aside
      aria-label="Two-way conversation timeline"
      className="surface-card flex flex-col rounded-2xl lg:h-[678px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#E2E8EC] px-4 py-3.5">
        <div>
          <h2 className="font-display text-base font-bold text-[#24262B]">
            Conversation
          </h2>
          <p className="text-xs text-[#777D87] tabular-nums">
            {messages.length === 0
              ? 'Ready for two-way dialogue'
              : `${messages.length} ${messages.length === 1 ? 'message' : 'messages'}`}
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            aria-label="Clear conversation history"
            className="btn-ac btn-ac-surface btn-ac-sm px-3 text-xs whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {/* Message List */}
      <div
        className="timeline-scroll flex-1 overflow-y-auto px-4 py-3 space-y-3"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center px-4 py-8">
            <div className="flex items-center gap-3 text-[#777D87]">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8F6E8] text-[#168C24]">
                <SpeakToSignIcon className="h-7 w-7" />
              </span>
              <ArrowLeftRight className="h-4 w-4 text-[#777D87]" aria-hidden="true" />
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#292B31] text-white">
                <SignToVoiceIcon className="h-7 w-7" />
              </span>
            </div>
            <p className="mt-4 font-display text-base font-bold text-[#24262B]">
              Start a conversation
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#777D87]">
              Speak or tap a quick sign for Person A, or open the camera for Person B to sign aloud.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isPersonA = msg.direction === 'A_TO_B';
            const isActive = msg.id === activeMessageId;
            const canReplayAvatar =
              msg.status === 'ready' &&
              Array.isArray(msg.glossIds) &&
              msg.glossIds.length > 0;

            return (
              <article
                key={msg.id}
                className={`rounded-xl border p-3.5 transition-colors ${
                  isActive
                    ? 'border-[#24B32B] bg-[#E8F6E8]'
                    : msg.status === 'unrecognized'
                      ? 'border-amber-200 bg-amber-50'
                      : 'border-[#E2E8EC] bg-[#F2F8FC]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#777D87]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                        isPersonA
                          ? 'bg-[#24B32B] text-white'
                          : 'bg-[#292B31] text-white'
                      }`}
                    >
                      {isPersonA ? (
                        <SpeakToSignIcon className="h-4 w-4" />
                      ) : (
                        <SignToVoiceIcon className="h-4 w-4" />
                      )}
                    </span>
                    <span className="font-semibold text-[#24262B] truncate">
                      {msg.speaker}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.signLanguage}</span>
                    {msg.status === 'translating' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#168C24] font-semibold">Translating</span>
                      </>
                    )}
                    {msg.status === 'unrecognized' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 font-semibold">Retry needed</span>
                      </>
                    )}
                  </div>
                  <time className="font-mono text-[11px] tabular-nums shrink-0">
                    {msg.timestamp}
                  </time>
                </div>

                {msg.status === 'unrecognized' ? (
                  <div className="mt-2 flex items-start gap-2 text-sm text-[#24262B]">
                    <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <p className="text-sm text-[#777D87]">
                      {msg.retryReason || 'Gesture could not be interpreted reliably.'}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[15px] leading-snug font-medium text-[#24262B]">
                    {msg.text}
                  </p>
                )}

                {msg.glossIds && msg.glossIds.length > 0 && (
                  <p className="mt-1.5 font-mono text-[11px] text-[#777D87] break-words">
                    {msg.glossIds.join(' · ')}
                  </p>
                )}

                {msg.status === 'ready' && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {canReplayAvatar && (
                      <button
                        type="button"
                        onClick={() => onReplayAvatar(msg)}
                        aria-label={`Replay "${msg.text}" on 3D avatar`}
                        className="btn-ac btn-ac-surface btn-ac-sm px-3 text-xs whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 text-[#24B32B]" />
                        <span>Replay Sign</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg)}
                      aria-label={`Speak "${msg.text}" aloud`}
                      className="btn-ac btn-ac-secondary btn-ac-sm px-3 text-xs whitespace-nowrap"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-[#168C24]" />
                      <span>Speak</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
