const { join } = require('path')

/** @type {import('tailwindcss').Config} */
module.exports = {
  // Build configuration shares the workspace preset outside the application source graph.
  // eslint-disable-next-line @nx/enforce-module-boundaries
  presets: [require('../../tailwind-workspace-preset.js')],
  content: [
    join(__dirname, '{src,pages,components,app}/**/*!(*.stories|*.spec).{ts,tsx,html}'),
    // Explicit globs instead of createGlobPatternsForDependencies: that helper needs the Nx project graph,
    // which is not available when vite is run directly (Dockerfile) and silently yields no lib classes.
    join(__dirname, '../../libs/**/*!(*.stories|*.spec).{ts,tsx,js,jsx,html}'),
  ],
  theme: {
    extend: {
      keyframes: {
        'globe-enter': {
          from: { transform: 'translate(16px, 24px) rotate(-12deg)', opacity: '0' },
        },
      },
      animation: {
        'globe-enter': 'globe-enter 800ms cubic-bezier(0.165, 0.84, 0.44, 1)',
      },
    },
  },
  plugins: [],
}
