import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { sql, ensureSchema } from "~/db";
import { sendEmail, siteBaseUrl } from "~/email";
import { useState } from "react";

const requestReset = createServerFn({ method: "POST" })
  .validator((data: { email: string }) => data)
  .handler(async ({ data }) => {
    await ensureSchema();
    const email = data.email.trim().toLowerCase();
    const users = await sql()`select id from users where email=${email}`;
    if (users.length) {
      const userId = String(users[0].id);
      // Invalidate any previous unused tokens for this user, then issue a new one.
      await sql()`delete from password_resets where user_id=${userId} and used_at is null`;
      const token = crypto.randomUUID();
      await sql()`insert into password_resets (user_id, token, expires_at) values (${userId}, ${token}, now() + interval '1 hour')`;
      const resetLink = `${siteBaseUrl()}/reset-password?token=${token}`;
      await sendEmail({
        to: email,
        subject: "Reset your BriefCraft password",
        text: `Hi,\n\nWe received a request to reset the password for your BriefCraft account. If this was you, click the link below to choose a new password (this link is valid for 1 hour):\n\n${resetLink}\n\nIf you didn't request this, you can safely ignore this email — your password won't change.\n\n— The BriefCraft team`,
      });
    }
    // Always show the same message whether or not the account exists, so the
    // form can't be used to probe which emails are registered.
    return { ok: true };
  });

export const Route = createFileRoute("/forgot-password")({ component: ForgotPassword });

function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") ?? "");
    if (!email.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await requestReset({ data: { email } });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-6">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-sm">
        <a href="/" className="text-xl font-bold text-indigo-600">BriefCraft</a>
        <h1 className="mt-8 text-2xl font-bold">Forgot your password?</h1>
        {sent ? (
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4">
            <p className="text-sm font-medium text-green-800">
              If an account exists for that email, we've sent a password reset link.
              Check your inbox (and spam folder) — the link is valid for 1 hour.
            </p>
            <a href="/login" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700">
              ← Back to login
            </a>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6">
            <p className="text-sm text-gray-500">
              Enter the email you signed up with and we'll send you a link to reset your password.
            </p>
            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}
            <label className="mt-6 block text-sm font-medium">
              Email
              <input name="email" type="email" required className="mt-2 w-full rounded-lg border p-3" />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="mt-6 w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Sending…" : "Send reset link"}
            </button>
            <p className="mt-5 text-center text-sm text-gray-500">
              Remembered it? <a className="text-indigo-600" href="/login">Log in</a>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
