import type { EventFilters, Pagination } from '@/types/event';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!res.ok) {
    throw new ApiError(res.status, `API error: ${res.statusText}`);
  }

  return res.json();
}

export async function fetchEvents(filters: EventFilters = {}) {
  const params = new URLSearchParams();

  if (filters.bbox) {
    params.set('bbox', filters.bbox.join(','));
  }
  if (filters.classes?.length) {
    params.set('class', filters.classes.join(','));
  }
  if (filters.confidenceMin !== undefined) {
    params.set('confidence_min', String(filters.confidenceMin));
  }
  if (filters.startDate) {
    params.set('start_date', filters.startDate);
  }
  if (filters.endDate) {
    params.set('end_date', filters.endDate);
  }
  if (filters.source) {
    params.set('source', filters.source);
  }
  params.set('limit', String(filters.limit || 500));
  params.set('offset', String(filters.offset || 0));

  return request<{ type: string; features: unknown[]; meta: { pagination: Pagination } }>(
    `/events?${params.toString()}`
  );
}

export async function fetchEventDetail(eventId: string) {
  return request<unknown>(`/events/${eventId}`);
}

export async function fetchEventEvidence(eventId: string) {
  return request<unknown>(`/events/${eventId}/evidence`);
}

export async function fetchEventHistory(eventId: string) {
  return request<unknown>(`/events/${eventId}/history`);
}

export async function fetchAnalyticsSummary(bbox?: [number, number, number, number]) {
  const params = new URLSearchParams();
  if (bbox) params.set('bbox', bbox.join(','));
  return request<unknown>(`/analytics/summary?${params.toString()}`);
}

export async function fetchClusters(bbox?: [number, number, number, number]) {
  const params = new URLSearchParams();
  if (bbox) params.set('bbox', bbox.join(','));
  return request<unknown>(`/analytics/clusters?${params.toString()}`);
}

export async function fetchHealth() {
  return request<{ status: string; checks: Record<string, string>; version: string }>(
    '/health'
  );
}
