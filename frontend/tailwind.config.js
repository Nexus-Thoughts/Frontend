/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: '#002B80',
        surface: '#003399',
        surfaceSecondary: '#003FB3',
        accent: '#FFC72C',
        accentSoft: 'rgba(255, 199, 44, 0.1)',
        accentPurple: '#7C3AED',
        accentPurpleSoft: 'rgba(124, 58, 237, 0.1)',
        textPrimary: '#FFFFFF',
        textMuted: '#A9C7FF',
        borderColor: 'rgba(255, 255, 255, 0.15)',
        success: '#22C55E',
        warning: '#F59E0B',
        error: '#EF4444',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
