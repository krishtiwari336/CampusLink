import { Moon, Sun, ChevronDown, Wifi, WifiOff } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { PWAInstallButton } from './PWAInstallButton';
import { useCampusStore } from '../store/useCampusStore';

interface NavbarProps {
  currentRoute: string;
  onNavigate: (hash: string) => void;
}

export function Navbar({ currentRoute, onNavigate }: NavbarProps) {
  const {
    users,
    currentUser,
    loginAs,
    logout,
    aiEngineMode,
    theme,
    toggleTheme,
    isOnline,
    pendingSyncCount,
    syncNow,
  } = useCampusStore();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleRolePick = (userId: string) => {
    loginAs(userId);
    setSwitcherOpen(false);
    const picked = users.find((u) => u.id === userId);
    if (picked?.role === 'student') onNavigate('#/student');
    else if (picked?.role === 'staff') onNavigate('#/staff');
    else if (picked?.role === 'welfare') onNavigate('#/welfare');
    else if (picked?.role === 'faculty') onNavigate('#/faculty');
    else if (picked?.role === 'security') onNavigate('#/security');
  };

  const portalHref =
    currentUser?.role === 'student'
      ? '#/student'
      : currentUser?.role === 'staff'
      ? '#/staff'
      : currentUser?.role === 'welfare'
      ? '#/welfare'
      : currentUser?.role === 'faculty'
      ? '#/faculty'
      : currentUser?.role === 'security'
      ? '#/security'
      : '#/';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-[#1B2540] bg-white/90 dark:bg-[#05070F]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 h-14">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate(currentUser ? portalHref : '#/');
          }}
          className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-[#EBF2FF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22E3FF] rounded"
        >
          <svg
            viewBox="0 0 28 28"
            className="h-6 w-6 shrink-0"
            aria-hidden="true"
          >
            <circle
              cx="14"
              cy="14"
              r="11"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-[#0284C7] dark:text-[#22E3FF]"
            />
            <circle
              cx="14"
              cy="14"
              r="4"
              className="fill-[#0284C7] dark:fill-[#22E3FF]"
            />
            <circle
              cx="23"
              cy="8"
              r="2.2"
              className="fill-[#D97706] dark:fill-[#FFB020]"
            />
          </svg>
          <span>CampusLink</span>
        </a>

        {/* Zone 2: Clean Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          <a
            href={portalHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(portalHref);
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute !== '#/about' && currentRoute !== '#/selftest'
                ? 'border-[#0284C7] dark:border-[#22E3FF] text-slate-900 dark:text-[#EBF2FF]'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {currentUser ? 'Workspace' : 'Role Login'}
          </a>
          <a
            href="#/about"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('#/about');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute === '#/about'
                ? 'border-[#0284C7] dark:border-[#22E3FF] text-slate-900 dark:text-[#EBF2FF]'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            About
          </a>
        </nav>

        {/* Zone 3: Network Status Chip, AI Mode Badge, PWA Install, Theme Toggle & Role Switcher */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isOnline && pendingSyncCount > 0) {
                void syncNow(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap shrink-0 ${
              isOnline
                ? pendingSyncCount > 0
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-[#0284C7] dark:text-[#22E3FF]'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-[#4DFFB0]'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-[#FFB020]'
            }`}
            title={
              isOnline
                ? pendingSyncCount > 0
                  ? 'Online — click to sync queued offline items now'
                  : 'Connected'
                : `Offline mode — ${pendingSyncCount} item(s) waiting in IndexedDB`
            }
          >
            {isOnline ? (
              <Wifi className="h-3 w-3" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3 w-3" aria-hidden="true" />
            )}
            <span>
              {isOnline
                ? pendingSyncCount > 0
                  ? `Online (${pendingSyncCount} syncing)`
                  : 'Online'
                : `Offline, ${pendingSyncCount} pending`}
            </span>
          </button>

          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-medium whitespace-nowrap shrink-0 ${
              aiEngineMode === 'gemini'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-[#4DFFB0]'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-[#FFB020]'
            }`}
            title={
              aiEngineMode === 'gemini'
                ? 'Connected to Gemini structured triage'
                : 'Running offline Hinglish + English keyword engine'
            }
          >
            {aiEngineMode === 'gemini' ? 'AI: Gemini' : 'AI: Offline mode'}
          </span>

          <PWAInstallButton />

          <a
            href="#/about"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('#/about');
            }}
            className="md:hidden text-xs font-medium text-slate-700 dark:text-slate-300 px-2 py-1.5 whitespace-nowrap shrink-0"
          >
            About
          </a>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E2942] bg-slate-50 dark:bg-[#0B1020] text-slate-700 dark:text-slate-200 hover:border-cyan-500/50 transition-colors focus-visible:outline-2 focus-visible:outline-[#22E3FF]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Persistent Role Switcher */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setSwitcherOpen((o) => !o)}
              aria-expanded={switcherOpen}
              aria-haspopup="listbox"
              className="flex items-center gap-2 rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-900 dark:bg-[#22E3FF] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#05070F] hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#22E3FF]"
            >
              <span>
                {currentUser ? `${currentUser.name} · ${currentUser.role}` : 'Switch Role'}
              </span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {switcherOpen && (
              <div
                role="listbox"
                aria-label="Quick role switcher"
                className="animate-page-enter absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-[#1F2B47] bg-white dark:bg-[#0A0F1E] p-1.5 shadow-2xl"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Instant Demo Role Switch
                </div>
                {users.map((u) => {
                  const active = currentUser?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleRolePick(u.id)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? 'bg-cyan-500/15 text-[#0284C7] dark:text-[#22E3FF]'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div>
                        <div className="font-semibold">{u.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {u.subtitle}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] uppercase">
                        {u.role}
                      </span>
                    </button>
                  );
                })}
                {currentUser && (
                  <div className="mt-1 border-t border-slate-200 dark:border-slate-800 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSwitcherOpen(false);
                        logout();
                        onNavigate('#/');
                      }}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70"
                    >
                      Back to Role Login screen
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
