import { OPERATOR, TERMS } from "../legal";

export default function LegalInfo({ page, onClose }: { page: "terms" | "imprint"; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80] flex items-center justify-center p-4 sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="legal-title"
        className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <h2 id="legal-title" className="text-2xl font-bold text-gray-900 p-8 pb-4">{page === "terms" ? "Terms of use" : "Imprint"}</h2>
        <div tabIndex={0} role="region" aria-labelledby="legal-title" className="overflow-y-auto px-8 space-y-5 text-sm text-gray-700 leading-relaxed">
          {page === "terms"
            ? TERMS.map(({ title, text }) => (
              <section key={title}>
                <h3 className="font-bold text-gray-900 mb-1">{title}</h3>
                <p>{text}</p>
              </section>
            ))
            : <address className="not-italic whitespace-pre-line">{OPERATOR.name}{"\n"}{OPERATOR.address}{"\n"}
                <a className="underline" href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></address>}
        </div>
        <div className="p-8 pt-6">
          <button type="button" autoFocus onClick={onClose} className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700">Close</button>
        </div>
      </div>
    </div>
  );
}
