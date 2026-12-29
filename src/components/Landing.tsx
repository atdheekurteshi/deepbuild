const STEPS = [
  { title: "1. Add your CV", text: "Upload a PDF or Word file, or paste the text. We read your skills and experience from it." },
  { title: "2. Say what you want", text: "Choose your country, city, salary and whether you want to work from home." },
  { title: "3. Get scored jobs", text: "Each job gets a score from 0 to 100, the reasons behind it and a link to apply." },
];

export function Landing({ onLogin, onGuestLogin, loginBusy, guestBusy }: {
  onLogin: () => void;
  onGuestLogin: () => void;
  loginBusy: boolean;
  guestBusy: boolean;
}) {
  const busy = loginBusy || guestBusy;
  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-6 pt-8 sm:pt-16 pb-12 sm:pb-20">
      <section className="grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 items-center">
        <div>
          <h1 className="text-4xl sm:text-5xl xl:text-6xl font-bold text-gray-900 leading-[1.05] text-balance">
            See which jobs in Austria, Germany and Switzerland fit your CV
          </h1>
          <p className="mt-5 text-lg text-gray-700 leading-relaxed max-w-xl text-pretty">
            We search company career pages, compare each job with your CV and link you straight to where you apply.
          </p>

          <div id="sign-in" className="mt-8 flex flex-col sm:flex-row gap-3">
            <button type="button" onClick={onLogin} disabled={busy} aria-busy={loginBusy}
              className="min-h-14 px-7 rounded-xl bg-gray-900 hover:bg-gray-700 text-white text-lg font-semibold transition-colors disabled:opacity-60">
              {loginBusy ? "Signing in..." : "Login with Google"}
            </button>
            <button type="button" onClick={onGuestLogin} disabled={busy} aria-busy={guestBusy}
              className="min-h-14 px-7 rounded-xl bg-white border border-gray-900 hover:bg-gray-100 text-gray-900 text-lg font-semibold transition-colors disabled:opacity-60">
              {guestBusy ? "Starting..." : "Try it as a guest"}
            </button>
          </div>
          <p className="mt-4 max-w-md text-gray-600">We never apply for you. You can delete your data anytime, and guest data is deleted when you leave.</p>
        </div>

        <Signpost />
      </section>

      <section aria-labelledby="how-it-works" className="mt-16 sm:mt-24">
        <h2 id="how-it-works" className="text-2xl sm:text-3xl font-bold text-gray-900">How it works</h2>
        <ol className="mt-5 grid md:grid-cols-3 md:gap-8">
          {STEPS.map(({ title, text }) => (
            <li key={title} className="py-5 border-t border-gray-900">
              <h3 className="text-xl font-bold text-gray-900">{title}</h3>
              <p className="mt-1 text-gray-700 leading-relaxed">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

const EXAMPLES = [
  { score: 87, title: "Product Designer", place: "Vienna, two days from home", width: "w-full" },
  { score: 74, title: "UX Researcher", place: "Zurich, on-site", width: "w-[88%]" },
  { score: 61, title: "Design Lead", place: "Munich, remote", width: "w-[76%]" },
];

/** Shows what results look like. They are labelled as examples so nobody takes them for real jobs. */
function Signpost() {
  return (
    <figure>
      <div className="relative pt-6 pb-10">
        <div aria-hidden="true" className="absolute left-10 sm:left-14 inset-y-0 w-3 bg-gray-400" />
        <ul className="relative space-y-3">
          {EXAMPLES.map(({ score, title, place, width }) => (
            <li key={title} className={`blade [--blade-tip:1.75rem] ${width} bg-sign py-3 sm:py-4 pl-4 sm:pl-5 pr-10 flex items-center gap-4 sm:gap-5 text-gray-900`}>
              <span className="w-12 sm:w-14 shrink-0 text-4xl sm:text-5xl font-bold leading-none">{score}</span>
              <span className="min-w-0">
                <span className="block text-lg sm:text-xl font-bold leading-tight">{title}</span>
                <span className="block leading-snug">{place}</span>
              </span>
            </li>
          ))}
          <li className="ml-4 sm:ml-5 w-fit max-w-[88%] border-2 border-gray-900 bg-white px-4 py-3 text-gray-900">
            <span className="block font-bold">Why 87?</span>
            <span className="block">Your Figma and research skills match.</span>
            <span className="block">Worth checking: they ask for good German.</span>
          </li>
        </ul>
      </div>
      <figcaption className="border-t border-gray-900 pt-3 text-sm text-gray-600">Example scores out of 100, not real jobs</figcaption>
    </figure>
  );
}
