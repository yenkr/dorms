import { requireAdmin } from "@/lib/auth";
import { count, desc, eq } from "drizzle-orm";
import { setUserRole } from "@/app/actions/admin";
import { db, schema } from "@/db";

export default async function UsersPage() {
  await requireAdmin(); // per-request + auth before any data access
  const rows = await db
    .select({ u: schema.users, bookings: count(schema.bookings.id) })
    .from(schema.users)
    .leftJoin(schema.bookings, eq(schema.bookings.userId, schema.users.id))
    .groupBy(schema.users.id)
    .orderBy(desc(schema.users.createdAt));
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-dusk">Registered users</h1>
      <p className="text-sm text-ash">Everyone who has signed in with Google. Emails listed in ADMIN_EMAILS are always admins.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-cream/60 text-left">
            <tr>{["Name", "Email", "Phone", "Bookings", "Joined", "Last sign-in", "Role"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(({ u, bookings }) => (
              <tr key={u.id} className="border-t border-cream">
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{u.phone ?? "–"}</td>
                <td className="px-4 py-3">{bookings}</td>
                <td className="px-4 py-3 whitespace-nowrap">{u.createdAt.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td className="px-4 py-3 whitespace-nowrap">{u.lastLoginAt?.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) ?? "–"}</td>
                <td className="px-4 py-3">
                  <form action={setUserRole} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={u.id} />
                    <input type="hidden" name="role" value={u.role === "ADMIN" ? "USER" : "ADMIN"} />
                    <span className={`chip ${u.role === "ADMIN" ? "bg-dusk text-white" : "bg-cream"}`}>{u.role.toLowerCase()}</span>
                    <button className="text-xs text-saffron-dark hover:underline">{u.role === "ADMIN" ? "Make user" : "Make admin"}</button>
                  </form>
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-ash">No users yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
