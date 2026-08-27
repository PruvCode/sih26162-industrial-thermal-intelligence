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
        'transition-all duration-500 ease-out',
        isOperational
          ? 'bg-[rgba(3,7,18,0.82)] border-b border-white/[0.05]'
          : 'bg-[rgba(3,7,18,0.45)]'
      )}
      style={{ backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' }}
    >
      <div
        className={cn(
          'mx-auto flex items-center justify-between',
          'transition-all duration-500 ease-out',
          isOperational ? 'h-12 px-6' : 'h-14 px-8'
        )}
      >
        {/* Logo — primary compact identifier */}
        <div
          className={cn(
            'flex items-center gap-3',
            'transition-all duration-500 ease-out',
            isOperational ? 'flex-1' : 'w-40'
          )}
        >
          <span
            className={cn(
              'font-mono text-[10px] tracking-[0.18em] text-white/40',
              'transition-all duration-500 ease-out',
              isOperational && 'text-white/30'
            )}
          >
            SIH26162
          </span>
          {!isOperational && (
            <span className="font-mono text-[8px] tracking-[0.12em] text-white/20 uppercase">
              Thermal Intelligence
            </span>
          )}
        </div>

        {/* Navigation Links */}
        <div
          className={cn(
            'flex items-center',
            'transition-all duration-500 ease-out',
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
                  'transition-colors duration-300 ease-out',
                  'group',
                  isActive
                    ? 'text-[var(--accent-cyan)]'
                    : 'text-white/35 hover:text-white/60'
                )}
              >
                {link.label}
                <span
                  className={cn(
                    'absolute -bottom-0.5 left-0 h-px',
                    'bg-[var(--accent-cyan)]',
                    'transition-all duration-300 ease-out',
                    isActive
                      ? 'w-full opacity-100'
                      : 'w-0 opacity-0 group-hover:w-full group-hover:opacity-60'
                  )}
                />
              </button>
            );
          })}
        </div>

        {/* System Status — breathing pulse, not ping */}
        <div
          className={cn(
            'flex items-center justify-end',
            'transition-all duration-500 ease-out',
            isOperational ? 'flex-1' : 'w-40'
          )}
        >
          <div
            className={cn(
              'flex items-center gap-2',
              'transition-all duration-500 ease-out',
              isOperational && 'scale-90 origin-right'
            )}
          >
            <span className="relative flex h-1.5 w-1.5">
              <span
                className="absolute inline-flex h-full w-full rounded-full bg-[#2EE6A6]"
                style={{
                  animation: 'breathPulse 3s ease-in-out infinite',
                }}
              />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#2EE6A6]" />
            </span>
            <span className="font-mono text-[8px] tracking-[0.15em] text-[#2EE6A6]/70">
              SYSTEM ACTIVE
            </span>
          </div>
        </div>
      </div>
    </nav>
  );
}
