/** @type {import('next').NextConfig} */
// akitosite の /ai-poster/ に置くときは NEXT_BASE_PATH=/ai-poster でビルドする
const basePath = process.env.NEXT_BASE_PATH || "";

const nextConfig = {
  reactStrictMode: true,
  basePath,
  output: "export",
  images: {
    unoptimized: true,
  },
  trailingSlash: true,
};

export default nextConfig;
