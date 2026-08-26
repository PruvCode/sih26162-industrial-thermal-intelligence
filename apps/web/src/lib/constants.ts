export const APP_NAME = 'SIH26162';
export const APP_TAGLINE = 'Industrial Thermal Intelligence';
export const APP_DESCRIPTION =
  'AI-based detection and classification of industrial fires and persistent thermal sources using NASA FIRMS, OSM, and satellite data.';

export const INDIA_CENTER: [number, number] = [78, 22];
export const INDIA_ZOOM = 5;
export const INDIA_BOUNDS: [number, number, number, number] = [68, 6, 98, 38];

export const MAP_STYLE =
  'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

export const CLUSTER_CONFIG = {
  radius: 60,
  maxZoom: 16,
  minPoints: 3,
};

export const SEVERITY_ORDER = [
  'industrial_fire',
  'persistent_thermal_source',
  'natural_wildfire',
  'other',
] as const;

export const SATELLITE_COLORS: Record<string, string> = {
  Terra: '#38bdf8',
  Aqua: '#34d399',
  'Suomi-NPP': '#a78bfa',
  'NOAA-20': '#f59e0b',
  'NOAA-21': '#f97316',
};

export const GLOBE_CONFIG = {
  autoRotate: true,
  autoRotateSpeed: 0.3,
  initialPosition: { lat: 20, lng: 0, altitude: 2.5 },
  indiaPosition: { lat: 22, lng: 78, altitude: 0.8 },
};

export const SCROLL_SECTIONS = {
  hero: 0,
  earth: 0.15,
  approach: 0.35,
  india: 0.55,
  transition: 0.75,
  map: 1.0,
} as const;
