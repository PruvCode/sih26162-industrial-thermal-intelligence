import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          primary: '#030712',
          secondary: '#0a0f1a',
          tertiary: '#111827',
          elevated: '#1a2332',
        },
        border: {
          subtle: 'rgba(255, 255, 255, 0.04)',
          default: 'rgba(255, 255, 255, 0.08)',
          strong: 'rgba(255, 255, 255, 0.12)',
        },
        text: {
          primary: '#e8edf5',
          secondary: '#94a3b8',
          muted: '#64748b',
          disabled: '#475569',
        },
        accent: {
          blue: '#3b82f6',
          green: '#22c55e',
        },
        severity: {
          critical: '#dc2626',
          high: '#d97706',
          medium: '#ca8a04',
          low: '#64748b',
        },
      },
      fontFamily: {
        display: ['"DM Serif Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      fontSize: {
        'display-hero': ['3rem', { lineHeight: '1.05', letterSpacing: '-0.02em', fontWeight: '400' }],
        'display-xl': ['2.5rem', { lineHeight: '1.1', letterSpacing: '-0.01em', fontWeight: '400' }],
        'display-lg': ['1.75rem', { lineHeight: '1.15', letterSpacing: '-0.01em', fontWeight: '400' }],
        'display-md': ['1.25rem', { lineHeight: '1.2', fontWeight: '400' }],
        'label-xs': ['0.625rem', { lineHeight: '1.4', letterSpacing: '0.12em' }],
        'label-sm': ['0.6875rem', { lineHeight: '1.4', letterSpacing: '0.08em' }],
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
      borderRadius: {
        glass: '12px',
        'glass-lg': '16px',
      },
      backdropBlur: {
        glass: '20px',
        'glass-lg': '32px',
      },
      boxShadow: {
        glass: '0 1px 2px rgba(0,0,0,0.3), 0 4px 16px rgba(0,0,0,0.2)',
        'glass-elevated': '0 2px 4px rgba(0,0,0,0.4), 0 8px 32px rgba(0,0,0,0.3)',
        'glass-nav': '0 1px 0 rgba(255,255,255,0.03)',
        glow: '0 0 20px rgba(59,130,246,0.15)',
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-in-right': 'slideInRight 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        'pulse-subtle': 'pulseSubtle 4s ease-in-out infinite',
      },
      keyframes: {
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        pulseSubtle: {
          '0%, 100%': { opacity: '0.4' },
          '50%': { opacity: '0.7' },
        },
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
