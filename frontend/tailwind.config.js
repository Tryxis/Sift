import animate from "tailwindcss-animate";
import containerQueries from "@tailwindcss/container-queries";
import plugin from "tailwindcss/plugin";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        abyss: "hsl(var(--abyss))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        border: "hsl(var(--border))",
        "border-strong": "hsl(var(--border-strong))",
        input: "hsl(var(--border-strong))",
        ring: "hsl(var(--ring))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          hover: "hsl(var(--accent-hover))",
          foreground: "hsl(var(--accent-foreground))",
        },
        rail: "hsl(var(--rail))",
        "card-2": "hsl(var(--card-2))",
        dim: "hsl(var(--dim))",
        status: {
          backlog: "hsl(var(--status-backlog))",
          playing: "hsl(var(--status-playing))",
          completed: "hsl(var(--status-completed))",
          "completed-before": "hsl(var(--status-completed-before))",
          abandoned: "hsl(var(--status-abandoned))",
          problem: "hsl(var(--status-problem))",
          na: "hsl(var(--status-na))",
        },
      },
      fontFamily: {
        display: ['"Mona Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ['"Mona Sans"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"Geist Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      // Nothing on the page is set under 13px: the smallest size is labels, counts and meta.
      fontSize: {
        xs: ["13px", { lineHeight: "18px" }],
      },
      transitionTimingFunction: {
        out: "cubic-bezier(.2, .7, .2, 1)",
      },
      borderRadius: {
        card: "18px",
        menu: "12px",
        well: "10px",
      },
    },
  },
  plugins: [
    animate,
    containerQueries,
    // fine: only with a mouse or trackpad. Controls keep 44px touch targets on phones and tablets
    // and shrink to their compact desktop size only where the pointer is precise.
    plugin(({ addVariant }) => addVariant("fine", "@media (pointer: fine)")),
  ],
};
