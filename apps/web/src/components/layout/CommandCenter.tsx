'use client';

import { useState, useEffect, useRef } from 'react';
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
  const [detailTab, setDetailTab] = useState<'evidence' | 'timeline'>('evidence');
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
      const hours = now.getUTCHours().toString().padStart(2, '0');
      const minutes = now.getUTCMinutes().toString().padStart(2, '0');
      setCurrentTime(`${hours}:${minutes}`);
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatCoord = (value: number, type: 'lat' | 'lng'): string => {
    const dir = type === 'lat' ? (value >= 0 ? 'N' : 'S') : (value >= 0 ? 'E' : 'W');
    return `${Math.abs(value).toFixed(4)}° ${dir}`;
  };

  const animationClass = prefersReducedMotion
    ? 'opacity-100 translate-y-0'
    : 'animate-in fade-in slide-in-from-bottom-2 duration-300';

  return (
    <section className="relative h-screen w-full overflow-hidden">
      <Map
        events={geoFeatures}
        selectedEventId={selectedEventId}
        onEventClick={onEventSelect}
        onMapClick={() => onEventSelect(null)}
        onMapHover={(lng, lat) => setHoveredCoords({ lng, lat })}
        className={cn(
          'absolute inset-0 z-0 cursor-crosshair transition-opacity duration-300',
          selectedEventId ? 'opacity-70' : 'opacity-100'
        )}
      />

      <div className="absolute inset-0 z-10 pointer-events-none">
        <div className={cn(
          'pointer-events-auto absolute left-6 top-20 w-[300px] max-h-[calc(100vh-120px)]',
          'rounded-xl overflow-hidden',
          animationClass
        )}>
          <EventListPanel
            events={events}
            selectedId={selectedEventId}
            onSelect={onEventSelect}
          />
        </div>

        <div
          className={cn(
            'pointer-events-auto absolute right-6 top-20 w-[380px]',
            'rounded-xl overflow-hidden',
            'transition-all duration-300 ease-out',
            selectedEvent
              ? cn('translate-x-0 opacity-100', !prefersReducedMotion && 'animate-in fade-in slide-in-from-right-4')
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

        <div
          className={cn(
            'pointer-events-auto absolute right-6 top-20 w-[260px]',
            'rounded-xl overflow-hidden',
            'transition-all duration-300 ease-out',
            !selectedEvent
              ? cn('translate-x-0 opacity-100', !prefersReducedMotion && 'animate-in fade-in slide-in-from-right-2')
              : 'translate-x-4 opacity-0 pointer-events-none'
          )}
        >
          <AnalyticsPanel data={MOCK_ANALYTICS} />
        </div>

        <div className="pointer-events-auto">
          <MapLegend />
        </div>
      </div>

      <div
        className={cn(
          'fixed bottom-0 left-0 right-0 z-20 h-9',
          'flex items-center justify-between px-6',
          'bg-white/[0.06] backdrop-blur-md',
          'border-t border-white/[0.06]',
          'text-[10px] font-mono tracking-wider text-white/60',
          animationClass
        )}
      >
        <span className="min-w-[180px]">
          {hoveredCoords
            ? `${formatCoord(hoveredCoords.lat, 'lat')}, ${formatCoord(hoveredCoords.lng, 'lng')}`
            : '22.4738° N, 70.9422° E'}
        </span>

        <span className="text-center uppercase">
          EARTH / INDIA / GUJARAT / JAMNAGAR
        </span>

        <span className="flex items-center gap-2 min-w-[180px] justify-end">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>MONITORING</span>
          <span className="text-white/40">|</span>
          <span>{MOCK_EVENTS_GEOJSON.features.length.toLocaleString()} EVENTS</span>
          <span className="text-white/40">|</span>
          <span>{currentTime} UTC</span>
        </span>
      </div>
    </section>
  );
}
