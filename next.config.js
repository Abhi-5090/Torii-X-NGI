/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // pdfjs-dist (draws PDF attachment pages in the admin's browser) has an
  // optional Node-only `canvas` dependency that the browser build never uses.
  webpack(config) {
    config.resolve.alias = { ...config.resolve.alias, canvas: false };
    return config;
  },
  // The internal tools moved from /dashboard to /admin; old bookmarks still land.
  async redirects() {
    return [
      { source: '/dashboard', destination: '/admin', permanent: true },
      { source: '/dashboard/coding-profiles', destination: '/admin/coding-profiles', permanent: true },
      { source: '/dashboard/coding-profiles/:program', destination: '/admin/coding-profiles?program=:program', permanent: true },
      { source: '/dashboard/:path*', destination: '/admin/:path*', permanent: true },
      // Events, Team and Programs & Courses became tabs of Admin → Website on
      // 2026-12-01. Temporary (307) on purpose: a permanent redirect is cached
      // by the browser, and these modules may move again.
      { source: '/admin/events', destination: '/admin/website?tab=events', permanent: false },
      { source: '/admin/team', destination: '/admin/website?tab=team', permanent: false },
      { source: '/admin/catalog', destination: '/admin/website?tab=programs', permanent: false },
    ];
  },
};

module.exports = nextConfig;
