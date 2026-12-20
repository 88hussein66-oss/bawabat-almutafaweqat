import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {
  CANONICAL_GITHUB_REPO,
  normalizeEndpointOriginUrl,
  normalizeGithubRepoSlug,
  sealEndpointUrl,
} from './src/utils/schoolLogic';

const EXPECTED_PACKAGE_NAME = 'abu_edwad_baneen';

export default defineConfig(() => {
  const rawAppOrigin = normalizeEndpointOriginUrl(process.env.APP_URL ?? '');
  const sealedApiOrigin = rawAppOrigin ? sealEndpointUrl(rawAppOrigin) : '';
  const githubRepoSlug =
    normalizeGithubRepoSlug(process.env.VITE_GITHUB_REPO ?? '') ?? CANONICAL_GITHUB_REPO;
  const nativeVersionCode = Number(process.env.VITE_NATIVE_VERSION_CODE ?? 0) || 0;
  const nativeVersionName = (process.env.VITE_NATIVE_VERSION_NAME ?? '').trim();

  return {
    define: {
      __MTF_SEALED_API_ORIGIN__: JSON.stringify(sealedApiOrigin),
      __MTF_GITHUB_REPO__: JSON.stringify(githubRepoSlug),
      __MTF_NATIVE_VERSION_CODE__: JSON.stringify(nativeVersionCode),
      __MTF_NATIVE_VERSION_NAME__: JSON.stringify(nativeVersionName),
    },
    plugins: [
      {
        name: 'verify-canonical-package-build',
        apply: 'build' as const,
        buildStart(): void {
          const pkgPath = path.resolve(__dirname, 'package.json');
          const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {name?: string};
          if (pkg.name !== EXPECTED_PACKAGE_NAME) {
            throw new Error(
              `تم إيقاف البناء: اسم الحزمة (${pkg.name ?? 'غير معروف'}) لا يطابق الاسم المعتمد (${EXPECTED_PACKAGE_NAME}).`
            );
          }
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        useCredentials: true,
        includeAssets: [
          'assets/aistudio/image_9ad1f249_1ea90514.jpg',
          'assets/aistudio/FB_IMG_1796283008681_8d8ba69f.jpg',
          'assets/aistudio/617085792_122118054087076491_147900909974958678_n_d5c36dd2.jpg',
        ],
        manifest: {
          id: '/',
          name: 'بوابة المتفوقات — ثانوية المتفوقات الثانية في تربية ميسان',
          short_name: 'المتفوقات',
          description:
            'البوابة الإلكترونية الرسمية لثانوية المتفوقات الثانية في تربية ميسان لإدارة الطلبة وسجل الدرجات الفصلية والنهائية والجداول والتبليغات.',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#0F4C81',
          background_color: '#F8FAFC',
          display: 'standalone',
          display_override: ['standalone'],
          launch_handler: {
            client_mode: ['focus-existing', 'auto'],
          },
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['education', 'productivity'],
          prefer_related_applications: false,
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'بوابة المتفوقات',
              short_name: 'البوابة',
              description: 'فتح بوابة المتفوقات مباشرة',
              url: '/',
              icons: [{src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png'}],
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          importScripts: ['/sw-push.js'],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,svg,woff,woff2,jpg}'],
          globIgnores: ['**/favicon.ico', '**/apple-touch-icon.png', '**/pwa-*.png', '**/manifest.webmanifest', '**/sw-push.js'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//, /^\/__\//],
          runtimeCaching: [
            {
              urlPattern: /^https?:\/\/[^/]+\/__\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https?:\/\/[^/]+\/api\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https?:\/\/[^/]+\/(manifest\.webmanifest|manifest\.json|favicon\.ico|apple-touch-icon\.png|pwa-.*\.png)(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'app-identity-assets',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'classic',
          navigateFallback: 'index.html',
          navigateFallbackAllowlist: [/^\/(?:[?#].*)?$/],
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild' as const,
    },
    esbuild: {
      drop: process.env.NODE_ENV === 'production' ? (['debugger'] as ('console' | 'debugger')[]) : [],
      legalComments: 'none' as const,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
