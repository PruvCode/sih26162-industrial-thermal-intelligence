'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { cn } from '@/lib/utils'

const GlobeScene = dynamic(() => import('./GlobeScene'), { ssr: false })

interface GlobeHeroProps {
  scrollProgress?: number
}

export default function GlobeHero({ scrollProgress = 0 }: GlobeHeroProps) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const textOpacity = Math.max(0, 1 - scrollProgress * 5)
  const textY = prefersReducedMotion ? 0 : scrollProgress * -40

  return (
    <section className="relative h-screen w-full overflow-hidden bg-[var(--bg-primary)]">
      {/* Globe — fills entire background */}
      <div className="absolute inset-0 z-0">
        <GlobeScene scrollProgress={scrollProgress} />
      </div>

      {/* Radial vignette */}
      <div className="absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,transparent_0%,var(--bg-primary)_75%)] pointer-events-none" />

      {/* Text overlay — top 30%, no background */}
      <div
        className={cn('absolute inset-x-0 top-0 z-10 px-6 pt-[12vh]')}
        style={{
          opacity: textOpacity,
          transform: `translateY(${textY}px)`,
          transition: prefersReducedMotion ? 'none' : 'opacity 0.12s linear, transform 0.12s linear',
        }}
      >
        <span className="mb-4 block font-mono text-[10px] uppercase tracking-[0.15em] text-[#94a3b8]">
          THERMAL INTELLIGENCE
        </span>

        <h1 className="font-display text-4xl md:text-5xl leading-[1.05] tracking-[-0.02em] text-[#e8edf5]">
          INDUSTRIAL<br />
          THERMAL<br />
          INTELLIGENCE
        </h1>

        <p className="mt-5 max-w-[400px] font-sans text-[14px] font-light leading-[1.6] text-[#94a3b8]">
          Satellite-powered detection and classification of industrial thermal
          anomalies across India.
        </p>
      </div>

      {/* Scroll indicator — bottom center */}
      <div
        className="absolute bottom-10 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-3"
        style={{ opacity: textOpacity }}
      >
        <span className="font-mono text-[9px] uppercase tracking-[0.15em] text-[#94a3b8]">
          scroll to investigate
        </span>
        <svg
          className="animate-[pulse_3s_ease-in-out_infinite]"
          width="12"
          height="20"
          viewBox="0 0 12 20"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M6 0v16M6 16L1 11M6 16l5-5"
            stroke="#94a3b8"
            strokeWidth="1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </section>
  )
}
