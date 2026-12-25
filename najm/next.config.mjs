/** @type {import('next').NextConfig} */
const common = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(self), geolocation=(self), payment=(self "https://*.paddle.com"), usb=(), serial=(), bluetooth=(), browsing-topics=()' },
];
// App pages may not be framed by other sites, cannot have their base URL changed, and cannot load plugins.
const app = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
];
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { NEXT_PUBLIC_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || 'dev' },
  // Claude connector (MCP): OAuth discovery documents on their standard paths (app/api/mcp/oauth/metadata).
  async rewrites() {
    return [
      { source: '/.well-known/oauth-protected-resource', destination: '/api/mcp/oauth/metadata?f=resource' },
      { source: '/.well-known/oauth-protected-resource/api/mcp', destination: '/api/mcp/oauth/metadata?f=resource' },
      { source: '/.well-known/oauth-authorization-server', destination: '/api/mcp/oauth/metadata?f=as' },
      { source: '/.well-known/oauth-authorization-server/api/mcp', destination: '/api/mcp/oauth/metadata?f=as' },
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: common },
      { source: '/((?!s/|api/).*)', headers: app },
      { source: '/api/:path*', headers: [{ key: 'X-Frame-Options', value: 'DENY' }] },
    ];
  },
};
export default nextConfig;
