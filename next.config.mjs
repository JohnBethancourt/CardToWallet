export default {
  webpack(config) {
    if (process.env.NO_WEBPACK_CACHE === "1") config.cache = false;
    return config;
  },
  outputFileTracingRoot: process.cwd(),
  devIndicators: false,
  serverExternalPackages: ['sharp', 'passkit-generator', '@libsql/client', '@prisma/adapter-libsql', 'node-forge'],
  async headers() {
    return [{
      source: '/:path*',
      headers: [{
        key: 'Referrer-Policy',
        value: 'no-referrer'
      }, {
        key: 'X-Content-Type-Options',
        value: 'nosniff'
      }, {
        key: 'X-Frame-Options',
        value: 'DENY'
      }, {
        key: 'Permissions-Policy',
        value: 'camera=(self), microphone=()'
      }]
    }, {
      source: '/api/:path*',
      headers: [{
        key: 'Cache-Control',
        value: 'private, no-store'
      }]
    }];
  }
};
