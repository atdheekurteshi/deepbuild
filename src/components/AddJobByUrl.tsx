import React, { useId, useState } from "react";
import { AlertCircle, CheckCircle, Link2, Plus } from "lucide-react";
import { auth } from "../lib/firebase";
import { validateRankedResults, type RankedListing } from "../lib/rankedResults";
import { refreshRequest } from "../lib/refreshRequest";
import { UserProfile } from "../types";

const inputClass =
  "w-full min-h-[48px] px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-sm font-medium text-gray-900 placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-indigo-500";

const looksLikeLink = (value: string) => /^(https?:\/\/)?[^\s/]+[.:][^\s]+$/i.test(value.trim());

export function AddJobByUrl({ profile, onAdded }: { profile: UserProfile; onAdded: (job: RankedListing) => void }) {
  const id = useId();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [description, setDescription] = useState("");
  const [needsDetails, setNeedsDetails] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  const isReady = looksLikeLink(url) && (!needsDetails || (title.trim() && company.trim()));

  const handleUrlChange = (value: string) => {
    setUrl(value);
    setNeedsDetails(false);
    setTitle("");
    setCompany("");
    setDescription("");
    setError(null);
    setAdded(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isReady || isAdding) return;
    setIsAdding(true);
    setError(null);
    setAdded(null);
    const session = auth.currentUser;
    const isCurrent = () => !!session && auth.currentUser?.uid === session.uid;
    try {
      if (!session) throw new Error("Not signed in");
      const request = await refreshRequest(session, profile, isCurrent);
      const res = await fetch("/api/add-job", {
        ...request,
        body: JSON.stringify({
          url, profile, userId: session.uid,
          ...(needsDetails ? { title, company, description } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "needs_details") setNeedsDetails(true);
        setError(res.status === 429
          ? "You've added as many links as we can read today. Please try again tomorrow."
          : data.error || "We couldn't add this job right now. Please try again in a moment.");
        return;
      }
      if (!isCurrent()) return;
      const [job] = validateRankedResults([data], session.uid);
      onAdded(job);
      handleUrlChange("");
      setAdded(`${job.title} at ${job.company} is now in your list.`);
    } catch (err) {
      console.error("Add job error:", err);
      setError("We couldn't add this job. Please check your connection, or reload the page and try again.");
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-heading`} className="mb-6 p-4 sm:p-6 bg-white border border-gray-200/70 rounded-3xl">
      <div className="flex items-center gap-3 mb-3 sm:mb-4">
        <div className="hidden sm:block p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
          <Link2 size={20} aria-hidden="true" />
        </div>
        <div>
          <h2 id={`${id}-heading`} className="font-bold text-gray-900">Found a job yourself?</h2>
          <p className="text-sm text-gray-600">Paste its link and we'll score it against your CV.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="flex gap-2 sm:gap-3">
          <label htmlFor={`${id}-url`} className="sr-only">Link to the job</label>
          <input
            id={`${id}-url`}
            type="url"
            inputMode="url"
            autoComplete="off"
            value={url}
            onChange={e => handleUrlChange(e.target.value)}
            placeholder="https://company.com/careers/your-next-job"
            className={inputClass}
          />
          <button
            type="submit"
            disabled={!isReady || isAdding}
            className="shrink-0 min-h-[48px] px-4 sm:px-6 py-3 bg-indigo-600 text-white rounded-2xl text-sm font-bold whitespace-nowrap flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all active:scale-95 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          >
            <Plus size={16} aria-hidden="true" />
            <span>{isAdding ? "Reading..." : "Add job"}</span>
          </button>
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-sm text-amber-900">
            <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        {needsDetails && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor={`${id}-title`} className="text-sm font-bold text-gray-700">Job title</label>
              <input id={`${id}-title`} value={title} onChange={e => setTitle(e.target.value)} maxLength={200} className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`${id}-company`} className="text-sm font-bold text-gray-700">Company</label>
              <input id={`${id}-company`} value={company} onChange={e => setCompany(e.target.value)} maxLength={200} className={inputClass} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor={`${id}-description`} className="text-sm font-bold text-gray-700">Job description (optional, gives a better score)</label>
              <textarea id={`${id}-description`} value={description} onChange={e => setDescription(e.target.value)} maxLength={15000} rows={4} className={inputClass} />
            </div>
          </div>
        )}
      </form>

      <p role="status" className={added ? "mt-4 flex items-center gap-2 text-sm font-medium text-emerald-800" : "sr-only"}>
        {added && <CheckCircle size={18} className="shrink-0" aria-hidden="true" />}
        <span>{added}</span>
      </p>
    </section>
  );
}
