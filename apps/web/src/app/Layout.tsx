import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, LogOut, Menu, Moon, Share2, Sun, X } from 'lucide-react';
import { api, ApiClientError } from '../lib/api.js';
import { useAuthStore } from '../stores/authStore.js';
import { useThemeStore } from '../stores/themeStore.js';
import { cn } from '../lib/utils.js';
import { Button } from '../components/ui/Button.js';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function Layout() {
  const { token, user, setAuth, clearAuth } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const location = useLocation();

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void api
      .me()
      .then((res) => {
        if (!cancelled) setAuth(token, res.user);
      })
      .catch((err) => {
        if (!cancelled && err instanceof ApiClientError && err.status === 401) {
          clearAuth();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, setAuth, clearAuth]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleShare = async () => {
    const url = window.location.href;
    const title = 'Krikbuzz Live — Match Centre';
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareNote('Link copied');
        window.setTimeout(() => setShareNote(null), 2000);
      }
    } catch {
      // Ignore clipboard error
    }
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--kb-bg)] text-[var(--kb-text)]">
      <header className="border-b border-[var(--kb-border)] bg-[var(--kb-surface)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2 font-score text-[24px] font-extrabold tracking-tight text-[var(--kb-text)]"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--kb-accent)]" />
              <span>
                KRIKBUZZ <span className="text-[var(--kb-accent)]">LIVE</span>
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              <NavLink
                to="/match/demo"
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded px-3 py-1.5 text-[12px] font-semibold transition-colors',
                    isActive
                      ? 'bg-[var(--kb-surface-alt)] text-[var(--kb-text)]'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
                  )
                }
              >
                Live Match
              </NavLink>
              <NavLink
                to="/match/practice"
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded px-3 py-1.5 text-[12px] font-semibold transition-colors',
                    isActive
                      ? 'bg-[var(--kb-surface-alt)] text-[var(--kb-text)]'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
                  )
                }
              >
                Practice Ground
              </NavLink>
              <NavLink
                to="/architecture"
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded px-3 py-1.5 text-[12px] font-semibold transition-colors',
                    isActive
                      ? 'bg-[var(--kb-surface-alt)] text-[var(--kb-text)]'
                      : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
                  )
                }
              >
                3D Workflow
              </NavLink>
              {user?.role === 'admin' && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    cn(
                      'whitespace-nowrap rounded px-3 py-1.5 text-[12px] font-semibold transition-colors',
                      isActive
                        ? 'bg-[var(--kb-accent)]/15 text-[var(--kb-accent)]'
                        : 'text-[var(--kb-accent)] hover:bg-[var(--kb-accent)]/10',
                    )
                  }
                >
                  Admin
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {installPrompt && (
              <Button variant="secondary" size="sm" onClick={() => void handleInstall()}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Install</span>
              </Button>
            )}

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Share match link"
              title="Share match link"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] hover:border-[var(--kb-accent)]/50"
            >
              <Share2 className="h-4 w-4" />
            </button>
            {shareNote && (
              <span role="status" className="text-[12px] font-semibold text-[var(--kb-accent)]">
                {shareNote}
              </span>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] hover:border-[var(--kb-accent)]/50"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden items-center gap-1.5 sm:flex">
              {user ? (
                <>
                  <span className="inline-flex items-center gap-2 rounded border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] px-2.5 py-2 text-[12px] font-semibold text-[var(--kb-text)]">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-[var(--kb-accent)] text-[11px] font-bold text-[var(--kb-accent-fg)]">
                      {user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[110px] truncate lg:inline">{user.name}</span>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label="Log out"
                    onClick={() => clearAuth()}
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Log out</span>
                  </Button>
                </>
              ) : (
                <>
                  <Link to="/login">
                    <Button variant="ghost" size="sm">
                      Log in
                    </Button>
                  </Link>
                  <Link to="/signup">
                    <Button size="sm">Sign up</Button>
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden border-t border-[var(--kb-border)] bg-[var(--kb-surface)] md:hidden"
            >
              <nav aria-label="Mobile Navigation" className="flex flex-col gap-1 px-4 py-3">
                <Link
                  to="/"
                  className="flex min-h-[44px] items-center rounded px-3 text-[14px] font-semibold hover:bg-[var(--kb-surface-alt)]"
                >
                  Home
                </Link>
                <Link
                  to="/match/demo"
                  className="flex min-h-[44px] items-center rounded px-3 text-[14px] font-semibold hover:bg-[var(--kb-surface-alt)]"
                >
                  Live Match
                </Link>
                <Link
                  to="/match/practice"
                  className="flex min-h-[44px] items-center rounded px-3 text-[14px] font-semibold hover:bg-[var(--kb-surface-alt)]"
                >
                  Practice Ground
                </Link>
                <Link
                  to="/architecture"
                  className="flex min-h-[44px] items-center rounded px-3 text-[14px] font-semibold hover:bg-[var(--kb-surface-alt)]"
                >
                  3D Workflow
                </Link>
                {user?.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="flex min-h-[44px] items-center rounded px-3 text-[14px] font-semibold text-[var(--kb-accent)] hover:bg-[var(--kb-surface-alt)]"
                  >
                    Admin Simulator
                  </Link>
                )}
                <Link
                  to="/credits"
                  className="flex min-h-[44px] items-center rounded px-3 text-[14px] font-semibold text-[var(--kb-muted)] hover:bg-[var(--kb-surface-alt)]"
                >
                  Media Credits
                </Link>
                <div className="mt-2 border-t border-[var(--kb-border)] pt-2 sm:hidden">
                  {user ? (
                    <div className="flex items-center justify-between px-3 py-1">
                      <span className="text-[12px] font-semibold text-[var(--kb-muted)]">
                        {user.name}
                      </span>
                      <Button variant="ghost" size="sm" onClick={() => clearAuth()}>
                        Log out
                      </Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <Link to="/login">
                        <Button variant="secondary" className="w-full">
                          Log in
                        </Button>
                      </Link>
                      <Link to="/signup">
                        <Button className="w-full">Sign up</Button>
                      </Link>
                    </div>
                  )}
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--kb-border)] bg-[var(--kb-surface)] py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-[12px] text-[var(--kb-muted)] sm:px-6">
          <span>Krikbuzz Live • Broadcast T20 Match Centre</span>
          <div className="flex items-center gap-4">
            <Link to="/match/demo" className="hover:text-[var(--kb-text)]">
              Live Demo
            </Link>
            <Link to="/match/practice" className="hover:text-[var(--kb-text)]">
              Practice
            </Link>
            <Link to="/architecture" className="hover:text-[var(--kb-text)]">
              3D Workflow
            </Link>
            <Link to="/credits" className="font-semibold text-[var(--kb-text)] underline">
              Credits
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
