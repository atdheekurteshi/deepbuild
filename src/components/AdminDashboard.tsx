import React, { useEffect, useState } from "react";
import { addDoc, collection, deleteDoc, doc, getDocsFromServer, limit, orderBy, query, updateDoc, where } from "firebase/firestore";
import { db } from "../lib/firebase";
import type { CompanySource, SystemFeedback, UserProfile } from "../types";

interface BetaAnswer {
  id: string; relevantRatio: string; linksReal: boolean; applyCount: number;
  wouldPay: boolean; targetPrice: string; missingFeatures: string; createdAt: string;
}
interface AdminData { sources: CompanySource[]; reports: SystemFeedback[]; answers: BetaAnswer[]; users: UserProfile[] }

const TABS = [["feedback", "Feedback"], ["reports", "Reported jobs"], ["sources", "Job sources"], ["users", "Users who allowed support"]] as const;
const ATS_TYPES: [CompanySource["atsType"], string][] = [
  ["greenhouse", "Greenhouse"], ["lever", "Lever"], ["ashby", "Ashby"], ["structured_data", "Career page with job data"],
];
const NEW_SOURCE: Omit<CompanySource, "id"> = {
  name: "", country: "Austria", industry: "", careerPageUrl: "", atsType: "greenhouse", atsToken: "", enabled: true,
};
const LATEST = 200;
const card = "bg-white border border-gray-200 rounded-3xl p-6";
const button = "min-h-11 px-4 rounded-xl font-bold text-sm";

async function loadAdminData(): Promise<AdminData> {
  const read = async (request: Parameters<typeof getDocsFromServer>[0]) =>
    (await getDocsFromServer(request)).docs.map(entry => ({ ...(entry.data() as object), id: entry.id })) as any[];
  const newest = (name: string) => query(collection(db, name), orderBy("createdAt", "desc"), limit(LATEST));
  const [sources, reports, answers, users] = await Promise.all([
    read(collection(db, "sources")),
    read(newest("feedback")),
    read(newest("beta_feedback")),
    read(query(collection(db, "profiles"), where("privacySettings.supportAccessGranted", "==", true), limit(LATEST))),
  ]);
  return { sources: sources.sort((a, b) => a.name.localeCompare(b.name)), reports, answers, users };
}

const date = (value: string) => new Date(value).toLocaleDateString();

export default function AdminDashboard() {
  const [tab, setTab] = useState<typeof TABS[number][0]>("feedback");
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = () => {
    setError(null);
    return loadAdminData().then(value => setData(value)).catch(failure => {
      console.error("Admin data could not be loaded:", failure);
      setError("The admin data could not be loaded. Check your connection and try again.");
    });
  };
  useEffect(() => { void reload(); }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Admin</h1>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
            className={`${button} ${tab === id ? "bg-indigo-600 text-white" : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"}`}>
            {label}{data && ` (${{ feedback: data.answers, reports: data.reports, sources: data.sources, users: data.users }[id].length})`}
          </button>
        ))}
      </div>
      {error && <div role="alert" className="text-red-700">{error} <button type="button" onClick={reload} className="underline min-h-11 px-2">Try again</button></div>}
      {!data && !error && <p role="status" className="text-gray-600">Loading...</p>}
      {data && tab === "feedback" && <Answers answers={data.answers} />}
      {data && tab === "reports" && <Reports reports={data.reports} />}
      {data && tab === "sources" && <Sources sources={data.sources} onChanged={reload} />}
      {data && tab === "users" && <Users users={data.users} />}
    </div>
  );
}

const Empty = ({ children }: { children: string }) => <p className={`${card} text-gray-600`}>{children}</p>;

function Answers({ answers }: { answers: BetaAnswer[] }) {
  if (!answers.length) return <Empty>No feedback yet. Users send it with the Feedback link at the bottom of the page.</Empty>;
  const share = (matches: (answer: BetaAnswer) => boolean) => `${Math.round(answers.filter(matches).length / answers.length * 100)}%`;
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {([["Would pay", share(a => a.wouldPay)], ["Found the jobs mostly relevant", share(a => a.relevantRatio === "mostly")], ["Links worked", share(a => a.linksReal)]]).map(([label, value]) => (
          <div key={label} className={card}><dt className="text-sm text-gray-600">{label}</dt><dd className="text-3xl font-bold text-gray-900">{value}</dd></div>
        ))}
      </dl>
      {answers.map(answer => (
        <article key={answer.id} className={`${card} text-sm text-gray-700 space-y-2`}>
          <p className="text-gray-600">{date(answer.createdAt)}</p>
          <p>{answer.missingFeatures || "No comment."}</p>
          <p className="text-gray-600">Relevant: {answer.relevantRatio}. Will apply to {answer.applyCount}. {answer.wouldPay ? `Would pay${answer.targetPrice ? `: ${answer.targetPrice}` : ""}.` : "Would not pay."}</p>
        </article>
      ))}
    </div>
  );
}

function Reports({ reports }: { reports: SystemFeedback[] }) {
  if (!reports.length) return <Empty>No reported jobs.</Empty>;
  return <div className="space-y-4">{reports.map(report => (
    <article key={report.id} className={`${card} text-sm text-gray-700 space-y-2`}>
      <p className="text-gray-600">{date(report.createdAt)} · {report.category.replace("_", " ")} · job {report.jobId}</p>
      <p>{report.comment}</p>
    </article>
  ))}</div>;
}

function Users({ users }: { users: UserProfile[] }) {
  if (!users.length) return <Empty>No user has allowed support access. Users turn it on under GDPR & Privacy.</Empty>;
  return <div className="space-y-4">{users.map(user => (
    <article key={user.userId} className={`${card} text-sm text-gray-700`}>
      <h2 className="font-bold text-gray-900">{user.fullName || "No name"}</h2>
      <p>{user.email || "No email"}</p>
      <p className="text-gray-600">{user.seniority} · {user.targetCountry || "No country chosen"} · updated {date(user.updatedAt)}</p>
      <p className="text-gray-600">{user.skills.join(", ")}</p>
    </article>
  ))}</div>;
}

function Sources({ sources, onChanged }: { sources: CompanySource[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<(Omit<CompanySource, "id"> & { id?: string }) | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (write: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await write();
      setEditing(null);
      setDeleting(null);
      await onChanged();
    } catch (failure) {
      console.error("Job source change failed:", failure);
      setError("The change was not saved. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const { id, ...source } = editing!;
    void change(() => id ? updateDoc(doc(db, "sources", id), source) : addDoc(collection(db, "sources"), { ...source, lastFetchedAt: null }));
  };

  if (editing) {
    const text = (key: "name" | "country" | "industry" | "careerPageUrl" | "atsToken", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
      <label className="block text-sm font-bold text-gray-700 space-y-1">
        <span>{label}</span>
        <input value={editing[key] ?? ""} onChange={e => setEditing({ ...editing, [key]: e.target.value.trimStart() })}
          className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-normal" {...props} />
      </label>
    );
    const usesToken = editing.atsType !== "structured_data";
    return (
      <form onSubmit={save} className={`${card} space-y-5 max-w-2xl`}>
        <h2 className="text-xl font-bold text-gray-900">{editing.id ? "Edit job source" : "Add job source"}</h2>
        {text("name", "Company", { required: true })}
        <div className="grid sm:grid-cols-2 gap-5">{text("country", "Country")}{text("industry", "Industry")}</div>
        <label className="block text-sm font-bold text-gray-700 space-y-1">
          <span>Job system</span>
          <select value={editing.atsType} onChange={e => setEditing({ ...editing, atsType: e.target.value as CompanySource["atsType"] })}
            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl font-normal">
            {ATS_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {text("careerPageUrl", "Career page", { type: "url", required: true, placeholder: "https://company.com/careers" })}
        {usesToken && text("atsToken", "Company id in that system", { required: true, placeholder: "the last part of the job board address" })}
        <label className="flex items-center gap-3 text-sm font-bold text-gray-700">
          <input type="checkbox" checked={editing.enabled} onChange={e => setEditing({ ...editing, enabled: e.target.checked })} className="w-5 h-5" />
          Include in job scans
        </label>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex gap-3">
          <button type="button" onClick={() => setEditing(null)} className={`${button} bg-gray-100 text-gray-800`}>Cancel</button>
          <button type="submit" disabled={busy} className={`${button} bg-indigo-600 text-white disabled:opacity-60`}>{busy ? "Saving..." : "Save source"}</button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">{sources.length ? "Each scan checks up to 10 of the enabled sources." : "The 12 default sources are added by the first job scan. Run one before you add your own."}</p>
        <button type="button" onClick={() => setEditing(NEW_SOURCE)} className={`${button} bg-indigo-600 text-white`}>Add source</button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <ul className="space-y-3">
        {sources.map(source => (
          <li key={source.id} className={`${card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="text-sm">
              <p className="font-bold text-gray-900">{source.name}</p>
              <p className="text-gray-600">{ATS_TYPES.find(([type]) => type === source.atsType)?.[1] ?? source.atsType} · {source.country} · {source.enabled ? "on" : "off"}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" aria-label={`Edit ${source.name}`} onClick={() => setEditing(source)} className={`${button} bg-gray-100 text-gray-800`}>Edit</button>
              {deleting === source.id
                ? <>
                    <button type="button" onClick={() => setDeleting(null)} className={`${button} bg-gray-100 text-gray-800`}>Keep</button>
                    <button type="button" disabled={busy} aria-label={`Confirm deleting ${source.name}`} onClick={() => void change(() => deleteDoc(doc(db, "sources", source.id)))} className={`${button} bg-red-700 text-white`}>Delete now</button>
                  </>
                : <button type="button" aria-label={`Delete ${source.name}`} onClick={() => setDeleting(source.id)} className={`${button} text-red-700`}>Delete</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
