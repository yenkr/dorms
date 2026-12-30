import { ADMIN_BASE } from "@/config/admin";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

const nav = [
  [`${ADMIN_BASE}`, "Overview"],
  [`${ADMIN_BASE}/bookings`, "Bookings"],
  [`${ADMIN_BASE}/bookings/new`, "New booking / block"],
  [`${ADMIN_BASE}/channels`, "Channels & sync"],
  [`${ADMIN_BASE}/halls`, "Halls, beds & prices"],
  [`${ADMIN_BASE}/users`, "Registered users"],
] as const;

export default function AdminLayout({ children }: LayoutProps<"/jd-console-r7hmik2w8">) {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6 px-4 py-8 lg:flex-row">
      <aside className="shrink-0 lg:w-56">
        <p className="mb-3 font-display text-lg text-dusk">Admin</p>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-lg px-3 py-2 text-sm whitespace-nowrap hover:bg-cream">
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <Suspense fallback={<div className="card h-96 animate-pulse" />}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </div>
    </div>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}
