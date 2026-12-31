import "server-only";
import { eq } from "drizzle-orm";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { ADMIN_BASE } from "@/config/admin";
import { db, schema } from "@/db";
import { adminEmails } from "./adminEmails";


/** Local testing only: never present in a production build (next build / next start). */
if (process.env.VERCEL) {
  const missing = ["NEXTAUTH_SECRET", "NEXTAUTH_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) console.error(`Sign-in is misconfigured: missing ${missing.join(", ")} in Vercel → Settings → Environment Variables (redeploy after adding).`);
}

export const devLoginEnabled = process.env.NODE_ENV === "development";
const DEV_ADMIN_EMAIL = "dev-admin@localhost";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
    ...(devLoginEnabled
      ? [
          CredentialsProvider({
            id: "dev-login",
            name: "Dev admin login",
            credentials: {},
            authorize: async () => ({ id: "dev-admin", email: DEV_ADMIN_EMAIL, name: "Dev Admin" }),
          }),
        ]
      : []),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/signin" },
  callbacks: {
    /** Register / refresh the user in our own database on every Google sign-in. */
    async signIn({ user, account, profile }) {
      const email = user.email?.toLowerCase();
      if (!email) return false;
      if (account?.provider === "google" && (profile as { email_verified?: boolean })?.email_verified === false) return false;
      if (account?.provider === "dev-login" && !devLoginEnabled) return false;
      const isAdmin = adminEmails().includes(email) || (devLoginEnabled && account?.provider === "dev-login");
      const now = new Date();
      await db
        .insert(schema.users)
        .values({
          email,
          name: user.name,
          image: user.image,
          googleId: account?.provider === "google" ? account.providerAccountId : null,
          role: isAdmin ? "ADMIN" : "USER",
          lastLoginAt: now,
        })
        .onConflictDoUpdate({
          target: schema.users.email,
          set: {
            name: user.name,
            image: user.image,
            ...(account?.provider === "google" ? { googleId: account.providerAccountId } : {}),
            lastLoginAt: now,
            ...(isAdmin ? { role: "ADMIN" as const } : {}),
          },
        });
      return true;
    },
    async jwt({ token, trigger }) {
      // Load our user id/role into the token at sign-in, and refresh the role
      // at most every 5 minutes so admin changes apply without re-login.
      const stale = !token.roleCheckedAt || Date.now() - (token.roleCheckedAt as number) > 5 * 60_000;
      if (token.email && (trigger === "signIn" || !token.uid || stale)) {
        const [u] = await db.select().from(schema.users).where(eq(schema.users.email, token.email.toLowerCase()));
        if (u) {
          // Someone added to ADMIN_EMAILS after signing in is promoted on the next check.
          if (u.role !== "ADMIN" && adminEmails().includes(u.email)) {
            await db.update(schema.users).set({ role: "ADMIN" }).where(eq(schema.users.id, u.id));
            u.role = "ADMIN";
          }
          token.uid = u.id;
          token.role = u.role;
          token.roleCheckedAt = Date.now();
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.uid as string;
        session.user.role = (token.role as "USER" | "ADMIN") ?? "USER";
      }
      return session;
    },
  },
};

export type SessionUser = { id: string; name?: string | null; email?: string | null; image?: string | null; role: "USER" | "ADMIN" };

export async function getCurrentUser(): Promise<SessionUser | null> {
  // next-auth generates random bytes internally; mark this as request-time work first.
  await connection();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return session.user as SessionUser;
}

export async function requireUser(callbackUrl = "/") {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  return user;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?callbackUrl=${ADMIN_BASE}`);
  // Non-admins get a plain "page not found" so the panel's address isn't confirmed.
  if (user.role !== "ADMIN") notFound();
  return user;
}
