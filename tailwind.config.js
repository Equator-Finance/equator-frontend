/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Landing page palette: a cool ledger canvas, green-black ink, and a
        // single gold reserved for the locked forward rate.
        eq: {
          canvas: '#F4F6F3',
          mist: '#E6EBE5',
          line: '#CFD6CE',
          ink: '#0E1C19',
          muted: '#56645F',
          ledger: '#0B4A3A',
          'ledger-hover': '#0F5E4A',
          gold: '#D99A16',
          'gold-text': '#8A5E00',
          gain: '#1F9D63',
        },
        brand: {
          50: '#f0f9ff',
          500: '#0284c7',
          900: '#0c4a6e',
        },
      },
    },
  },
  plugins: [],
};
