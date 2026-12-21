/** @type {import('next').NextConfig} */
const nextConfig = {
  // No basePath - dashboard will be at root
  // Routing handled by vercel.json
  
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
