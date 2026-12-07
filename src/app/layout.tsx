import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/shell";
import { refreshTimeBasedRules } from "@/lib/refresh";

export const metadata: Metadata = {
  title: "Blood Bank Management System",
  description: "CS 341 Database Systems term project — centralised blood inventory, testing and issuing",
};

/**
 * Every page reads live inventory, so nothing may be pre-rendered at build time.
 */
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  try {
    // BR6 / BR11 / BR13 depend on the clock, so they are applied once per request.
    await refreshTimeBasedRules();
  } catch (error) {
    console.error("Could not refresh time-based rules:", error);
  }

  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
