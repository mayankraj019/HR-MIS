import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // User Specified Exact Color Palette
        primary: {
          DEFAULT: "#122F53",
          hover: "#0D223D",
          foreground: "#FFFFFF",
        },
        "primary-hover": "#122F53",
        "secondary-text": "#64748B",
        "surface-blue": "#EAF1F8",
        success: {
          DEFAULT: "#15803D",
          foreground: "#FFFFFF",
          subtle: "#F0FDF4",
          border: "#BBF7D0",
        },
        warning: {
          DEFAULT: "#B45309",
          foreground: "#FFFFFF",
          subtle: "#FEF3C7",
          border: "#FDE68A",
        },
        error: {
          DEFAULT: "#B91C1C",
          foreground: "#FFFFFF",
          subtle: "#FEF2F2",
          border: "#FECACA",
        },
        destructive: {
          DEFAULT: "#B91C1C",
          foreground: "#FFFFFF",
        },
        info: {
          DEFAULT: "#1D4ED8",
          foreground: "#FFFFFF",
          subtle: "#EFF6FF",
          border: "#BFDBFE",
        },
        sky: {
          light: "#87CEFA",
          alt: "#87CEEB",
        },
        border: {
          DEFAULT: "#E2E8F0",
          light: "#F1F5F9",
          brand: "#87CEEB",
          dark: "#CBD5E1",
        },
        surface: {
          canvas: "#F8FAFC",
          card: "#FFFFFF",
          subtle: "#EAF1F8",
          muted: "#F1F5F9",
        },
        muted: {
          DEFAULT: "#F1F5F9",
          foreground: "#64748B",
        },
        brand: {
          50: "#EAF1F8",
          100: "#D5E5F3",
          200: "#87CEEB",
          300: "#87CEFA",
          400: "#3B82F6",
          500: "#1D4ED8",
          600: "#122F53",
          700: "#0D223D",
          800: "#09172A",
          900: "#050D17",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          '"Helvetica Neue"',
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
        card: "0 1px 3px 0 rgba(18, 47, 83, 0.06), 0 1px 2px -1px rgba(18, 47, 83, 0.06)",
        dropdown: "0 4px 6px -1px rgba(18, 47, 83, 0.08), 0 2px 4px -2px rgba(18, 47, 83, 0.04)",
        blue: "0 1px 3px 0 rgba(18, 47, 83, 0.18), 0 1px 2px -1px rgba(18, 47, 83, 0.18)",
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "10px",
        xl: "14px",
      },
    },
  },
  plugins: [],
};

export default config;
