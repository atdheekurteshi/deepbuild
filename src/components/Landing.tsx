import { Check, FileText, Globe, Search, SlidersHorizontal } from "lucide-react";

const STEPS = [
  { icon: FileText, title: "1. Add your CV", text: "Upload a PDF or Word file, or paste the text. We read your skills and experience from it." },
  { icon: SlidersHorizontal, title: "2. Say what you want", text: "Choose your country, city, salary and whether you want to work from home." },
  { icon: Search, title: "3. Get scored jobs", text: "Each job gets a score from 0 to 100, the reasons behind it and a link to apply." },
];

const PROMISES = ["We never apply for you", "Every score is explained", "Delete your data anytime"];

export function Landing({ onLogin, onGuestLogin, loginBusy, guestBusy }: {
  onLogin: () => void;
  onGuestLogin: () => void;
  loginBusy: boolean;
  guestBusy: boolean;
}) {
  const busy = loginBusy || guestBusy;
  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-6 pt-8 sm:pt-16 pb-16 sm:pb-24">
      <section className="grid lg:grid-cols-[1.15fr_1fr] gap-12 lg:gap-16 items-center">
        <div className="text-center lg:text-left">
          <p className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-800 px-3.5 py-1.5 rounded-full text-sm font-medium mb-5">
            <Globe size={16} aria-hidden="true" /> Austria, Germany and Switzerland
          </p>
          <h1 className="text-4xl sm:text-5xl xl:text-6xl font-bold text-gray-900 tracking-tight leading-[1.1] text-balance">
            Upload your CV. <span className="sm:block text-indigo-600">Get jobs that fit you.</span>
          </h1>
          <p className="mt-5 text-lg text-gray-600 leading-relaxed max-w-xl mx-auto lg:mx-0 text-pretty">
            We search company career pages, compare each job with your CV and link you straight to where you apply.
          </p>

          <div id="sign-in" className="mt-8 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
            <button type="button" onClick={onLogin} disabled={busy} aria-busy={loginBusy}
              className="min-h-14 px-7 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold shadow-lg shadow-indigo-200 active:scale-[0.98] transition disabled:opacity-60">
              {loginBusy ? "Signing in..." : "Login with Google"}
            </button>
            <button type="button" onClick={onGuestLogin} disabled={busy} aria-busy={guestBusy}
              className="min-h-14 px-7 rounded-2xl bg-white border border-gray-300 hover:border-gray-400 hover:bg-gray-50 text-gray-900 font-semibold active:scale-[0.98] transition disabled:opacity-60">
              {guestBusy ? "Starting..." : "Try it as a guest"}
            </button>
          </div>
          <p className="mt-3 text-sm text-gray-600">Guest data is deleted when you leave.</p>

          <ul className="mt-6 flex flex-wrap justify-center lg:justify-start gap-x-5 gap-y-2">
            {PROMISES.map(promise => (
              <li key={promise} className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
                <Check size={16} className="text-emerald-700 shrink-0" aria-hidden="true" /> {promise}
              </li>
            ))}
          </ul>
        </div>

        <ExampleMatch />
      </section>

      <section aria-labelledby="how-it-works" className="mt-16 sm:mt-28">
        <h2 id="how-it-works" className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight text-center">How it works</h2>
        <ol className="mt-8 grid md:grid-cols-3 gap-4 sm:gap-6">
          {STEPS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex md:block gap-4 p-5 sm:p-6 bg-white border border-gray-200/70 rounded-3xl shadow-xs">
              <span className="w-12 h-12 shrink-0 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600">
                <Icon size={22} aria-hidden="true" />
              </span>
              <div>
                <h3 className="md:mt-4 font-bold text-gray-900">{title}</h3>
                <p className="mt-1 text-sm text-gray-600 leading-relaxed">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

/** Shows what a result looks like. It is labelled as an example so nobody takes it for a real job. */
function ExampleMatch() {
  return (
    <figure className="relative">
      <div aria-hidden="true" className="absolute -inset-4 sm:-inset-8 rounded-[3rem] bg-linear-to-br from-indigo-200/60 via-violet-100/60 to-sky-100/60 blur-2xl" />
      <div className="relative bg-white border border-gray-200/70 rounded-3xl shadow-xl shadow-indigo-100 p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-indigo-700">Sample company, Vienna</p>
            <p className="mt-1 text-xl font-bold text-gray-900">Product Designer</p>
          </div>
          <p className="shrink-0 w-16 py-2 rounded-2xl bg-emerald-50 text-emerald-800 text-center">
            <span className="block text-2xl font-bold leading-none">87</span>
            <span className="text-xs font-medium">of 100</span>
          </p>
        </div>
        <ul className="mt-5 space-y-2.5 text-sm text-gray-700">
          <li className="flex gap-2"><span className="text-emerald-700 font-bold" aria-hidden="true">✓</span> Your Figma and research skills match</li>
          <li className="flex gap-2"><span className="text-emerald-700 font-bold" aria-hidden="true">✓</span> Two days a week from home</li>
          <li className="flex gap-2"><span className="text-amber-700 font-bold" aria-hidden="true">!</span> They ask for good German</li>
        </ul>
      </div>
      <figcaption className="relative mt-4 text-center text-sm text-gray-600">An example of a match, not a real job</figcaption>
    </figure>
  );
}
