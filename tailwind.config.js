/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: '#FFF8F0',
        sand: '#F6EBDC',
        'sand-deep': '#EAD8C0',
        terracotta: '#D95D39',
        'terracotta-dark': '#B84725',
        amber: '#F4A261',
        'lantern-glow': '#FFD166',
        sage: '#3D6B52',
        'sage-light': '#E6F0EA',
        espresso: '#2B1E1A',
        clay: '#7A5C52',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        'cozy': '0 8px 24px -6px rgba(43, 30, 26, 0.10), 0 2px 6px -1px rgba(43, 30, 26, 0.06)',
        'lantern': '0 0 22px rgba(244, 162, 97, 0.45)',
      },
    },
  },
  plugins: [],
};
