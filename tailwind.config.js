/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        gemini: {
          bg: '#131314',
          surface: '#1E1F20',
          surfaceHover: '#282A2C',
          border: '#333537',
          blue: '#8AB4F8',
          purple: '#C58AF9',
        },
      },
    },
  },
  plugins: [],
};
