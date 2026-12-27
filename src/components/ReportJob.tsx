import React, { useState } from "react";
import { collection, doc, setDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { DialogFocus } from "./DialogFocus";

const REASONS = [
  ["broken_link", "The link doesn't work"],
  ["bad_match", "It doesn't fit me"],
  ["duplicate", "I see it twice"],
  ["other", "Something else"],
] as const;

export function ReportJob({ userId, jobId, title, onClose }: { userId: string; jobId: string; title: string; onClose: () => void }) {
  const [category, setCategory] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"editing" | "sending" | "sent" | "failed">("editing");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const reason = REASONS.find(([value]) => value === category);
    if (!reason) return;
    setState("sending");
    try {
      await setDoc(doc(collection(db, "feedback")), {
        userId, jobId, category: reason[0], comment: comment.trim() || reason[1], createdAt: new Date().toISOString(),
      });
      setState("sent");
    } catch (error) {
      console.error("Report was not saved:", error);
      setState("failed");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="report-title"
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl p-5 sm:p-8">
        <DialogFocus />
        <h2 id="report-title" className="text-xl font-bold text-gray-900">{state === "sent" ? "Thank you" : "What's wrong with this job?"}</h2>
        {state === "sent" ? (
          <>
            <p role="status" className="mt-2 text-gray-700">Your report was sent.</p>
            <button type="button" autoFocus data-dialog-close onClick={onClose} className="mt-6 w-full min-h-12 bg-indigo-600 text-white rounded-2xl font-semibold">Close</button>
          </>
        ) : (
          <form onSubmit={submit} className="mt-1 space-y-5">
            <p className="text-sm text-gray-600">{title}</p>
            <fieldset className="space-y-2">
              <legend className="sr-only">Reason</legend>
              {REASONS.map(([value, label]) => (
                <label key={value} className={`flex items-center gap-3 min-h-12 px-4 rounded-2xl border text-sm font-medium cursor-pointer ${category === value ? "border-indigo-600 bg-indigo-50 text-indigo-900" : "border-gray-200 text-gray-800 hover:bg-gray-50"}`}>
                  <input type="radio" name="report-reason" checked={category === value} onChange={() => setCategory(value)} className="w-5 h-5 accent-indigo-600" />
                  {label}
                </label>
              ))}
            </fieldset>
            <label className="block text-sm font-medium text-gray-700 space-y-1.5">
              <span>More details (optional)</span>
              <textarea rows={2} maxLength={2000} value={comment} onChange={event => setComment(event.target.value)}
                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-2xl resize-none" />
            </label>
            {state === "failed" && <p role="alert" className="text-sm text-red-700">Your report wasn't sent. Please try again.</p>}
            <div className="flex gap-3">
              <button type="button" data-dialog-close onClick={onClose} className="flex-1 min-h-12 rounded-2xl font-semibold text-gray-700 hover:bg-gray-100">Cancel</button>
              <button type="submit" disabled={!category || state === "sending"} className="flex-1 min-h-12 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50">
                {state === "sending" ? "Sending..." : "Send report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
