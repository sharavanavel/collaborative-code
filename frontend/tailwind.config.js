/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      colors: {
        vscode: {
          bg: '#1e1e1e',
          sidebar: '#252526',
          panel: '#1a1a1b',
          header: '#2d2d30',
          border: '#3c3c3c',
          accent: '#007acc',
          accentHover: '#1f8ad2',
          text: '#d4d4d4',
          muted: '#9d9d9d',
          green: '#4ec9b0',
          red: '#f44747',
          amber: '#cca700',
        },
      },
    },
  },
  plugins: [],
};
