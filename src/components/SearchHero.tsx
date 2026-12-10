import { useEffect, useRef, type FormEvent } from 'react';
import { Activity, Search } from 'lucide-react';

export type AuditMode = 'single' | 'compare';

interface SearchHeroProps {
  usernameInput: string;
  onUsernameChange: (value: string) => void;
  onSubmit: (usernameOverride?: string) => void;
  onExploreSample: () => void;
  onResetToLanding: () => void;
  isLoading: boolean;
}

export function SearchHero({
  usernameInput,
  onUsernameChange,
  onSubmit,
  onExploreSample,
  onResetToLanding,
  isLoading,
}: SearchHeroProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = usernameInput.trim().replace(/^@/, '');
    if (!normalized || normalized.toLowerCase() === 'maya-lin-dev') {
      onExploreSample();
      return;
    }
    onSubmit(normalized);
  };

  const hasQuery = usernameInput.trim().length > 0;

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-white/[0.08] bg-[#080A10]/80 backdrop-blur-xl">
      <form
        onSubmit={handleFormSubmit}
        className="mx-auto flex h-full max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6"
      >
        {/* Clean Brand Wordmark with Multi-Color Gradient */}
        <button
          type="button"
          onClick={onResetToLanding}
          className="group flex shrink-0 items-center gap-2.5 text-left transition-opacity duration-200 hover:opacity-90"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 via-violet-500 to-fuchsia-500 text-white shadow-md shadow-violet-500/25">
            <Activity className="h-3.5 w-3.5" />
          </span>
          <span className="font-display text-[15px] font-semibold tracking-tight text-[#FAFAFA]">
            Git
            <span className="bg-gradient-to-r from-cyan-400 via-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
              Pulse
            </span>
          </span>
        </button>

        {/* Centered ⌘K Search Bar */}
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]" />
          <input
            ref={inputRef}
            type="text"
            value={usernameInput}
            onChange={(e) => onUsernameChange(e.target.value)}
            placeholder="Search GitHub username..."
            aria-label="Search GitHub username"
            className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#10131C]/80 pl-9 pr-14 text-sm text-[#FAFAFA] placeholder-[#71717A] outline-none transition-all duration-200 ease-out focus:border-violet-500/60 focus:bg-[#161A27]"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-white/[0.08] bg-[#161A27] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] sm:inline-block">
            ⌘K
          </kbd>
        </div>

        {/* Primary CTA + Quick Sample Action */}
        <div className="flex shrink-0 items-center gap-2">
          {hasQuery && (
            <button
              type="button"
              onClick={onExploreSample}
              className="inline-flex h-9 items-center rounded-xl border border-white/[0.08] bg-[#10131C]/80 px-2.5 font-sans text-xs font-medium text-[#A1A1AA] transition-all duration-200 ease-out hover:border-violet-500/40 hover:text-[#FAFAFA] sm:px-3"
            >
              Sample
            </button>
          )}
          <button
            type="submit"
            disabled={isLoading}
            className="h-9 shrink-0 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-4 font-sans text-xs font-medium text-white shadow-lg shadow-violet-500/20 transition-all duration-200 ease-out hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            {isLoading ? 'Scanning...' : hasQuery ? 'Analyze' : 'Sample'}
          </button>
        </div>
      </form>
    </header>
  );
}
