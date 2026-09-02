import type { AnalyticsSummary } from '@/types/event';

export const MOCK_ANALYTICS: AnalyticsSummary = {
  period: {
    start: '2024-01-08T00:00:00Z',
    end: '2024-01-15T23:59:59Z',
  },
  totals: {
    events: 12543,
    classified: 12498,
    unclassified: 45,
  },
  byClass: [
    { class: 'industrial_fire', count: 342, avgConfidence: 0.87 },
    { class: 'persistent_thermal_source', count: 1876, avgConfidence: 0.82 },
    { class: 'natural_wildfire', count: 8921, avgConfidence: 0.79 },
    { class: 'other', count: 1359, avgConfidence: 0.65 },
  ],
  bySource: [
    { source: 'MODIS_NRT', count: 4211 },
    { source: 'VIIRS_SNPP_NRT', count: 5123 },
    { source: 'VIIRS_NOAA20_NRT', count: 3209 },
  ],
  byDay: [
    { date: '2024-01-15', count: 1823 },
    { date: '2024-01-14', count: 1756 },
    { date: '2024-01-13', count: 1698 },
    { date: '2024-01-12', count: 1534 },
    { date: '2024-01-11', count: 1721 },
    { date: '2024-01-10', count: 1856 },
    { date: '2024-01-09', count: 2155 },
  ],
  topClusters: [
    { clusterId: 1, detectionCount: 45, centroid: [70.138, 22.436], dominantClass: 'industrial_fire' },
    { clusterId: 5, detectionCount: 38, centroid: [70.135, 22.435], dominantClass: 'persistent_thermal_source' },
    { clusterId: 2, detectionCount: 32, centroid: [72.892, 19.012], dominantClass: 'industrial_fire' },
    { clusterId: 6, detectionCount: 28, centroid: [74.8, 12.9], dominantClass: 'persistent_thermal_source' },
    { clusterId: 10, detectionCount: 25, centroid: [87.3, 23.53], dominantClass: 'persistent_thermal_source' },
  ],
};

export const MOCK_DAILY_TREND = MOCK_ANALYTICS.byDay.map((d) => ({
  date: d.date,
  industrial_fire: Math.round(d.count * 0.027),
  persistent_thermal_source: Math.round(d.count * 0.15),
  natural_wildfire: Math.round(d.count * 0.71),
  other: Math.round(d.count * 0.11),
}));

export const MOCK_REGIONAL_DATA = [
  { state: 'Gujarat', fires: 89, persistent: 234, wildfire: 456, other: 67 },
  { state: 'Maharashtra', fires: 67, persistent: 189, wildfire: 345, other: 45 },
  { state: 'Odisha', fires: 34, persistent: 156, wildfire: 289, other: 34 },
  { state: 'West Bengal', fires: 28, persistent: 123, wildfire: 198, other: 23 },
  { state: 'Andhra Pradesh', fires: 45, persistent: 178, wildfire: 312, other: 38 },
  { state: 'Karnataka', fires: 23, persistent: 98, wildfire: 234, other: 19 },
  { state: 'Tamil Nadu', fires: 19, persistent: 87, wildfire: 178, other: 15 },
];
