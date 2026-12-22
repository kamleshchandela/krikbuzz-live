import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Eye, EyeOff } from 'lucide-react';
import { ApiClientError, api } from '../../lib/api.js';
import { useAuthStore } from '../../stores/authStore.js';
import { Button } from '../../components/ui/Button.js';
import { Card } from '../../components/ui/Card.js';
import { Input } from '../../components/ui/Input.js';

function AuthSplitShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12"
    >
      <Card className="grid overflow-hidden p-0 md:grid-cols-12">
        <div className="relative min-h-[200px] bg-[#0A0F1C] md:col-span-5">
          <picture>
            <source srcSet="/media/cricket-ball-hand.avif" type="image/avif" />
            <source srcSet="/media/cricket-ball-hand.webp" type="image/webp" />
            <img
              src="/media/cricket-ball-hand.jpg"
              alt="Hand gripping a red leather cricket ball"
              width={800}
              height={1000}
              className="h-full w-full object-cover opacity-85"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0F1C]/90 via-[#0A0F1C]/35 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#B6F23A]">
              Krikbuzz Live
            </div>
            <p className="mt-1 text-[14px] font-semibold">
              Join live over predictions, fan chat, and grounded match stats.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 md:col-span-7">
          <h1 className="font-score text-[28px] font-extrabold tracking-tight">{title}</h1>
          <p className="mt-1 text-[14px] text-[var(--kb-muted)]">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </Card>
    </motion.div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => api.login({ email: email.trim().toLowerCase(), password }),
    onSuccess: (res) => {
      setAuth(res.token, res.user);
      navigate('/match/demo');
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to log in right now.',
      );
    },
  });

  return (
    <AuthSplitShell title="Sign in" subtitle="Access predictions, fan chat, and Ask the Match.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-[12px] font-semibold">
            Email
          </label>
          <Input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="fan@example.com"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-[12px] font-semibold">
            Password
          </label>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1 top-1/2 inline-flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-[12px] font-medium text-[var(--kb-wicket)]">
            {errorMsg}
          </p>
        )}

        <Button type="submit" size="lg" disabled={mutation.isPending}>
          {mutation.isPending ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-5 text-center text-[12px] text-[var(--kb-muted)]">
        New to Krikbuzz Live?{' '}
        <Link to="/signup" className="font-semibold text-[var(--kb-accent)] underline">
          Create a fan account
        </Link>
      </p>
    </AuthSplitShell>
  );
}

export function SignupPage() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      api.signup({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      }),
    onSuccess: (res) => {
      setAuth(res.token, res.user);
      navigate('/match/demo');
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to sign up right now.',
      );
    },
  });

  return (
    <AuthSplitShell title="Create Fan Account" subtitle="Predict overs and climb the match leaderboard.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div>
          <label htmlFor="signup-name" className="mb-1.5 block text-[12px] font-semibold">
            Display Name
          </label>
          <Input
            id="signup-name"
            type="text"
            required
            minLength={2}
            maxLength={30}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aarav"
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="mb-1.5 block text-[12px] font-semibold">
            Email
          </label>
          <Input
            id="signup-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="aarav@example.com"
          />
        </div>

        <div>
          <label htmlFor="signup-password" className="mb-1.5 block text-[12px] font-semibold">
            Password
          </label>
          <div className="relative">
            <Input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1 top-1/2 inline-flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {errorMsg && (
          <p role="alert" className="text-[12px] font-medium text-[var(--kb-wicket)]">
            {errorMsg}
          </p>
        )}

        <Button type="submit" size="lg" disabled={mutation.isPending}>
          {mutation.isPending ? 'Creating account...' : 'Create fan account'}
        </Button>
      </form>

      <p className="mt-5 text-center text-[12px] text-[var(--kb-muted)]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[var(--kb-accent)] underline">
          Log in
        </Link>
      </p>
    </AuthSplitShell>
  );
}
