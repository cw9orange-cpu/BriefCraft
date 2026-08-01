import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { redirect } from "@tanstack/react-router";
import { sql, ensureSchema } from "~/db";
import { requireUser, currentUser } from "~/auth";
import { useState, useCallback, useRef, useEffect } from "react";
import {
  documentTypes,
  getSystemPrompt,
  getUserPrompt,
  type DocumentType,
} from "~/prompts";

// Server function to call OpenAI API
const getCraftUser = createServerFn().handler(async () => { const user = await currentUser(); if (!user) throw redirect({ to: "/login" }); return user; });
const logout = createServerFn({ method: "POST" }).handler(async () => { const { clearSession } = await import("~/auth"); clearSession(); throw redirect({ to: "/" }); });
const craftDocument = createServerFn({ method: "POST" })
  .validator(
    (data: { input: string; docType: DocumentType }) => data,
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (user.credits_remaining <= 0) throw new Error("No credits remaining. Buy more credits to continue.");
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OpenAI API key is not configured. Set OPENAI_API_KEY in the environment.",
      );
    }

    const systemPrompt = getSystemPrompt(data.docType);
    const userPrompt = getUserPrompt(data.input);

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(
        `OpenAI API error (${response.status}): ${err.slice(0, 200)}`,
      );
    }

    const json = (await response.json()) as {
      choices: { message: { content: string } }[];
    };

    const output = json.choices[0]?.message?.content ?? "";
    await ensureSchema();
    await sql()`update users set credits_remaining=credits_remaining-1 where id=${user.id} and credits_remaining > 0`;
    await sql()`insert into generations (user_id,input_text,doc_type,output_text) values (${user.id},${data.input},${data.docType},${output})`;
    return output;
  });

export const Route = createFileRoute("/craft")({
  beforeLoad: () => getCraftUser(),
  component: CraftPage,
});

function CraftPage() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [docType, setDocType] = useState<DocumentType>("project-brief");
  const [output, setOutput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [credits, setCredits] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  useEffect(() => { getCraftUser().then((u) => { setCredits(u.credits_remaining); setEmail(u.email); }).catch(() => {}); }, []);
  const outputRef = useRef<HTMLDivElement>(null);

  const handleCraft = useCallback(async () => {
    if (!input.trim()) return;

    setIsLoading(true);
    setError("");
    setOutput("");

    try {
      const result = await craftDocument({
        data: { input: input.trim(), docType },
      });
      setOutput(result);
      setCredits((c) => c === null ? c : c - 1);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Something went wrong. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [input, docType]);

  const handleCopy = useCallback(async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      // Brief visual feedback — we'll use a temporary state
    } catch {
      // Fallback: select the text
      const range = document.createRange();
      if (outputRef.current) {
        range.selectNodeContents(outputRef.current);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
  }, [output]);

  const [copied, setCopied] = useState(false);
  const handleCopyWithFeedback = useCallback(async () => {
    await handleCopy();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [handleCopy]);

  const handleDownload = useCallback(() => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${docType}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [output, docType]);

  const canSubmit = input.trim().length > 0 && !isLoading && (credits === null || credits > 0);

  // Simple markdown-to-HTML renderer for display
  const renderMarkdown = useCallback((md: string): string => {
    let html = md;
    // Headers
    html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
    html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
    html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    // Italic
    html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
    // Bullet lists
    html = html.replace(/^- (.+)$/gm, "<li>$1</li>");
    html = html.replace(/(<li>.*<\/li>\n?)+/g, "<ul>$&</ul>");
    // Numbered lists
    html = html.replace(/^\d+\. (.+)$/gm, "<li>$1</li>");
    // Paragraphs: wrap lines not inside tags
    html = html
      .split("\n\n")
      .map((block) => {
        const trimmed = block.trim();
        if (
          trimmed.startsWith("<h") ||
          trimmed.startsWith("<ul") ||
          trimmed.startsWith("<ol") ||
          trimmed.startsWith("<li")
        ) {
          return trimmed;
        }
        if (trimmed.length > 0) {
          return `<p>${trimmed.replace(/\n/g, "<br/>")}</p>`;
        }
        return "";
      })
      .join("\n");
    return html;
  }, []);

  return (
    <div className="min-h-dvh bg-gray-50">
      {/* Header / Nav */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <a
            href="/"
            className="text-xl font-bold text-indigo-600 hover:text-indigo-700"
          >
            BriefCraft
          </a>
          <div className="flex items-center gap-4 text-sm"><span className="text-gray-600">{email}</span><span className="rounded-full bg-indigo-50 px-3 py-1 font-medium text-indigo-700">{credits ?? "…"} credits remaining</span><a href="/claim" className="text-indigo-600">Claim Credits</a><a href="/buy" className="text-indigo-600">Buy credits</a><button onClick={() => logout()} className="text-gray-500">Logout</button></div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <h1 className="mb-8 text-3xl font-bold text-gray-900">
          Craft your document
        </h1>

        {/* Input area */}
        <div className="mb-6">
          <label
            htmlFor="input"
            className="mb-2 block text-sm font-medium text-gray-700"
          >
            Paste your rough thoughts
          </label>
          <textarea
            id="input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Paste your rough notes, bullet points, or voice memo transcript here..."
            className="w-full rounded-lg border border-gray-300 p-4 text-gray-900 placeholder-gray-400 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            rows={12}
            style={{ minHeight: "300px" }}
          />
        </div>

        {/* Document type picker */}
        <div className="mb-6">
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Document type
          </label>
          <div className="flex flex-wrap gap-3">
            {documentTypes.map((dt) => (
              <button
                key={dt.id}
                type="button"
                onClick={() => setDocType(dt.id)}
                className={`rounded-lg border px-4 py-3 text-left transition ${
                  docType === dt.id
                    ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200"
                    : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                }`}
              >
                <div
                  className={`text-sm font-semibold ${
                    docType === dt.id ? "text-indigo-700" : "text-gray-900"
                  }`}
                >
                  {dt.label}
                </div>
                <div className="mt-0.5 text-xs text-gray-500">
                  {dt.description}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Craft button */}
        <button
          type="button"
          onClick={handleCraft}
          disabled={!canSubmit}
          className={`mb-8 rounded-lg px-8 py-3 text-base font-semibold text-white shadow-sm transition ${
            canSubmit
              ? "bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800"
              : "cursor-not-allowed bg-gray-300"
          }`}
        >
          {isLoading ? (<span className="flex items-center gap-2"><Spinner />Crafting...</span>) : ("Craft It →")}
        </button>
        {credits === 0 && <a href="/buy" className="ml-4 font-medium text-indigo-600">Buy more credits →</a>}

        {/* Error */}
        {error && (
          <div className="mb-8 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            <p className="text-sm font-medium">Something went wrong</p>
            <p className="mt-1 text-sm">{error}</p>
          </div>
        )}

        {/* Output area */}
        {output && (
          <div className="rounded-lg border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 px-6 py-3">
              <h2 className="text-sm font-semibold text-gray-700">
                Your document
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyWithFeedback}
                  className="rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition"
                >
                  {copied ? "Copied!" : "Copy"}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="rounded-md border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition"
                >
                  Download
                </button>
              </div>
            </div>
            <div
              ref={outputRef}
              className="prose prose-sm max-w-none p-6 text-gray-800 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-6 [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-medium [&_h3]:mt-4 [&_h3]:mb-2 [&_p]:mb-3 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-3 [&_li]:mb-1 [&_strong]:font-semibold"
              dangerouslySetInnerHTML={{
                __html: renderMarkdown(output),
              }}
            />
          </div>
        )}
      </main>
    </div>
  );
}

function Spinner() {
  return (
    <svg
      className="h-5 w-5 animate-spin text-white"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}
