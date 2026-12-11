import type { NextConfig } from "next";

const supabaseHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.local").hostname;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Vercel Image Optimization: resized per device, AVIF/WebP, cached at the edge.
    formats: ["image/avif", "image/webp"],
    qualities: [40, 70, 90], // 90 = print studio (300 ppp)
    // Every generated/stored image has a unique, never-rewritten path → cache for 31 days.
    minimumCacheTTL: 2678400,
    remotePatterns: [
      { protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**", search: "" },
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
      { protocol: "https", hostname: "images.pexels.com", pathname: "/photos/**" },
      { protocol: "https", hostname: "upload.wikimedia.org", pathname: "/wikipedia/commons/**", search: "" },
    ],
  },
};

export default nextConfig;
