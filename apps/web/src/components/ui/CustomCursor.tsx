'use client';

import { useRef, useEffect, useState } from 'react';

type CursorMode = 'default' | 'text' | 'button' | 'map';

export default function CustomCursor() {
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const mousePos = useRef({ x: 0, y: 0 });
  const ringPos = useRef({ x: 0, y: 0 });
  const rafId = useRef<number | null>(null);

  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);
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
      setPosition({ x: e.clientX, y: e.clientY });
    };

    const onMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement).closest(
        'button, a, [data-cursor]'
      );
      if (!target) {
        setCursorMode('default');
        setIsHovering(false);
        return;
      }

      const cursorAttr = target.getAttribute('data-cursor');
      if (cursorAttr === 'map') {
        setCursorMode('map');
        setIsHovering(true);
      } else if (
        target.tagName === 'BUTTON' ||
        target.tagName === 'A' ||
        target.closest('button, a')
      ) {
        setCursorMode('button');
        setIsHovering(true);
      } else {
        setCursorMode('text');
        setIsHovering(false);
      }
    };

    const onMouseOut = (e: MouseEvent) => {
      const related = e.relatedTarget as HTMLElement | null;
      if (!related || !related.closest('button, a, [data-cursor]')) {
        setCursorMode('default');
        setIsHovering(false);
      }
    };

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

    const animate = () => {
      ringPos.current.x = lerp(ringPos.current.x, mousePos.current.x, 0.12);
      ringPos.current.y = lerp(ringPos.current.y, mousePos.current.y, 0.12);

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

  const ringSize =
    cursorMode === 'button'
      ? 48
      : cursorMode === 'map'
        ? 32
        : cursorMode === 'text'
          ? 32
          : 32;

  const dotSize = cursorMode === 'map' ? 4 : 6;

  const ringFade = cursorMode === 'text' ? 0 : 1;

  // Cursor dot and ring colors based on mode
  const dotBg = cursorMode === 'map'
    ? 'rgba(59,130,246,0.8)'
    : cursorMode === 'button'
      ? 'rgba(255,255,255,0.9)'
      : 'rgba(255,255,255,0.7)';

  const ringBorderOpacity = cursorMode === 'button'
    ? 'rgba(255,255,255,0.4)'
    : cursorMode === 'map'
      ? 'rgba(59,130,246,0.4)'
      : 'rgba(255,255,255,0.2)';

  return (
    <>
      {/* Dot */}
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
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          border: '1px solid rgba(255,255,255,0.15)',
          pointerEvents: 'none',
          zIndex: 9999,
          transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
          translate: '-50% -50%',
          willChange: 'transform',
        }}
      />

      {/* Ring */}
      <div
        ref={ringRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: ringSize,
          height: ringSize,
          borderRadius: '50%',
          border: `1px solid ${ringBorderOpacity}`,
          background: 'transparent',
          pointerEvents: 'none',
          zIndex: 9999,
          opacity: ringFade,
          transition: 'width 0.2s ease, height 0.2s ease, border-color 0.2s ease, opacity 0.2s ease',
          willChange: 'transform',
          translate: '-50% -50%',
          ...(cursorMode === 'map'
            ? {
                overflow: 'hidden',
              }
            : {}),
        }}
      >
        {cursorMode === 'map' && (
          <>
            <span
              style={{
                position: 'absolute',
                top: '50%',
                left: 0,
                width: '100%',
                height: '1px',
                background: 'rgba(255,255,255,0.3)',
                transform: 'translateY(-50%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                width: '1px',
                height: '100%',
                background: 'rgba(255,255,255,0.3)',
                transform: 'translateX(-50%)',
              }}
            />
            {/* Short crosshair ticks at edges */}
            <span
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                width: '1px',
                height: 6,
                background: 'rgba(255,255,255,0.5)',
                transform: 'translateX(-50%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                bottom: 0,
                left: '50%',
                width: '1px',
                height: 6,
                background: 'rgba(255,255,255,0.5)',
                transform: 'translateX(-50%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: '50%',
                left: 0,
                width: 6,
                height: '1px',
                background: 'rgba(255,255,255,0.5)',
                transform: 'translateY(-50%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: '50%',
                right: 0,
                width: 6,
                height: '1px',
                background: 'rgba(255,255,255,0.5)',
                transform: 'translateY(-50%)',
              }}
            />
          </>
        )}
      </div>
    </>
  );
}
