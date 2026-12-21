/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dashboard runs under /dashboard path
  basePath: '/dashboard',
  
  webpack: (config) => {
    // noble/post-quantum uses .js extensions for ESM — tell webpack to handle them
    config.resolve.extensionAlias = {
      ".js": [".js", ".ts", ".tsx"],
    };
    config.resolve.fallback = { fs: false, net: false, tls: false };
    return config;
  },
};
module.exports = nextConfig;
