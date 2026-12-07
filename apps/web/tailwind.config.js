/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        surface: {
          950: '#08091A',
          900: '#0F1129',
          850: '#141736',
          800: '#1B1F47',
          700: '#262B5E',
        },
        brand: {
          purple: '#8B5CF6',
          blue: '#3B82F6',
          cyan: '#06B6D4',
          pink: '#EC4899',
        },
      },
      boxShadow: {
        glow: '0 0 32px -6px rgba(139, 92, 246, 0.45)',
        'glow-cyan': '0 0 28px -6px rgba(6, 182, 212, 0.45)',
      },
    },
  },
  plugins: [],
};
