/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        // Primary product accent — Forest Green & Sage
        brand: {
          50: "rgba(120, 148, 123, 0.10)",
          100: "rgba(120, 148, 123, 0.18)",
          200: "rgba(120, 148, 123, 0.28)",
          300: "#a7bba6",
          400: "#8db69a",
          500: "#78947b",
          600: "#285642",
          700: "#193d30",
          800: "#143126",
          900: "#10261e",
          950: "#0b1a14",
        },
        forest: {
          DEFAULT: "#193d30",
          light: "#285642",
          sage: "#78947b",
          gold: "#b89a62",
          ivory: "#f4f1e8",
          border: "#e5e1d6",
        },
        // Premium Neutral Charcoal Palette (Linear / Stripe / Vercel dark theme)
        ink: {
          50: "#111215",    // deepest wells / inputs / recessed areas
          100: "#16171A",   // standard card surface
          200: "#232529",   // refined hairline borders
          300: "#32353C",   // hover borders / active dividers
          400: "#71717A",   // tertiary text / placeholders / subtle captions
          500: "#A1A1AA",   // muted secondary text (highly readable)
          600: "#D4D4D8",   // regular body text
          700: "#E4E4E7",   // prominent body text
          800: "#F4F4F5",   // headings / bright titles
          900: "#FAFAFA",   // high-contrast headers
          950: "#FFFFFF",   // pure white highlights
        },
        // Warm Ivory & Forest Green Fintech semantic tokens
        fin: {
          canvas: "var(--bg-canvas)",
          chrome: "var(--bg-chrome)",
          card: "var(--bg-card)",
          inset: "var(--bg-inset)",
          navActive: "var(--bg-nav-active)",
          secondaryBtn: "var(--bg-secondary-btn)",
          border: "var(--border-subtle)",
          borderBtn: "var(--border-secondary-btn)",
          accent: "var(--accent-primary)",
          accentHover: "var(--accent-primary-hover)",
          accentHighlight: "var(--accent-primary-highlight)",
          sage: "var(--accent-sage)",
          gold: "var(--accent-gold)",
          primary: "var(--text-primary)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          btnSecondaryText: "var(--text-secondary-btn)",
        },
        // Explicit dark tokens for Obsidian Black & Precision Teal fintech design
        dark: {
          bg: "#050709",
          sidebar: "#090C10",
          card: "#0E1318",
          cardElevated: "#131C21",
          well: "#070A0D",
          border: "#182228",
          borderSubtle: "rgba(255, 255, 255, 0.045)",
          borderHover: "#25333B",
          hover: "#131C21",
        },
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #2dd4bf 0%, #14b8a6 100%)",
        "brand-gradient-soft":
          "linear-gradient(135deg, rgba(45,212,191,0.12) 0%, rgba(20,184,166,0.06) 100%)",
        "grid-pattern":
          "linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)",
        "dot-texture": "radial-gradient(var(--dot-color, rgba(203, 213, 225, 0.55)) 1px, transparent 1px)",
        "cobalt-glow": "var(--glow-cobalt)",
      },
      backgroundSize: {
        "grid-32": "32px 32px",
        "dots-16": "16px 16px",
      },
      boxShadow: {
        "fin-card": "var(--shadow-card-highlight)",
        "2xs": "0 1px 2px 0 rgba(0, 0, 0, 0.35)",
        xs: "0 1px 2px 0 rgba(0, 0, 0, 0.4)",
        card: "0 1px 2px 0 rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.05)",
        "card-hover":
          "0 4px 12px -2px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.08)",
        soft: "0 4px 16px -2px rgba(0, 0, 0, 0.5)",
        pop: "0 20px 40px -10px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.08)",
        glow: "0 0 0 1px rgba(99, 102, 241, 0.35), 0 2px 8px -2px rgba(99, 102, 241, 0.2)",
        "glow-sm": "0 1px 3px 0 rgba(0, 0, 0, 0.4)",
        "glow-emerald": "0 0 0 1px rgba(16, 185, 129, 0.3)",
        subtle: "0 1px 2px 0 rgba(0, 0, 0, 0.4)",
        "inner-line": "inset 0 1px 0 0 rgba(255, 255, 255, 0.05)",
      },
      borderRadius: {
        "2xl": "0.75rem",
        "3xl": "1.25rem",
        "4xl": "1.75rem",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "scale-in": {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "slide-in": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(0.8)", opacity: "0.7" },
          "80%, 100%": { transform: "scale(2)", opacity: "0" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.25s cubic-bezier(0.22,1,0.36,1) both",
        "fade-up": "fade-up 0.4s cubic-bezier(0.22,1,0.36,1) both",
        "scale-in": "scale-in 0.2s cubic-bezier(0.22,1,0.36,1) both",
        "slide-in": "slide-in 0.25s cubic-bezier(0.22,1,0.36,1) both",
        shimmer: "shimmer 1.6s infinite",
        float: "float 6s ease-in-out infinite",
        "pulse-ring": "pulse-ring 2s cubic-bezier(0.4,0,0.6,1) infinite",
      },
    },
  },
  plugins: [],
};
