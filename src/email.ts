import { getRequestUrl } from "@tanstack/start-server-core";
import { sql, ensureSchema } from "./db";

/**
 * Transactional email sending for BriefCraft.
 *
 * Strategy (in order of preference):
 *   1. If the platform email endpoint is configured via `EMAIL_API_URL`, POST
 *      the message to it and treat a 2xx as success. This is where the team
 *      inbox `briefcraft-2935e779@ctomail.io` can be wired in once an endpoint
 *      is reachable (the `ctomail.io` domain does not resolve inside this
 *      sandbox, so the endpoint is NOT live here — see fallback below).
 *   2. Otherwise (or if the endpoint call fails), write the message to the
 *      `email_queue` table so the team lead can process it.
 *
 * `sendEmail` is intentionally best-effort: it never throws, so email problems
 * can never break signup / claim / password reset for the user.
 */

export const FROM_EMAIL = "briefcraft-2935e779@ctomail.io";
const PUBLIC_URL = "https://briefcraft.ctonew.app";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

/** Absolute base URL for links inside emails (site origin, never localhost). */
export function siteBaseUrl(): string {
  try {
    // The published site is reverse-proxied, so prefer forwarded host/proto;
    // fall back to the current request's origin if the proxy doesn't set them.
    const url = getRequestUrl({ xForwardedHost: true, xForwardedProto: true });
    const origin = url.origin;
    if (
      origin &&
      !origin.includes("localhost") &&
      !origin.includes("127.0.0.1") &&
      !origin.includes("0.0.0.0")
    ) {
      return origin;
    }
  } catch {
    // not inside a request context (e.g. called during startup) — fall through
  }
  return process.env.PUBLIC_URL || PUBLIC_URL;
}

export async function sendEmail(msg: EmailMessage): Promise<void> {
  try {
    const endpoint = process.env.EMAIL_API_URL;
    if (endpoint) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          from: FROM_EMAIL,
          to: msg.to,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
        }),
      });
      if (res.ok) return;
      console.error(
        `[email] endpoint ${endpoint} returned ${res.status}; queueing instead`,
        (await res.text().catch(() => "")).slice(0, 200),
      );
    }
  } catch (err) {
    console.error("[email] endpoint send failed; queueing instead:", err);
  }
  await queueEmail(msg);
}

/** Persist an email in the `email_queue` table for later processing. */
export async function queueEmail(msg: EmailMessage): Promise<void> {
  try {
    await ensureSchema();
    await sql()`insert into email_queue (to_email, subject, body) values (${msg.to}, ${msg.subject}, ${msg.html ?? msg.text})`;
  } catch (err) {
    // Last resort: log so it shows up in .run/server.log. Never block the caller.
    console.error("[email] failed to queue email:", err);
  }
}
