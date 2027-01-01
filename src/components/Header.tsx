import Link from "next/link";
import { Suspense } from "react";
import { site } from "@/config/site";
import Image from "next/image";
import { UserMenu } from "./UserMenu";

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-cream/60 bg-sand/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <Image src="/brand/emblem-128.png" alt="" width={50} height={40} priority className="h-10 w-auto" />
          <span className="font-display text-xl font-bold text-[#8a5a12]">{site.name}</span>
        </Link>
        <nav className="hidden items-center gap-1 text-sm md:flex">
          <Link href="/" className="btn-ghost">Home</Link>
          <Link href="/book" className="btn-ghost">Book</Link>
          <Link href="/terms" className="btn-ghost">Terms</Link>
          <Link href="/cancellation-policy" className="btn-ghost">Cancellation</Link>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/book" className="btn-primary hidden sm:inline-flex">Book now</Link>
          <Suspense fallback={<div className="h-9 w-20 animate-pulse rounded-full bg-cream" />}>
            <UserMenu />
          </Suspense>
        </div>
      </div>
      <nav className="flex justify-center gap-1 border-t border-cream/60 py-1 text-xs md:hidden">
        <Link href="/" className="btn-ghost px-3 py-1.5">Home</Link>
        <Link href="/book" className="btn-ghost px-3 py-1.5">Book</Link>
        <Link href="/terms" className="btn-ghost px-3 py-1.5">Terms</Link>
        <Link href="/cancellation-policy" className="btn-ghost px-3 py-1.5">Cancellation</Link>
      </nav>
    </header>
  );
}
