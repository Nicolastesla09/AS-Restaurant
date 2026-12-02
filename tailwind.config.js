/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./kiosk.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: '#FAF5EE',
        surface: '#FFFDF9',
        sand: '#F3EAE0',
        'sand-deep': '#E5D9CC',
        terracotta: '#C24522',
        'terracotta-dark': '#A23618',
        amber: '#F4A261',
        'amber-warn': '#9A5714',
        'amber-soft': '#FEF3DC',
        'lantern-glow': '#FFD166',
        sage: '#2F5E45',
        'sage-light': '#E6F0EA',
        espresso: '#241916',
        clay: '#5E463E',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        'cozy': '0 8px 24px -6px rgba(36, 25, 22, 0.10), 0 2px 6px -1px rgba(36, 25, 22, 0.06)',
        'lantern': '0 0 22px rgba(244, 162, 97, 0.45)',
      },
    },
  },
  plugins: [],
};
