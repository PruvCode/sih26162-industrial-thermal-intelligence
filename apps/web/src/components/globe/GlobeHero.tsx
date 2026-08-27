'use client'

import React from 'react'
import dynamic from 'next/dynamic'
import { cn } from '@/lib/utils'

const GlobeScene = dynamic(() => import('./GlobeScene'), { ssr: false })

interface GlobeHeroProps {
  scrollProgress?: number
}

const STEPS = [
  { num: '01', label: 'EARTH', sub: 'Global Observation' },
  { num: '02', label: 'ASIA', sub: 'Regional Approach' },
  { num: '03', label: 'INDIA', sub: 'Area of Interest' },
  { num: '04', label: 'DETECT', sub: 'Thermal Anomalies' },
  { num: '05', label: 'INVESTIGATE', sub: 'Intelligence Analysis' },
]

export default function GlobeHero({ scrollProgress = 0 }: GlobeHeroProps) {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Text fades out quickly so Earth becomes dominant
  const textOpacity = Math.max(0, 1 - scrollProgress * 4)
  const textY = prefersReducedMotion ? 0 : scrollProgress * -20

  // Step indicator highlights based on scroll
  const activeStep = scrollProgress < 0.15 ? 0
    : scrollProgress < 0.35 ? 1
    : scrollProgress < 0.55 ? 2
    : scrollProgress < 0.75 ? 3
    : 4

  // Bottom journey + scroll indicator fade
  const bottomOpacity = Math.max(0, 1 - scrollProgress * 3)

  return (
    <section className="relative h-screen w-full overflow-hidden bg-[var(--bg-void)]">
      {/* Globe — fills entire background, THE hero object */}
      <div className="absolute inset-0 z-0">
        <GlobeScene scrollProgress={scrollProgress} />
      </div>

      {/* Subtle radial vignette — draws eye to center */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at 55% 50%, transparent 25%, var(--bg-void) 75%)',
        }}
      />

      {/* ── Hero typography — left side, editorial ── */}
      <div
        className={cn('absolute inset-x-0 top-0 z-10 px-8 md:px-16 pt-[10vh]')}
        style={{
          opacity: textOpacity,
          transform: `translateY(${textY}px)`,
          transition: prefersReducedMotion ? 'none' : 'opacity 0.15s linear, transform 0.15s linear',
        }}
      >
        {/* System identifier — compact, monospace */}
        <div className="mb-4 flex items-center gap-3">
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#64748B]">
            SIH26162
          </span>
          <span className="h-px w-8 bg-[rgba(255,255,255,0.1)]" />
          <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#64748B]">
            Global Observation System
          </span>
        </div>

        {/* Editorial headline — Playfair Display, reduced ~12% */}
        <h1
          className="max-w-[550px] font-display leading-[1.02] tracking-[-0.015em] text-[#E8EDF5]"
          style={{ fontSize: 'clamp(2.2rem, 5.2vw, 4.4rem)' }}
        >
          INDUSTRIAL
          <br />
          THERMAL
          <br />
          INTELLIGENCE
        </h1>

        {/* Supporting copy — slightly brighter, generous line-height */}
        <p className="mt-6 max-w-[420px] text-[15px] font-light leading-[1.8] text-[#B0BEC5]">
          Satellite-powered detection and classification
          <br />
          of industrial thermal anomalies.
        </p>

        {/* CTA — directly below description, separated from journey */}
        <button
          className={cn(
            'mt-8 inline-flex items-center gap-3',
            'border border-[rgba(255,255,255,0.10)] rounded-full',
            'px-5 py-2.5',
            'font-mono text-[10px] uppercase tracking-[0.15em] text-[#E8EDF5]',
            'transition-all duration-300 ease-out',
            'hover:border-[rgba(0,217,255,0.25)] hover:text-[#00D9FF]',
            'hover:bg-[rgba(0,217,255,0.04)]',
            'hover:translate-x-[2px]'
          )}
        >
          EXPLORE INTELLIGENCE
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            className="transition-transform duration-300 ease-out group-hover:translate-x-0.5"
          >
            <path d="M1 7h11M8 3l4 4-4 4" />
          </svg>
        </button>
      </div>

      {/* ── Scroll indicator — right side, vertical ── */}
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
        {/* Subtle animated line — communicates downward movement */}
        <div className="relative w-px h-10 overflow-hidden">
          <div
            className="absolute inset-x-0 top-0 h-full bg-gradient-to-b from-[#64748B] to-transparent"
            style={{
              animation: prefersReducedMotion ? 'none' : 'scrollLine 2s ease-in-out infinite',
            }}
          />
        </div>
      </div>

      {/* ── Journey indicator — bottom, mission progression ── */}
      <div
        className="absolute bottom-0 left-0 right-0 z-10 px-8 md:px-16 pb-8"
        style={{ opacity: bottomOpacity }}
      >
        {/* Thin progression line */}
        <div className="relative mb-4 h-px bg-[rgba(255,255,255,0.04)]">
          <div
            className="absolute top-0 left-0 h-full bg-[rgba(0,217,255,0.3)] transition-all duration-700 ease-out"
            style={{ width: `${(activeStep / (STEPS.length - 1)) * 100}%` }}
          />
        </div>

        <div className="flex items-start gap-0">
          {STEPS.map((step, i) => (
            <div
              key={step.num}
              className={cn(
                'flex-1 flex flex-col gap-1 transition-all duration-500',
                i === activeStep ? 'opacity-100' : 'opacity-25'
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
              <span className="pl-5 text-[11px] text-[#64748B]/50">{step.sub}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
