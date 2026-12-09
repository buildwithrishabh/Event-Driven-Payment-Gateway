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
        // Primary product accent — precision slate-blue
        brand: {
          50: "rgba(37, 99, 235, 0.08)",
          100: "rgba(37, 99, 235, 0.14)",
          200: "rgba(37, 99, 235, 0.22)",
          300: "#93c5fd",
          400: "#60a5fa",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
          800: "#1e40af",
          900: "#1e3a8a",
          950: "#172554",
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
        // Explicit dark tokens for obsidian-zinc fintech design
        dark: {
          bg: "#09090B",          // Zinc 950 canvas
          sidebar: "#0D0D10",     // subtly differentiated sidebar
          card: "#111114",        // elevated card surface
          cardElevated: "#16161A",// modal / floating card / popover
          well: "#0C0C0E",        // recessed inputs / table headers
          border: "#27272A",      // Zinc 800 borders
          borderSubtle: "rgba(255, 255, 255, 0.07)",
          borderHover: "#3F3F46", // hover state border
          hover: "#18181B",       // subtle hover tint
        },
      },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)",
        "brand-gradient-soft":
          "linear-gradient(135deg, rgba(37,99,235,0.12) 0%, rgba(59,130,246,0.06) 100%)",
        "grid-pattern":
          "linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)",
      },
      backgroundSize: {
        "grid-32": "32px 32px",
      },
      boxShadow: {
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
