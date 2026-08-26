'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { SEVERITY_CONFIG, type SeverityLevel } from '@/lib/severity';

const LEGEND_ITEMS: SeverityLevel[] = ['critical', 'high', 'medium', 'low'];

export function MapLegend() {
  const [visible, setVisible] = useState(true);

  return (
    <div
      className="absolute bottom-4 left-4 z-10 rounded-md"
      style={{
        background: 'rgba(3,7,18,0.5)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: '1px solid rgba(255,255,255,0.06)',
      }}
    >
      <button
        onClick={() => setVisible((v) => !v)}
        className="flex items-center gap-2 px-2.5 py-1.5 text-white/30 transition-colors hover:text-white/50"
      >
        <span className="font-mono text-[9px] tracking-[0.1em] uppercase">Legend</span>
        <svg
          width="6"
          height="6"
          viewBox="0 0 8 8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className={cn(
            'ml-auto transition-transform duration-200',
            visible && 'rotate-180'
          )}
        >
          <path d="M1 3l3 3 3-3" />
        </svg>
      </button>

      {visible && (
        <div className="flex flex-col gap-1 border-t border-white/[0.05] px-2.5 pb-2 pt-1.5">
          {LEGEND_ITEMS.map((level) => {
            const config = SEVERITY_CONFIG[level];
            return (
              <div key={level} className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: config.color }}
                />
                <span className="font-mono text-[9px] text-white/40">
                  {config.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
