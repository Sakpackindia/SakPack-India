/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
    loader: "custom",
    loaderFile: "./lib/imageLoader.js",
    // Every distinct width is a billed Cloudinary transformation, so keep few.
    deviceSizes: [640, 1200],
    imageSizes: [128, 384],
  },
};

module.exports = nextConfig;
