import { defineConfig } from 'vitest/config'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { mobileBrandPlugin } from './scripts/vite-mobile-brand.mjs'
import { releaseInfoPlugin } from './scripts/vite-release-info.mjs'
import { blaReleasePlugin } from './scripts/security/bla-release.mjs'

function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id: string) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

/** Packaged Electron loads dist via file:// — crossorigin module tags fail silently. */
function electronDesktopBuild() {
  return {
    name: 'electron-desktop-build',
    apply: 'build' as const,
    config() {
      if (process.env.ELECTRON_BUILD !== 'true') return undefined
      return {
        build: {
          modulePreload: false,
        },
      }
    },
    transformIndexHtml(html: string) {
      if (process.env.ELECTRON_BUILD !== 'true') return html
      return html.replace(/\s+crossorigin(?:="[^"]*")?/g, '')
    },
  }
}

export default defineConfig({
  base: process.env.ELECTRON_BUILD === 'true' ? './' : '/',
  plugins: [
    {
      name: 'marketing-hero-preload',
      transformIndexHtml(html) {
        if (process.env.VITE_SITE_MODE !== 'marketing') return html;
        return html.replace('</head>', '<link rel="preload" as="image" href="/marketing/hero/residences-mobile.webp" media="(max-width: 639px)" fetchpriority="high"><link rel="preload" as="image" href="/marketing/hero/residences-1280.webp" imagesrcset="/marketing/hero/residences-1280.webp 1280w, /marketing/hero/residences-2200.webp 2200w" imagesizes="100vw" media="(min-width: 640px)" fetchpriority="high"></head>');
      },
    },
    figmaAssetResolver(),
    electronDesktopBuild(),
    mobileBrandPlugin(),
    releaseInfoPlugin(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used - do not remove them.
    react(),
    tailwindcss(),
    blaReleasePlugin(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            /[\\/]src[\\/]app[\\/]i18n[\\/](LocaleContext|index|localeRegistry|mergeLocale|translate)\.(jsx?|tsx?)$/.test(id) ||
            /[\\/]src[\\/]app[\\/]i18n[\\/]locales[\\/](en|partials)[\\/]/.test(id)
          ) {
            return 'app-i18n'
          }

          if (!id.includes('node_modules')) {
            return
          }

          if (id.includes('react-dom') || /[\\/]react[\\/]/.test(id)) {
            return 'react-vendor'
          }

          if (id.includes('react-router')) {
            return 'router'
          }

          if (id.includes('@supabase')) {
            return 'supabase'
          }

          if (id.includes('@capacitor')) {
            return 'capacitor-vendor'
          }

          if (id.includes('sonner')) {
            return 'notification-vendor'
          }

          if (id.includes('@mui') || id.includes('@emotion')) {
            return 'mui'
          }

          if (id.includes('recharts') || id.includes('d3-')) {
            return 'charts'
          }

          if (
            id.includes('lucide-react') ||
            id.includes('motion') ||
            id.includes('canvas-confetti')
          ) {
            return 'visual-vendor'
          }

          if (
            id.includes('@radix-ui') ||
            id.includes('cmdk') ||
            id.includes('class-variance-authority') ||
            id.includes('clsx') ||
            id.includes('embla-carousel-react') ||
            id.includes('input-otp') ||
            id.includes('react-day-picker') ||
            id.includes('react-resizable-panels') ||
            id.includes('tailwind-merge') ||
            id.includes('vaul')
          ) {
            return 'ui-vendor'
          }
        },
      },
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
    testTimeout: 10000,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      'e2e/**',
      'scripts/supabase-migration-manifest.test.mjs',
      ...(process.env.RUN_TENANT_ISOLATION_TESTS
        ? []
        : [
            '**/tenant-isolation.test.ts',
            '**/storage-isolation.test.ts',
            '**/platform-admin-live.test.ts',
          ]),
    ],
    env: {
      VITE_SUPABASE_URL: 'https://test.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    },
  },
  assetsInclude: ['**/*.svg', '**/*.csv'],
})
