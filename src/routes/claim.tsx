import { createFileRoute, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { sql, ensureSchema } from "~/db";
import { requireUser, currentUser } from "~/auth";
import { sendEmail, siteBaseUrl } from "~/email";
import { useState } from "react";

const CREDIT_PACKS = [
  { credits: 20, price: "$5", id: "20" },
  { credits: 50, price: "$10", id: "50" },
  { credits: 100, price: "$15", id: "100" },
] as const;

const getClaimUser = createServerFn().handler(async () => {
  const user = await currentUser();
  if (!user) throw redirect({ to: "/login" });
  return user;
});

const claimCredits = createServerFn({ method: "POST" })
  .validator((data: { credits: number }) => data)
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (![20, 50, 100].includes(data.credits)) {
      throw new Error("Invalid credit pack selected.");
    }
    await ensureSchema();
    await sql()`update users set credits_remaining = credits_remaining + ${data.credits} where id = ${user.id}`;
    await sql()`insert into claim_log (user_id, credits) values (${user.id}, ${data.credits})`;
    const updated = await sql()`select credits_remaining from users where id = ${user.id}`;
    const total = Number(updated[0].credits_remaining);
    await sendEmail({
      to: user.email,
      subject: "Credits added to your BriefCraft account",
      text: `Hi,\n\nYour credit purchase has been confirmed! We've added ${data.credits} credits to your BriefCraft account.\n\nYou now have ${total} credits total.\n\nReady to use them? Craft your next document:\n\n${siteBaseUrl()}/craft\n\n— The BriefCraft team`,
    });
    return { added: data.credits, total };
  });

export const Route = createFileRoute("/claim")({
  beforeLoad: () => getClaimUser(),
  component: ClaimPage,
});

function ClaimPage() {
  const [selected, setSelected] = useState(20);
  const [result, setResult] = useState<{ added: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleClaim = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await claimCredits({ data: { credits: selected } });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-6">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-sm">
        <a href="/craft" className="text-sm font-medium text-indigo-600">
          ← Back to BriefCraft
        </a>
        <h1 className="mt-4 text-2xl font-bold text-gray-900">
          Claim your credits
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          After purchasing a credit pack on Stripe, select the pack you bought
          below to add credits to your account.
        </p>

        {result ? (
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4 text-center">
            <p className="text-sm font-medium text-green-800">
              ✅ {result.added} credits added! You now have{" "}
              {result.total} credit{result.total !== 1 ? "s" : ""}.
            </p>
            <a
              href="/craft"
              className="mt-3 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-700"
            >
              Go to Craft →
            </a>
          </div>
        ) : (
          <>
            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <fieldset className="mt-6">
              <legend className="text-sm font-medium text-gray-700">
                Select the pack you purchased
              </legend>
              <div className="mt-3 space-y-3">
                {CREDIT_PACKS.map((pack) => (
                  <label
                    key={pack.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-4 transition ${
                      selected === pack.credits
                        ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200"
                        : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="creditPack"
                      value={pack.credits}
                      checked={selected === pack.credits}
                      onChange={() => setSelected(pack.credits)}
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <div>
                      <span className="font-semibold text-gray-900">
                        {pack.credits} credits
                      </span>
                      <span className="ml-2 text-sm text-gray-500">
                        — {pack.price}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={handleClaim}
              disabled={loading}
              className="mt-6 w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Adding credits…" : "Claim Credits"}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
