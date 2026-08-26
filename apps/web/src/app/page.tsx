'use client';

import { useScrollProgress } from '@/hooks/useScrollProgress';
import { useEvents } from '@/features/events/useEvents';
import { CinematicNavigation } from '@/components/layout/CinematicNavigation';
import GlobeHero from '@/components/globe/GlobeHero';
import CommandCenter from '@/components/layout/CommandCenter';
import CustomCursor from '@/components/ui/CustomCursor';

export default function HomePage() {
  const scrollProgress = useScrollProgress();
  const { events, selectedEventId, selectEvent } = useEvents();

  const activeSection = scrollProgress < 0.7 ? 'hero' : 'command';

  return (
    <main className="relative">
      <CustomCursor />

      <CinematicNavigation
        scrollProgress={scrollProgress}
        activeSection={activeSection}
      />

      <div className="relative">
        <div style={{ height: '200vh' }}>
          <div className="sticky top-0 h-screen">
            <GlobeHero scrollProgress={scrollProgress} />
          </div>
        </div>

        <div className="relative" style={{ marginTop: '-100vh' }}>
          <CommandCenter
            events={events}
            selectedEventId={selectedEventId}
            onEventSelect={selectEvent}
          />
        </div>
      </div>

      <footer className="relative z-10 flex items-center justify-center py-10">
        <span className="font-mono text-[9px] tracking-[0.15em] text-white/20">
          SIH26162 · Smart India Hackathon 2026
        </span>
      </footer>
    </main>
  );
}
