'use client';

import { useRef, useEffect, useState } from 'react';

type CursorMode = 'default' | 'text' | 'button' | 'map' | 'thermal';

export default function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const mousePos = useRef({ x: 0, y: 0 });
  const ringPos = useRef({ x: 0, y: 0 });
  const rafId = useRef<number | null>(null);

  const [cursorMode, setCursorMode] = useState<CursorMode>('default');
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return;
    document.body.style.cursor = 'none';

    const onMouseMove = (e: MouseEvent) => {
      mousePos.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest('button, a, [data-cursor]');
      if (!target) {
        setCursorMode('default');
        return;
      }
      const cursorAttr = target.getAttribute('data-cursor');
      if (cursorAttr === 'thermal') {
        setCursorMode('thermal');
      } else if (cursorAttr === 'map') {
        setCursorMode('map');
      } else if (target.tagName === 'BUTTON' || target.tagName === 'A' || target.closest('button, a')) {
        setCursorMode('button');
      } else {
        setCursorMode('text');
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      if (!related || !related.closest('button, a, [data-cursor]')) {
        setCursorMode('default');
      }
    };

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const animate = () => {
      // Slightly slower lerp for more visible inertia
      ringPos.current.x = lerp(ringPos.current.x, mousePos.current.x, 0.08);
      ringPos.current.y = lerp(ringPos.current.y, mousePos.current.y, 0.08);

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0)`;
      }
      rafId.current = requestAnimationFrame(animate);
    };

    rafId.current = requestAnimationFrame(animate);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseover', onMouseOver);
    window.addEventListener('mouseout', onMouseOut);

    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseover', onMouseOver);
      window.removeEventListener('mouseout', onMouseOut);
      if (rafId.current !== null) cancelAnimationFrame(rafId.current);
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  const ringSize = cursorMode === 'button' ? 44
    : cursorMode === 'thermal' ? 34
    : cursorMode === 'map' ? 30
    : 28;

  // Smaller, more refined dot
  const dotSize = cursorMode === 'map' ? 3 : cursorMode === 'thermal' ? 3 : 4;

  const dotColor = cursorMode === 'thermal'
    ? 'rgba(239,68,68,0.85)'
    : cursorMode === 'button'
      ? 'rgba(248,250,252,0.85)'
      : 'rgba(248,250,252,0.6)';

  const ringColor = cursorMode === 'thermal'
    ? 'rgba(239,68,68,0.25)'
    : cursorMode === 'button'
      ? 'rgba(248,250,252,0.25)'
      : cursorMode === 'map'
        ? 'rgba(0,217,255,0.25)'
        : 'rgba(248,250,252,0.1)';

  return (
    <>
      {/* Dot — small, translucent, primary cursor point */}
      <div
        ref={dotRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: dotSize,
          height: dotSize,
          borderRadius: '50%',
          background: dotColor,
          pointerEvents: 'none',
          zIndex: 9999,
          transform: `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0)`,
          translate: '-50% -50%',
          willChange: 'transform',
          transition: 'width 0.18s cubic-bezier(0.16,1,0.3,1), height 0.18s cubic-bezier(0.16,1,0.3,1), background 0.18s ease',
        }}
      />

      {/* Ring — subtle halo with inertia */}
      <div
        ref={ringRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: ringSize,
          height: ringSize,
          borderRadius: '50%',
          border: `1px solid ${ringColor}`,
          background: cursorMode === 'thermal' ? 'rgba(239,68,68,0.02)' : 'transparent',
          pointerEvents: 'none',
          zIndex: 9999,
          opacity: cursorMode === 'text' ? 0 : 0.8,
          transition: 'width 0.22s cubic-bezier(0.16,1,0.3,1), height 0.22s cubic-bezier(0.16,1,0.3,1), border-color 0.22s ease, opacity 0.22s ease, background 0.22s ease',
          willChange: 'transform',
          translate: '-50% -50%',
          overflow: cursorMode === 'map' ? 'hidden' : 'visible',
        }}
      >
        {cursorMode === 'map' && (
          <>
            <span style={{ position: 'absolute', top: '50%', left: 0, width: '100%', height: '1px', background: 'rgba(255,255,255,0.15)', transform: 'translateY(-50%)' }} />
            <span style={{ position: 'absolute', top: 0, left: '50%', width: '1px', height: '100%', background: 'rgba(255,255,255,0.15)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', top: 0, left: '50%', width: '1px', height: 4, background: 'rgba(255,255,255,0.35)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', bottom: 0, left: '50%', width: '1px', height: 4, background: 'rgba(255,255,255,0.35)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', top: '50%', left: 0, width: 4, height: '1px', background: 'rgba(255,255,255,0.35)', transform: 'translateY(-50%)' }} />
            <span style={{ position: 'absolute', top: '50%', right: 0, width: 4, height: '1px', background: 'rgba(255,255,255,0.35)', transform: 'translateY(-50%)' }} />
          </>
        )}
        {cursorMode === 'thermal' && (
          <>
            <span style={{ position: 'absolute', top: '50%', left: 0, width: '100%', height: '1px', background: 'rgba(239,68,68,0.15)', transform: 'translateY(-50%)' }} />
            <span style={{ position: 'absolute', top: 0, left: '50%', width: '1px', height: '100%', background: 'rgba(239,68,68,0.15)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', inset: 5, borderRadius: '50%', border: '1px solid rgba(239,68,68,0.15)' }} />
          </>
        )}
      </div>
    </>
  );
}
