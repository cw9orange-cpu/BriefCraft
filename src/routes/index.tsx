import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <div className="min-h-dvh bg-white">
      <nav className="flex items-center justify-between border-b px-6 py-4"><a className="font-bold text-indigo-600" href="/">BriefCraft</a><div className="flex gap-4 text-sm"><a href="/login" className="text-gray-600">Login</a><a href="/signup" className="rounded-md bg-indigo-600 px-3 py-2 font-medium text-white">Sign Up</a></div></nav>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50 to-white px-6 pb-20 pt-24 sm:pt-32">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl lg:text-6xl">
            Turn rough thoughts into polished documents — in seconds
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg text-gray-600 sm:text-xl">
            Paste your messy notes, bullet points, or voice memo transcripts.
            BriefCraft instantly transforms them into professional documents —
            ready to share with your team or clients.
          </p>
          <div className="mt-10">
            <a
              href="/craft"
              className="inline-block rounded-lg bg-indigo-600 px-8 py-4 text-base font-semibold text-white shadow-md transition hover:bg-indigo-700 hover:shadow-lg active:bg-indigo-800"
            >
              Get started — 3 free documents →
            </a>
          </div>
          <p className="mt-3 text-sm text-gray-400">
            Create a free account to get 3 documents.
          </p>
        </div>
      </section>

      {/* How it works */}
      <section className="px-6 py-20 sm:py-24">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-center text-3xl font-bold text-gray-900">
            How it works
          </h2>
          <div className="mt-12 grid gap-8 sm:grid-cols-3">
            {[
              {
                step: "1",
                title: "Paste raw thoughts",
                description:
                  "Drop in your rough notes, bullet points, or voice memo transcript — however messy.",
              },
              {
                step: "2",
                title: "Pick a template",
                description:
                  "Choose from Project Brief, Client Proposal, PRD, or Scope of Work — we'll handle the structure.",
              },
              {
                step: "3",
                title: "Get your document",
                description:
                  "In seconds, you get a polished, professional document. Copy, download, or tweak it.",
              },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-lg font-bold text-indigo-600">
                  {item.step}
                </div>
                <h3 className="mt-4 text-lg font-semibold text-gray-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-gray-500">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* What you can craft */}
      <section className="bg-gray-50 px-6 py-20 sm:py-24">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-center text-3xl font-bold text-gray-900">
            What you can craft
          </h2>
          <p className="mt-4 text-center text-gray-500">
            Professional documents from any rough input — in seconds.
          </p>
          <div className="mt-12 grid gap-6 sm:grid-cols-2">
            {[
              {
                title: "Project Briefs",
                description:
                  "Turn a brainstorming session into a clear, structured brief with goals, scope, timeline, and stakeholders.",
                icon: "📋",
              },
              {
                title: "Client Proposals",
                description:
                  "Convert rough notes into persuasive proposals with problem statements, solutions, pricing, and next steps.",
                icon: "💼",
              },
              {
                title: "PRDs",
                description:
                  "Transform feature ideas into complete product requirements with user stories, specs, and success metrics.",
                icon: "📄",
              },
              {
                title: "Scopes of Work",
                description:
                  "Distill conversations into clear scopes that define deliverables, timelines, and boundaries.",
                icon: "🎯",
              },
            ].map((doc) => (
              <div
                key={doc.title}
                className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:shadow-md"
              >
                <div className="text-2xl">{doc.icon}</div>
                <h3 className="mt-3 text-lg font-semibold text-gray-900">
                  {doc.title}
                </h3>
                <p className="mt-2 text-sm text-gray-500">{doc.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-6 py-20 sm:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold text-gray-900">
            Ready to speed up your writing?
          </h2>
          <p className="mt-4 text-gray-500">
            Stop staring at blank pages. Let BriefCraft turn your thoughts into
            documents you're proud to share.
          </p>
          <div className="mt-8">
            <a
              href="/craft"
              className="inline-block rounded-lg bg-indigo-600 px-8 py-4 text-base font-semibold text-white shadow-md transition hover:bg-indigo-700 hover:shadow-lg active:bg-indigo-800"
            >
              Get started — 3 free documents →
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-gray-100 bg-white px-6 py-8">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-sm font-semibold text-indigo-600">BriefCraft</p>
          <p className="mt-1 text-xs text-gray-400">
            Turn rough thoughts into polished documents — in seconds.
          </p>
          <a href="/admin" className="mt-3 inline-block text-xs text-gray-300 hover:text-gray-500">Admin</a>
        </div>
      </footer>
    </div>
  );
}
