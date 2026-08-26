import type { IndustrialSite } from '@/types/event';

export const MOCK_INDUSTRIAL_SITES: IndustrialSite[] = [
  {
    id: 1,
    geometry: {
      type: 'Polygon',
      coordinates: [[[70.12, 22.42], [70.15, 22.42], [70.15, 22.45], [70.12, 22.45], [70.12, 22.42]]],
    },
    name: 'Reliance Jamnagar Refinery',
    industrialType: 'refinery',
    osmId: 'way/1001001',
    tags: { operator: 'Reliance Industries Limited', capacity: '1.2M bpd' },
    verified: true,
  },
  {
    id: 2,
    geometry: {
      type: 'Polygon',
      coordinates: [[[72.88, 19.00], [72.91, 19.00], [72.91, 19.03], [72.88, 19.03], [72.88, 19.00]]],
    },
    name: 'BPCL Mumbai Refinery',
    industrialType: 'refinery',
    osmId: 'way/1002002',
    tags: { operator: 'Bharat Petroleum', capacity: '12M TPA' },
    verified: true,
  },
  {
    id: 3,
    geometry: {
      type: 'Polygon',
      coordinates: [[[72.85, 19.01], [72.88, 19.01], [72.88, 19.04], [72.85, 19.04], [72.85, 19.01]]],
    },
    name: 'HPCL Mumbai Refinery',
    industrialType: 'refinery',
    osmId: 'way/1002003',
    tags: { operator: 'Hindustan Petroleum', capacity: '9.5M TPA' },
    verified: true,
  },
  {
    id: 4,
    geometry: {
      type: 'Polygon',
      coordinates: [[[83.15, 17.65], [83.18, 17.65], [83.18, 17.68], [83.15, 17.68], [83.15, 17.65]]],
    },
    name: 'Visakhapatnam Steel Plant',
    industrialType: 'steel',
    osmId: 'way/1003001',
    tags: { operator: 'RINL', capacity: '7.3M TPA' },
    verified: true,
  },
  {
    id: 5,
    geometry: {
      type: 'Polygon',
      coordinates: [[[70.13, 22.43], [70.14, 22.43], [70.14, 22.44], [70.13, 22.44], [70.13, 22.43]]],
    },
    name: 'Reliance Jamnagar Flare Stack 1',
    industrialType: 'flare',
    osmId: 'node/2001001',
    tags: { operator: 'RIL', height: '120m' },
    verified: true,
  },
  {
    id: 6,
    geometry: {
      type: 'Polygon',
      coordinates: [[[74.78, 12.88], [74.82, 12.88], [74.82, 12.92], [74.78, 12.92], [74.78, 12.88]]],
    },
    name: 'MRPL Mangalore Refinery',
    industrialType: 'refinery',
    osmId: 'way/1007001',
    tags: { operator: 'MRPL', capacity: '15M TPA' },
    verified: true,
  },
  {
    id: 10,
    geometry: {
      type: 'Polygon',
      coordinates: [[[87.30, 23.52], [87.33, 23.52], [87.33, 23.55], [87.30, 23.55], [87.30, 23.52]]],
    },
    name: 'Durgapur Steel Plant',
    industrialType: 'steel',
    osmId: 'way/1006001',
    tags: { operator: 'SAIL', capacity: '2.2M TPA' },
    verified: true,
  },
  {
    id: 11,
    geometry: {
      type: 'Polygon',
      coordinates: [[[87.31, 23.53], [87.32, 23.53], [87.32, 23.54], [87.31, 23.54], [87.31, 23.53]]],
    },
    name: 'Durgapur Coke Oven Battery',
    industrialType: 'high_temp_process',
    osmId: 'way/2006001',
    tags: { operator: 'SAIL', type: 'coke_oven' },
    verified: true,
  },
  {
    id: 15,
    geometry: {
      type: 'Polygon',
      coordinates: [[[79.45, 11.58], [79.48, 11.58], [79.48, 11.61], [79.45, 11.61], [79.45, 11.58]]],
    },
    name: 'NLC India Neyveli',
    industrialType: 'power_plant_coal',
    osmId: 'way/1005001',
    tags: { operator: 'NLC India Ltd', capacity: '3240 MW' },
    verified: true,
  },
  {
    id: 30,
    geometry: {
      type: 'Polygon',
      coordinates: [[[72.65, 23.05], [72.68, 23.05], [72.68, 23.08], [72.65, 23.08], [72.65, 23.05]]],
    },
    name: 'Naroda Industrial Estate',
    industrialType: 'industrial_area',
    osmId: 'way/3001001',
    tags: { zone: 'GIDC Naroda' },
    verified: false,
  },
];

export const MOCK_SITES_GEOJSON = {
  type: 'FeatureCollection' as const,
  features: MOCK_INDUSTRIAL_SITES.map((site) => ({
    type: 'Feature' as const,
    id: site.id,
    geometry: site.geometry,
    properties: {
      id: site.id,
      name: site.name,
      industrialType: site.industrialType,
      color: getSiteColor(site.industrialType),
    },
  })),
};

function getSiteColor(type: string): string {
  const colors: Record<string, string> = {
    flare: '#f59e0b',
    refinery: '#ef4444',
    chemical: '#a78bfa',
    steel: '#64748b',
    power_plant_coal: '#f97316',
    high_temp_process: '#ef4444',
    industrial_area: 'rgba(100, 116, 139, 0.4)',
  };
  return colors[type] || '#64748b';
}
