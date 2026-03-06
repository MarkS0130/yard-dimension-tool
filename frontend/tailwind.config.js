/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        dark: {
          900: "#0f1117",
          800: "#161822",
          700: "#1a1d28",
          600: "#252838",
          500: "#2a2d3a",
          400: "#3a3d4a",
        },
        yard: {
          green: "#4CAF50",
          darkgreen: "#2E7D32",
          lime: "#6ec87a",
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "monospace"],
      },
    },
  },
  plugins: [],
};
