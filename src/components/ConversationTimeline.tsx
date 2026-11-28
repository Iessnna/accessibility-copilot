import { Play, RotateCcw, Trash2, Volume2 } from 'lucide-react';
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
      className="liquid-surface flex flex-col rounded-2xl lg:h-[678px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#F7F4F7]/10 px-4 py-3.5">
        <div>
          <h2 className="font-display text-base font-bold text-[#F7F4F7]">
            Conversation
          </h2>
          <p className="text-xs text-[#A6A1AA] tabular-nums">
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
            className="btn-3d btn-3d-surface !min-h-[40px] px-3 text-xs whitespace-nowrap"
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
            <div className="flex items-center gap-3 text-[#A6A1AA]">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#FF2D75]/25 bg-[#FF2D75]/14 text-[#FF4D9D]">
                <SpeakToSignIcon className="h-7 w-7" />
              </span>
              <span className="text-sm font-medium text-[#A6A1AA]" aria-hidden="true">
                ↔
              </span>
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#D946EF]/25 bg-[#D946EF]/14 text-[#D946EF]">
                <SignToVoiceIcon className="h-7 w-7" />
              </span>
            </div>
            <p className="mt-4 font-display text-base font-bold text-[#F7F4F7]">
              Start a face-to-face conversation
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#A6A1AA]">
              Speak or tap a quick sign for Person A, or turn on the camera so Person B can sign and be heard aloud.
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
                    ? 'border-[#FF2D75]/55 bg-[#201D24]'
                    : msg.status === 'unrecognized'
                      ? 'border-[#D946EF]/45 bg-[#D946EF]/10'
                      : 'border-[#F7F4F7]/10 bg-[#201D24]/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#A6A1AA]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                        isPersonA
                          ? 'bg-[#FF2D75]/18 text-[#FF4D9D]'
                          : 'bg-[#D946EF]/18 text-[#D946EF]'
                      }`}
                    >
                      {isPersonA ? (
                        <SpeakToSignIcon className="h-4 w-4" />
                      ) : (
                        <SignToVoiceIcon className="h-4 w-4" />
                      )}
                    </span>
                    <span className="font-semibold text-[#F7F4F7] truncate">
                      {msg.speaker}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.signLanguage}</span>
                    {msg.status === 'translating' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#FF4D9D] font-medium">Translating</span>
                      </>
                    )}
                    {msg.status === 'unrecognized' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#D946EF] font-medium">Retry needed</span>
                      </>
                    )}
                  </div>
                  <time className="font-mono text-[11px] tabular-nums shrink-0">
                    {msg.timestamp}
                  </time>
                </div>

                {msg.status === 'unrecognized' ? (
                  <div className="mt-2 flex items-start gap-2 text-sm text-[#F7F4F7]">
                    <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[#D946EF]" />
                    <p className="text-sm text-[#A6A1AA]">
                      {msg.retryReason || 'Gesture could not be interpreted reliably.'}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[15px] leading-snug font-medium text-[#F7F4F7]">
                    {msg.text}
                  </p>
                )}

                {msg.glossIds && msg.glossIds.length > 0 && (
                  <p className="mt-1.5 font-mono text-[11px] text-[#A6A1AA] break-words">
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
                        className="btn-3d btn-3d-surface !min-h-[40px] px-3 text-xs whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5 text-[#FF4D9D]" />
                        <span>Replay Sign</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg)}
                      aria-label={`Speak "${msg.text}" aloud`}
                      className="btn-3d btn-3d-surface !min-h-[40px] px-3 text-xs whitespace-nowrap"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-[#D946EF]" />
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
