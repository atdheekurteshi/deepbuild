import React from 'react';
export function ArtifactRecovery({loading,error,retry,cancel}:{loading:boolean;error:string;retry:()=>void;cancel:()=>void}){
 return <div className={loading||error?"px-6 py-3 border-b border-gray-100":undefined} aria-live="polite">{loading?<div className="flex items-center justify-between gap-4"><p role="status">Preparing your request…</p><button type="button" className="min-h-11 px-4 rounded-xl border" onClick={cancel}>Cancel request</button></div>:error?<div><p role="alert" className="text-red-800">{error}</p><button type="button" className="min-h-11 px-4 mt-2 rounded-xl bg-indigo-600 text-white" onClick={retry}>Try again</button></div>:null}</div>;
}
