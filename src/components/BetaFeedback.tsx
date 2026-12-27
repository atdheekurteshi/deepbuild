import React, { useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { db } from "../lib/firebase";
import { DialogFocus } from "./DialogFocus";

const RELEVANCE = [["mostly", "Mostly"], ["some", "Some"], ["none", "None"]] as const;

export default function BetaFeedback({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [data, setData] = useState({
    relevantRatio: "some", linksReal: true, applyCount: 0, wouldPay: false, targetPrice: "", missingFeatures: "",
  });
  const [state, setState] = useState<"editing" | "sending" | "sent" | "failed">("editing");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState("sending");
    try {
      await addDoc(collection(db, "beta_feedback"), { ...data, userId, createdAt: new Date().toISOString() });
      setState("sent");
    } catch (error) {
      console.error("Feedback was not saved:", error);
      setState("failed");
    }
  };

  const choice = (name: string, value: string, label: string, checked: boolean, onChoose: () => void) => (
    <label key={value} className={`flex-1 py-3 text-center rounded-2xl font-bold text-sm border cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 has-focus-visible:ring-offset-2 ${checked ? "bg-indigo-600 text-white border-indigo-600" : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"}`}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onChoose} className="sr-only" />
      {label}
    </label>
  );
  const field = "w-full p-4 bg-gray-50 border border-gray-200 rounded-2xl text-sm";

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80] flex items-end sm:items-center justify-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="feedback-title"
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-xl max-h-[92dvh] overflow-y-auto shadow-2xl p-5 sm:p-8">
        <DialogFocus />
        <h2 id="feedback-title" className="text-2xl font-bold text-gray-900">Your feedback</h2>
        {state === "sent" ? (
          <div className="space-y-6 mt-4">
            <p role="status" className="text-gray-700">Thank you! Your answers help us improve the app.</p>
            <button type="button" autoFocus data-dialog-close onClick={onClose} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold">Close</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-6 mt-6">
            <fieldset>
              <legend className="text-sm font-bold text-gray-700 mb-2">Were the jobs relevant to you?</legend>
              <div className="flex gap-3">
                {RELEVANCE.map(([value, label]) => choice("relevance", value, label, data.relevantRatio === value,
                  () => setData({ ...data, relevantRatio: value })))}
              </div>
            </fieldset>
            <label className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-200 text-sm font-bold text-gray-700">
              The links to apply worked
              <input type="checkbox" checked={data.linksReal} onChange={e => setData({ ...data, linksReal: e.target.checked })} className="w-6 h-6" />
            </label>
            <label className="block text-sm font-bold text-gray-700 space-y-2">
              <span>How many of these jobs will you apply to?</span>
              <input type="number" min={0} max={1000} value={data.applyCount}
                onChange={e => setData({ ...data, applyCount: Math.min(1000, Math.max(0, Math.trunc(Number(e.target.value)))) })} className={field} />
            </label>
            <fieldset className="space-y-3">
              <legend className="text-sm font-bold text-gray-700 mb-2">Would you pay for this service?</legend>
              <div className="flex gap-3">
                {choice("pay", "yes", "Yes", data.wouldPay, () => setData({ ...data, wouldPay: true }))}
                {choice("pay", "no", "No", !data.wouldPay, () => setData({ ...data, wouldPay: false, targetPrice: "" }))}
              </div>
              {data.wouldPay && (
                <label className="block text-sm font-bold text-gray-700 space-y-2">
                  <span>What price feels fair?</span>
                  <input value={data.targetPrice} maxLength={200} placeholder="e.g. €20 a month"
                    onChange={e => setData({ ...data, targetPrice: e.target.value })} className={field} />
                </label>
              )}
            </fieldset>
            <label className="block text-sm font-bold text-gray-700 space-y-2">
              <span>What was missing?</span>
              <textarea rows={3} maxLength={2000} value={data.missingFeatures}
                onChange={e => setData({ ...data, missingFeatures: e.target.value })} className={`${field} resize-none`} />
            </label>
            {state === "failed" && <p role="alert" className="text-sm text-red-700">Your feedback wasn't saved. Please try again.</p>}
            <div className="flex gap-4">
              <button type="button" data-dialog-close onClick={onClose} className="flex-1 py-4 font-bold text-gray-600 hover:text-gray-900">Cancel</button>
              <button type="submit" disabled={state === "sending"} className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 disabled:opacity-60">
                {state === "sending" ? "Sending..." : "Send feedback"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
