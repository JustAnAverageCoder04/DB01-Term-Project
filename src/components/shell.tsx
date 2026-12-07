import Link from "next/link";
import type { ReactNode } from "react";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/donor", label: "Donors" },
  { href: "/bank", label: "Blood bank" },
  { href: "/lab", label: "Laboratory" },
  { href: "/hospital", label: "Hospital" },
  { href: "/admin", label: "Admin" },
];

/**
 * The application frame: one header, one navigation, one content column.
 * There is no login in this project - the five areas stand for the five roles
 * of the original design (BR22), and each area's pages are guarded by the SQL
 * they are allowed to run rather than by a session.
 */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="header-bar">
        <div className="header-bar-inner">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="brand-mark">BB</span>
            <span className="hidden text-base font-black tracking-tight text-ink-950 sm:block">
              Blood Bank <span className="text-brand-600">MS</span>
            </span>
          </Link>
          <nav className="ml-auto flex flex-wrap items-center gap-0.5">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="nav-link">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>

      <footer className="mx-auto w-full max-w-6xl px-4 pb-10 text-xs text-ink-500">
        CS 341 Database Systems — PostgreSQL 18 · schema, triggers, procedures and views enforce the
        business rules, not just the forms.
      </footer>
    </>
  );
}
