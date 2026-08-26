'use client';

import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { EventGeoJSONFeature } from '@/types/event';
import { EVENT_COLORS } from '@/lib/constants';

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
  const pulseRef = useRef<number | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
      center: [78, 22],
      zoom: 5,
      pitch: 0,
      bearing: 0,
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

      // Outer glow — large, soft, matches class color
      map.addLayer({
        id: 'event-glow', type: 'circle', source: 'events',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['match', ['get', 'class'],
            'industrial_fire', EVENT_COLORS.industrial_fire,
            'persistent_thermal_source', EVENT_COLORS.persistent_thermal_source,
            'natural_wildfire', EVENT_COLORS.natural_wildfire,
            EVENT_COLORS.other],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 16, 16, 22, 20, 30],
          'circle-opacity': 0.2,
          'circle-blur': 0.6,
        },
      });

      // Core marker — solid, with white stroke
      map.addLayer({
        id: 'event-circles', type: 'circle', source: 'events',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['match', ['get', 'class'],
            'industrial_fire', EVENT_COLORS.industrial_fire,
            'persistent_thermal_source', EVENT_COLORS.persistent_thermal_source,
            'natural_wildfire', EVENT_COLORS.natural_wildfire,
            EVENT_COLORS.other],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 5, 16, 8, 20, 12],
          'circle-stroke-color': 'rgba(255,255,255,0.3)',
          'circle-stroke-width': 1,
          'circle-opacity': 0.9,
        },
      });

      // Clusters — tiered by count
      map.addLayer({
        id: 'clusters', type: 'circle', source: 'events',
        filter: ['all', ['<', ['zoom'], 12], ['has', 'point_count']],
        paint: {
          'circle-color': ['step', ['get', 'point_count'],
            '#00D9FF', 5, '#FF9F1A', 20, '#FF4B4B', 50],
          'circle-radius': ['step', ['get', 'point_count'],
            18, 5, 26, 20, 36, 50, 44],
          'circle-stroke-color': 'rgba(255,255,255,0.1)',
          'circle-stroke-width': 1,
        },
      });

      // Cluster counts
      map.addLayer({
        id: 'cluster-counts', type: 'symbol', source: 'events',
        filter: ['all', ['<', ['zoom'], 12], ['has', 'point_count']],
        layout: {
          'text-field': '{point_count_abbreviated}',
          'text-size': 13,
          'text-font': ['Noto Sans Mono Regular'],
        },
        paint: { 'text-color': '#ffffff' },
      });

      // Selection halo — animated pulse ring
      map.addSource('selected-halo', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.addLayer({
        id: 'selected-halo-outer', type: 'circle', source: 'selected-halo',
        paint: {
          'circle-radius': 28,
          'circle-color': 'rgba(0,217,255,0.04)',
          'circle-stroke-color': 'rgba(0,217,255,0.2)',
          'circle-stroke-width': 1,
        },
      });
      map.addLayer({
        id: 'selected-halo-ring', type: 'circle', source: 'selected-halo',
        paint: {
          'circle-radius': 18,
          'circle-color': 'rgba(0,217,255,0.08)',
          'circle-stroke-color': '#00D9FF',
          'circle-stroke-width': 2,
        },
      });

      // Pulsing animation for selection
      let phase = 0;
      const animate = () => {
        phase += 0.03;
        const halo = map.getSource('selected-halo') as maplibregl.GeoJSONSource;
        if (halo && selectedEventId) {
          const p = (Math.sin(phase) + 1) / 2; // 0-1 oscillation
          const data = (map.getSource('selected-halo') as any)?._data;
          if (data?.features?.length) {
            map.setPaintProperty('selected-halo-outer', 'circle-radius', 22 + p * 8);
            map.setPaintProperty('selected-halo-outer', 'circle-opacity', 0.06 - p * 0.04);
            map.setPaintProperty('selected-halo-ring', 'circle-stroke-width', 2 - p * 0.5);
          }
        }
        pulseRef.current = requestAnimationFrame(animate);
      };
      pulseRef.current = requestAnimationFrame(animate);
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
    return () => {
      if (pulseRef.current) cancelAnimationFrame(pulseRef.current);
      map.remove();
      mapRef.current = null;
    };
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
    halo?.setData({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', geometry: feature.geometry, properties: {} }],
    });
  }, [selectedEventId, events]);

  return <div ref={containerRef} className={className} style={{ width: '100%', height: '100%' }} />;
}
