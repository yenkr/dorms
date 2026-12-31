/** ADMIN_EMAILS: separate with commas, spaces, semicolons or new lines; quotes are ignored. */
export const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .replace(/^ADMIN_EMAILS=/, "")
    .split(/[\s,;]+/)
    .map((e) => e.replace(/["'<>]/g, "").trim().toLowerCase())
    .filter((e) => e.includes("@"));
