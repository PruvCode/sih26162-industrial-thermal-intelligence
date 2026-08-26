'use client';

import { useState, useMemo } from 'react';
import { MOCK_EVENTS } from '@/mocks/events';
import type { ThermalEvent } from '@/types/event';

export function useEvents() {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const events = useMemo<ThermalEvent[]>(() => MOCK_EVENTS, []);

  const selectedEvent = useMemo<ThermalEvent | null>(
    () => events.find((e) => e.id === selectedId) ?? null,
    [events, selectedId]
  );

  const selectEvent = (id: string | null) => {
    setSelectedId(id);
  };

  return {
    events,
    selectedEvent,
    selectedEventId: selectedId,
    selectEvent,
    isLoading: false,
  };
}
