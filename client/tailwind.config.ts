import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        sidebar: "#14284B",
        "sidebar-active": "#0D9488",
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
        "surface-subtle": "#F1F5F9",
        "border-default": "#E2E8F0",
        "border-strong": "#CBD5E1",
        "text-primary": "#0F172A",
        "text-secondary": "#475569",
        "text-muted": "#64748B",
        "on-dark": "#FFFFFF",
        "on-dark-muted": "#CBD5E1",
        "accent-primary": "#0D9488",
        "accent-primary-hover": "#0F766E",
        status: {
          "critical-bg": "#FEE2E2",
          "critical-text": "#B91C1C",
          "issues-bg": "#FEF3C7",
          "issues-text": "#B45309",
          "noweb-bg": "#DBEAFE",
          "noweb-text": "#1D4ED8",
          "healthy-bg": "#DCFCE7",
          "healthy-text": "#15803D",
          "pending-bg": "#F1F5F9",
          "pending-text": "#475569",
          "checking-bg": "#E0F2FE",
          "checking-text": "#0369A1",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "24px",
        "2xl": "32px",
      },
      borderRadius: {
        card: "8px",
        control: "6px",
      },
    },
  },
  plugins: [],
};

export default config;
