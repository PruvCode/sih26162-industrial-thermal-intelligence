'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface LoadingScreenProps {
  onComplete: () => void;
}

const INIT_STEPS = [
  { id: 'earth', label: 'EARTH', delay: 0 },
  { id: 'atmosphere', label: 'ATMOSPHERE', delay: 400 },
  { id: 'geospatial', label: 'GEOSPATIAL DATA', delay: 800 },
  { id: 'thermal', label: 'THERMAL EVENTS', delay: 1200 },
];

export default function LoadingScreen({ onComplete }: LoadingScreenProps) {
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    INIT_STEPS.forEach((step) => {
      setTimeout(() => {
        setCompletedSteps((prev) => ({ ...prev, [step.id]: true }));
      }, step.delay + 600);
    });

    const progressInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(progressInterval);
          return 100;
        }
        return prev + 1.2;
      });
    }, 25);

    const exitTimer = setTimeout(() => {
      setExiting(true);
      setTimeout(onComplete, 800);
    }, 2800);

    return () => {
      clearInterval(progressInterval);
      clearTimeout(exitTimer);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center"
          style={{ background: '#05070B' }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8, ease: [0.65, 0, 0.35, 1] }}
        >
          {/* Subtle scan line */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div
              className="absolute left-0 right-0 h-px opacity-[0.03]"
              style={{
                background: 'linear-gradient(90deg, transparent, rgba(0,217,255,0.3), transparent)',
                animation: 'scanLine 4s ease-in-out infinite',
              }}
            />
          </div>

          {/* Center content */}
          <div className="flex flex-col items-center gap-12">
            {/* Title */}
            <motion.div
              className="flex flex-col items-center gap-3"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="font-mono text-[9px] tracking-[0.25em] text-[#64748B] uppercase">
                SIH26162
              </span>
              <h1
                className="font-display text-[clamp(1.5rem,3vw,2.5rem)] tracking-[-0.02em] text-[#F8FAFC]"
              >
                THERMAL INTELLIGENCE
              </h1>
            </motion.div>

            {/* Initialization steps */}
            <div className="flex flex-col gap-3 min-w-[200px]">
              {INIT_STEPS.map((step, i) => {
                const isComplete = !!completedSteps[step.id];
                return (
                  <motion.div
                    key={step.id}
                    className="flex items-center gap-3"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: step.delay * 0.001, duration: 0.4 }}
                  >
                    <span
                      className="h-1 w-1 rounded-full transition-colors duration-500"
                      style={{
                        backgroundColor: isComplete ? '#22C55E' : '#475569',
                        boxShadow: isComplete ? '0 0 8px rgba(34,197,94,0.4)' : 'none',
                      }}
                    />
                    <span
                      className="font-mono text-[10px] tracking-[0.12em] uppercase transition-colors duration-500"
                      style={{
                        color: isComplete ? '#94A3B8' : '#475569',
                      }}
                    >
                      {step.label}
                    </span>
                    {isComplete && (
                      <motion.span
                        className="font-mono text-[8px] text-[#22C55E]"
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.2 }}
                      >
                        OK
                      </motion.span>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {/* Progress bar */}
            <div className="flex flex-col items-center gap-2">
              <div className="w-[200px] h-px bg-[rgba(255,255,255,0.06)] overflow-hidden rounded-full">
                <motion.div
                  className="h-full bg-[#64748B]"
                  style={{ width: `${Math.min(progress, 100)}%` }}
                  transition={{ duration: 0.1 }}
                />
              </div>
              <span className="font-mono text-[9px] tabular-nums text-[#475569]">
                {Math.min(Math.round(progress), 100)}%
              </span>
            </div>
          </div>

          {/* Bottom status */}
          <motion.div
            className="absolute bottom-8 left-0 right-0 flex justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.6 }}
          >
            <span className="font-mono text-[8px] tracking-[0.15em] text-[#475569] uppercase">
              INITIALIZING GLOBAL OBSERVATION
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
