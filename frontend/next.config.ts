import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@smartprint/contracts"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
