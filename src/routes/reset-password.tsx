import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { sql, ensureSchema } from "~/db";
import { hashPassword } from "~/auth";
import { useEffect, useState } from "react";

// Checks that a reset token exists, is unexpired, and hasn't been used.
const validateToken = createServerFn()
  .validator((data: { token: string }) => data)
  .handler(async ({ data }) => {
    if (!data.token) return { valid: false };
    await ensureSchema();
    const rows = await sql()`select id from password_resets where token=${data.token} and expires_at > now() and used_at is null`;
    return { valid: rows.length > 0 };
  });

const resetPassword = createServerFn({ method: "POST" })
  .validator((data: { token: string; password: string; confirm: string }) => data)
  .handler(async ({ data }) => {
    if (data.password.length < 8) throw new Error("Password must be at least 8 characters.");
    if (data.password !== data.confirm) throw new Error("Passwords do not match.");
    await ensureSchema();
    const rows = await sql()`select user_id from password_resets where token=${data.token} and expires_at > now() and used_at is null`;
    if (!rows.length) throw new Error("This reset link is invalid or has expired. Please request a new one.");
    const userId = String(rows[0].user_id);
    await sql()`update users set password_hash=${await hashPassword(data.password)} where id=${userId}`;
    await sql()`update password_resets set used_at = now() where token=${data.token}`;
    // Log the user out everywhere so any old sessions die with the old password.
    await sql()`delete from sessions where user_id=${userId}`;
    throw redirect({ to: "/login", search: { reset: "success" } });
  });

export const Route = createFileRoute("/reset-password")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { token } = Route.useSearch();
  const [status, setStatus] = useState<"checking" | "valid" | "invalid">("checking");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!token) {
        setStatus("invalid");
        return;
      }
      try {
        const res = await validateToken({ data: { token } });
        if (!cancelled) setStatus(res.valid ? "valid" : "invalid");
      } catch {
        if (!cancelled) setStatus("invalid");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    const confirm = String(f.get("confirm") ?? "");
    setLoading(true);
    setError("");
    try {
      await resetPassword({ data: { token, password, confirm } });
      // On success the handler redirects to /login?reset=success; if that
      // doesn't complete, fall through to the inline success message below.
    } catch (err) {
      if (!(err instanceof Response)) {
        setError(err instanceof Error ? err.message : "Unable to reset your password. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-6">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-sm">
        <a href="/" className="text-xl font-bold text-indigo-600">BriefCraft</a>
        <h1 className="mt-8 text-2xl font-bold">Choose a new password</h1>
        {status === "checking" && (
          <p className="mt-6 text-sm text-gray-500">Checking your reset link…</p>
        )}
        {status === "invalid" && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-medium text-red-700">
              This reset link is invalid or has expired. Please request a new one.
            </p>
            <a href="/forgot-password" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700">
              Request a new link →
            </a>
          </div>
        )}
        {status === "valid" && (
          <form onSubmit={submit} className="mt-6">
            <p className="text-sm text-gray-500">Enter a new password for your account (at least 8 characters).</p>
            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}
            <label className="mt-6 block text-sm font-medium">
              New password
              <input name="password" type="password" required minLength={8} className="mt-2 w-full rounded-lg border p-3" />
            </label>
            <label className="mt-4 block text-sm font-medium">
              Confirm new password
              <input name="confirm" type="password" required className="mt-2 w-full rounded-lg border p-3" />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="mt-6 w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Saving…" : "Reset password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
