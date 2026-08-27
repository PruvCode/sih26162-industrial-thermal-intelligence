'use client';

import { cn } from '@/lib/utils';

interface CinematicNavigationProps {
  scrollProgress: number;
  activeSection: 'hero' | 'command' | 'analytics';
}

const navLinks = [
  { label: 'COMMAND', section: 'command' as const },
  { label: 'EVENTS', section: 'events' as const },
  { label: 'ANALYTICS', section: 'analytics' as const },
  { label: 'ABOUT', section: 'about' as const },
];

export function CinematicNavigation({
  scrollProgress,
  activeSection,
}: CinematicNavigationProps) {
  const isOperational = scrollProgress >= 0.7;

  return (
    <nav
      className={cn(
        'fixed top-0 left-0 right-0 z-50',
        'transition-all duration-700',
        isOperational
          ? 'bg-[rgba(5,7,11,0.8)] border-b border-white/[0.04]'
          : 'bg-[rgba(5,7,11,0.15)]'
      )}
      style={{
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
    >
      <div
        className={cn(
          'mx-auto flex items-center justify-between',
          'transition-all duration-700',
          isOperational ? 'h-12 px-6 max-w-[1800px]' : 'h-14 px-8 max-w-[1600px]'
        )}
      >
        {/* Logo — left */}
        <div
          className={cn(
            'flex items-center gap-3',
            'transition-all duration-700',
            isOperational ? 'flex-1' : 'w-52'
          )}
        >
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/35 font-medium">
            SIH26162
          </span>
          {!isOperational && (
            <span className="hidden md:inline text-[11px] text-white/18 font-light tracking-wide">
              Industrial Thermal Intelligence
            </span>
          )}
        </div>

        {/* Navigation Links — center/right */}
        <div
          className={cn(
            'flex items-center',
            'transition-all duration-700',
            isOperational ? 'gap-6' : 'gap-8'
          )}
        >
          {navLinks.map((link) => {
            const isActive = activeSection === link.section;
            return (
              <button
                key={link.label}
                className={cn(
                  'relative font-mono text-[9px] tracking-[0.15em] uppercase',
                  'transition-colors duration-300',
                  'group',
                  isActive
                    ? 'text-[var(--accent-cyan)]'
                    : 'text-white/35 hover:text-white/55'
                )}
              >
                {link.label}
                <span
                  className={cn(
                    'absolute -bottom-0.5 left-0 h-px',
                    'bg-[var(--accent-cyan)]',
                    'transition-all duration-300',
                    isActive
                      ? 'w-full opacity-100'
                      : 'w-0 opacity-0 group-hover:w-full group-hover:opacity-40'
                  )}
                />
              </button>
            );
          })}
        </div>

        {/* System Status — far right */}
        <div
          className={cn(
            'flex items-center justify-end',
            'transition-all duration-700',
            isOperational ? 'flex-1' : 'w-52'
          )}
        >
          <div className="flex items-center gap-2">
            <span className="relative flex h-[5px] w-[5px]">
              <span
                className="absolute inline-flex h-full w-full rounded-full bg-[#22C55E]/40"
                style={{ animation: 'statusBreath 3.5s ease-in-out infinite' }}
              />
              <span className="relative inline-flex h-[5px] w-[5px] rounded-full bg-[#22C55E]/70" />
            </span>
            <span className="font-mono text-[8px] tracking-[0.14em] text-[#22C55E]/55">
              SYSTEM ACTIVE
            </span>
          </div>
        </div>
      </div>
    </nav>
  );
}
