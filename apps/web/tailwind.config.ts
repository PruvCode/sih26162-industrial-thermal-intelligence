import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          void: '#020617',
          deep: '#050914',
          primary: '#07101F',
          secondary: '#0B1424',
          elevated: '#111D33',
        },
        border: {
          subtle: 'rgba(255, 255, 255, 0.05)',
          default: 'rgba(255, 255, 255, 0.08)',
          strong: 'rgba(255, 255, 255, 0.12)',
        },
        text: {
          primary: '#E8EDF5',
          secondary: '#94A3B8',
          muted: '#64748B',
          disabled: '#374151',
        },
        accent: {
          cyan: '#00D9FF',
          green: '#2EE6A6',
        },
        severity: {
          fire: '#FF4B4B',
          persistent: '#FF9F1A',
          wildfire: '#FFD60A',
          other: '#64748B',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      fontSize: {
        'display-hero': ['clamp(2.5rem, 6vw, 5rem)', { lineHeight: '1.0', letterSpacing: '-0.02em', fontWeight: '400' }],
        'display-xl': ['clamp(2rem, 4vw, 3.5rem)', { lineHeight: '1.08', letterSpacing: '-0.01em', fontWeight: '400' }],
        'display-lg': ['clamp(1.5rem, 3vw, 2.25rem)', { lineHeight: '1.15', letterSpacing: '-0.01em', fontWeight: '400' }],
        'display-md': ['clamp(1.125rem, 2vw, 1.5rem)', { lineHeight: '1.25', fontWeight: '400' }],
        'label-xs': ['0.5625rem', { lineHeight: '1.4', letterSpacing: '0.14em' }],
        'label-sm': ['0.625rem', { lineHeight: '1.4', letterSpacing: '0.1em' }],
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
        glass: '24px',
        'glass-lg': '32px',
      },
      boxShadow: {
        glass: '0 1px 2px rgba(0,0,0,0.4), 0 4px 16px rgba(0,0,0,0.25)',
        'glass-elevated': '0 2px 4px rgba(0,0,0,0.5), 0 8px 32px rgba(0,0,0,0.35)',
        'glass-nav': '0 1px 0 rgba(255,255,255,0.03)',
      },
      animation: {
        'fade-in-up': 'fadeInUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both',
        'slide-in-right': 'slideInRight 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
        'bar-fill': 'barFill 0.8s cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-in': 'fade-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.16, 1, 0.3, 1) infinite',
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
        barFill: {
          '0%': { transform: 'scaleX(0)' },
          '100%': { transform: 'scaleX(1)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(1)', opacity: '0.6' },
          '100%': { transform: 'scale(2.5)', opacity: '0' },
        },
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
