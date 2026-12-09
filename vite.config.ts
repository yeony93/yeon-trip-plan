// Vite 설정: PWA (홈 화면에 설치 + 오프라인에서도 앱 화면 열기) — PRD F11, 6단계
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    VitePWA({
      registerType: 'autoUpdate', // 새 버전을 배포하면 다음에 열 때 알아서 바뀐다
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'YEON · The Travel Edit',
        short_name: 'YEON',
        description: '여행 일정, 동선 지도, 체크리스트, 가계부를 한 곳에서',
        lang: 'ko',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#fff0f5',
        background_color: '#fff0f5',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 앱 화면(HTML/CSS/JS/아이콘)만 미리 저장한다
        globPatterns: ['**/*.{html,js,css,svg,png}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // 글꼴만 따로 저장한다 (오프라인에서도 같은 글씨체).
        // 지도 타일(OpenStreetMap 정책상 금지)과 환율 사이트 응답은 저장하지 않는다
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
});
