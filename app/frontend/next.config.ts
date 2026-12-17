import type { NextConfig } from 'next';

const config: NextConfig = {
  ...(process.env.PETSHOP_E2E === '1' && { distDir: '.next/e2e' }),
  experimental: { authInterrupts: true },
  async redirects() {
    const storefront = new URL(
      process.env.STOREFRONT_URL ?? 'http://localhost:3000',
    );
    if (
      storefront.protocol !== 'http:' ||
      storefront.hostname !== 'localhost'
    ) {
      return [];
    }

    // Keep the loopback storefront and its credentialed API on the same site.
    return [
      {
        source: '/:path*',
        has: [
          {
            type: 'header',
            key: 'host',
            value: storefront.host.replace('localhost', '127\\.0\\.0\\.1'),
          },
        ],
        destination: `${storefront.origin}/:path*`,
        permanent: false,
      },
    ];
  },
};

export default config;
