import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: 'class',
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Navy-leaning neutral scale: every slate-* class shifts together.
        slate: {
          50: '#f6f8fc', 100: '#edf1f8', 200: '#dbe2ee', 300: '#c0cadb', 400: '#8795b0',
          500: '#62708b', 600: '#485670', 700: '#34425a', 800: '#1f2a41', 900: '#111a2d', 950: '#0a101f',
        },
        // EagleViewFX signature accent (beak, wordmark, focus, selection).
        gold: { 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706', 700: '#b45309' },
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"Trebuchet MS"', 'Roboto', 'Ubuntu', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}

export default config
