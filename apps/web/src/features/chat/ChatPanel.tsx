import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { MessageSquare, RotateCw, Send } from 'lucide-react';
import { ApiClientError, api } from '../../lib/api.js';
import { formatTimeAgo } from '../../lib/utils.js';
import { useAuthStore } from '../../stores/authStore.js';
import { useMatchRealtimeStore } from '../../stores/matchRealtimeStore.js';
import { Button } from '../../components/ui/Button.js';
import { Card, Skeleton } from '../../components/ui/Card.js';
import { Input } from '../../components/ui/Input.js';

interface OutgoingItem {
  tempId: string;
  text: string;
  status: 'pending' | 'failed';
  errorMessage?: string;
}

export function ChatPanel({ matchId }: { matchId: string }) {
  const user = useAuthStore((s) => s.user);
  const { chatMessages, setInitialChat, appendChat, prependChat } = useMatchRealtimeStore();
  const [draft, setDraft] = useState('');
  const [outgoing, setOutgoing] = useState<OutgoingItem[]>([]);
  const [cooldownSec, setCooldownSec] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);

  const chatQuery = useQuery({
    queryKey: ['chat', matchId],
    queryFn: () => api.getChat(matchId),
  });

  useEffect(() => {
    if (chatQuery.data?.messages) {
      setInitialChat(chatQuery.data.messages);
    }
  }, [chatQuery.data, setInitialChat]);

  useEffect(() => {
    if (atBottomRef.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chatMessages.length, outgoing.length]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  const loadOlderMutation = useMutation({
    mutationFn: (oldestId: number) => api.getChat(matchId, oldestId),
    onSuccess: (res) => {
      if (res.messages.length > 0) {
        prependChat(res.messages);
      }
    },
  });

  const sendMessageWithOptimistic = async (text: string, retryId?: string) => {
    const tempId = retryId ?? `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (retryId) {
      setOutgoing((prev) =>
        prev.map((item) =>
          item.tempId === retryId ? { ...item, status: 'pending', errorMessage: undefined } : item,
        ),
      );
    } else {
      setDraft('');
      setOutgoing((prev) => [...prev, { tempId, text, status: 'pending' }]);
      atBottomRef.current = true;
    }

    try {
      const res = await api.sendChat(matchId, text);
      setOutgoing((prev) => prev.filter((item) => item.tempId !== tempId));
      appendChat(res.message);
    } catch (err) {
      const msg =
        err instanceof ApiClientError ? err.message : 'Failed to send message.';
      if (err instanceof ApiClientError && err.status === 429 && err.retryAfter) {
        setCooldownSec(err.retryAfter);
      }
      // If blocked (422), restore draft so user can edit, and mark failed item cleanly
      if (err instanceof ApiClientError && err.status === 422) {
        setDraft((prev) => (prev.trim() ? prev : text));
      }
      setOutgoing((prev) =>
        prev.map((item) =>
          item.tempId === tempId ? { ...item, status: 'failed', errorMessage: msg } : item,
        ),
      );
    }
  };

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || cooldownSec > 0) return;
    void sendMessageWithOptimistic(trimmed);
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <MessageSquare className="h-4 w-4 text-[var(--kb-accent)]" aria-hidden="true" />
            <h2 className="text-[14px] font-bold tracking-tight">Fan Chat</h2>
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--kb-muted)]">5 messages / 10s limit</p>
        </div>
        {chatMessages.length >= 50 && (
          <button
            type="button"
            disabled={loadOlderMutation.isPending}
            onClick={() => loadOlderMutation.mutate(chatMessages[0]!.id)}
            className="text-[12px] font-semibold text-[var(--kb-accent)] hover:underline"
          >
            Load earlier
          </button>
        )}
      </div>

      <div
        ref={listRef}
        onScroll={handleScroll}
        className="kb-scroll flex h-72 flex-col gap-2 overflow-y-auto rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] p-3"
      >
        {chatQuery.isLoading && chatMessages.length === 0 ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-10 w-2/3" />
          </div>
        ) : chatQuery.isError && chatMessages.length === 0 ? (
          <div className="m-auto text-center text-[12px] text-[var(--kb-muted)]">
            <p>Could not load chat.</p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-2"
              onClick={() => void chatQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : chatMessages.length === 0 && outgoing.length === 0 ? (
          <p className="m-auto text-[12px] text-[var(--kb-muted)]">
            No messages yet. Start the match chat.
          </p>
        ) : (
          <>
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className="flex items-start gap-2.5 rounded border border-[var(--kb-border)] bg-[var(--kb-surface)] p-2.5 text-[12px]"
              >
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[var(--kb-surface-alt)] text-[11px] font-bold text-[var(--kb-accent)]">
                  {msg.userName
                    .split(/\s+/)
                    .map((p) => p[0] ?? '')
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold text-[var(--kb-text)]">
                      {msg.userName}
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--kb-muted)]">
                      {formatTimeAgo(msg.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-[14px] leading-snug text-[var(--kb-text)]">
                    {msg.text}
                  </p>
                </div>
              </div>
            ))}

            {outgoing.map((item) => (
              <div
                key={item.tempId}
                className="flex items-start justify-between gap-2 rounded border border-[var(--kb-border)] bg-[var(--kb-surface)]/70 p-2.5 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--kb-muted)]">
                    {user?.name ?? 'You'} •{' '}
                    {item.status === 'pending' ? 'Sending...' : 'Failed'}
                  </div>
                  <p className="mt-0.5 break-words text-[14px] text-[var(--kb-text)]">
                    {item.text}
                  </p>
                  {item.errorMessage && (
                    <p role="alert" className="mt-1 text-[11px] font-medium text-[var(--kb-wicket)]">
                      {item.errorMessage}
                    </p>
                  )}
                </div>
                {item.status === 'failed' && (
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => void sendMessageWithOptimistic(item.text, item.tempId)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] px-2 text-[11px] font-semibold text-[var(--kb-text)]"
                    >
                      <RotateCw className="h-3 w-3" /> Retry
                    </button>
                  </div>
                )}
              </div>
            ))}
          </>
        )}
      </div>

      {!user ? (
        <div className="flex items-center justify-between rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[12px] text-[var(--kb-muted)]">
          <span>Log in to join the match chat.</span>
          <Link to="/login" className="font-semibold text-[var(--kb-accent)] underline">
            Log in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Input
              aria-label="Chat message"
              placeholder="Write a message..."
              maxLength={280}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button
              type="submit"
              aria-label="Send chat message"
              disabled={!draft.trim() || cooldownSec > 0}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          {cooldownSec > 0 && (
            <p className="text-[12px] font-medium text-[var(--kb-boundary)]">
              Rate limit cooldown: wait {cooldownSec}s before sending again.
            </p>
          )}
        </form>
      )}
    </Card>
  );
}
