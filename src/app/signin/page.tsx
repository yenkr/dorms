import { ADMIN_BASE } from "@/config/admin";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DevLoginButton, GoogleSignInButton } from "@/components/AuthButtons";
import Image from "next/image";
import { site } from "@/config/site";
import { devLoginEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/signin">) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center">
      <Image src="/brand/logo-full.png" alt={`${site.name} logo`} width={160} height={160} priority className="h-40 w-40 rounded-2xl shadow-md" />
      <h1 className="mt-4 text-3xl font-bold text-dusk">Welcome to {site.name}</h1>
      <p className="mt-2 text-ash">Sign in to book and manage your stays.</p>
      <div className="mt-8">
        <Suspense fallback={<GoogleSignInButton />}>
          <SignInWithCallback searchParams={searchParams} />
        </Suspense>
      </div>
      <p className="mt-6 text-xs text-ash">We only use your name, email and photo from Google to create your account.</p>
    </div>
  );
}

async function SignInWithCallback({ searchParams }: { searchParams: PageProps<"/signin">["searchParams"] }) {
  const sp = await searchParams;
  const raw = typeof sp.callbackUrl === "string" ? sp.callbackUrl : "/";
  // Only allow same-site redirects.
  const callbackUrl = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  return (
    <>
      {sp.error && <p className="mb-4 rounded-lg bg-dusk/10 p-3 text-sm text-dusk">Sign-in failed. Please try again.</p>}
      <GoogleSignInButton callbackUrl={callbackUrl} />
      {devLoginEnabled && (
        <div className="mt-6 rounded-xl border border-dashed border-saffron/50 p-4">
          <p className="mb-3 text-xs text-ash">Development mode: sign in as a test admin without Google.</p>
          <DevLoginButton callbackUrl={callbackUrl === "/" ? `${ADMIN_BASE}` : callbackUrl} />
        </div>
      )}
    </>
  );
}
