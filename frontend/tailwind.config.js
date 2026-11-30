/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Libre Baskerville"', "Georgia", '"Inter"', "serif"],
        broadcast: ['"Libre Baskerville"', "Georgia", '"Inter"', "serif"],
        sans: ['"Libre Baskerville"', "Georgia", '"Inter"', "serif"],
      },
      colors: {
        pitch: {
          50: "#f0fdfa",
          100: "#ccfbf1",
          600: "#0d9488",
          700: "#0f766e",
          800: "#115e59",
        },
        navy: {
          700: "#1e3a5f",
          800: "#162d4c",
          900: "#0f172a",
        },
      },
    },
  },
  plugins: [],
};
