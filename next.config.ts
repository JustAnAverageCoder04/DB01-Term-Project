import type { NextConfig } from "next";

/**
 * The only thing this app needs from Next.js is the App Router.
 * `serverExternalPackages` keeps the `pg` driver on the Node.js side
 * instead of letting the bundler try to package its native parts.
 */
const nextConfig: NextConfig = {
  serverExternalPackages: ["pg"],
};

export default nextConfig;
