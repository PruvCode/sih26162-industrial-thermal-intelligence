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

  // Text fades as Earth approaches — headline clears for the globe
  const textOpacity = Math.max(0, 1 - scrollProgress * 3.5)
  const textY = prefersReducedMotion ? 0 : scrollProgress * -30

  // Journey step
  const activeStep = scrollProgress < 0.12 ? 0
    : scrollProgress < 0.35 ? 1
    : scrollProgress < 0.55 ? 2
    : scrollProgress < 0.75 ? 3
    : 4

  // Bottom elements fade
  const bottomOpacity = Math.max(0, 1 - scrollProgress * 2.5)

  return (
    <section className="relative h-screen w-full overflow-hidden bg-[var(--bg-void)]">
      {/* Globe — Earth is the visual protagonist */}
      <div className="absolute inset-0 z-0">
        <GlobeScene scrollProgress={scrollProgress} />
      </div>

      {/* Soft vignette — frames the scene without heavy gradient */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at 60% 50%, transparent 30%, rgba(5,7,11,0.35) 65%, var(--bg-void) 88%)',
        }}
      />

      {/* Hero content — left side, behind Earth in depth */}
      <div
        className={cn('absolute inset-x-0 top-0 z-10 px-8 md:px-16 lg:px-20 pt-[10vh]')}
        style={{
          opacity: textOpacity,
          transform: `translateY(${textY}px)`,
          transition: prefersReducedMotion ? 'none' : 'opacity 0.15s linear, transform 0.15s linear',
        }}
      >
        {/* Technical label — above headline */}
        <span className="mb-5 block font-mono text-[9px] tracking-[0.22em] text-[#64748B]">
          GLOBAL OBSERVATION SYSTEM
        </span>

        {/* Display headline — reduced ~12% from previous */}
        <h1
          className="font-display max-w-[600px] leading-[0.92] tracking-[-0.02em] text-[#F8FAFC]"
          style={{ fontSize: 'clamp(3.2rem, 7vw, 7.5rem)' }}
        >
          INDUSTRIAL
          <br />
          THERMAL
          <br />
          INTELLIGENCE
        </h1>

        {/* Supporting copy — slightly brighter, generous line-height */}
        <p className="mt-7 max-w-[460px] text-[16px] font-light leading-[1.75] text-[#B0BCC8]">
          Satellite-powered detection and classification
          <br />
          of industrial thermal anomalies.
        </p>

        {/* CTA — clearly separated from journey indicator */}
        <button
          className={cn(
            'mt-8 inline-flex items-center gap-3',
            'border border-[rgba(255,255,255,0.08)] rounded-full',
            'px-5 py-2.5',
            'font-mono text-[10px] uppercase tracking-[0.14em] text-[#E2E8F0]',
            'transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]',
            'hover:border-[rgba(0,217,255,0.2)] hover:text-[#00D9FF]',
            'hover:bg-[rgba(0,217,255,0.03)]',
            'hover:translate-x-[2px]'
          )}
        >
          EXPLORE INTELLIGENCE
          <svg
            width="13" height="13" viewBox="0 0 14 14" fill="none"
            stroke="currentColor" strokeWidth="1.2"
            className="transition-transform duration-300 group-hover:translate-x-0.5"
          >
            <path d="M1 7h11M8 3l4 4-4 4" />
          </svg>
        </button>

        {/* System status — subtle breathing pulse */}
        <div className="mt-10 flex items-center gap-2.5">
          <span className="relative flex h-[5px] w-[5px]">
            <span
              className="absolute inline-flex h-full w-full rounded-full bg-[#22C55E]/40"
              style={{ animation: 'statusBreath 3.5s ease-in-out infinite' }}
            />
            <span className="relative inline-flex h-[5px] w-[5px] rounded-full bg-[#22C55E]/70" />
          </span>
          <span className="font-mono text-[9px] tracking-[0.14em] text-[#22C55E]/50">
            GLOBAL OBSERVATION SYSTEM ACTIVE
          </span>
        </div>
      </div>

      {/* Scroll indicator — right side, vertical */}
      <div
        className="absolute right-8 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-3"
        style={{ opacity: bottomOpacity }}
      >
        <span
          className="font-mono text-[8px] uppercase tracking-[0.14em] text-[#64748B]/70"
          style={{ writingMode: 'vertical-rl' }}
        >
          SCROLL TO EXPLORE
        </span>
        {/* Subtle animated line — no bounce, just slow drift */}
        <div className="relative w-px h-8 overflow-hidden">
          <div
            className="absolute inset-x-0 h-full bg-gradient-to-b from-[#64748B]/30 to-transparent"
            style={{ animation: 'scrollDrift 3s ease-in-out infinite' }}
          />
        </div>
      </div>

      {/* Journey progression — bottom, mission-style */}
      <div
        className="absolute bottom-0 left-0 right-0 z-10 px-8 md:px-16 pb-7"
        style={{ opacity: bottomOpacity }}
      >
        {/* Thin progression line */}
        <div className="relative mb-4 h-px bg-[rgba(255,255,255,0.04)]">
          <div
            className="absolute top-0 left-0 h-full bg-[rgba(0,217,255,0.15)] transition-all duration-700 ease-out"
            style={{ width: `${((activeStep + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="flex items-start gap-0">
          {STEPS.map((step, i) => {
            const isActive = i === activeStep
            const isPast = i < activeStep
            return (
              <div
                key={step.num}
                className={cn(
                  'flex-1 flex flex-col gap-1 transition-all duration-500',
                  isActive ? 'opacity-100' : isPast ? 'opacity-35' : 'opacity-15'
                )}
              >
                <div className="flex items-center gap-2">
                  {/* Step dot */}
                  <span
                    className={cn(
                      'h-[5px] w-[5px] rounded-full transition-all duration-500',
                      isActive ? 'bg-[#00D9FF]' : isPast ? 'bg-[#64748B]' : 'bg-[#334155]'
                    )}
                    style={isActive ? { boxShadow: '0 0 6px rgba(0,217,255,0.3)' } : undefined}
                  />
                  <span className="font-mono text-[8px] text-[#475569]">{step.num}</span>
                  <span
                    className={cn(
                      'font-mono text-[9px] tracking-[0.12em] uppercase transition-colors duration-500',
                      isActive ? 'text-[#00D9FF]' : isPast ? 'text-[#64748B]' : 'text-[#475569]'
                    )}
                  >
                    {step.label}
                  </span>
                </div>
                <span className="pl-[22px] text-[10px] text-[#475569]/60 leading-tight">
                  {step.sub}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
