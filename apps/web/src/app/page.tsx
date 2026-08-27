'use client';

import { useState, useCallback } from 'react';
import { useScrollProgress } from '@/hooks/useScrollProgress';
import { useEvents } from '@/features/events/useEvents';
import { CinematicNavigation } from '@/components/layout/CinematicNavigation';
import GlobeHero from '@/components/globe/GlobeHero';
import CommandCenter from '@/components/layout/CommandCenter';
import CustomCursor from '@/components/ui/CustomCursor';
import LoadingScreen from '@/components/ui/LoadingScreen';

export default function HomePage() {
  const [loaded, setLoaded] = useState(false);
  const scrollProgress = useScrollProgress();
  const { events, selectedEventId, selectEvent } = useEvents();

  const activeSection = scrollProgress < 0.7 ? 'hero' : 'command';
  const heroScrollEnd = 0.85;
  const mapVisible = scrollProgress > heroScrollEnd;

  const handleLoadComplete = useCallback(() => {
    setLoaded(true);
  }, []);

  return (
    <main className="relative">
      {!loaded && <LoadingScreen onComplete={handleLoadComplete} />}

      <CustomCursor />

      <CinematicNavigation
        scrollProgress={scrollProgress}
        activeSection={activeSection}
      />

      {/* Cinematic hero — 280vh scroll space for continuous India transit */}
      <div className="relative" style={{ height: '280vh' }}>
        <div className="sticky top-0 h-screen">
          <GlobeHero scrollProgress={scrollProgress} />
        </div>
      </div>

      {/* Command center — fades in as globe dissolves */}
      <div
        className="relative"
        style={{
          marginTop: '-100vh',
          opacity: mapVisible ? 1 : 0,
          transition: 'opacity 1.2s cubic-bezier(0.16, 1, 0.3, 1)',
          pointerEvents: mapVisible ? 'auto' : 'none',
        }}
      >
        <CommandCenter
          events={events}
          selectedEventId={selectedEventId}
          onEventSelect={selectEvent}
        />
      </div>

      {/* Minimal footer */}
      <footer className="relative z-10 border-t border-white/[0.04] bg-[var(--bg-void)]">
        <div className="mx-auto max-w-6xl px-8 py-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-2">
              <span className="font-mono text-[10px] tracking-[0.2em] text-[#64748B]">
                SIH26162
              </span>
              <span className="text-[13px] text-[#94A3B8]">
                Industrial Thermal Intelligence Platform
              </span>
            </div>
            <div className="flex flex-col gap-1 text-right">
              <span className="text-[11px] text-[#64748B]">
                Satellite data: VIIRS / MODIS
              </span>
              <span className="text-[11px] text-[#64748B]">
                Smart India Hackathon 2026
              </span>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
