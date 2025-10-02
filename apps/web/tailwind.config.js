/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#0b7285',
          dark: '#095c6b'
        },
        accent: '#f59f00',
        muted: '#f5f6f7'
      }
    }
  },
  plugins: []
};
