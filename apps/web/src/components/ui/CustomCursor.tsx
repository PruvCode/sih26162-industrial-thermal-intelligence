'use client';

import { useRef, useEffect, useState } from 'react';

type CursorMode = 'default' | 'text' | 'button' | 'map' | 'cta';

export default function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const mousePos = useRef({ x: 0, y: 0 });
  const ringPos = useRef({ x: 0, y: 0 });
  const haloPos = useRef({ x: 0, y: 0 });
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
      const target = (e.target as HTMLElement).closest(
        'button, a, [data-cursor]'
      );
      if (!target) {
        setCursorMode('default');
        return;
      }

      const cursorAttr = target.getAttribute('data-cursor');
      if (cursorAttr === 'map') {
        setCursorMode('map');
      } else if (cursorAttr === 'cta') {
        setCursorMode('cta');
      } else if (
        target.tagName === 'BUTTON' ||
        target.tagName === 'A' ||
        target.closest('button, a')
      ) {
        // Check if it's the CTA specifically
        const text = target.textContent || '';
        if (text.includes('EXPLORE INTELLIGENCE')) {
          setCursorMode('cta');
        } else {
          setCursorMode('button');
        }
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
      // Dot follows mouse closely
      // Ring has slight inertia (lag)
      // Halo has more inertia (larger lag)
      ringPos.current.x = lerp(ringPos.current.x, mousePos.current.x, 0.14);
      ringPos.current.y = lerp(ringPos.current.y, mousePos.current.y, 0.14);
      haloPos.current.x = lerp(haloPos.current.x, mousePos.current.x, 0.06);
      haloPos.current.y = lerp(haloPos.current.y, mousePos.current.y, 0.06);

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mousePos.current.x}px, ${mousePos.current.y}px, 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringPos.current.x}px, ${ringPos.current.y}px, 0)`;
      }
      if (haloRef.current) {
        haloRef.current.style.transform = `translate3d(${haloPos.current.x}px, ${haloPos.current.y}px, 0)`;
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

  // Size and style per mode
  const dotSize = cursorMode === 'map' ? 4 : cursorMode === 'cta' ? 5 : 5;
  const ringSize = cursorMode === 'cta' ? 44 : cursorMode === 'button' ? 40 : cursorMode === 'map' ? 30 : 28;
  const haloSize = cursorMode === 'cta' ? 56 : cursorMode === 'map' ? 44 : 40;

  const dotBg = cursorMode === 'map'
    ? 'rgba(0,217,255,0.8)'
    : cursorMode === 'cta'
      ? 'rgba(0,217,255,0.9)'
      : cursorMode === 'button'
        ? 'rgba(255,255,255,0.9)'
        : 'rgba(255,255,255,0.7)';

  const ringBorder = cursorMode === 'cta'
    ? 'rgba(0,217,255,0.35)'
    : cursorMode === 'button'
      ? 'rgba(255,255,255,0.3)'
      : cursorMode === 'map'
        ? 'rgba(0,217,255,0.25)'
        : 'rgba(255,255,255,0.15)';

  const haloBorder = cursorMode === 'cta'
    ? 'rgba(0,217,255,0.08)'
    : 'rgba(255,255,255,0.04)';

  return (
    <>
      {/* Subtle halo — outermost, slowest inertia */}
      <div
        ref={haloRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: haloSize,
          height: haloSize,
          borderRadius: '50%',
          border: `1px solid ${haloBorder}`,
          background: cursorMode === 'cta' ? 'rgba(0,217,255,0.02)' : 'transparent',
          pointerEvents: 'none',
          zIndex: 9998,
          transition: 'width 0.25s ease, height 0.25s ease, border-color 0.25s ease, background 0.25s ease',
          willChange: 'transform',
          translate: '-50% -50%',
        }}
      />

      {/* Ring — middle, moderate inertia */}
      <div
        ref={ringRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: ringSize,
          height: ringSize,
          borderRadius: '50%',
          border: `1px solid ${ringBorder}`,
          background: 'transparent',
          pointerEvents: 'none',
          zIndex: 9999,
          transition: 'width 0.2s ease, height 0.2s ease, border-color 0.2s ease',
          willChange: 'transform',
          translate: '-50% -50%',
        }}
      >
        {cursorMode === 'map' && (
          <>
            <span style={{ position: 'absolute', top: '50%', left: 0, width: '100%', height: '1px', background: 'rgba(0,217,255,0.2)', transform: 'translateY(-50%)' }} />
            <span style={{ position: 'absolute', top: 0, left: '50%', width: '1px', height: '100%', background: 'rgba(0,217,255,0.2)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', top: 0, left: '50%', width: '1px', height: 5, background: 'rgba(0,217,255,0.4)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', bottom: 0, left: '50%', width: '1px', height: 5, background: 'rgba(0,217,255,0.4)', transform: 'translateX(-50%)' }} />
            <span style={{ position: 'absolute', top: '50%', left: 0, width: 5, height: '1px', background: 'rgba(0,217,255,0.4)', transform: 'translateY(-50%)' }} />
            <span style={{ position: 'absolute', top: '50%', right: 0, width: 5, height: '1px', background: 'rgba(0,217,255,0.4)', transform: 'translateY(-50%)' }} />
          </>
        )}
      </div>

      {/* Dot — innermost, follows mouse closely */}
      <div
        ref={dotRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: dotSize,
          height: dotSize,
          borderRadius: '50%',
          background: dotBg,
          pointerEvents: 'none',
          zIndex: 9999,
          willChange: 'transform',
          translate: '-50% -50%',
        }}
      />
    </>
  );
}
