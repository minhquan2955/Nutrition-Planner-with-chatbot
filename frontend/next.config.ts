import type { NextConfig } from "next";
const config: NextConfig = {
  output: "standalone",
  experimental: { proxyClientMaxBodySize: "26mb" },
  async redirects() {
    return ["gioi-thieu", "huong-dan", "cau-hoi-thuong-gap"].map(section => ({
      source: `/${section}`,
      destination: section === "gioi-thieu" ? "/#tinh-nang" : `/#${section}`,
      permanent: true,
    }));
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${process.env.API_ORIGIN || "http://localhost:8080"}/api/:path*` }];
  },
};
export default config;
