import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "qms-bg": "#0d0d0f",
        "qms-card": "#161618",
        "qms-border": "#1f1f24",
        "qms-purple": "#a855f7",
        "qms-pink": "#ec4899",
        "qms-cyan": "#22d3ee",
        "qms-green": "#22c55e",
      },
    },
  },
  plugins: [],
};
export default config;
