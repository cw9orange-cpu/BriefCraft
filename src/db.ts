import { neon } from "@neondatabase/serverless";

export const sql = () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  return neon(url);
};

let schemaPromise: Promise<void> | undefined;
export function ensureSchema() {
  if (!schemaPromise) schemaPromise = (async () => {
    const q = sql();
    await q`create table if not exists users (id uuid primary key default gen_random_uuid(), email text unique not null, password_hash text not null, created_at timestamptz not null default now(), credits_remaining int not null default 3)`;
    await q`create table if not exists generations (id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, input_text text not null, doc_type text not null, output_text text not null, created_at timestamptz not null default now())`;
    await q`create table if not exists sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, token uuid unique not null, expires_at timestamptz not null, created_at timestamptz not null default now())`;
    await q`create index if not exists sessions_token_idx on sessions(token)`;
    await q`create table if not exists claim_log (id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, credits int not null, created_at timestamptz not null default now())`;
    await q`create table if not exists admin_sessions (id uuid primary key default gen_random_uuid(), token uuid unique not null, expires_at timestamptz not null, created_at timestamptz not null default now())`;
    await q`create index if not exists admin_sessions_token_idx on admin_sessions(token)`;
    await q`create table if not exists password_resets (id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, token uuid unique not null, expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now())`;
    await q`create index if not exists password_resets_token_idx on password_resets(token)`;
    await q`create table if not exists email_queue (id uuid primary key default gen_random_uuid(), to_email text not null, subject text not null, body text not null, status text not null default 'pending', error text, created_at timestamptz not null default now(), sent_at timestamptz)`;
    await q`create index if not exists email_queue_status_idx on email_queue(status)`;
  })();
  return schemaPromise;
}
