import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { HelpCircle, Mic, MicOff, Send, ShieldCheck, Volume2 } from 'lucide-react';
import type { AskResponse } from '@krikbuzz/contracts';
import { ApiClientError, api } from '../../lib/api.js';
import { useAuthStore } from '../../stores/authStore.js';
import { Button } from '../../components/ui/Button.js';
import { Badge, Card } from '../../components/ui/Card.js';
import { Input } from '../../components/ui/Input.js';

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the run rate?',
  'Who is the best bowler?',
  'When was the last wicket?',
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function AskPanel({ matchId }: { matchId: string }) {
  const user = useAuthStore((s) => s.user);
  const [question, setQuestion] = useState('');
  const [lastResult, setLastResult] = useState<AskResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const speechCtor = typeof window !== 'undefined' ? getSpeechRecognitionCtor() : null;
  const speechSynthSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const askMutation = useMutation({
    mutationFn: (q: string) => api.ask(matchId, q),
    onSuccess: (res) => {
      setErrorMsg(null);
      setLastResult(res);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not get an answer right now.');
      }
    },
  });

  const submitQuestion = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setQuestion(trimmed);
    askMutation.mutate(trimmed);
  };

  const handleVoiceAsk = () => {
    if (!speechCtor || listening) return;
    const rec = new speechCtor();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      setListening(false);
      if (transcript) {
        submitQuestion(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  const speakAnswer = (text: string) => {
    if (!speechSynthSupported) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utter);
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <HelpCircle className="h-4 w-4 text-[var(--kb-accent)]" aria-hidden="true" />
            <h2 className="text-[14px] font-bold tracking-tight">Ask the Match</h2>
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--kb-muted)]">
            English or Hinglish • Backed by recorded stats
          </p>
        </div>
        <Badge tone="muted">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Grounded
        </Badge>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={!user || askMutation.isPending}
            onClick={() => submitQuestion(s)}
            className="min-h-[36px] rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--kb-text)] hover:border-[var(--kb-accent)] disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {!user ? (
        <div className="flex items-center justify-between rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[12px] text-[var(--kb-muted)]">
          <span>Log in to ask grounded questions about this match.</span>
          <Link to="/login" className="font-semibold text-[var(--kb-accent)] underline">
            Log in
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="flex gap-2"
        >
          <Input
            aria-label="Ask a question about the match"
            placeholder="e.g. Top scorer? Run rate? Sabse zyada wicket?"
            maxLength={200}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          {speechCtor && (
            <Button
              type="button"
              variant="secondary"
              aria-label={listening ? 'Listening for voice question' : 'Voice Ask'}
              onClick={handleVoiceAsk}
            >
              {listening ? (
                <MicOff className="h-4 w-4 text-[var(--kb-wicket)]" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
          )}
          <Button
            type="submit"
            aria-label="Submit question"
            disabled={!question.trim() || askMutation.isPending}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      )}

      {errorMsg && (
        <p role="alert" className="text-[12px] font-medium text-[var(--kb-wicket)]">
          {errorMsg}
        </p>
      )}

      {lastResult && (
        <div className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] p-3">
          <div className="flex items-center justify-between gap-2">
            <Badge tone={lastResult.grounded ? 'live' : 'muted'}>
              {lastResult.grounded ? `Verified • ${lastResult.intent}` : 'Out of scope'}
            </Badge>
            {speechSynthSupported && (
              <button
                type="button"
                aria-label="Speak answer aloud"
                onClick={() => speakAnswer(lastResult.answer)}
                className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded text-[var(--kb-muted)] hover:bg-[var(--kb-surface-alt)] hover:text-[var(--kb-text)]"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-[14px] leading-snug text-[var(--kb-text)]">
            {lastResult.answer}
          </p>

          {lastResult.table && lastResult.table.rows.length > 0 && (
            <div className="mt-3 overflow-x-auto border-t border-[var(--kb-border)] pt-2">
              <table className="w-full text-left text-[12px] tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--kb-border)] text-[11px] uppercase text-[var(--kb-muted)]">
                    {lastResult.table.columns.map((col) => (
                      <th key={col} className="py-1 pr-2 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lastResult.table.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-b border-[var(--kb-border)]/50">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={cIdx === 0 ? 'py-1.5 pr-2 font-semibold' : 'py-1.5 pr-2'}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
