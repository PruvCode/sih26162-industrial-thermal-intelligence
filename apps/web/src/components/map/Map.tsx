'use client';

import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { EventGeoJSONFeature } from '@/types/event';

const COLORS: Record<string, string> = {
  industrial_fire: '#dc2626',
  persistent_thermal_source: '#d97706',
  natural_wildfire: '#ca8a04',
  other: '#64748b',
};

interface MapProps {
  events: EventGeoJSONFeature[];
  selectedEventId: string | null;
  onEventClick: (id: string) => void;
  onMapClick: () => void;
  onMapHover?: (lng: number, lat: number) => void;
  className?: string;
}

export default function Map({
  events, selectedEventId, onEventClick, onMapClick, onMapHover, className,
}: MapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
      center: [78, 22],
      zoom: 5,
      antialias: true,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-right');
    map.getCanvas().style.cursor = 'crosshair';

    map.on('load', () => {
      map.addSource('events', {
        type: 'geojson', data: { type: 'FeatureCollection', features: events },
        cluster: true, clusterRadius: 50, clusterMaxZoom: 12,
      });

      map.addLayer({
        id: 'event-glow', type: 'circle', source: 'events',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['match', ['get', 'class'], 'industrial_fire', COLORS.industrial_fire, 'persistent_thermal_source', COLORS.persistent_thermal_source, 'natural_wildfire', COLORS.natural_wildfire, COLORS.other],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 12, 16, 18, 20, 26],
          'circle-opacity': 0.25,
        },
      });

      map.addLayer({
        id: 'event-circles', type: 'circle', source: 'events',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['match', ['get', 'class'], 'industrial_fire', COLORS.industrial_fire, 'persistent_thermal_source', COLORS.persistent_thermal_source, 'natural_wildfire', COLORS.natural_wildfire, COLORS.other],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 5, 16, 8, 20, 12],
          'circle-stroke-color': 'rgba(255,255,255,0.4)',
          'circle-stroke-width': 1.5,
          'circle-opacity': 0.9,
        },
      });

      map.addLayer({
        id: 'clusters', type: 'circle', source: 'events',
        filter: ['all', ['<', ['zoom'], 12], ['has', 'point_count']],
        paint: {
          'circle-color': ['step', ['get', 'point_count'], '#3b82f6', 5, '#f59e0b', 20, '#ef4444', 50],
          'circle-radius': ['step', ['get', 'point_count'], 16, 5, 24, 20, 32, 50, 40],
          'circle-stroke-color': 'rgba(255,255,255,0.15)',
          'circle-stroke-width': 1,
        },
      });

      map.addLayer({
        id: 'cluster-counts', type: 'symbol', source: 'events',
        filter: ['all', ['<', ['zoom'], 12], ['has', 'point_count']],
        layout: { 'text-field': '{point_count_abbreviated}', 'text-size': 12, 'text-font': ['Noto Sans Mono Regular'] },
        paint: { 'text-color': '#ffffff' },
      });

      map.addSource('selected-halo', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'selected-halo-ring', type: 'circle', source: 'selected-halo',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['get', 'phase'], 0, 18, 1, 26],
          'circle-color': 'rgba(59,130,246,0.08)',
          'circle-stroke-color': '#3b82f6',
          'circle-stroke-width': 2,
        },
      });
    });

    map.on('click', 'event-circles', (e) => {
      const id = e.features?.[0]?.properties?.id;
      if (id) {
        onEventClick(id);
        const { lng, lat } = e.lngLat;
        map.flyTo({ center: [lng, lat], zoom: 13, duration: 1000, curve: 1.5, essential: true });
      }
    });

    map.on('click', (e) => {
      if (!map.queryRenderedFeatures(e.point, { layers: ['event-circles'] })?.length) onMapClick();
    });

    map.on('mouseenter', 'event-circles', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      if (e.features?.length) map.setFeatureState({ source: 'events', id: e.features[0].id }, { hover: true });
    });

    map.on('mouseleave', 'event-circles', (e) => {
      map.getCanvas().style.cursor = 'crosshair';
      if (e.features?.length) map.setFeatureState({ source: 'events', id: e.features[0].id }, { hover: false });
    });

    map.on('mousemove', (e) => {
      onMapHover?.(e.lngLat.lng, e.lngLat.lat);
    });

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.isStyleLoaded()) return;
    const src = map.getSource('events') as maplibregl.GeoJSONSource;
    src?.setData({ type: 'FeatureCollection', features: events });
  }, [events]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.isStyleLoaded()) return;
    const halo = map.getSource('selected-halo') as maplibregl.GeoJSONSource;
    if (!selectedEventId) {
      halo?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    const feature = events.find((f) => f.properties.id === selectedEventId);
    if (!feature) {
      halo?.setData({ type: 'FeatureCollection', features: [] });
      return;
    }
    const [lng, lat] = (feature.geometry as GeoJSON.Point).coordinates as [number, number];
    map.flyTo({ center: [lng, lat], zoom: 13, duration: 1200, curve: 1.5, essential: true });
    halo?.setData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: feature.geometry, properties: { phase: 0 } }] });
  }, [selectedEventId, events]);

  return <div ref={containerRef} className={className} style={{ width: '100%', height: '100%' }} />;
}
