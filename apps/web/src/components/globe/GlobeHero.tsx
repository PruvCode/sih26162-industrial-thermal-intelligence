'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { cn } from '@/lib/utils'

const GlobeScene = dynamic(() => import('./GlobeScene'), { ssr: false })

interface GlobeHeroProps {
  scrollProgress?: number
}

const STEPS = [
  { num: '01', label: 'EARTH', sub: 'Global Monitoring' },
  { num: '02', label: 'ASIA', sub: 'Regional Focus' },
  { num: '03', label: 'INDIA', sub: 'Area of Interest' },
  { num: '04', label: 'DETECT', sub: 'Thermal Anomalies' },
  { num: '05', label: 'INVESTIGATE', sub: 'Intelligence Analysis' },
]

export default function GlobeHero({ scrollProgress = 0 }: GlobeHeroProps) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Text fades out quickly so Earth dominates
  const textOpacity = Math.max(0, 1 - scrollProgress * 4)
  const textY = prefersReducedMotion ? 0 : scrollProgress * -30

  // Step indicator highlights based on scroll
  const activeStep = scrollProgress < 0.15 ? 0
    : scrollProgress < 0.35 ? 1
    : scrollProgress < 0.55 ? 2
    : scrollProgress < 0.75 ? 3
    : 4

  // Bottom bar fades out
  const bottomOpacity = Math.max(0, 1 - scrollProgress * 3)

  return (
    <section className="relative h-screen w-full overflow-hidden bg-[var(--bg-void)]">
      {/* Globe — fills entire background, THE hero object */}
      <div className="absolute inset-0 z-0">
        <GlobeScene scrollProgress={scrollProgress} />
      </div>

      {/* Subtle radial vignette */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 30%, var(--bg-void) 80%)',
        }}
      />

      {/* Hero text — top left, editorial, restrained */}
      <div
        className={cn('absolute inset-x-0 top-0 z-10 px-8 md:px-16 pt-[10vh]')}
        style={{
          opacity: textOpacity,
          transform: `translateY(${textY}px)`,
          transition: prefersReducedMotion ? 'none' : 'opacity 0.15s linear, transform 0.15s linear',
        }}
      >
        {/* Micro label */}
        <span className="mb-5 block font-mono text-[10px] uppercase tracking-[0.2em] text-[#64748B]">
          THERMAL INTELLIGENCE
        </span>

        {/* Editorial headline — Playfair Display */}
        <h1
          className="max-w-[600px] font-display leading-[1.0] tracking-[-0.02em] text-[#E8EDF5]"
          style={{ fontSize: 'clamp(2.5rem, 6vw, 5rem)' }}
        >
          INDUSTRIAL
          <br />
          THERMAL
          <br />
          INTELLIGENCE
        </h1>

        {/* Supporting copy */}
        <p className="mt-6 max-w-[380px] text-[14px] font-light leading-[1.7] text-[#94A3B8]">
          Satellite-powered detection and classification
          <br />
          of industrial thermal anomalies.
        </p>

        {/* CTA */}
        <button
          className={cn(
            'mt-8 inline-flex items-center gap-3',
            'border border-[rgba(255,255,255,0.12)] rounded-full',
            'px-5 py-2.5',
            'font-mono text-[10px] uppercase tracking-[0.15em] text-[#E8EDF5]',
            'transition-all duration-300',
            'hover:border-[rgba(0,217,255,0.3)] hover:text-[#00D9FF]',
            'hover:bg-[rgba(0,217,255,0.05)]'
          )}
        >
          EXPLORE INTELLIGENCE
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
            <path d="M1 7h11M8 3l4 4-4 4" />
          </svg>
        </button>
      </div>

      {/* Scroll indicator — right side, vertical */}
      <div
        className="absolute right-8 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-3"
        style={{ opacity: bottomOpacity }}
      >
        <span
          className="font-mono text-[9px] uppercase tracking-[0.15em] text-[#64748B]"
          style={{ writingMode: 'vertical-rl' }}
        >
          SCROLL TO EXPLORE
        </span>
        <div className="w-px h-8 bg-gradient-to-b from-[#64748B] to-transparent" />
      </div>

      {/* Step indicators — bottom */}
      <div
        className="absolute bottom-0 left-0 right-0 z-10 px-8 md:px-16 pb-8"
        style={{ opacity: bottomOpacity }}
      >
        <div className="flex items-start gap-0">
          {STEPS.map((step, i) => (
            <div
              key={step.num}
              className={cn(
                'flex-1 flex flex-col gap-1 transition-all duration-500',
                i === activeStep ? 'opacity-100' : 'opacity-30'
              )}
            >
              <div className="flex items-center gap-2">
                <span className="font-mono text-[9px] text-[#64748B]">{step.num}</span>
                <span
                  className={cn(
                    'font-mono text-[10px] tracking-[0.12em] uppercase transition-colors duration-500',
                    i === activeStep ? 'text-[#00D9FF]' : 'text-[#64748B]'
                  )}
                >
                  {step.label}
                </span>
              </div>
              <span className="pl-5 text-[11px] text-[#64748B]/60">{step.sub}</span>
              {i < STEPS.length - 1 && (
                <div className="mt-1 h-px bg-[rgba(255,255,255,0.06)]" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Center scroll prompt */}
      <div
        className="absolute bottom-20 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2"
        style={{ opacity: Math.max(0, 1 - scrollProgress * 6) }}
      >
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[#64748B]">
          SCROLL TO DIVE DEEPER
        </span>
        <svg width="16" height="24" viewBox="0 0 16 24" fill="none" className="animate-bounce">
          <path d="M8 0v18M8 18l-5-5M8 18l5-5" stroke="#64748B" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </section>
  )
}
