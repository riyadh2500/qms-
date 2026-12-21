/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // noble/post-quantum uses .js extensions for ESM — tell webpack to handle them
    config.resolve.extensionAlias = {
      ".js": [".js", ".ts", ".tsx"],
    };
    return config;
  },
};
module.exports = nextConfig;
