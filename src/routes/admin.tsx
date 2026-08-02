import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getCookie, setCookie, deleteCookie } from "@tanstack/start-server-core";
import { sql, ensureSchema } from "~/db";

const ADMIN_COOKIE = "briefcraft_admin_session";
const sessionOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, maxAge: 86400, path: "/" };

type AdminData = {
  stats: { users: number; allTime: number; today: number; credits: number };
  users: { email: string; created_at: string }[];
  generations: { email: string; doc_type: string; input_text: string; created_at: string }[];
};

async function isAdmin() {
  await ensureSchema();
  const token = getCookie(ADMIN_COOKIE);
  if (!token) return false;
  const rows = await sql()`select id from admin_sessions where token=${token} and expires_at > now()`;
  return rows.length > 0;
}

const loginAdmin = createServerFn({ method: "POST" })
  .validator((data: { password: string }) => data)
  .handler(async ({ data }) => {
    const password = process.env.ADMIN_PASSWORD || "briefcraft-admin-2026";
    if (data.password !== password) throw new Error("Incorrect admin password.");
    await ensureSchema();
    const token = Bun.Crypto.randomUUID();
    await sql()`insert into admin_sessions (token, expires_at) values (${token}, now() + interval '1 day')`;
    setCookie(ADMIN_COOKIE, token, sessionOptions);
    return { ok: true };
  });

const logoutAdmin = createServerFn({ method: "POST" }).handler(async () => {
  const token = getCookie(ADMIN_COOKIE);
  if (token) await sql()`delete from admin_sessions where token=${token}`;
  deleteCookie(ADMIN_COOKIE, { path: "/" });
  return { ok: true };
});

const getAdminData = createServerFn().handler(async (): Promise<AdminData | null> => {
  if (!(await isAdmin())) return null;
  const [userCount, allTime, today, credits, users, generations] = await Promise.all([
    sql()`select count(*)::int as count from users`,
    sql()`select count(*)::int as count from generations`,
    sql()`select count(*)::int as count from generations where created_at > now() - interval '1 day'`,
    sql()`select coalesce(sum(credits), 0)::int as total from claim_log`,
    sql()`select email, created_at from users order by created_at desc limit 10`,
    sql()`select u.email, g.doc_type, left(g.input_text, 140) as input_text, g.created_at from generations g join users u on u.id=g.user_id order by g.created_at desc limit 10`,
  ]);
  return {
    stats: { users: Number(userCount[0]?.count ?? 0), allTime: Number(allTime[0]?.count ?? 0), today: Number(today[0]?.count ?? 0), credits: Number(credits[0]?.total ?? 0) },
    users: users as AdminData["users"],
    generations: generations as AdminData["generations"],
  };
});

export const Route = createFileRoute("/admin")({ loader: () => getAdminData(), component: AdminPage });

const date = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function AdminPage() {
  const data = Route.useLoaderData();
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password") || "");
    try { await loginAdmin({ data: { password } }); window.location.reload(); }
    catch (error) { alert(error instanceof Error ? error.message : "Unable to sign in."); }
  };
  const logout = async () => { await logoutAdmin(); window.location.reload(); };

  if (!data) return <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-6"><form onSubmit={submit} className="w-full max-w-sm rounded-xl bg-white p-8 shadow-sm"><a href="/" className="font-bold text-indigo-600">BriefCraft</a><h1 className="mt-8 text-2xl font-bold text-gray-900">Admin sign in</h1><p className="mt-2 text-sm text-gray-500">Enter the admin password to continue.</p><input name="password" type="password" required autoFocus className="mt-6 w-full rounded-lg border border-gray-300 p-3" placeholder="Admin password" /><button className="mt-4 w-full rounded-lg bg-gray-900 py-3 font-semibold text-white hover:bg-gray-800">Sign in</button></form></main>;

  const cards = [["Total users", data.stats.users], ["Documents generated", data.stats.allTime], ["Generated today", data.stats.today], ["Credits claimed", data.stats.credits]];
  return <div className="min-h-dvh bg-gray-50"><header className="bg-gray-950 px-6 py-4 text-white"><div className="mx-auto flex max-w-6xl items-center justify-between"><a href="/" className="font-bold">BriefCraft <span className="ml-2 rounded bg-indigo-500 px-2 py-1 text-xs font-medium">Admin</span></a><button onClick={logout} className="text-sm text-gray-300 hover:text-white">Log out</button></div></header><main className="mx-auto max-w-6xl px-6 py-10"><h1 className="text-3xl font-bold text-gray-900">Dashboard</h1><div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value]) => <div key={label} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm"><p className="text-sm text-gray-500">{label}</p><p className="mt-2 text-3xl font-bold text-gray-900">{value}</p></div>)}</div><div className="mt-10 grid gap-8 lg:grid-cols-2"><ActivityTable title="Recent users" headers={["Email", "Signed up"]}>{data.users.map((user) => <tr key={user.email} className="border-t border-gray-100"><td className="px-4 py-3 text-gray-700">{user.email}</td><td className="whitespace-nowrap px-4 py-3 text-gray-500">{date(user.created_at)}</td></tr>)}</ActivityTable><ActivityTable title="Recent generations" headers={["User / type", "Input", "Created"]}>{data.generations.map((generation, index) => <tr key={`${generation.email}-${generation.created_at}-${index}`} className="border-t border-gray-100"><td className="px-4 py-3"><div className="text-gray-700">{generation.email}</div><div className="text-xs font-medium text-indigo-600">{generation.doc_type}</div></td><td className="max-w-xs px-4 py-3 text-sm text-gray-500">{generation.input_text}{generation.input_text.length >= 140 ? "…" : ""}</td><td className="whitespace-nowrap px-4 py-3 text-gray-500">{date(generation.created_at)}</td></tr>)}</ActivityTable></div></main></div>;
}

function ActivityTable({ title, headers, children }: { title: string; headers: string[]; children: React.ReactNode }) { return <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"><h2 className="px-4 py-4 text-lg font-semibold text-gray-900">{title}</h2><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500"><tr>{headers.map((header) => <th key={header} className="px-4 py-3 font-medium">{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div></section>; }
