'use client';

import { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import Map from '@/components/map/Map';
import { EventListPanel } from '@/components/panels/EventListPanel';
import { EventDetailDrawer } from '@/components/panels/EventDetailDrawer';
import { AnalyticsPanel } from '@/components/panels/AnalyticsPanel';
import { MapLegend } from '@/components/map/MapLegend';
import type { ThermalEvent } from '@/types/event';
import type { EventGeoJSONFeature } from '@/types/event';
import { MOCK_EVENTS_GEOJSON } from '@/mocks/events';
import { MOCK_ANALYTICS } from '@/mocks/analytics';

interface CommandCenterProps {
  events: ThermalEvent[];
  selectedEventId: string | null;
  onEventSelect: (id: string | null) => void;
}

export default function CommandCenter({
  events,
  selectedEventId,
  onEventSelect,
}: CommandCenterProps) {
  const [detailTab, setDetailTab] = useState<'evidence' | 'history'>('evidence');
  const [hoveredCoords, setHoveredCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;
  const geoFeatures = MOCK_EVENTS_GEOJSON.features as EventGeoJSONFeature[];

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const h = now.getUTCHours().toString().padStart(2, '0');
      const m = now.getUTCMinutes().toString().padStart(2, '0');
      const s = now.getUTCSeconds().toString().padStart(2, '0');
      setCurrentTime(`${h}:${m}:${s}`);
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatCoord = (value: number, type: 'lat' | 'lng'): string => {
    const dir = type === 'lat' ? (value >= 0 ? 'N' : 'S') : (value >= 0 ? 'E' : 'W');
    return `${Math.abs(value).toFixed(4)}° ${dir}`;
  };

  return (
    <section className="relative h-screen w-full overflow-hidden bg-[var(--bg-void)]">
      {/* Map */}
      <Map
        events={geoFeatures}
        selectedEventId={selectedEventId}
        onEventClick={onEventSelect}
        onMapClick={() => onEventSelect(null)}
        onMapHover={(lng, lat) => setHoveredCoords({ lng, lat })}
        className={cn(
          'absolute inset-0 z-0 cursor-crosshair transition-opacity duration-700',
          selectedEventId ? 'opacity-80' : 'opacity-100'
        )}
      />

      {/* Floating panels */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        {/* Left: Event list */}
        <div className={cn(
          'pointer-events-auto absolute left-5 top-16 w-[280px] max-h-[calc(100vh-100px)]',
          'rounded-xl overflow-hidden',
          !prefersReducedMotion && 'animate-fade-in-up'
        )}>
          <EventListPanel
            events={events}
            selectedId={selectedEventId}
            onSelect={onEventSelect}
          />
        </div>

        {/* Right: Detail drawer */}
        <div
          className={cn(
            'pointer-events-auto absolute right-5 top-16 w-[380px]',
            'rounded-xl overflow-hidden',
            'transition-all duration-500',
            selectedEvent
              ? cn('translate-x-0 opacity-100', !prefersReducedMotion && 'animate-slide-in-right')
              : 'translate-x-4 opacity-0 pointer-events-none'
          )}
        >
          {selectedEvent && (
            <EventDetailDrawer
              event={selectedEvent}
              onClose={() => onEventSelect(null)}
              activeTab={detailTab}
              onTabChange={setDetailTab}
            />
          )}
        </div>

        {/* Right: Analytics (when no event selected) */}
        <div
          className={cn(
            'pointer-events-auto absolute right-5 top-16 w-[240px]',
            'rounded-xl overflow-hidden',
            'transition-all duration-500',
            !selectedEvent
              ? cn('translate-x-0 opacity-100', !prefersReducedMotion && 'animate-fade-in')
              : 'translate-x-4 opacity-0 pointer-events-none'
          )}
        >
          <AnalyticsPanel data={MOCK_ANALYTICS} />
        </div>

        {/* Legend */}
        <div className="pointer-events-auto">
          <MapLegend />
        </div>
      </div>

      {/* Bottom status bar */}
      <div
        className={cn(
          'fixed bottom-0 left-0 right-0 z-20 h-8',
          'flex items-center justify-between px-6',
          'border-t border-white/[0.04]',
          !prefersReducedMotion && 'animate-fade-in'
        )}
        style={{
          background: 'rgba(5, 7, 11, 0.85)',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* Coordinates */}
        <span className="min-w-[200px] font-mono text-[10px] tracking-wider text-[#94A3B8]/60 tabular-nums">
          {hoveredCoords
            ? `${formatCoord(hoveredCoords.lat, 'lat')}, ${formatCoord(hoveredCoords.lng, 'lng')}`
            : '22.4738° N, 70.9422° E'}
        </span>

        {/* Breadcrumb */}
        <span className="font-mono text-[9px] tracking-[0.10em] text-[#64748B]/60">
          EARTH / INDIA / GUJARAT / JAMNAGAR
        </span>

        {/* Status */}
        <span className="flex items-center gap-2 min-w-[240px] justify-end font-mono text-[10px] tracking-wider text-[#94A3B8]/60">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#22C55E] animate-pulse" />
          <span className="text-[#22C55E]/70">MONITORING</span>
          <span className="text-[#64748B]/30">|</span>
          <span className="tabular-nums">{MOCK_EVENTS_GEOJSON.features.length.toLocaleString()} EVENTS</span>
          <span className="text-[#64748B]/30">|</span>
          <span className="tabular-nums">{currentTime} UTC</span>
        </span>
      </div>
    </section>
  );
}
