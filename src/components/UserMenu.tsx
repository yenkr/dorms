import { ADMIN_BASE } from "@/config/admin";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { GoogleSignInButton, SignOutButton } from "./AuthButtons";

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return <GoogleSignInButton label="Sign in" className="btn-outline" />;
  return (
    <details className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-cream bg-white px-2 py-1 pr-3 text-sm">
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" className="h-7 w-7 rounded-full" referrerPolicy="no-referrer" />
        ) : (
          <span className="grid h-7 w-7 place-items-center rounded-full bg-saffron text-white">{user.name?.[0] ?? "?"}</span>
        )}
        <span className="hidden max-w-28 truncate sm:inline">{user.name?.split(" ")[0]}</span>
      </summary>
      <div className="absolute right-0 mt-2 w-48 rounded-xl border border-cream bg-white p-1 shadow-lg">
        <Link href="/my-bookings" className="block rounded-lg px-3 py-2 text-sm hover:bg-cream">My bookings</Link>
        {user.role === "ADMIN" && (
          <Link href={`${ADMIN_BASE}`} className="block rounded-lg px-3 py-2 text-sm font-semibold text-dusk hover:bg-cream">Admin panel</Link>
        )}
        <SignOutButton />
      </div>
    </details>
  );
}
