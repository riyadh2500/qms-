/** @type {import('next').NextConfig} */
const nextConfig = {
  // Serve Next.js dashboard under /app route
  basePath: '/app',
  
  webpack: (config) => {
    // noble/post-quantum uses .js extensions for ESM
    config.resolve.extensionAlias = {
      ".js": [".js", ".ts", ".tsx"],
    };
    config.resolve.fallback = { fs: false, net: false, tls: false };
    return config;
  },
};
module.exports = nextConfig;
