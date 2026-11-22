/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Chakra Petch"', '"Rajdhani"', "system-ui", "sans-serif"],
        broadcast: ['"Rajdhani"', '"Chakra Petch"', "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
      },
      colors: {
        arena: {
          950: "#030a1c",
          900: "#06122e",
          800: "#0b1e48",
          700: "#112c66",
          cyan: "#00e5ff",
          electric: "#2563eb",
          gold: "#f59e0b",
        },
      },
      boxShadow: {
        "neon-cyan": "0 0 25px rgba(0, 229, 255, 0.35), inset 0 0 12px rgba(0, 229, 255, 0.15)",
        "neon-blue": "0 0 30px rgba(37, 99, 235, 0.45)",
        "neon-gold": "0 0 35px rgba(245, 158, 11, 0.55)",
      },
    },
  },
  plugins: [],
};
