import {commitPrivacySave,PRIVACY_SAVE_ERROR} from './lib/privacySave';
import {cvRequestHeaders} from "./lib/cvRequest";
import {CopyTextButton} from "./components/CopyTextButton";
import {readArtifact} from "./lib/readArtifact";
import {useArtifact} from "./lib/useArtifact";
import {ArtifactRecovery} from "./components/ArtifactRecovery";
import {loadAccountSnapshot,requireServerSnapshot,LegacyProfileError,ACCOUNT_RESTORE_ERROR} from "./lib/restoreAccount";
import {createProfilePersistence,PROFILE_RECOVERY} from "./lib/profilePersistence";
import {createCvOperationGuard,readCvReceipt,type CvOperation} from "./lib/cvOperation";
import {commitPreferenceEdit,createProfileWriteGuard,PREFERENCE_REFRESH_NOTICE} from './lib/preferenceEdits';
import {commitApplicationEdit,applicationBaseline} from './lib/applicationEdits';
import {useConfirmedSave} from './lib/useConfirmedSave';
import {refreshRequest} from './lib/refreshRequest';
import {keepTrackedResults} from './lib/keepTrackedResults';
import { AddJobByUrl } from "./components/AddJobByUrl";
import { SourceHealthNotice } from "./components/SourceHealthNotice";
import {loadSavedPages,SAVED_HISTORY_LIMIT_ERROR} from "./lib/savedPages";
import {cvText,cvFileKind,parsedCv,MAX_CV_TEXT} from "./lib/cvIntake";
import { readJobRefresh } from "./lib/readJobRefresh";
import React, { useState, useEffect } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import {createLoginAttempt,GUEST_LOGIN_ERROR,verifiedGuestReceipt} from "./lib/loginAttempt";
import { auth, signInAsGuest, signInWithGoogle, db } from "./lib/firebase";
import { requestAccountDeletion } from "./lib/deleteAccount";
import { BottomNavigation, Header, type Destination } from "./components/Navigation";
import { Landing } from "./components/Landing";
import { DialogFocus } from "./components/DialogFocus";
import { ReportJob } from "./components/ReportJob";
import { DeleteAccount, LeaveGuestDialog } from "./components/DeleteAccount";
import { hasImprint } from "./legal";
import { UserProfile, JobPosting, JobMatch } from "./types";
import {
  Search,
  FileText,
  Briefcase,
  CheckCircle,
  ChevronRight,
  X,
  BrainCircuit,
  Loader2,
  Save,
  Clock,
  XCircle,
  ChevronDown,
  Calendar,
  MessageSquare,
  Edit3,
  Star,
  Shield,
  Info,
  AlertCircle,
  Upload,
  BellRing,
  ChevronLeft,
  FileEdit,
  Sparkles,
  DollarSign,
  Send,
  FileCheck,
  Plane,
  Copy,
  BookOpen,
  Target,
  ExternalLink,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { 
  collection,
  query,
  where,
  getDocsFromServer,
  doc,
  getDocFromServer,
  setDoc,
  updateDoc,
  orderBy,
  limit,
  documentId,
  startAfter,
  runTransaction
} from "firebase/firestore";

const AdminDashboard = React.lazy(() => import("./components/AdminDashboard"));
const BetaFeedback = React.lazy(() => import("./components/BetaFeedback"));
const LegalInfo = React.lazy(() => import("./components/LegalInfo"));

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Analytics utility
const trackEvent = async (userId: string, type: string, metadata: any = {}) => {
  // Disabled until analytics consent and storage are in place.
  /*
  try {
    await addDoc(collection(db, "analytics"), {
      userId,
      type,
      metadata,
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, "analytics");
  }
  */
};

// Optional requests use the same captured identity/consent checks as refresh.
async function profileArtifactFetch(init:RequestInit){
  const body=JSON.parse(String(init.body||'{}')),session=auth.currentUser;
  if(!session)throw Error('Sign in before using optional AI tools.');
  const uid=session.uid,request=await refreshRequest(session,body.profile,()=>auth.currentUser?.uid===uid);
  if(init.signal?.aborted)throw new DOMException('Cancelled','AbortError');
  const response=await fetch('/api/generate-artifact',{...init,headers:{...(init.headers as any),...(request.headers as any)},body:JSON.stringify({...body,userId:uid})});
  if(!response.ok)throw Error(response.status===403?'Review processing consent in privacy settings before using AI tools.':'Optional AI request was not confirmed. Your saved data is unchanged.');
  const value=await readArtifact(body.type,response,init.signal||undefined);
  return new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}});
}

export const CVInput = ({ onParse, onTextChange,parseBlocked=false }: {
  parseBlocked?:boolean;
  onParse: (text: string, privacy: UserProfile['privacySettings'],operation:CvOperation) => Promise<void>;
  onTextChange: () => void;
}) => {
  const [text, setText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState({
    processing: false,
    alerts: false,
    retention: false
  });

  const [isFileLoading, setIsFileLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [fileSuccess, setFileSuccess] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const cvGuard=React.useRef(createCvOperationGuard());
  useEffect(()=>()=>cvGuard.current.cancel(),[]);
  const cancelCv=()=>{cvGuard.current.cancel();setIsFileLoading(false);setIsLoading(false);setFileSuccess(null);setError('CV processing cancelled. Your text is kept. Already transmitted data or a save in progress cannot be recalled; reload your saved profile before retrying an uncertain save.');};
  const handleFileUpload = async (file:File) => {
    if(!file||cvGuard.current.pending())return;
    if(!consent.processing){setError('Please agree to CV processing before uploading.');return;}
    try{cvFileKind(file.name,file.type,file.size);}catch(error){setError((error as Error).message);return;}
    const operation=cvGuard.current.begin();if(!operation)return;
    setError(null);setIsFileLoading(true);setFileSuccess(null);
    try{
      const session=auth.currentUser;const headers=await cvRequestHeaders(session,operation,()=>auth.currentUser?.uid===session?.uid);
      const data=await readCvReceipt('/api/parse-cv-file',{method:'POST',headers:{...headers,'Content-Type':file.type||'application/octet-stream','X-File-Name':encodeURIComponent(file.name),'X-CV-Processing-Consent':'true'},body:file},operation);
      if(auth.currentUser?.uid!==session?.uid)throw Error('Account changed. Reload your own CV before retrying.');
      const extracted=cvText(data?.text);operation.check();setText(extracted);onTextChange();setFileSuccess(`Successfully loaded text from "${file.name}"!`);
    }catch(error){if(operation.current())setError(error instanceof Error?error.message:'File extraction was not confirmed. Your text is kept.');}
    finally{if(operation.current())setIsFileLoading(false);operation.finish();}
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file=e.target.files?.[0];
    // Capture before resetting so the same file can be chosen after failure/cancel.
    e.target.value='';
    if(file)void handleFileUpload(file);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  const getResumeAnalysis = (cvText: string) => {
    const tips: Array<{id: string; title: string; description: string; status: "success" | "warning" | "neutral"}> = [];
    if (!cvText.trim()) {
      return {
        score: 0,
        tips: [
          {
            id: "empty",
            title: "Real-Time Optimization Checklist",
            description: "Start pasting your resume to instantly check summary sections, metric quantification, active vocabulary, and formatting suggestions.",
            status: "neutral" as const
          }
        ]
      };
    }

    let currentScore = 0;

    // 1. Summary section
    const hasSummary = /summary|profile|professional summary|about me|career objective|executive summary/i.test(cvText);
    if (hasSummary) {
      currentScore += 20;
      tips.push({
        id: "summary",
        title: "Professional Summary Block",
        description: "Excellent: Introductory summary highlights your key expertise and career targets right away.",
        status: "success" as const
      });
    } else {
      tips.push({
        id: "summary",
        title: "Add a Summary Section",
        description: "Tip: Start your CV with a brief professional summary (3-4 sentences) outlining your core value proposition.",
        status: "warning" as const
      });
    }

    // 2. Metrics / numbers
    const numbersMatches = cvText.match(/\b\d+(\.\d+)?%|\$\d+|\b\d+\s*(?:\+|plus|years|million|percent|users|projects|clients|employees|sales|revenue|leads)\b/gi) || [];
    const genericNumbers = cvText.match(/\b\d+\b/g) || [];
    const metricValues = genericNumbers.filter(numStr => {
      const val = parseInt(numStr, 10);
      return isNaN(val) || val < 1920 || val > 2100;
    });
    const totalMetricsCount = numbersMatches.length + metricValues.length;

    if (totalMetricsCount >= 3) {
      currentScore += 25;
      tips.push({
        id: "quantify",
        title: "Impact Quantification Found",
        description: `Great job! We found ${totalMetricsCount} metrics or numbers that quantify achievements and show proven scale.`,
        status: "success" as const
      });
    } else {
      tips.push({
        id: "quantify",
        title: "Quantify Accomplishments",
        description: "Tip: Use metrics or numbers describing your impact (e.g., 'reduced runtime by 22%', 'led a group of 3 developers', 'saved $10k annually').",
        status: "warning" as const
      });
    }

    // 3. Action Verbs
    const actionVerbsList = [
      "led", "managed", "developed", "designed", "achieved", "launched", "improved", "optimized",
      "created", "coordinated", "implemented", "organized", "spearheaded", "accelerated", "built",
      "scaled", "engineered", "streamlined", "transformed", "increased", "decreased", "negotiated"
    ];
    const foundVerbs = actionVerbsList.filter(verb => new RegExp(`\\b${verb}\\b`, 'i').test(cvText));

    if (foundVerbs.length >= 4) {
      currentScore += 25;
      tips.push({
        id: "verbs",
        title: "Strong Action Language",
        description: `Awesome: You've utilized active language (e.g., ${foundVerbs.slice(0, 3).join(", ")}) to convey accomplishments.`,
        status: "success" as const
      });
    } else {
      tips.push({
        id: "verbs",
        title: "Start with Action Verbs",
        description: "Tip: Start career task highlights with active verbs like 'Designed', 'Launched', 'Improved' to show strong leadership. Avoid passive phrasing.",
        status: "warning" as const
      });
    }

    // 4. Skills Section
    const hasSkills = /skills|competencies|technologies|expertise|proficiencies|languages/i.test(cvText);
    if (hasSkills) {
      currentScore += 15;
      tips.push({
        id: "skills",
        title: "Skills & Core Competencies",
        description: "Excellent: Dedicated skill listings make it easy for applicant tracking systems to categorize your expertise.",
        status: "success" as const
      });
    } else {
      tips.push({
        id: "skills",
        title: "Dedicated Skills Section",
        description: "Tip: Group your core competencies (such as 'React, Node.js, Python') under a clear 'Skills' heading.",
        status: "warning" as const
      });
    }

    // 5. Length
    const isLengthGood = cvText.length >= 250 && cvText.length <= 8000;
    if (isLengthGood) {
      currentScore += 15;
    } else {
      if (cvText.length < 250) {
        tips.push({
          id: "length",
          title: "Content Too Brief",
          description: "Warning: Your text structure seems a bit sparse. Ensure you add robust context to yield accurate candidate matching.",
          status: "warning" as const
        });
      } else if (cvText.length > 8000) {
        tips.push({
          id: "length",
          title: "Optimize CV Length",
          description: "Warning: Extremely long CVs could get truncated. Target 1-2 pages (approx. 4,000-6,000 characters) for maximum retention.",
          status: "warning" as const
        });
      }
    }

    return { score: currentScore, tips };
  };

  const { score, tips } = getResumeAnalysis(text);

  const handleSubmit = async () => {
    if (parseBlocked || cvGuard.current.pending()) return;
    try{cvText(text);}catch(error){setError((error as Error).message);return;}
    if (!consent.processing) {
      setError("Please agree to the processing of your CV data.");
      return;
    }

    const operation=cvGuard.current.begin();if(!operation)return;
    try {
      setError(null);
      setIsLoading(true);
      await onParse(text, {
        cvProcessingConsent: consent.processing,
        emailAlertsConsent: consent.alerts,
        dataRetentionDays: consent.retention ? 365 : 30,
        gdprAcceptedAt: new Date().toISOString(),
        supportAccessGranted: false
      },operation);
    } catch (err: any) {
      if(operation.current())setError(err.message || "CV processing was not confirmed. Your text is kept.");
    } finally {
      if(operation.current())setIsLoading(false);operation.finish();
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-5 sm:p-8 bg-white border border-gray-200/70 rounded-3xl shadow-sm">
      <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Add your CV</h1>
      <p className="mt-1 text-gray-600">We read your skills and experience from it to find jobs that fit.</p>

      <label htmlFor="gdpr-consent" className={`my-5 flex items-start gap-3 p-4 rounded-2xl border cursor-pointer transition-colors ${consent.processing ? 'border-emerald-200 bg-emerald-50/60' : 'border-indigo-200 bg-indigo-50/60'}`}>
        <input
          type="checkbox"
          id="gdpr-consent"
          checked={consent.processing}
          onChange={(e) => {if(!e.target.checked){if(cvGuard.current.pending())cancelCv();setFileSuccess(null);}setConsent({...consent, processing: e.target.checked});}}
          className="mt-0.5 w-5 h-5 shrink-0 accent-indigo-600"
        />
        <span className="text-sm text-gray-800 leading-relaxed">
          I agree that my CV will be processed to extract profile data and generate job matches. <span className="font-semibold">(Required)</span>
        </span>
      </label>

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`mb-4 p-5 sm:p-8 border-2 border-dashed rounded-2xl flex flex-col items-center text-center transition-colors ${
          dragActive ? "border-indigo-500 bg-indigo-50" : "border-gray-300 bg-gray-50"
        }`}
      >
        {isFileLoading ? (
          <>
            <div aria-hidden="true" className="h-8 w-48 rounded-lg bg-indigo-100 animate-pulse mb-2" />
            <p className="text-sm font-medium text-indigo-700">Reading your file...</p>
          </>
        ) : (
          <>
            <button type="button" disabled={isLoading||isFileLoading||!consent.processing} onClick={()=>fileInputRef.current?.click()} className="w-full sm:w-auto min-h-12 px-6 rounded-2xl bg-white border border-gray-300 shadow-xs font-semibold text-gray-900 hover:border-indigo-400 hover:text-indigo-700 flex items-center justify-center gap-2 disabled:opacity-60">
              <Upload size={18} aria-hidden="true" />
              Choose CV file
            </button>
            <p className="mt-2 text-sm text-gray-600">
              PDF, Word (DOCX) or text file<span className="hidden sm:inline">. You can also drop it here</span>
            </p>
            {!consent.processing && <p className="mt-1 text-sm font-medium text-indigo-700">Tick the box above first</p>}
          </>
        )}
      </div>
      <input 
        type="file" 
        ref={fileInputRef}
        disabled={isLoading || isFileLoading}
        aria-label="Choose CV file"
        className="hidden" 
        accept=".pdf,.docx,.txt,.md"
        onChange={handleFileChange} 
        onClick={(e) => e.stopPropagation()}
      />

      {fileSuccess && (
        <div role="status" className="mb-6 p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-800 text-sm flex items-center space-x-2 animate-fadeIn">
          <CheckCircle size={14} className="text-emerald-700 shrink-0" />
          <span>{fileSuccess}</span>
        </div>
      )}

      {(isFileLoading||isLoading)&&<div><p role="status">Waiting for CV processing confirmation...</p><button type="button" onClick={cancelCv} className="underline px-4 py-3">Cancel CV processing</button></div>}
      <p className="mb-2 text-sm font-semibold text-gray-700">Or paste the text of your CV</p>
      <textarea
        aria-label="CV text"
        value={text}
        onChange={(e) => {
          cvGuard.current.cancel();setIsFileLoading(false);setFileSuccess(null);
          setText(e.target.value);
          if (error) setError(null);
          onTextChange();
        }}
        className="w-full h-44 sm:h-56 p-5 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all font-sans text-sm resize-none mb-4"
        maxLength={MAX_CV_TEXT}
        disabled={isLoading}
        placeholder="Paste CV text here..."
      />

      {text.trim() && (
        <details className="mb-4 rounded-2xl border border-gray-200 px-4 py-3 group">
          <summary className="min-h-11 flex items-center justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <Sparkles size={16} className="text-indigo-600" aria-hidden="true" />
              Tips to improve your CV
            </span>
            <span className="flex items-center gap-2 text-sm text-gray-600">
              {score} of 100
              <ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180" />
            </span>
          </summary>
          <div className="mt-2 w-full bg-gray-200 h-1.5 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${score}%` }}
              className={`h-full ${score >= 80 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-400' : 'bg-indigo-500'}`}
              transition={{ duration: 0.4 }}
            />
          </div>
          <p className="mt-3 text-sm text-gray-600">A simple automatic check, not a recruiter assessment. It doesn't affect your job matches.</p>
        <div className="mt-4 space-y-3">
          {tips.map((tip) => (
            <div
              key={tip.id}
              className={`p-3.5 rounded-xl border text-sm leading-relaxed flex items-start space-x-3 transition-colors ${
                tip.status === "success"
                  ? "bg-emerald-50/50 border-emerald-100 text-emerald-800"
                  : tip.status === "warning"
                  ? "bg-amber-50/60 border-amber-100 text-slate-700"
                  : "bg-white border-slate-100 text-slate-500"
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {tip.status === "success" ? (
                  <CheckCircle size={15} className="text-emerald-700" />
                ) : tip.status === "warning" ? (
                  <Info size={15} className="text-amber-700" />
                ) : (
                  <FileText size={15} className="text-slate-400" />
                )}
              </div>
              <div className="flex-1">
                <span className="font-bold text-slate-800 block mb-0.5">{tip.title}</span>
                <span className="text-slate-600">{tip.description}</span>
              </div>
            </div>
          ))}
        </div>
        </details>
      )}

      <fieldset disabled={isLoading || isFileLoading} className="mb-5">
        <legend className="text-sm font-semibold text-gray-700">Your choices (optional)</legend>
        <label htmlFor="alerts-consent" className="flex items-start gap-3 py-3 text-sm text-gray-700 leading-relaxed cursor-pointer">
          <input
            type="checkbox"
            id="alerts-consent"
            checked={consent.alerts}
            onChange={(e) => setConsent({...consent, alerts: e.target.checked})}
            className="mt-0.5 w-5 h-5 shrink-0 accent-indigo-600"
          />
          Email me when new jobs match my profile, once alerts are available. We don't send any yet.
        </label>
        <label htmlFor="retention-consent" className="flex items-start gap-3 py-3 text-sm text-gray-700 leading-relaxed cursor-pointer">
          <input
            type="checkbox"
            id="retention-consent"
            checked={consent.retention}
            onChange={(e) => setConsent({...consent, retention: e.target.checked})}
            className="mt-0.5 w-5 h-5 shrink-0 accent-indigo-600"
          />
          Keep my account and data until I haven't used the app for 1 year. If unchecked, they are deleted after 30 days without use.
        </label>
        <p className="text-sm text-gray-600">Support staff can only see your data if you allow it in your privacy settings.</p>
      </fieldset>

      {error && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-2xl flex items-center space-x-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <button 
        type="button"
        onClick={handleSubmit}
        disabled={parseBlocked || isLoading || isFileLoading || !text.trim() || !consent.processing}
        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-4 rounded-2xl font-bold transition-all flex items-center justify-center space-x-2 active:scale-[0.98] shadow-lg shadow-indigo-100"
      >
        {isLoading ? (
          <>
            <span aria-hidden="true" className="w-5 h-5 rounded bg-indigo-200 animate-pulse" />
            <span>Reading your CV...</span>
          </>
        ) : (
          <>
            <span>Read my CV</span>
            <ChevronRight size={20} />
          </>
        )}
      </button>
    </div>
  );
};

/** Keeps what the user types, commas included, while the form gets the cleaned list. */
const ListInput = ({ values = [], onText, ...props }: { values?: string[]; onText: (text: string) => void } & React.InputHTMLAttributes<HTMLInputElement>) => {
  const [text, setText] = useState(values.join(", "));
  return <input {...props} value={text} onChange={event => { setText(event.target.value); onText(event.target.value); }} />;
};

export const PreferencesForm = ({ profile, onSave, onFindJobs, setView }: { 
  profile: UserProfile; 
  onSave: (updatedProfile: UserProfile) => Promise<void>; 
  onFindJobs: () => void;
  setView: (v: any) => void;
}) => {
  const [formData, setFormData] = useState<Partial<UserProfile>>({
    ...profile,
    targetCountry: profile.targetCountry || "Austria",
    targetCityOrRemote: profile.targetCityOrRemote || "",
    employmentType: profile.employmentType || "full-time",
    workModePreference: profile.workModePreference || "hybrid",
    minSalary: profile.minSalary ?? 45000,
    noticePeriod: profile.noticePeriod || "",
    visaStatus: profile.visaStatus || "",
    languages: profile.languages || [],
    preferredTitles: profile.preferredTitles || [],
    rolesToAvoid: profile.rolesToAvoid || [],
    companiesToExclude: profile.companiesToExclude || [],
    seniority: profile.seniority || "mid"
  });

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const saveBusy=React.useRef(false);
  // On a phone the next step would otherwise appear below the screen.
  const showSearchStep=React.useCallback((step:HTMLDivElement|null)=>step?.scrollIntoView({behavior:'smooth',block:'nearest'}),[]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : 
               name === 'minSalary' ? Number(value) : value
    }));
    setSaveSuccess(false);
    setSaveError(null);
  };

  const handleArrayChange = (name: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [name]: value.split(',').map(s => s.trim()).filter(Boolean)
    }));
    setSaveSuccess(false);
    setSaveError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(saveBusy.current)return;saveBusy.current=true;
    try {
      setIsSaving(true);
      setSaveError(null);
      setSaveSuccess(false);
      await onSave({ ...profile, ...formData, updatedAt: new Date().toISOString() } as UserProfile);
      setSaveSuccess(true);
    } catch (err: any) {
      setSaveError(err.message || "Failed to save preferences.");
    } finally {
      saveBusy.current=false;setIsSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-5 sm:p-8 bg-white border border-gray-200/70 rounded-3xl shadow-sm">
      <h1 className="text-2xl font-bold text-gray-900 tracking-tight">What are you looking for?</h1>
      <p className="mt-1 mb-8 text-gray-600">The more you tell us, the better the jobs fit. You can change this anytime.</p>

      <form onSubmit={handleSubmit}><fieldset disabled={isSaving} className="space-y-10">
        <section className="space-y-6">
          <h2 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full"></span>
            <span>Where and how</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="preference-targetCountry" className="text-sm font-semibold text-gray-700">Target Country</label>
              <select 
                id="preference-targetCountry" name="targetCountry" 
                value={formData.targetCountry} 
                onChange={handleChange}
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              >
                <option value="Austria">Austria 🇦🇹</option>
                <option value="Germany">Germany 🇩🇪</option>
                <option value="Switzerland">Switzerland 🇨🇭</option>
                <option value="Europe">Anywhere in Europe 🇪🇺</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-targetCityOrRemote" className="text-sm font-semibold text-gray-700">Target City</label>
              <input 
                id="preference-targetCityOrRemote" name="targetCityOrRemote" 
                value={formData.targetCityOrRemote} 
                onChange={handleChange}
                placeholder="e.g. Vienna, Salzburg"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-workModePreference" className="text-sm font-semibold text-gray-700">Work from home</label>
              <select 
                id="preference-workModePreference" name="workModePreference" 
                value={formData.workModePreference} 
                onChange={handleChange}
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              >
                <option value="any">Flexible (Remote/Hybrid/On-site)</option>
                <option value="remote">Fully Remote Only</option>
                <option value="hybrid">Hybrid Preferred</option>
                <option value="on-site">On-site Only</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-employmentType" className="text-sm font-semibold text-gray-700">Employment Type</label>
              <select 
                id="preference-employmentType" name="employmentType" 
                value={formData.employmentType} 
                onChange={handleChange}
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              >
                <option value="full-time">Full-time</option>
                <option value="part-time">Part-time</option>
                <option value="freelance">Freelance / Contract</option>
                <option value="internship">Internship</option>
              </select>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full"></span>
            <span>Job and salary</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="preference-seniority" className="text-sm font-semibold text-gray-700">Experience level</label>
              <select 
                id="preference-seniority" name="seniority" 
                value={formData.seniority} 
                onChange={handleChange}
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              >
                <option value="junior">Junior</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead / Architect</option>
                <option value="executive">Director / VP / C-Level</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-minSalary" className="text-sm font-semibold text-gray-700">Lowest yearly salary before tax (€)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600 font-bold">€</span>
                <input 
                  id="preference-minSalary" type="number"
                  min={0} max={100000000} name="minSalary" 
                  value={formData.minSalary} 
                  onChange={handleChange}
                  className="w-full min-h-12 px-4 py-3 pl-9 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
                />
              </div>
            </div>

            <div className="md:col-span-2 space-y-2">
              <label htmlFor="preference-preferredTitles" className="text-sm font-semibold text-gray-700">Preferred Job Titles</label>
              <ListInput
                id="preference-preferredTitles" values={formData.preferredTitles}
                onText={(text) => handleArrayChange("preferredTitles", text)}
                placeholder="e.g. Senior Software Engineer, Technical Lead"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
              <p className="text-sm text-gray-600">Separate several with commas.</p>
            </div>

            <div className="md:col-span-2 space-y-2">
              <label htmlFor="preference-rolesToAvoid" className="text-sm font-semibold text-gray-700">Roles to Avoid</label>
              <ListInput
                id="preference-rolesToAvoid" values={formData.rolesToAvoid}
                onText={(text) => handleArrayChange("rolesToAvoid", text)}
                placeholder="e.g. Sales, Frontend-only roles"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
              <p className="text-sm text-gray-600">Separate several with commas.</p>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h2 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full"></span>
            <span>About you</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="preference-languages" className="text-sm font-semibold text-gray-700">Languages</label>
              <ListInput
                id="preference-languages" values={formData.languages}
                onText={(text) => handleArrayChange("languages", text)}
                placeholder="e.g. English (C2), German (B2)"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
              <p className="text-sm text-gray-600">Separate several with commas.</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-visaStatus" className="text-sm font-semibold text-gray-700">Work permit or visa</label>
              <input 
                id="preference-visaStatus" name="visaStatus" 
                value={formData.visaStatus} 
                onChange={handleChange}
                placeholder="e.g. EU Citizen, Red-White-Red Card"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-noticePeriod" className="text-sm font-semibold text-gray-700">Notice Period</label>
              <input 
                id="preference-noticePeriod" name="noticePeriod" 
                value={formData.noticePeriod} 
                onChange={handleChange}
                placeholder="e.g. 1 month, immediately"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-companiesToExclude" className="text-sm font-semibold text-gray-700">Companies to Exclude</label>
              <ListInput
                id="preference-companiesToExclude" values={formData.companiesToExclude}
                onText={(text) => handleArrayChange("companiesToExclude", text)}
                placeholder="Current employer or competitors"
                className="w-full min-h-12 px-4 py-3 bg-white border border-gray-300 rounded-2xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30 text-gray-900"
              />
              <p className="text-sm text-gray-600">Separate several with commas.</p>
            </div>
          </div>
        </section>

        {saveError && (
          <div role="alert" className="p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-2xl flex items-center space-x-2">
            <AlertCircle size={16} />
            <span>{saveError}</span>
          </div>
        )}

        <div className="pt-6 border-t border-gray-100 flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setView("input")}
            className="min-h-12 px-3 flex items-center gap-1 text-gray-600 font-semibold hover:text-gray-900"
          >
            <ChevronLeft size={20} aria-hidden="true" />
            <span>Back to CV</span>
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className={`w-full sm:w-auto min-h-14 px-8 rounded-2xl font-semibold active:scale-[0.98] transition disabled:opacity-50 ${saveSuccess ? 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-50' : 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 hover:bg-indigo-700'}`}
          >
            {isSaving ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>

        {saveSuccess && (
          <div ref={showSearchStep} className="p-6 bg-indigo-600 rounded-3xl text-center text-white scroll-mb-24">
            <p role="status" className="text-xl font-bold">Your preferences are saved</p>
            <p className="mt-1 mb-5 text-indigo-100">Next, search for jobs that match them. This can take a minute.</p>
            <button
              type="button"
              onClick={onFindJobs}
              className="w-full min-h-14 bg-white text-indigo-700 rounded-2xl font-bold text-lg hover:bg-indigo-50 active:scale-[0.98] transition"
            >
              Find My Jobs
            </button>
          </div>
        )}
      </fieldset></form>
    </div>
  );
};

const STATUSES: { value: JobMatch['status']; label: string; color: string }[] = [
  { value: 'new', label: 'New Match', color: 'text-blue-800 bg-blue-50' },
  { value: 'saved', label: 'Saved', color: 'text-amber-800 bg-amber-50' },
  { value: 'skipped', label: 'Skipped', color: 'text-gray-700 bg-gray-100' },
  { value: 'applied', label: 'Applied', color: 'text-indigo-800 bg-indigo-50' },
  { value: 'follow_up_needed', label: 'Follow Up', color: 'text-purple-800 bg-purple-50' },
  { value: 'interview_scheduled', label: 'Interview', color: 'text-pink-800 bg-pink-50' },
  { value: 'offer', label: 'Offer', color: 'text-emerald-800 bg-emerald-50' },
  { value: 'rejected', label: 'Rejected', color: 'text-red-800 bg-red-50' },
  { value: 'archived', label: 'Archived', color: 'text-gray-700 bg-gray-100' },
];

const StatusSelector = ({ status, onStatusChange }: { status: JobMatch['status'], onStatusChange: (s: JobMatch['status']) => void }) => {
  const current = STATUSES.find(s => s.value === status) || STATUSES[0];
  return (
    <span className="relative inline-flex">
      <select
        aria-label="Application status"
        value={current.value}
        onChange={event => onStatusChange(event.target.value as JobMatch['status'])}
        className={`appearance-none min-h-11 pl-4 pr-9 rounded-xl text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${current.color}`}
      >
        {STATUSES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-600" />
    </span>
  );
};

export const TailoringModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("cv_tailored",profile,job,profileArtifactFetch);
  const [activeTab, setActiveTab] = useState<"highlights" | "ats">("highlights");



  return (
    <div role="dialog" aria-modal="true" aria-label="CV Tailoring Guide" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
      >
        <div className="p-5 sm:p-8 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div>
            <h3 className="text-xl font-bold text-gray-900">CV Tailoring Guide</h3>
            <p className="text-sm text-gray-600">Optimizing for {job.company} • {job.title}</p>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100">
            <XCircle size={24} />
          </button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-600 mb-4" size={40} />
            <p className="text-gray-600 font-medium">Rewriting your highlights...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Tailored CV" className="flex-1 overflow-y-auto">
            <div className="flex border-b border-gray-100 px-8">
              <button 
                onClick={() => setActiveTab("highlights")}
                className={`py-4 text-sm font-bold border-b-2 transition-all mr-6 ${activeTab === 'highlights' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-600'}`}
              >
                Key Adjustments
              </button>
              <button 
                onClick={() => setActiveTab("ats")}
                className={`py-4 text-sm font-bold border-b-2 transition-all ${activeTab === 'ats' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-600'}`}
              >
                ATS Export (Plain Text)
              </button>
            </div>

            <div className="p-5 sm:p-8 space-y-10">
              {activeTab === 'highlights' ? (
                <>
                  <section className="space-y-4">
                    <h4 className="text-xs font-bold text-indigo-700">Tailored Summary</h4>
                    <div className="p-6 bg-indigo-50/50 border border-indigo-100 rounded-3xl text-sm text-gray-700 leading-relaxed italic">
                      "{data.summary}"
                    </div>
                  </section>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <section className="space-y-4">
                      <h4 className="text-xs font-bold text-emerald-700">Rewritten Bullet Points</h4>
                      <div className="space-y-3">
                        {data.tailoredBullets?.map((b: string, i: number) => (
                          <div key={i} className="flex items-start space-x-3 text-sm text-gray-600 bg-emerald-50/30 p-3 rounded-xl border border-emerald-50">
                            <CheckCircle size={14} className="mt-1 text-emerald-700 flex-shrink-0" />
                            <span>{b}</span>
                          </div>
                        ))}
                      </div>
                    </section>

                    <div className="space-y-10">
                      <section className="space-y-4">
                        <h4 className="text-xs font-bold text-blue-700">Reordered Skills</h4>
                        <div className="flex flex-wrap gap-2">
                          {data.reorderedSkills?.map((s: string, i: number) => (
                            <span key={i} className="px-3 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-100">
                              {s}
                            </span>
                          ))}
                        </div>
                      </section>

                      <section className="space-y-4">
                        <h4 className="text-xs font-bold text-amber-700">Missing Keywords</h4>
                        <div className="flex flex-wrap gap-2">
                          {data.missingKeywords?.map((s: string, i: number) => (
                            <span key={i} className="px-3 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-lg border border-amber-100 italic">
                              {s}
                            </span>
                          ))}
                        </div>
                      </section>
                    </div>
                  </div>

                  {data.exaggerationWarnings?.length > 0 && (
                    <section className="p-6 bg-red-50 border border-red-100 rounded-3xl space-y-3">
                      <h4 className="text-xs font-bold text-red-700 flex items-center space-x-2">
                        <XCircle size={14} />
                        <span>Integrity Warnings</span>
                      </h4>
                      <ul className="space-y-1.5">
                        {data.exaggerationWarnings.map((w: string, i: number) => (
                          <li key={i} className="text-xs text-red-700 leading-tight">⚠️ {w}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              ) : (
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-gray-700">ATS Optimized CV Text</h4>
                    <CopyTextButton text={data.atsExportText} label="Copy CV text" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
                  </div>
                  <pre className="p-5 sm:p-8 bg-gray-900 text-gray-200 rounded-3xl text-xs font-mono whitespace-pre-wrap leading-relaxed border border-gray-800">
                    {data.atsExportText}
                  </pre>
                </section>
              )}
            </div>
          </div>
        ) : (
          <div className="p-20 text-center text-gray-600">Failed to generate tailoring. Please try again.</div>
        )}

        <div className="p-5 sm:p-8 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <p className="text-xs text-gray-600 max-w-sm italic">
            Note: This content is generated based strictly on your uploaded CV. Do not use these bullet points if they misrepresent your actual experience.
          </p>
          <button disabled={!data||loading||!!error} 
            onClick={onClose}
            className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all disabled:opacity-50"
          >
            Finished Review
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const PrivacyModal = ({ profile, onUpdate, onClose, onDelete, isGuest = false }: { 
  profile: UserProfile | null; 
  onDelete?: () => Promise<void>;
  isGuest?: boolean;
  onUpdate: (settings:UserProfile['privacySettings'],baseline:UserProfile['privacySettings']) => Promise<void>; 
  onClose: () => void;
}) => {
  const [settings, setSettings] = useState(profile?.privacySettings || {
    cvProcessingConsent: false,
    emailAlertsConsent: false,
    dataRetentionDays: 90,
    gdprAcceptedAt: '',
    supportAccessGranted: false
  });

  const baseline=React.useRef(profile?.privacySettings);
  const mounted=React.useRef(true);React.useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const pending=React.useRef(false),[busy,setBusy]=useState(false),[saveError,setSaveError]=useState<string|null>(null);
  const save=async()=>{if(pending.current||!profile||!baseline.current)return;pending.current=true;setBusy(true);setSaveError(null);try{await onUpdate(settings,baseline.current);if(mounted.current)onClose();}catch{if(mounted.current)setSaveError(PRIVACY_SAVE_ERROR);}finally{pending.current=false;if(mounted.current)setBusy(false);}};

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80] flex items-end sm:items-center justify-center sm:p-6">
      <motion.div role="dialog" aria-modal="true" aria-label="Privacy preferences"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
      >
        <DialogFocus />
        <div className="p-5 sm:p-8 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600"><Shield size={24} /></div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Privacy & Data Controls</h2>
              <p className="text-sm text-gray-600">Manage how we handle your personal information</p>
            </div>
          </div>
          <button type="button" aria-label="Close" data-dialog-close disabled={busy} onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100">
            <XCircle size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-8">
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-gray-700">Data Usage Explanation</h3>
            <div className="p-6 bg-gray-50 rounded-3xl space-y-3 text-sm text-gray-600 leading-relaxed border border-gray-100">
              <p>To provide high-quality matching, we process the following data from your CV:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Professional skills and seniority levels</li>
                <li>Work history (roles, companies, dates)</li>
                <li>Educational background</li>
                <li>Contact information (email, phone)</li>
              </ul>
              <p className="font-bold text-indigo-600">When enabled and requested, optional AI tools send profile and job information to the configured AI provider. You can withdraw your consent below at any time.</p>
            </div>
          </section>

          {profile ? (
            <>
              <fieldset disabled={busy} className="space-y-6">
                <label className="flex items-center justify-between gap-4 font-bold text-gray-900">CV processing consent
                  <input type="checkbox" className="w-6 h-6 shrink-0 accent-indigo-600" aria-label="CV processing consent" checked={settings.cvProcessingConsent} onChange={e=>setSettings({...settings,cvProcessingConsent:e.target.checked})}/>
                </label>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-gray-900">Email Notifications</p>
                    <p className="text-xs text-gray-600">We save your choice, but don't send any emails yet</p>
                  </div>
                  <input 
                    type="checkbox"
                    aria-label="Email notifications" checked={settings?.emailAlertsConsent}
                    onChange={(e) => setSettings({...settings, emailAlertsConsent: e.target.checked})}
                    className="w-6 h-6 shrink-0 accent-indigo-600"
                  />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-gray-900">Support Access</p>
                    <p className="text-xs text-gray-600">Let the operator of this app see your profile, for example when you ask for help</p>
                  </div>
                  <input 
                    type="checkbox"
                    aria-label="Support access preference" checked={settings?.supportAccessGranted}
                    onChange={(e) => setSettings({...settings, supportAccessGranted: e.target.checked})}
                    className="w-6 h-6 shrink-0 accent-indigo-600"
                  />
                </div>

                <div className="space-y-2">
                  <p className="font-bold text-gray-900">Data Retention</p>
                  <p className="text-xs text-gray-600 mb-3">Your account and data are deleted when you haven't used the app for this long</p>
                  <select 
                    aria-label="Data retention preference" value={settings?.dataRetentionDays}
                    onChange={(e) => setSettings({...settings, dataRetentionDays: Number(e.target.value)})}
                    className="w-full p-4 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                  >
                    <option value={30}>30 Days</option>
                    <option value={90}>90 Days</option>
                    <option value={365}>1 Year</option>
                    <option value={-1}>Forever</option>
                  </select>
                </div>
              </fieldset>
            </>
          ) : (
            <div className="p-6 bg-indigo-50 rounded-3xl text-sm text-indigo-700 text-center">
              {onDelete ? 'Add your CV to see your privacy settings.' : 'Please sign in and upload your CV as a first step to see personal privacy controls.'}
            </div>
          )}
          {onDelete && <DeleteAccount isGuest={isGuest} onDelete={onDelete} />}
        </div>

        {saveError&&<p role="alert" className="px-8 text-red-700">{saveError}</p>}
        <div className="p-5 sm:p-8 bg-gray-50 border-t border-gray-100 flex space-x-4">
          <button 
            type="button"
            disabled={busy} onClick={onClose}
            className="flex-1 py-4 px-6 rounded-2xl font-bold text-gray-600 hover:bg-gray-100 transition-colors"
          >
            {profile ? 'Cancel' : 'Close'}
          </button>
          {profile && (
            <button 
              type="button"
              disabled={busy} onClick={()=>void save()}
              className="flex-1 py-4 px-3 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all"
            >
              {busy?'Saving preferences…':'Save Preferences'}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export const InterviewPrepModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("interview_prep",profile,job,profileArtifactFetch);



  return (
    <div role="dialog" aria-modal="true" aria-label="Interview Prep Pack" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-5xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
      >
        <div className="p-5 sm:p-8 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div>
            <h3 className="text-xl font-bold text-gray-900">Interview Prep Pack</h3>
            <p className="text-sm text-gray-600">Master your interview with {job.company}</p>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100">
            <XCircle size={24} />
          </button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-600 mb-4" size={40} />
            <p className="text-gray-600 font-medium">Analyzing gaps and preparing technical prep...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Interview preparation" className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-12">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              {/* Left Column: Questions */}
              <div className="md:col-span-2 space-y-10">
                <section className="space-y-6">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600"><MessageSquare size={18} /></div>
                    <h4 className="text-lg font-bold text-gray-900">High-Probability Questions</h4>
                  </div>
                  
                  <div className="space-y-6">
                    <div>
                      <h5 className="text-xs font-bold text-gray-600 mb-3">HR & Culture</h5>
                      <div className="space-y-3">
                        {data.hrQuestions?.map((q: any, i: number) => (
                          <div key={i} className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                            <p className="text-sm font-bold text-gray-800 mb-1">Q: {q.q}</p>
                            <p className="text-xs text-gray-600 leading-relaxed">💡 {q.advice}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h5 className="text-xs font-bold text-emerald-700 mb-3">Technical & Expertise</h5>
                      <div className="grid grid-cols-1 gap-3">
                        {data.technicalQuestions?.map((q: any, i: number) => (
                          <div key={i} className="p-4 bg-emerald-50/30 rounded-2xl border border-emerald-50">
                            <p className="text-sm font-bold text-emerald-900 mb-1">Q: {q.q}</p>
                            <span className="text-xs px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-md font-bold">{q.topic}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h5 className="text-xs font-bold text-purple-700 mb-3">Role-Specific Deep Dives</h5>
                      <div className="space-y-3">
                        {data.roleSpecificQuestions?.map((q: any, i: number) => (
                          <div key={i} className="p-4 bg-purple-50/30 rounded-2xl border border-purple-50">
                            <p className="text-sm font-bold text-purple-900 mb-1">Q: {q.q}</p>
                            <p className="text-xs text-purple-700">{q.context}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="space-y-4">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-pink-50 rounded-xl text-pink-700"><Star size={18} /></div>
                    <h4 className="text-lg font-bold text-gray-900">STAR Achievement Examples</h4>
                  </div>
                  <div className="space-y-4">
                    {data.starExamples?.map((s: any, i: number) => (
                      <div key={i} className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <span className="text-sm font-semibold text-gray-700">Situation</span>
                            <p className="text-xs text-gray-600 leading-relaxed">{s.situation}</p>
                          </div>
                          <div className="space-y-1">
                            <span className="text-sm font-semibold text-gray-700">Task</span>
                            <p className="text-xs text-gray-600 leading-relaxed">{s.task}</p>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-indigo-700">Action Taken</span>
                          <p className="text-xs text-gray-700 leading-relaxed font-medium">{s.action}</p>
                        </div>
                        <div className="p-3 bg-emerald-50 rounded-xl">
                          <span className="text-xs font-bold text-emerald-700">Quantified Result</span>
                          <p className="text-xs text-emerald-700 font-bold">{s.result}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Right Column: Strategy */}
              <div className="space-y-10">
                <section className="p-6 bg-red-50 border border-red-100 rounded-3xl space-y-4">
                  <h4 className="text-xs font-bold text-red-700">Critical Mismatches (Gaps)</h4>
                  <div className="space-y-4">
                    {data.gapsAndChallenges?.map((g: any, i: number) => (
                      <div key={i} className="space-y-2">
                        <p className="text-xs font-bold text-red-900">Gap: {g.gap}</p>
                        <div className="p-3 bg-white/50 rounded-xl border border-red-50">
                          <p className="text-xs text-red-700 font-medium italic underline mb-1">Likely Challenge:</p>
                          <p className="text-xs text-gray-700">"{g.challenge}"</p>
                          <p className="text-xs text-emerald-700 font-bold mt-2">Best Defense:</p>
                          <p className="text-xs text-emerald-700">{g.suggestedDefense}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h4 className="text-xs font-bold text-amber-700">Salary Strategy</h4>
                  <div className="p-5 bg-amber-50/50 border border-amber-100 rounded-3xl text-xs text-amber-900 leading-relaxed">
                    {data.salaryAdvice}
                  </div>
                </section>

                <section className="space-y-3">
                  <h4 className="text-sm font-semibold text-gray-700">Post-Interview Email</h4>
                  <div className="p-5 bg-gray-900 text-gray-200 rounded-3xl text-xs font-mono whitespace-pre-wrap leading-relaxed">
                    {data.followUpEmail}
                  </div>
                  <CopyTextButton text={data.followUpEmail} label="Copy email template" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
                </section>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-20 text-center text-gray-600">Preparation pack could not be generated.</div>
        )}

        <div className="p-5 sm:p-8 bg-gray-50 border-t border-gray-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
          <div className="text-xs text-gray-600 italic">
            Focus Concept: <span className="font-bold text-gray-600">{data?.answerStructure || "STAR Method"}</span>
          </div>
          <button disabled={!data||loading||!!error} 
            onClick={onClose}
            className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all disabled:opacity-50"
          >
            Ready for Interview
          </button>
        </div>
      </motion.div>
    </div>
  );
};

/* --- 1. Cover Letter & DIN 5008 Anschreiben Generator --- */
const CoverLetterModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("cover_letter",profile,job,profileArtifactFetch);






  return (
    <div role="dialog" aria-modal="true" aria-label="Cover letter" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-2xl"><FileText size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI Cover Letter & DIN 5008 Anschreiben</h3>
              <p className="text-xs text-gray-600">Tailored German/English application letter for {job.company}</p>
            </div>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-indigo-600" />
            <p className="text-sm font-bold text-gray-700">Drafting German DIN 5008 Anschreiben & Pitch...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Results" className="p-6 overflow-y-auto space-y-6">
            <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-indigo-600">Subject Line</p>
                <p className="text-sm font-bold text-gray-900 mt-0.5">{data.subjectLine}</p>
              </div>
              <CopyTextButton text={data.subjectLine} label="Copy subject" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">Formatted Cover Letter</span>
                <CopyTextButton text={data.fullLetterFormatted} label="Copy full letter" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
              </div>
              <div className="p-5 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-800 space-y-3 font-sans leading-relaxed whitespace-pre-wrap">
                <p className="font-bold text-gray-900">{data.salutation}</p>
                <p>{data.openingHook}</p>
                <p>{data.coreValueParagraph}</p>
                {data.dachCultureFit && <p className="p-3 bg-amber-50/60 border border-amber-200/60 rounded-xl text-amber-900 font-medium">{data.dachCultureFit}</p>}
                <p>{data.closingAndCallToAction}</p>
              </div>
            </div>

            {data.pitch60s && (
              <div className="p-5 bg-emerald-50/70 border border-emerald-100 rounded-2xl space-y-2">
                <div className="flex items-center space-x-2 text-emerald-800 font-bold text-xs">
                  <Sparkles size={16} />
                  <span>60-Second Elevator Pitch (For Phone/Screening Calls)</span>
                </div>
                <p className="text-xs text-emerald-950 leading-relaxed italic">"{data.pitch60s}"</p>
              </div>
            )}
          </div>
        ) : (
          <div className="p-12 text-center text-gray-600">Failed to generate cover letter.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 2. AI Salary Benchmark & Tax Calculator --- */
const SalaryBenchmarkModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("salary_benchmark",profile,job,profileArtifactFetch);



  return (
    <div role="dialog" aria-modal="true" aria-label="Salary and tax" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-2xl"><DollarSign size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI DACH Salary & Tax Benchmark</h3>
              <p className="text-xs text-gray-600">Gross-to-Net calculator & negotiation insights for {job.company}</p>
            </div>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-emerald-700" />
            <p className="text-sm font-bold text-gray-700">Calculating DACH Market Salary & Tax Adjustments...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Results" className="p-6 overflow-y-auto space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                <span className="text-xs font-bold text-emerald-700">Gross Range (Yearly)</span>
                <p className="text-xl font-bold text-emerald-900 mt-1">{data.estimatedGrossRangeYearly}</p>
                <p className="text-xs text-emerald-700 font-bold mt-1">{data.country}</p>
              </div>
              <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl">
                <span className="text-xs font-bold text-indigo-700">Salary Structure</span>
                <p className="text-sm font-bold text-indigo-900 mt-1">{data.monthlyStructure}</p>
              </div>
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl">
                <span className="text-xs font-bold text-amber-700">Est. Net Monthly</span>
                <p className="text-xl font-bold text-amber-900 mt-1">{data.estimatedNetMonthly}</p>
                <p className="text-xs text-amber-700 mt-1">After AT/DE/CH taxes</p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-gray-700">Key Negotiation Leverage Points</h4>
              <div className="space-y-2">
                {data.keyNegotiationPoints?.map((p: string, i: number) => (
                  <div key={i} className="flex items-start space-x-2 p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <CheckCircle size={16} className="text-emerald-700 shrink-0 mt-0.5" />
                    <span className="text-xs font-medium text-gray-800">{p}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-gray-700">Interview Negotiation Script (German)</h4>
              <div className="p-4 bg-gray-900 text-gray-100 rounded-2xl text-xs font-mono leading-relaxed">
                {data.negotiationScriptGerman}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-600">Failed to calculate salary benchmark.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 3. AI Skill Gap & 14-Day Micro-learning Roadmap --- */
const SkillGapRoadmapModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("skill_gap",profile,job,profileArtifactFetch);



  return (
    <div role="dialog" aria-modal="true" aria-label="Skill roadmap" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-50 text-amber-700 rounded-2xl"><BookOpen size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI Skill Gap & 14-Day Roadmap</h3>
              <p className="text-xs text-gray-600">Actionable plan to bridge qualification gaps for {job.title}</p>
            </div>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-amber-700" />
            <p className="text-sm font-bold text-gray-700">Analyzing Skill Gaps & Building 14-Day Roadmap...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Results" className="p-6 overflow-y-auto space-y-6">
            <div className="p-4 bg-amber-50/80 border border-amber-200/80 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-amber-700">Missing Mandatory Skills</span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {data.missingRequiredSkills?.map((s: string, i: number) => (
                    <span key={i} className="px-2.5 py-1 bg-white text-amber-900 border border-amber-300 rounded-lg text-xs font-bold">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right">
                <span className="text-2xl font-bold text-amber-800">{data.overallMatchScore}%</span>
                <span className="block text-xs text-amber-700 font-bold">Current Match</span>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-gray-700">14-Day Micro-Learning Action Plan</h4>
              <div className="space-y-3">
                {data.roadmapDays?.map((item: any, idx: number) => (
                  <div key={idx} className="p-4 bg-gray-50 border border-gray-100 rounded-2xl space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-md text-xs font-bold">{item.day}</span>
                      <span className="text-xs font-bold text-gray-700">{item.focus}</span>
                    </div>
                    <p className="text-xs text-gray-800 mt-2">{item.action}</p>
                    {item.freeResource && (
                      <p className="text-xs text-indigo-600 font-bold mt-1">Resource: {item.freeResource}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-600">Failed to analyze skill gaps.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 4. AI Cold Outreach & Recruiter Message Drafter --- */
const ColdOutreachModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("cold_outreach",profile,job,profileArtifactFetch);






  return (
    <div role="dialog" aria-modal="true" aria-label="Recruiter messages" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl"><Send size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI XING & LinkedIn Recruiter Outreach</h3>
              <p className="text-xs text-gray-600">Personalized outreach messages for recruiters at {job.company}</p>
            </div>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-blue-600" />
            <p className="text-sm font-bold text-gray-700">Drafting German (Sie) & LinkedIn InMail messages...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Results" className="p-6 overflow-y-auto space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-700">XING Message (German - Formal "Sie")</span>
                <CopyTextButton text={data.xingMessageGerman} label="Copy XING message" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
              </div>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-800 leading-relaxed font-sans whitespace-pre-wrap">
                {data.xingMessageGerman}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-700">LinkedIn InMail (English/German)</span>
                <CopyTextButton text={data.linkedInMessageEnglish} label="Copy LinkedIn message" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
              </div>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-800 leading-relaxed font-sans whitespace-pre-wrap">
                {data.linkedInMessageEnglish}
              </div>
            </div>

            {data.followUpMessage && (
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl space-y-1">
                <span className="text-xs font-bold text-amber-700">5-Day Follow Up Message</span>
                <p className="text-xs text-amber-900">{data.followUpMessage}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="p-12 text-center text-gray-600">Failed to generate outreach messages.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 5. AI DACH Visa & Relocation Eligibility Calculator --- */
const VisaRelocationModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("visa_guide",profile,job,profileArtifactFetch);



  return (
    <div role="dialog" aria-modal="true" aria-label="Visa check" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-2xl"><Plane size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI DACH Visa & Relocation Checker</h3>
              <p className="text-xs text-gray-600">Work permit & immigration point analysis for {job.location || 'DACH'}</p>
            </div>
          </div>
          <button type="button" aria-label="Close tool" data-dialog-close onClick={onClose} className="shrink-0 min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-purple-600" />
            <p className="text-sm font-bold text-gray-700">Evaluating Rot-Weiß-Rot / Chancenkarte / EU Blue Card Points...</p>
          </div>
        ) : data ? (
          <div tabIndex={0} role="region" aria-label="Results" className="p-6 overflow-y-auto space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 bg-purple-50 border border-purple-100 rounded-2xl">
                <span className="text-xs font-bold text-purple-700">Visa Category</span>
                <p className="text-sm font-bold text-purple-900 mt-1">{data.visaCategory}</p>
                <p className="text-xs text-purple-600 font-bold mt-0.5">{data.targetCountry}</p>
              </div>
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                <span className="text-xs font-bold text-emerald-700">Estimated Score & Status</span>
                <p className="text-lg font-bold text-emerald-900 mt-1">{data.estimatedPointsScore}</p>
                <span className="inline-block px-2 py-0.5 bg-emerald-200 text-emerald-800 rounded-md text-xs font-bold mt-1">{data.eligibilityStatus}</span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-gray-700">Required Documents Checklist</h4>
              <div className="space-y-2">
                {data.requiredDocuments?.map((docItem: string, idx: number) => (
                  <div key={idx} className="flex items-center space-x-2 text-xs font-medium text-gray-800 p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <FileCheck size={16} className="text-purple-600 shrink-0" />
                    <span>{docItem}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-gray-700">Local Registration & Setup (Anmeldung, E-Card, Tax)</h4>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-700 leading-relaxed">
                {data.localRegistrationAdvice}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-600">Failed to evaluate visa eligibility.</div>
        )}
      </motion.div>
    </div>
  );
};

export const MarkAppliedModal = ({ 
  matchData,
  onClose, 
  onConfirm 
}: { 
  onClose: () => void; 
  matchData: any;
  onConfirm: (data: { appliedAt: string; notes: string; followUpDate?: string },baseline:Record<string,string>) => Promise<unknown>;
}) => {
  const save=useConfirmedSave(true);
  const baseline=React.useRef(applicationBaseline(matchData));
  const draftRevision=React.useRef(0),renderedRevision=draftRevision.current;
  const inputOwners=React.useRef<Record<string,object|null>>({});
  const renderedInputs=Object.fromEntries(['appliedAt', 'notes', 'followUpDate'].map(field=>[field,{}]));
  inputOwners.current={...renderedInputs};
  const edit=(field:string,change:()=>void)=>{if(!save.canEdit()||inputOwners.current[field]!==renderedInputs[field])return;inputOwners.current[field]=null;draftRevision.current++;change();};
  const [appliedAt, setAppliedAt] = useState(matchData.appliedAt || new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState(matchData.notes || "");
  const [followUpDate, setFollowUpDate] = useState(matchData.followUpDate || "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if(renderedRevision!==draftRevision.current)return;
    void save.run(()=>onConfirm({
      appliedAt,
      notes,
      followUpDate: followUpDate || (baseline.current.followUpDate ? '' : undefined)
    },baseline.current),onClose);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Mark as Applied" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col"
      >
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-emerald-500 rounded-full"></span>
            <span>Mark as Applied</span>
          </h3>
          <button type="button" aria-label="Close Mark as Applied" data-dialog-close disabled={save.busy} onClick={()=>save.dismiss(onClose)} className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100">
            <XCircle size={22} />
          </button>
        </div>

        {save.error&&<p role="alert" className="px-6 text-red-700">{save.error}</p>}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1.5 flex flex-col">
            <label htmlFor="application-mark-0" className="text-sm font-semibold text-gray-700">Application Date *</label>
            <input id="application-mark-0" disabled={save.busy}
              type="date"
              required
              value={applicationCalendarDay(appliedAt) ?? ''}
              onChange={e => edit('appliedAt',()=>setAppliedAt(e.target.value))}
              className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
            />
          </div>

          <div className="space-y-1.5 flex flex-col">
            <label htmlFor="application-mark-1" className="text-sm font-semibold text-gray-700">Notes</label>
            <textarea id="application-mark-1" disabled={save.busy} maxLength={20000}
              rows={3}
              value={notes}
              onChange={e => edit('notes',()=>setNotes(e.target.value))}
              placeholder="e.g. Applied via corporate site, referred by contact..."
              className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
            />
          </div>

          <div className="space-y-1.5 flex flex-col">
            <label htmlFor="application-mark-2" className="text-sm font-semibold text-gray-700">Follow-up Date (Optional)</label>
            <input id="application-mark-2" disabled={save.busy}
              type="date"
              value={followUpDate.split('T')[0]}
              onChange={e => edit('followUpDate',()=>setFollowUpDate(e.target.value))}
              className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
            />
          </div>

          <div className="pt-4 flex space-x-3">
            <button disabled={save.busy}
              type="button"
              onClick={()=>save.dismiss(onClose)}
              className="flex-1 min-h-12 px-4 border border-gray-200 rounded-2xl font-semibold text-gray-700 hover:bg-gray-50 text-sm"
            >
              Cancel
            </button>
            <button disabled={save.busy}
              type="submit"
              className="flex-1 min-h-12 px-4 bg-emerald-700 text-white rounded-2xl font-semibold hover:bg-emerald-800 text-sm"
            >
              Confirm Application
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export const DetailsModal = ({ matchData, onClose, onSave }: { matchData: any, onClose: () => void, onSave: (data: any,baseline:Record<string,string>) => Promise<unknown> }) => {
  const save=useConfirmedSave(true);
  const baseline=React.useRef(applicationBaseline(matchData));
  const draftRevision=React.useRef(0),renderedRevision=draftRevision.current;
  const inputOwners=React.useRef<Record<string,object|null>>({});
  const renderedInputs=Object.fromEntries(['notes', 'interviewDate', 'followUpDate', 'cvVersionUsed', 'appliedAt'].map(field=>[field,{}]));
  inputOwners.current={...renderedInputs};
  const edit=(field:string,change:()=>void)=>{if(!save.canEdit()||inputOwners.current[field]!==renderedInputs[field])return;inputOwners.current[field]=null;draftRevision.current++;change();};
  const [data, setData] = useState({
    notes: matchData.notes || "",
    interviewDate: matchData.interviewDate || "",
    followUpDate: matchData.followUpDate || "",
    cvVersionUsed: matchData.cvVersionUsed || "",
    appliedAt: matchData.appliedAt || "",
    outcome: matchData.outcome || "",
  });

  return (
    <div role="dialog" aria-modal="true" aria-label="Application Details" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-6">
      <DialogFocus />
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl"
      >
        <div className="p-5 sm:p-8 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Application Details</h3>
          <button type="button" aria-label="Close Application Details" data-dialog-close disabled={save.busy} onClick={()=>save.dismiss(onClose)} className="min-w-11 min-h-11 flex items-center justify-center rounded-full text-gray-600 hover:text-gray-900 hover:bg-gray-100">
            <XCircle size={24} />
          </button>
        </div>
        
        <div className="p-5 sm:p-8 space-y-6 max-h-[62dvh] sm:max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="application-details-0" className="text-sm font-semibold text-gray-700">Application Date</label>
              <input id="application-details-0" disabled={save.busy}
                type="date"
                value={data.appliedAt.split('T')[0]}
                onChange={e => {const value=e.target.value;edit('appliedAt',()=>setData(current=>({...current, appliedAt:value})));}}
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="application-details-1" className="text-sm font-semibold text-gray-700">CV Version</label>
              <input id="application-details-1" disabled={save.busy}
                type="text"
                value={data.cvVersionUsed}
                onChange={e => {const value=e.target.value;edit('cvVersionUsed',()=>setData(current=>({...current, cvVersionUsed:value})));}}
                placeholder="e.g. V1, Tailored"
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="application-details-2" className="text-sm font-semibold text-gray-700">Interview Date</label>
              <input id="application-details-2" disabled={save.busy}
                type="date"
                value={data.interviewDate.split('T')[0]}
                onChange={e => {const value=e.target.value;edit('interviewDate',()=>setData(current=>({...current, interviewDate:value})));}}
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="application-details-3" className="text-sm font-semibold text-gray-700">Follow-up Date</label>
              <input id="application-details-3" disabled={save.busy}
                type="date"
                value={data.followUpDate.split('T')[0]}
                onChange={e => {const value=e.target.value;edit('followUpDate',()=>setData(current=>({...current, followUpDate:value})));}}
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
          </div>
          
          <div className="space-y-2">
             <label htmlFor="application-details-4" className="text-sm font-semibold text-gray-700">Notes</label>
             <textarea id="application-details-4" disabled={save.busy} maxLength={20000}
               value={data.notes}
               onChange={e => {const value=e.target.value;edit('notes',()=>setData(current=>({...current, notes:value})));}}
               rows={4}
               placeholder="Add internal notes about the role, recruiter, or process..."
               className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
             />
          </div>
        </div>

        {save.error&&<p role="alert" className="px-8 text-red-700">{save.error}</p>}
        <div className="p-5 sm:p-8 bg-gray-50 border-t border-gray-100 flex space-x-4">
          <button disabled={save.busy}
            onClick={()=>save.dismiss(onClose)}
            className="flex-1 px-6 py-4 rounded-2xl font-bold text-gray-600 hover:bg-gray-100 transition-colors"
          >
            Cancel
          </button>
          <button disabled={save.busy}
            onClick={() => {if(renderedRevision===draftRevision.current)void save.run(()=>onSave({...data},baseline.current),onClose);}}
            className="flex-1 px-6 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all"
          >
            Save Details
          </button>
        </div>
      </motion.div>
    </div>
  );
};

interface JobCardProps {
  profile: UserProfile;
  job: JobPosting & { matchData: any };
  onUpdateStatus: (jobId: string, status: JobMatch['status'], baseline: ReturnType<typeof applicationBaseline>) => Promise<unknown>;
  onUpdateDetails: (jobId: string, details: any,baseline?:Record<string,string>) => Promise<unknown>;
  isTracker?: boolean;
}

function formatApplicationCalendarDate(value?: string) {
  const calendarDay = applicationCalendarDay(value);
  return calendarDay ? new Date(calendarDay).toLocaleDateString(undefined, {timeZone: 'UTC'}) : '—';
}

function applicationCalendarDay(value: unknown) {
  // The date editor shows the stored calendar portion of both dates and legacy timestamps.
  const calendarDay = typeof value === 'string' ? value.split('T', 1)[0] : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(calendarDay)) return null;
  const date = new Date(calendarDay);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === calendarDay
    ? calendarDay : null;
}

const WORK_MODES: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', 'on-site': 'On-site' };
const RECOMMENDATIONS: Record<string, { label: string; color: string }> = {
  'apply now': { label: 'Great fit', color: 'bg-emerald-100 text-emerald-800' },
  'maybe apply': { label: 'Possible fit', color: 'bg-amber-100 text-amber-800' },
};

function timeSince(date: string) {
  const hours = Math.floor((Date.now() - new Date(date).getTime()) / 3_600_000);
  if (!Number.isFinite(hours) || hours < 1) return 'just now';
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export const JobCard: React.FC<JobCardProps> = ({ profile, job, onUpdateStatus, onUpdateDetails, isTracker }) => {
  const statusSave=useConfirmedSave();
  const changeStatus = (status: JobMatch['status']) => {
    const baseline = applicationBaseline(job.matchData);
    void statusSave.run(() => onUpdateStatus(job.id, status, baseline));
  };
  const [showDetails, setShowDetails] = useState(false);
  const [showTailoring, setShowTailoring] = useState(false);
  const [showPrep, setShowPrep] = useState(false);
  const [showCoverLetter, setShowCoverLetter] = useState(false);
  const [showSalary, setShowSalary] = useState(false);
  const [showSkillGap, setShowSkillGap] = useState(false);
  const [showOutreach, setShowOutreach] = useState(false);
  const [showVisa, setShowVisa] = useState(false);
  const [showMarkAppliedModal, setShowMarkAppliedModal] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showReasons, setShowReasons] = useState(false);
  const [showTools, setShowTools] = useState(false);

  const { score = 0, reasons = [], risks = [], status, recommendedAction } = job.matchData;
  const hasApplyLink = !!job.applyUrl && job.applyUrl !== "#";
  const tools = [
    { label: 'Tailor CV', hint: 'Adapt it to this job', icon: FileText, open: () => setShowTailoring(true) },
    { label: 'Cover letter', hint: 'Anschreiben, ready to edit', icon: FileEdit, open: () => setShowCoverLetter(true) },
    { label: 'Interview prep', hint: 'Likely questions', icon: BrainCircuit, open: () => setShowPrep(true) },
    { label: 'Salary and tax', hint: 'What you could earn', icon: DollarSign, open: () => setShowSalary(true) },
    { label: 'Skill roadmap', hint: 'Close gaps in 14 days', icon: BookOpen, open: () => setShowSkillGap(true) },
    { label: 'Recruiter message', hint: 'For XING and LinkedIn', icon: Send, open: () => setShowOutreach(true) },
    { label: 'Visa check', hint: 'Permits and papers', icon: Plane, open: () => setShowVisa(true) },
  ];
  const quickButton = "min-h-11 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 border transition-colors disabled:opacity-50";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white border border-gray-200/70 p-4 sm:p-6 rounded-3xl shadow-xs hover:shadow-md transition-shadow"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-gray-600">
            <span className="font-semibold text-indigo-700">{job.company}</span>
            {job.location && <> · {job.location}</>}
            {job.remoteType && job.remoteType !== 'unknown' && <> · {WORK_MODES[job.remoteType]}</>}
          </p>
          <h3 className="mt-1 text-lg sm:text-xl font-bold text-gray-900 leading-snug wrap-break-word">{job.title}</h3>
        </div>
        <div className={`shrink-0 w-16 py-2 rounded-2xl text-center ${score >= 80 ? 'bg-emerald-50 text-emerald-800' : score >= 50 ? 'bg-indigo-50 text-indigo-800' : 'bg-gray-100 text-gray-700'}`}>
          <span className="block text-2xl font-bold leading-none">{score}</span>
          <span className="text-xs font-medium">of 100</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <StatusSelector
          status={status || 'new'}
          onStatusChange={(s) => {
            if (s === 'applied') {
              setShowMarkAppliedModal(true);
            } else {
              changeStatus(s);
            }
          }}
        />
        {!isTracker && RECOMMENDATIONS[recommendedAction] && (
          <span className={`px-3 py-1.5 rounded-xl text-sm font-semibold ${RECOMMENDATIONS[recommendedAction].color}`}>{RECOMMENDATIONS[recommendedAction].label}</span>
        )}
        {job.salaryText && <span className="px-3 py-1.5 rounded-xl text-sm font-semibold bg-emerald-50 text-emerald-800">{job.salaryText}</span>}
      </div>

      {isTracker ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 bg-gray-50 rounded-2xl text-sm text-gray-700">
          <span className="flex items-center gap-2 min-h-9">
            <Calendar size={16} className="text-indigo-700" aria-hidden="true" />
            <span>Applied: {formatApplicationCalendarDate(job.matchData.appliedAt)}</span>
          </span>
          {job.matchData.interviewDate && (
            <span className="flex items-center gap-2 min-h-9">
              <Clock size={16} className="text-pink-700" aria-hidden="true" />
              <span>Interview: {formatApplicationCalendarDate(job.matchData.interviewDate)}</span>
            </span>
          )}
          <button type="button" onClick={() => setShowDetails(true)} className="min-h-11 flex items-center gap-2 text-indigo-700 font-semibold hover:underline">
            <Edit3 size={16} aria-hidden="true" />
            <span>Update Tracker</span>
          </button>
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm text-gray-600 leading-relaxed line-clamp-2">
            {job.matchData.explanation || job.description.slice(0, 150) + "..."}
          </p>
          {(reasons.length > 0 || risks.length > 0) && (
            <>
              <button type="button" aria-expanded={showReasons} onClick={() => setShowReasons(open => !open)}
                className="md:hidden min-h-11 flex items-center gap-1.5 text-sm font-semibold text-indigo-700">
                Why this score?
                <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${showReasons ? 'rotate-180' : ''}`} />
              </button>
              <div className={`md:grid md:mt-4 grid-cols-2 gap-4 sm:gap-6 ${showReasons ? 'grid max-md:grid-cols-1' : 'hidden'}`}>
                {[
                  { title: 'Why it fits', items: reasons, mark: '✓', color: 'text-emerald-800' },
                  { title: 'Worth checking', items: risks, mark: '!', color: 'text-amber-800' },
                ].filter(({ items }) => items.length > 0).map(({ title, items, mark, color }) => (
                  <div key={title}>
                    <p className={`text-sm font-semibold ${color}`}>{title}</p>
                    <ul className="mt-1.5 space-y-1.5">
                      {items.map((item: string, i: number) => (
                        <li key={i} className="text-sm text-gray-700 leading-snug flex items-start gap-2">
                          <span aria-hidden="true" className={`font-bold ${color}`}>{mark}</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {statusSave.error&&<p role="alert" className="mt-3 text-sm text-red-700">{statusSave.error}</p>}

      <div className="mt-4 flex flex-col sm:flex-row gap-2">
        {hasApplyLink ? (
          <a href={job.applyUrl} target="_blank" rel="noopener noreferrer"
            onClick={() => { trackEvent(profile.userId, "apply_link_clicked", { jobId: job.id }); }}
            className={`min-h-12 sm:min-h-11 px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition ${isTracker ? 'border border-gray-200 text-gray-800 hover:bg-gray-50' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}>
            {isTracker ? 'Open job page' : 'Apply on Company Site'}
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        ) : <p className="min-h-11 flex items-center text-sm text-gray-600">This job has no apply link. Try the company's website.</p>}
        {!isTracker && (
          <div className="grid grid-cols-[1fr_1fr_1.6fr] sm:flex gap-2">
            <button type="button" disabled={statusSave.busy} onClick={() => changeStatus('saved')}
              className={`${quickButton} max-sm:px-2 ${status === 'saved' ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}>
              <Save size={16} aria-hidden="true" />
              <span>{status === 'saved' ? 'Saved' : 'Save'}</span>
            </button>
            <button type="button" disabled={statusSave.busy} onClick={() => changeStatus('skipped')}
              className={`${quickButton} max-sm:px-2 bg-white text-gray-700 border-gray-200 hover:bg-gray-50`}>
              <XCircle size={16} aria-hidden="true" />
              <span>Skip</span>
            </button>
            <button type="button" onClick={() => setShowMarkAppliedModal(true)}
              className={`${quickButton} max-sm:px-2 bg-white text-gray-700 border-gray-200 hover:bg-gray-50`}>
              <CheckCircle size={16} aria-hidden="true" />
              <span>Mark Applied</span>
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
        <button type="button" aria-expanded={showTools} onClick={() => setShowTools(open => !open)}
          className="min-h-11 flex items-center gap-2 text-sm font-semibold text-indigo-700">
          <Sparkles size={16} aria-hidden="true" />
          AI tools for this job
          <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${showTools ? 'rotate-180' : ''}`} />
        </button>
        <div className="flex items-center gap-1">
          <span className="hidden sm:block text-sm text-gray-600">{job.sourceType === 'manual' ? 'Added by you' : `Checked ${timeSince(job.fetchedAt)}`}</span>
          <button type="button" onClick={() => setShowReport(true)} title="Report a problem" aria-label={`Report a problem with ${job.title}`}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-xl text-gray-600 hover:text-red-700 hover:bg-red-50">
            <AlertCircle size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      {showTools && (
        <ul className="mt-1 grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2">
          {tools.map(({ label, hint, icon: Icon, open }) => (
            <li key={label}>
              <button type="button" onClick={open} className="w-full h-full p-3 rounded-2xl bg-indigo-50/60 hover:bg-indigo-100 text-left">
                <Icon size={18} className="text-indigo-700" aria-hidden="true" />
                <span className="mt-1.5 block text-sm font-semibold text-gray-900">{label}</span>
                <span className="block text-xs text-gray-600">{hint}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {showDetails && (
        <DetailsModal 
          matchData={job.matchData} 
          onClose={() => setShowDetails(false)} 
          onSave={(data,baseline) => onUpdateDetails(job.id,data,baseline)}
        />
      )}

      {showMarkAppliedModal && (
        <MarkAppliedModal 
          matchData={job.matchData}
          onClose={() => setShowMarkAppliedModal(false)}
          onConfirm={(data,baseline) => onUpdateDetails(job.id,{...data,status:'applied'},baseline)}
        />
      )}

      {showTailoring && (
        <TailoringModal 
          profile={profile}
          job={job}
          onClose={() => setShowTailoring(false)}
        />
      )}

      {showPrep && (
        <InterviewPrepModal 
          profile={profile}
          job={job}
          onClose={() => setShowPrep(false)}
        />
      )}

      {showCoverLetter && (
        <CoverLetterModal
          profile={profile}
          job={job}
          onClose={() => setShowCoverLetter(false)}
        />
      )}

      {showSalary && (
        <SalaryBenchmarkModal
          profile={profile}
          job={job}
          onClose={() => setShowSalary(false)}
        />
      )}

      {showSkillGap && (
        <SkillGapRoadmapModal
          profile={profile}
          job={job}
          onClose={() => setShowSkillGap(false)}
        />
      )}

      {showOutreach && (
        <ColdOutreachModal
          profile={profile}
          job={job}
          onClose={() => setShowOutreach(false)}
        />
      )}

      {showVisa && (
        <VisaRelocationModal
          profile={profile}
          job={job}
          onClose={() => setShowVisa(false)}
        />
      )}
      {showReport && <ReportJob userId={profile.userId} jobId={job.id} title={`${job.title} at ${job.company}`} onClose={() => setShowReport(false)} />}
    </motion.div>
  );
};

type DashboardTab = "search" | "tracker" | "followups";

const Dashboard = ({ 
  profile, 
  matches, 
  isRefreshing, 
  onRefresh, 
  onUpdateStatus, 
  onUpdateDetails,
  onJobAdded,
  unsavedChanges = [],
  onSyncToCloud,
  isSyncing = false,
  sourceWarning = null,
  tab,
  onTabChange
}: { 
  profile: UserProfile; 
  matches: (JobPosting & { matchData: any })[];
  isRefreshing: boolean;
  onRefresh: () => void;
  onUpdateStatus: (jobId: string, status: JobMatch['status'], baseline: ReturnType<typeof applicationBaseline>) => Promise<unknown>;
  onUpdateDetails: (jobId: string, details: any,baseline?:Record<string,string>) => Promise<unknown>;
  onJobAdded: (job: JobPosting & { matchData: any }) => void;
  unsavedChanges?: string[];
  onSyncToCloud?: () => void;
  isSyncing?: boolean;
  sourceWarning?: string | null;
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
}) => {
  const defaultFilters = { minScore: null as number | null, applyNowOnly: false, workMode: 'any', hasSalary: false, statusOnly: false };
  const [searchFilters, setSearchFilters] = useState(defaultFilters);
  const [trackerFilters, setTrackerFilters] = useState(defaultFilters);
  const [showFilters, setShowFilters] = useState(false);

  const isSearch = tab === 'search';
  const { minScore, applyNowOnly, workMode, hasSalary, statusOnly } = isSearch ? searchFilters : trackerFilters;
  const setFilters = isSearch ? setSearchFilters : setTrackerFilters;
  const reviewingFollowUps = tab === 'followups';
  const activeFilters = [minScore !== null, applyNowOnly, workMode !== 'any', hasSalary, statusOnly].filter(Boolean).length;
  const now = new Date();
  const localDate = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  const dueFollowUps = (matches || []).filter(({matchData}) => {
    const {status, followUpDate} = matchData;
    if (!['applied', 'follow_up_needed', 'interview_scheduled', 'offer'].includes(status)) return false;
    if (!followUpDate) return status === 'follow_up_needed';
    const calendarDay = applicationCalendarDay(followUpDate);
    return calendarDay !== null && calendarDay <= localDate;
  });
  const viewMatches = (matches || []).filter(match => {
    const status = match.matchData.status;
    return isSearch
      ? (status === 'new' || status === 'saved') && match.curationStatus !== 'rejected'
      : !['new', 'saved', 'dismissed', 'skipped'].includes(status);
  });
  const filteredMatches = reviewingFollowUps ? dueFollowUps : viewMatches.filter(match => {
    if (statusOnly && match.matchData.status !== (isSearch ? 'saved' : 'applied')) return false;
    if (minScore !== null && (match.matchData.score || 0) < minScore) return false;
    if (applyNowOnly && match.matchData.recommendedAction !== 'apply now') return false;
    if (workMode !== 'any' && match.remoteType !== workMode) return false;
    if (hasSalary && !match.salaryText) return false;
    return true;
  });

  const counters = {
    new: (matches || []).filter(m => m.matchData?.status === 'new' && m.curationStatus !== 'rejected').length,
    saved: (matches || []).filter(m => m.matchData?.status === 'saved').length,
    applied: (matches || []).filter(m => m.matchData?.status === 'applied').length,
    interviews: (matches || []).filter(m => m.matchData?.status === 'interview_scheduled').length,
    rejected: (matches || []).filter(m => m.matchData?.status === 'rejected').length,
    offers: (matches || []).filter(m => m.matchData?.status === 'offer').length,
    followUps: dueFollowUps.length,
  };


  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Career Dashboard</h1>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label={isRefreshing ? "Searching for jobs" : "Refresh Matches"}
          className="shrink-0 min-h-11 flex items-center gap-2 px-4 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
        >
          <RefreshCw className={isRefreshing ? "animate-spin" : ""} size={18} />
          <span>{isRefreshing ? "Searching..." : <>Refresh<span className="hidden sm:inline"> Matches</span></>}</span>
        </button>
      </div>
      <SourceHealthNotice message={sourceWarning} />
      <div className="mb-6">
        <div className="grid grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-3">
          {[
            { label: 'New Matches', count: counters.new, icon: BrainCircuit, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Saved', count: counters.saved, icon: Save, color: 'text-amber-700', bg: 'bg-amber-50' },
            { label: 'Applied', count: counters.applied, icon: Briefcase, color: 'text-indigo-600', bg: 'bg-indigo-50' },
            { label: 'Interviews', count: counters.interviews, icon: Clock, color: 'text-pink-700', bg: 'bg-pink-50' },
            { label: 'Follow Ups', count: counters.followUps, icon: MessageSquare, color: 'text-purple-600', bg: 'bg-purple-50' },
            { label: 'Rejected', count: counters.rejected, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
            { label: 'Offers', count: counters.offers, icon: Star, color: 'text-emerald-700', bg: 'bg-emerald-50' },
          ].map((c, i) => (
            <div key={i} className={`px-1.5 py-2.5 sm:p-4 flex flex-col items-center sm:items-start bg-white border border-gray-200/70 rounded-2xl ${i === 0 ? 'col-span-2 lg:col-span-1' : ''}`}>
              <div className={`hidden sm:flex w-9 h-9 ${c.bg} ${c.color} rounded-xl items-center justify-center mb-2`}>
                <c.icon size={18} />
              </div>
              <p className="text-xs sm:text-sm font-medium text-gray-600 whitespace-nowrap">{c.label}</p>
              <p className="text-xl sm:text-2xl font-bold text-gray-900">{c.count}</p>
            </div>
          ))}
        </div>
      </div>

      {unsavedChanges.length > 0 && (
        <div className="mb-8 p-6 bg-amber-50 border border-amber-100 rounded-3xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-white rounded-2xl text-amber-700 shadow-sm">
              <AlertCircle size={24} className="text-amber-700" />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-900 mb-1">Unsaved Tracker Changes ({unsavedChanges.length})</p>
              <p className="text-xs text-amber-700">Your job tracking choices are saved locally. Click to synchronize them to Cloud Firestore securely.</p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onSyncToCloud}
            disabled={isSyncing}
            className="px-6 py-3 bg-amber-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-amber-100 hover:bg-amber-700 transition-all active:scale-95 disabled:opacity-50 flex items-center space-x-2 shrink-0"
          >
            <Save size={16} />
            <span>{isSyncing ? "Syncing..." : "Sync Tracker with Cloud"}</span>
          </button>
        </div>
      )}

      {dueFollowUps.length > 0 && (
        <div className="mb-6 p-4 sm:p-5 bg-purple-50 border border-purple-100 rounded-3xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-white rounded-2xl text-purple-600 shadow-sm">
              <BellRing size={24} />
            </div>
            <div>
              <p className="text-sm font-bold text-purple-900 mb-1">Follow-ups Due</p>
              <p className="text-xs text-purple-700">You have {dueFollowUps.length} application{dueFollowUps.length > 1 ? 's' : ''} waiting for a follow-up.</p>
            </div>
          </div>
          <button 
            type="button"
            aria-pressed={reviewingFollowUps}
            onClick={() => onTabChange("followups")}
            className="px-6 py-3 bg-purple-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-purple-100 hover:bg-purple-700 transition-all active:scale-95"
          >
            Review Tracker
          </button>
        </div>
      )}

      {/* Phones switch between these two lists in the bottom menu. */}
      <div className="hidden md:inline-flex gap-1 p-1 mb-6 bg-gray-200/60 rounded-2xl">
        {([['search', 'Matching Search'], ['tracker', 'Application Tracker']] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            aria-pressed={isSearch === (id === 'search')}
            className={`min-h-11 px-5 rounded-xl text-sm font-semibold transition-colors ${isSearch === (id === 'search') ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-700 hover:text-gray-900'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 lg:grid-rows-[auto_1fr] gap-4 lg:gap-6">
        <div className={reviewingFollowUps ? 'hidden' : 'lg:col-start-1'}>
          {!reviewingFollowUps && <div className="bg-white border border-gray-200/70 rounded-2xl lg:rounded-3xl lg:p-5">
            <button type="button" aria-expanded={showFilters} aria-controls="dashboard-filters" onClick={() => setShowFilters(open => !open)}
              className="lg:hidden w-full min-h-12 px-4 flex items-center gap-2 text-sm font-semibold text-gray-800">
              <SlidersHorizontal size={18} aria-hidden="true" />
              Filters
              {activeFilters > 0 && <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-xs">{activeFilters} on</span>}
              <ChevronDown size={18} aria-hidden="true" className={`ml-auto transition-transform ${showFilters ? 'rotate-180' : ''}`} />
            </button>
            <h2 className="hidden lg:block font-bold text-gray-900 mb-4">Filters</h2>

            <div id="dashboard-filters" className={`lg:block max-lg:p-4 max-lg:pt-1 space-y-5 ${showFilters ? '' : 'hidden'}`}>
              <div className="space-y-3">
                <p className="text-sm font-semibold text-gray-700">Match Quality</p>
                <div className="flex flex-col gap-2">
                  <button 
                    type="button"
                    aria-pressed={minScore === 80}
                    onClick={() => setFilters(current => ({ ...current, minScore: current.minScore === 80 ? null : 80 }))}
                    className={`text-left min-h-11 px-4 rounded-xl text-sm font-semibold transition-colors ${minScore === 80 ? 'bg-indigo-600 text-white ' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}
                  >
                    Score &gt; 80
                  </button>
                  <button 
                    type="button"
                    aria-pressed={applyNowOnly}
                    onClick={() => setFilters(current => ({ ...current, applyNowOnly: !current.applyNowOnly }))}
                    className={`text-left min-h-11 px-4 rounded-xl text-sm font-semibold transition-colors ${applyNowOnly ? 'bg-emerald-700 text-white ' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}
                  >
                    Recommended: Apply Now
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <label htmlFor="dashboard-work-mode" className="text-sm font-semibold text-gray-700">Work Mode</label>
                <select id="dashboard-work-mode" 
                  value={workMode}
                  onChange={event => {
                    const workMode = event.target.value;
                    setFilters(current => ({ ...current, workMode }));
                  }}
                  className="w-full min-h-11 px-3 bg-gray-50 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-semibold text-sm text-gray-700"
                >
                  <option value="any">Any Mode</option>
                  <option value="remote">Fully Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="on-site">On-site</option>
                </select>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold text-gray-700">Extras</p>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 min-h-11 px-4 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-all">
                    <input type="checkbox" checked={hasSalary} onChange={() => setFilters(current => ({ ...current, hasSalary: !current.hasSalary }))} className="w-5 h-5 accent-indigo-600" />
                    <span className="text-sm font-semibold text-gray-700">Salary Disclosed</span>
                  </label>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold text-gray-700">Quick Views</p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    aria-pressed={statusOnly}
                    onClick={() => setFilters(current => ({ ...current, statusOnly: !current.statusOnly }))}
                    className={`text-left min-h-11 px-4 rounded-xl text-sm font-semibold transition-colors ${statusOnly ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
                  >
                    {isSearch ? 'Show Saved Only' : 'Show Applied Only'}
                  </button>
                </div>
              </div>

              <button 
                type="button"
                onClick={() => setFilters(defaultFilters)}
                className="w-full min-h-11 text-sm font-semibold text-indigo-700 hover:underline"
              >
                Clear All Filters
              </button>
            </div>
          </div>}
        </div>

        <div className="min-w-0 lg:col-span-3 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          {isSearch ? (
            <>
              <AddJobByUrl profile={profile} onAdded={onJobAdded} />
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-xl font-bold text-gray-900 tracking-tight">Active Matches</h2>
                <div className="text-sm font-medium text-gray-600">
                  {filteredMatches.length} {filteredMatches.length === 1 ? 'job' : 'jobs'}
                </div>
              </div>

              <div className="space-y-4">
                {filteredMatches.map((job) => (
                    <JobCard key={job.id} profile={profile} job={job} onUpdateStatus={onUpdateStatus} onUpdateDetails={onUpdateDetails} />
                  ))}
                {filteredMatches.length === 0 && (
                  <div className="px-6 py-14 text-center bg-white border border-gray-200/70 rounded-3xl">
                    <span className="mx-auto mb-4 w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Search size={28} aria-hidden="true" /></span>
                    <p className="text-lg text-gray-900 font-bold">{viewMatches.length ? 'No matches fit these filters' : 'No matches yet'}</p>
                    <p className="mt-1 text-gray-600">{viewMatches.length ? 'Clear the filters to see all your matches.' : 'Search now, or loosen your preferences if nothing turns up.'}</p>
                    <button type="button" disabled={isRefreshing} onClick={viewMatches.length ? () => setFilters(defaultFilters) : onRefresh}
                      className="mt-5 min-h-12 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-60">
                      {viewMatches.length ? 'Show all matches' : isRefreshing ? 'Searching...' : 'Search for jobs'}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 mb-4">
                <h2 className="text-xl font-bold text-gray-900 tracking-tight">{reviewingFollowUps ? 'Follow-ups Due' : 'In Progress'}</h2>
                <div role="status" className="text-sm font-medium text-gray-600">
                  {filteredMatches.length} {reviewingFollowUps ? 'due for follow-up' : filteredMatches.length === 1 ? 'active application' : 'active applications'}
                </div>
              </div>
              {reviewingFollowUps && (
                <button type="button" onClick={() => onTabChange("tracker")} className="mb-4 min-h-11 rounded-xl border border-indigo-200 px-4 text-sm font-bold text-indigo-700 focus-visible:outline-indigo-600">
                  Return to tracker filters
                </button>
              )}

              <div className="space-y-4">
                {filteredMatches.map((job) => (
                  <JobCard key={job.id} profile={profile} job={job} onUpdateStatus={onUpdateStatus} onUpdateDetails={onUpdateDetails} isTracker />
                ))}
                {filteredMatches.length === 0 && (
                  <div className="px-6 py-14 text-center bg-white border border-gray-200/70 rounded-3xl">
                    <span className="mx-auto mb-4 w-16 h-16 rounded-3xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><Briefcase size={28} aria-hidden="true" /></span>
                    <p className="text-lg text-gray-900 font-bold">{reviewingFollowUps ? 'No follow-ups due' : viewMatches.length ? 'No applications match your filters' : 'No applications tracked yet'}</p>
                    {!viewMatches.length && !reviewingFollowUps && <>
                      <p className="mt-1 text-gray-600">When you apply for a job, tap Mark Applied on it. It then shows up here with its dates and your notes.</p>
                      <button type="button" onClick={() => onTabChange('search')} className="mt-5 min-h-12 px-6 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">See my matches</button>
                    </>}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <section aria-labelledby="dashboard-profile" className="lg:col-start-1 self-start p-5 bg-white border border-gray-200/70 rounded-3xl">
          <h2 id="dashboard-profile" className="font-bold text-gray-900">Your profile</h2>
          <p className="mt-2 text-sm text-gray-600">Level: <span className="font-medium text-gray-900 capitalize">{profile.seniority}</span></p>
          <ul aria-label="Your skills" className="mt-3 flex flex-wrap gap-2">
            {profile.skills.slice(0, 8).map((s, i) => (
              <li key={i} className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded-lg text-sm">{s}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
};

export const ProfileRecoveryNotice=({busy,error,onReload}:{busy:boolean;error:string|null;onReload:()=>void})=><section aria-label="Saved profile recovery" className="max-w-2xl mx-auto p-6 border border-amber-300 rounded-2xl">
  <p role="status">Profile save needs verification. Your draft is kept. Reload saved profile before processing or saving again; review the stored version before continuing.</p>
  {error&&<p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={onReload} className="underline min-h-12 px-3 py-3">{busy?'Loading saved profile...':'Reload saved profile'}</button>
</section>;

export const AuthEntryNotice=({error,busy,onReload}:{error:string|null;busy:boolean;onReload:()=>void})=>!busy&&!error?null:<section aria-label="Sign-in status" className="max-w-2xl mx-auto px-6 py-4">
  {busy&&<p role="status">Complete Google sign-in in its window. Your account will appear after verification.</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={onReload} className="underline min-h-12 px-3 py-3">Reload sign-in verification</button></div>}
</section>;

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<"hero" | "input" | "preferences" | "dashboard" | "admin">("hero");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [matches, setMatches] = useState<(JobPosting & { matchData: any })[]>([]);
  const [isMatching, setIsMatching] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginBusy,setLoginBusy]=useState(false);
  const [guestBusy,setGuestBusy]=useState(false);
  const signingIn=loginBusy||guestBusy;
  const [leavingGuest,setLeavingGuest]=useState(false);
  const [accountDeleted,setAccountDeleted]=useState(false);
  const [authError,setAuthError]=useState<string|null>(null);
  const loginAttempt=React.useRef<ReturnType<typeof createLoginAttempt>|null>(null);
  loginAttempt.current ??= createLoginAttempt(signInWithGoogle,{busy:setLoginBusy,error:setAuthError});
  const guestAttempt=React.useRef<ReturnType<typeof createLoginAttempt>|null>(null);
  guestAttempt.current ??= createLoginAttempt(signInAsGuest,{busy:setGuestBusy,error:setAuthError},verifiedGuestReceipt,GUEST_LOGIN_ERROR);
  const cancelSignIn=()=>{loginAttempt.current!.invalidate();guestAttempt.current!.invalidate();setLoginBusy(false);setGuestBusy(false);};
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>("search");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [skippedJob, setSkippedJob] = useState<{ text: string; undo?: () => Promise<void> } | null>(null);
  const [legalPage, setLegalPage] = useState<"terms" | "imprint" | null>(null);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showBetaFeedback, setShowBetaFeedback] = useState(false);
  
  const accountGeneration=React.useRef(0);
  const parseOwner=React.useRef<CvOperation|null>(null);
  // Request guards
  const [isParsingCv, setIsParsingCv] = useState(false);
  const [hasParsedCv, setHasParsedCv] = useState(false);
  const [lastParsedText, setLastParsedText] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isFetchingJobs, setIsFetchingJobs] = useState(false);
  const [sourceWarning, setSourceWarning] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [hasFetchedJobs, setHasFetchedJobs] = useState(false);
  
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingPreferences, setIsSavingPreferences] = useState(false);
  const profilePersistence=React.useRef(createProfilePersistence());
  const [profileRecovery,setProfileRecovery]=useState(false);
  const [profileRecovering,setProfileRecovering]=useState(false);
  const profileRecoveryBusy=React.useRef(false);
  const [profileRecoveryError,setProfileRecoveryError]=useState<string|null>(null);
  const profileWriteGuard=React.useRef(createProfileWriteGuard());
  const [isSavingJobStatus, setIsSavingJobStatus] = useState(false);
  const [isSavingNotes, setIsSavingNotes] = useState(false);

  const failAuthVerification=()=>{
    accountGeneration.current++;profileWriteGuard.current.invalidate();cancelSignIn();
    setIsAdminUser(false);setUser(null);setProfile(null);setMatches([]);setSourceWarning(null);setRestoreError(null);setHasParsedCv(false);setHasFetchedJobs(false);setLastParsedText(null);setParseError(null);setView('hero');
    setAuthLoading(false);setIsLoading(false);setAuthError('Your sign-in could not be verified. Private results are hidden. Reload to try again.');
  };
  useEffect(() => {
    let unsubscribe = () => {};
    let generation = 0;
    try {
      unsubscribe = onAuthStateChanged(
        auth, 
        async (u) => {
          const current = ++generation;
          accountGeneration.current++;parseOwner.current=null;setIsParsingCv(false);profileWriteGuard.current.invalidate();refreshBusy.current=false;setIsFetchingJobs(false);setIsSavingProfile(false);setIsSavingPreferences(false);
          setAuthError(null);setProfileRecovery(u?profilePersistence.current.required(u.uid):false);setProfileRecovering(false);profileRecoveryBusy.current=false;setProfileRecoveryError(null);
          setUser(u);
          setProfile(null);
          setMatches([]);
          setSourceWarning(null);
          setRestoreError(null);
          setSearchError(null);
          setSkippedJob(null);
          setDashboardTab("search");
          setHasFetchedJobs(false);
          setHasParsedCv(false);
          
          if (u) {
            setIsLoading(true);
            try {
              const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> => {
                return Promise.race([
                  promise,
                  new Promise<never>((_, reject) => 
                    setTimeout(() => reject(new Error(`Timeout: ${label}`)), timeoutMs)
                  )
                ]);
              };

              const snapshot=await loadAccountSnapshot(u.uid,
                ()=>withTimeout(getDocFromServer(doc(db,'profiles',u.uid)),6000,'Fetch saved profile'),
                ()=>loadSavedPages(u.uid,async (after,readLimit)=>{
                  const matchesSnap=await withTimeout(getDocsFromServer(query(collection(db,'matches'),where('userId','==',u.uid),orderBy(documentId()),...(after?[startAfter(after)]:[]),limit(readLimit))),6000,'Fetch matched jobs');
                  requireServerSnapshot(matchesSnap);return matchesSnap.docs.map(snapshot=>({key:snapshot.id,value:snapshot.data() as JobMatch}));
                },async ids=>{
                  const jobsSnap=await withTimeout(getDocsFromServer(query(collection(db,'jobs'),where(documentId(),'in',ids))),6000,'Fetch saved listings');
                  requireServerSnapshot(jobsSnap);return jobsSnap.docs.map(snapshot=>({...snapshot.data(),id:snapshot.id} as JobPosting));
                },()=>current===generation),()=>current===generation);
              if(current!==generation)return;
              if(snapshot.kind==='missing'){setView('input');}
              else{
                const profileData=snapshot.profile,restored=snapshot.results;
                // Publish profile and matches only after the full validated read.
                setProfile(profileData);setHasParsedCv(true);setMatches(restored.matches);
                setSourceWarning([restored.warning,!profileData.hasFetchedJobs&&restored.matches.length?PREFERENCE_REFRESH_NOTICE:null].filter(Boolean).join(' ')||null);
                if(profileData.hasFetchedJobs||restored.matches.length>0||restored.warning){setHasFetchedJobs(true);setView('dashboard');}
                else{setView('preferences');}
              }
            } catch (err: any) {
              if (current !== generation) return;
              console.error("Error loading user data from Firestore on mount/login:", err);
              setProfile(null);setMatches([]);setHasParsedCv(false);setHasFetchedJobs(false);
              setRestoreError(err instanceof LegacyProfileError||err?.message===SAVED_HISTORY_LIMIT_ERROR?err.message:ACCOUNT_RESTORE_ERROR);
              setView("dashboard");
            } finally {
              if (current === generation) {
              setIsLoading(false);
              setAuthLoading(false);
              }
            }
          } else {
            setAuthLoading(false);
            setIsLoading(false);
          }
        },
        (error) => {
          console.warn("Firebase onAuthStateChanged error (e.g. invalid API key):", error);
          generation++;failAuthVerification();
        }
      );
    } catch (err) {
      console.warn("Failed to subscribe to auth state:", err);
      generation++;failAuthVerification();
    }

    return () => { generation++;loginAttempt.current!.invalidate();guestAttempt.current!.invalidate();unsubscribe(); };
  }, []);

  useEffect(() => {
    // Safety fallback timeout to prevent infinite spinner if onAuthStateChanged is completely blocked in sandboxed/iframe auth environments
    if (!authLoading || user) return;
    
    const safetyTimer = setTimeout(() => {
      if (authLoading) {
        console.warn("Safety timeout triggered: Firebase Auth state took too long to resolve. Force-releasing loading spinner.");
        setAuthLoading(false);
        setIsLoading(false);
      }
    }, 5000); // 5 seconds safety timeout
    return () => clearTimeout(safetyTimer);
  }, [authLoading,user]);

  useEffect(() => {
    if (!authLoading) {
      if (user) {
        if (view === "hero") {
          setView(profile ? "dashboard" : "input");
        }
      } else {
        if (view !== "hero") {
          setView("hero");
        }
      }
    }
  }, [user, authLoading, view]);

  // Every screen starts at its top, not where the last one was scrolled to.
  useEffect(() => { window.scrollTo(0, 0); }, [view, dashboardTab]);

  useEffect(() => {
    if (!skippedJob) return;
    const timer = setTimeout(() => setSkippedJob(null), 8000);
    return () => clearTimeout(timer);
  }, [skippedJob]);

  // Admin rights live in the admins collection. The database rules check them again on every read and write.
  useEffect(() => {
    setIsAdminUser(false);
    if (!user || user.isAnonymous) return;
    let current = true;
    getDocFromServer(doc(db, "admins", user.uid))
      .then(entry => { if (current) setIsAdminUser(entry.exists()); })
      .catch(error => console.warn("Admin access could not be checked:", error));
    return () => { current = false; };
  }, [user]);

  const handleLogin = () => { setAccountDeleted(false); return loginAttempt.current!.run(); };
  const handleGuestLogin = () => { setAccountDeleted(false); return guestAttempt.current!.run(); };

  const handleLogout = async () => {
    cancelSignIn();
    try {
      await auth.signOut();
      setUser(null);
      setProfile(null);
      setMatches([]);
      setSourceWarning(null);
      setHasParsedCv(false);
      setLastParsedText(null);
      setParseError(null);
      setHasFetchedJobs(false);
      setView("hero");
    } catch (e) {
      console.error("Logout error", e);
    }
  };

  const handleDeleteEverything = async () => {
    const current = auth.currentUser;
    if (!current) throw Error("Sign in again before deleting your account.");
    await requestAccountDeletion(current);
    if (auth.currentUser?.uid === current.uid) await handleLogout();
    setShowPrivacy(false);
    setLeavingGuest(false);
    setAccountDeleted(true);
  };

  const handleCVTextChange = () => {
    if (hasParsedCv) {
      setHasParsedCv(false);
      setProfile(null);
      setParseError(null);
      setMatches([]);
      setHasFetchedJobs(false);
    }
  };

  const readConfirmedProfile=async(uid:string)=>{
    const snapshot=await getDocFromServer(doc(db,'profiles',uid));
    if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)throw Error('Saved profile is not yet confirmed by the server.');
    return snapshot.exists()?snapshot.data():null;
  };
  const reloadSavedProfile=async()=>{
    if(!user?.uid||profileRecoveryBusy.current)return;profileRecoveryBusy.current=true;const uid=user.uid,generation=accountGeneration.current;setProfileRecovering(true);setProfileRecoveryError(null);
    try{
      const saved=await profilePersistence.current.recover(uid,()=>readConfirmedProfile(uid),()=>generation===accountGeneration.current);
      if(generation!==accountGeneration.current)return;
      setProfileRecovery(false);setParseError(null);
      if(saved){setProfile(saved);setHasParsedCv(true);setHasFetchedJobs(!!saved.hasFetchedJobs);setView('preferences');setSourceWarning('Saved profile reloaded. Review your preferences before starting a new search.');}
      else{setProfile(null);setHasParsedCv(false);setHasFetchedJobs(false);setView('input');}
    }catch(error){if(generation===accountGeneration.current)setProfileRecoveryError(error instanceof Error?error.message:PROFILE_RECOVERY);}
    finally{if(generation===accountGeneration.current){profileRecoveryBusy.current=false;setProfileRecovering(false);}}
  };
  // Profile saves require a server snapshot before the UI confirms persistence.
  const saveParsedProfile = async (profileData:UserProfile,generation=accountGeneration.current,check:()=>void=()=>{})=>{
    check();if(!user?.uid||profileData.userId!==user.uid||generation!==accountGeneration.current)throw Error('Reload your own profile before saving.');
    const uid=user.uid,operation=profileWriteGuard.current.begin();setIsSavingProfile(true);
    const current=()=>{try{check();return operation.current()&&generation===accountGeneration.current;}catch{return false;}};
    try{
      setProfileRecovery(true);
      const confirmed=await profilePersistence.current.save(uid,profileData,p=>setDoc(doc(db,'profiles',uid),p,{merge:true}),()=>readConfirmedProfile(uid),current);
      if(!current())throw Error(PROFILE_RECOVERY);
      setProfileRecovery(false);setProfile(confirmed);setHasParsedCv(true);trackEvent(uid,'profile_parsed_saved',{email:confirmed.email});
    }finally{if(generation===accountGeneration.current)setProfileRecovery(profilePersistence.current.required(uid));if(operation.current())setIsSavingProfile(false);operation.finish();}
  };

  const savePreferences = async (updatedProfile:UserProfile) => {
    if(!user?.uid)throw Error("Sign in before saving preferences.");
    if(profilePersistence.current.required(user.uid))throw Error(PROFILE_RECOVERY);
    const uid=user.uid,generation=accountGeneration.current,operation=profileWriteGuard.current.begin();setIsSavingPreferences(true);
    try{
      const saved=await commitPreferenceEdit({userId:uid,input:updatedProfile,isCurrent:()=>operation.current()&&generation===accountGeneration.current,
        transact:apply=>runTransaction(db,async tx=>{
          const ref=doc(db,"profiles",uid),snapshot=await tx.get(ref);
          const {patch,profile}=apply(snapshot.exists()?snapshot.data():undefined);tx.update(ref,patch);return profile;
        })});
      setProfile(saved);setHasFetchedJobs(false);setSourceWarning(PREFERENCE_REFRESH_NOTICE);
      trackEvent(uid,"profile_preferences_saved",{targetCountry:saved.targetCountry});
    }finally{if(operation.current())setIsSavingPreferences(false);operation.finish();}
  };

  const pendingApplicationEdits=React.useRef(new Set<string>());
  const saveApplicationEdit = async (jobId:string,details:unknown,baseline?:Record<string,string>) => {
    if(!user?.uid)throw Error("Sign in before saving application details.");
    const uid=user.uid,generation=accountGeneration.current,key=`${uid}_${jobId}`;
    if(pendingApplicationEdits.current.has(key))throw Error("An application save is already in progress. Please wait.");
    pendingApplicationEdits.current.add(key);
    try{
      const patch=await commitApplicationEdit({userId:uid,jobId,details,baseline,isCurrent:()=>generation===accountGeneration.current&&auth.currentUser?.uid===uid,
        transact:makePatch=>runTransaction(db,async tx=>{
          const ref=doc(db,"matches",key),snapshot=await tx.get(ref);
          const patch=makePatch(snapshot.exists()?snapshot.data():undefined);
          tx.update(ref,patch);
          return patch;
        })});
      if(generation!==accountGeneration.current)throw Error("Account changed. Reload your own results before saving.");
      setMatches(previous=>previous.map(m=>m.id===jobId?{...m,matchData:{...m.matchData,...patch}}:m));
    }finally{pendingApplicationEdits.current.delete(key);}
  };
  const saveJobStatus = async (jobId: string, status: JobMatch['status'], baseline: ReturnType<typeof applicationBaseline>) => {
    await saveApplicationEdit(jobId, {status}, baseline);
    if (status !== 'skipped') return;
    const title = matches.find(match => match.id === jobId)?.title;
    setSkippedJob({
      text: `Skipped ${title ?? 'this job'}`,
      undo: async () => {
        try {
          await saveApplicationEdit(jobId, {status: baseline.status || 'new'}, {...baseline, status});
          setSkippedJob(null);
        } catch (error) {
          console.error("Undo failed:", error);
          setSkippedJob({ text: "We couldn't bring this job back. Reload the page and try again." });
        }
      },
    });
  };
  const saveApplicationNotes=(jobId:string,details:unknown,baseline?:Record<string,string>)=>saveApplicationEdit(jobId,details,baseline);

  const handleParseCV = async (text:string,privacy:UserProfile['privacySettings'],operation:CvOperation) => {
    operation.check();
    if(user?.uid&&profilePersistence.current.required(user.uid)){setProfileRecovery(true);throw Error(PROFILE_RECOVERY);}
    if(parseOwner.current?.current())throw Error('CV processing is already in progress. Please wait.');
    if(!user?.uid)throw Error('Sign in before processing your CV.');
    cvText(text);if(!privacy.cvProcessingConsent)throw Error('Please agree to CV processing.');
    if(hasParsedCv&&text===lastParsedText&&JSON.stringify(privacy)===JSON.stringify(profile?.privacySettings)){setView('preferences');return;}
    const generation=accountGeneration.current,uid=user.uid;parseOwner.current=operation;
    const current=()=>parseOwner.current===operation&&operation.current()&&generation===accountGeneration.current;
    const check=()=>{operation.check();if(!current())throw Error('Account or CV request changed. Reload your profile before retrying.');};
    const cancelled=()=>{if(parseOwner.current===operation){parseOwner.current=null;setIsParsingCv(false);}};
    operation.signal.addEventListener('abort',cancelled,{once:true});
    try{
      setIsParsingCv(true);setParseError(null);
      const headers=await cvRequestHeaders(user,operation,()=>current()&&auth.currentUser?.uid===uid);
      const receipt=await readCvReceipt('/api/parse-cv',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({userId:uid,cvText:text,processingConsent:privacy.cvProcessingConsent})},operation);
      check();const data=parsedCv(receipt);check();
      const newProfile={...data,userId:uid,privacySettings:privacy,hasFetchedJobs:false,updatedAt:new Date().toISOString()};
      await saveParsedProfile(newProfile,generation,check);check();
      setLastParsedText(text);trackEvent(uid,'cv_upload',{confidence:data.parsingConfidence});setView('preferences');
    }catch(error){if(current())setParseError(error instanceof Error?error.message:'CV processing was not confirmed.');throw error;}
    finally{operation.signal.removeEventListener('abort',cancelled);if(current())setIsParsingCv(false);if(parseOwner.current===operation)parseOwner.current=null;}
  };

  const handleSavePreferences = async (updatedProfile: UserProfile) => {
    await savePreferences(updatedProfile);
  };

  const refreshBusy=React.useRef(false);
  const handleFetchJobs = async () => {
    if (refreshBusy.current || isFetchingJobs) return;
    if (!user || !profile) return;
    if(profilePersistence.current.required(user.uid)){setProfileRecovery(true);return;}
    const generation=accountGeneration.current;let operation:ReturnType<ReturnType<typeof createProfileWriteGuard>["begin"]>|undefined;

    try {
      operation=profileWriteGuard.current.begin();refreshBusy.current=true;
      setIsFetchingJobs(true);
      setSourceWarning(null);
      setSearchError(null);

      const request = await refreshRequest(user,profile,()=>generation===accountGeneration.current&&!!operation?.current());
      const response = await fetch("/api/fetch-live-jobs", request);
      if(response.status===401)throw Error("Your session could not be verified. Sign in again to refresh results.");
      if(response.status===403)throw Error("This profile belongs to another account. Reload your own profile.");
      if(response.status===429)throw Error("The daily refresh limit has been reached. Your saved results have not changed. Try again after midnight UTC.");
      if(response.status===503)throw Error("Live refresh is unavailable. Your saved results have not changed. Please try again later.");

      const { matches: realJobsAndMatches, warning } = await readJobRefresh(response,{userId:user.uid});

      if(generation!==accountGeneration.current||!operation?.current())return;
      const updatedProfile = {
        ...profile,
        hasFetchedJobs: true,
        updatedAt: new Date().toISOString()
      };
      
      await updateDoc(doc(db, "profiles", user.uid), {hasFetchedJobs:true,updatedAt:updatedProfile.updatedAt});
      if(generation!==accountGeneration.current||!operation?.current())return;
      setProfile(updatedProfile);

      setMatches(previous => keepTrackedResults(previous, realJobsAndMatches));
      setSourceWarning(warning);
      setHasFetchedJobs(true);
      setView("dashboard");

      trackEvent(user.uid, "jobs_generated", { count: realJobsAndMatches.length });
    } catch (err: any) {
      console.error("Fetch jobs error", err);
      if(generation===accountGeneration.current)setSearchError(err.message || "Something went wrong while searching. Please try again.");
    } finally {
      if(operation?.current()){refreshBusy.current=false;setIsFetchingJobs(false);}operation?.finish();
    }
  };

  const handleApplyPreferences = async (updatedProfile: UserProfile) => {
    await savePreferences(updatedProfile);
  };

  const handleRefreshMatches = () => {
    if (profile) {
      handleFetchJobs();
    }
  };

  const [unsavedChanges, setUnsavedChanges] = useState<string[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleUpdateDetails = (jobId: string, details: any,baseline?:Record<string,string>) => {
    return saveApplicationNotes(jobId, details,baseline);
  };

  const handleJobAdded = (job: JobPosting & { matchData: any }) => {
    setMatches(previous => [job, ...previous.filter(m => m.id !== job.id)]);
  };

  const handleSyncToCloud = async () => {
    // Kept as compatibility helper, no-op since saves are immediate
  };

  const handlePrivacySave = async(input:UserProfile['privacySettings'],baseline:UserProfile['privacySettings'])=>{
    const uid=user?.uid,generation=accountGeneration.current;
    if(!uid||!profile||profile.userId!==uid||profileRecovery)throw Error(PRIVACY_SAVE_ERROR);
    const operation=profileWriteGuard.current.begin(),current=()=>operation.current()&&generation===accountGeneration.current&&auth.currentUser?.uid===uid;
    setProfileRecovery(true);
    try{
      const confirmed=await commitPrivacySave({uid,input,baseline,current,
        transact:apply=>runTransaction(db,async transaction=>{const ref=doc(db,'profiles',uid),snapshot=await transaction.get(ref);const patch=apply(snapshot.exists()?snapshot.data():null);if(patch)transaction.update(ref,patch);}),
        read:()=>readConfirmedProfile(uid)});
      if(!current())throw Error(PRIVACY_SAVE_ERROR);
      setProfile(confirmed);setProfileRecovery(false);
    }catch{throw Error(PRIVACY_SAVE_ERROR);}finally{operation.finish();}
  };

  if (isLoading || authLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <Loader2 className="animate-spin text-indigo-600 mx-auto mb-4" size={40} />
        <p className="text-gray-600 font-medium">Loading DACH Matcher...</p>
      </div>
    </div>
  );

  const navigation = user && profile && !restoreError ? {
    current: ({
      dashboard: dashboardTab === "search" ? "jobs" : "applications", preferences: "preferences", input: "cv", admin: null, hero: null,
    } as const)[view],
    onNavigate: (to: Destination) => {
      if (to === "jobs" || to === "applications") {
        setDashboardTab(to === "jobs" ? "search" : "tracker");
        setView("dashboard");
      } else {
        setView(to === "cv" ? "input" : "preferences");
      }
    },
  } : undefined;

  return (
    <div className="min-h-dvh flex flex-col bg-gray-50 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <Header
        user={user}
        isAdmin={isAdminUser}
        inAdmin={view === "admin"}
        onToggleAdmin={() => setView(view === "admin" ? "hero" : "admin")}
        onHome={() => { setDashboardTab("search"); setView("hero"); }}
        onLogin={handleLogin}
        onLogout={() => user?.isAnonymous ? setLeavingGuest(true) : handleLogout()}
        loginBusy={signingIn}
        navigation={navigation}
      />

      <main className="flex-1">
        {user&&profileRecovery&&<ProfileRecoveryNotice busy={profileRecovering} error={profileRecoveryError} onReload={reloadSavedProfile}/>}
        <AuthEntryNotice error={authError} busy={loginBusy} onReload={()=>window.location.reload()}/>
        {accountDeleted && !user && <p role="status" className="max-w-2xl mx-auto mt-6 p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-center">Your account and data were deleted.</p>}
        {restoreError && (
          <div role="alert" className="max-w-2xl mx-auto my-8 p-6 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950">
            <p>{restoreError}</p>
            <button onClick={() => window.location.reload()} className="mt-4 px-6 py-3 rounded-xl bg-indigo-700 text-white font-bold">Reload saved results</button>
          </div>
        )}
        {searchError && user && (
          <div role="alert" className="max-w-6xl mx-auto mt-4 px-4 sm:px-6">
            <div className="flex items-start gap-3 p-4 rounded-2xl border border-amber-300 bg-amber-50 text-sm text-amber-950">
              <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
              <p className="flex-1">{searchError}</p>
              <button type="button" onClick={() => setSearchError(null)} aria-label="Dismiss" className="-m-2 min-w-11 min-h-11 flex items-center justify-center rounded-xl hover:bg-amber-100"><X size={18} aria-hidden="true" /></button>
            </div>
          </div>
        )}
        <AnimatePresence mode="wait">
          {view === "admin" && isAdminUser && (
            <motion.div 
              key="admin" 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
            >
              <React.Suspense fallback={null}><AdminDashboard /></React.Suspense>
            </motion.div>
          )}

          {view === "hero" && (
            <motion.div key="hero" exit={{ opacity: 0, y: -20 }}>
              {!user && <Landing onLogin={handleLogin} onGuestLogin={handleGuestLogin} loginBusy={loginBusy} guestBusy={guestBusy} />}
            </motion.div>
          )}

          {view === "input" && (
            <motion.div 
              key={`input:${user?.uid||"signed-out"}`} 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="py-5 sm:py-10 px-4 sm:px-6"
            >
              <CVInput parseBlocked={profileRecovery} onParse={handleParseCV} onTextChange={handleCVTextChange} />
            </motion.div>
          )}

          {view === "preferences" && profile && (
            <motion.div 
              key="preferences" 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="py-5 sm:py-10 px-4 sm:px-6"
            >
              {isFetchingJobs ? (
                <div role="status" className="max-w-3xl mx-auto">
                  <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Searching for your jobs...</h1>
                  <p className="mt-1 text-gray-600">We are reading company career pages and comparing each job with your CV. This can take a minute.</p>
                  <div aria-hidden="true" className="mt-6 space-y-4">
                    {[0, 1, 2].map(i => (
                      <div key={i} className="p-5 bg-white border border-gray-200/70 rounded-3xl animate-pulse">
                        <div className="flex justify-between gap-4">
                          <div className="flex-1 space-y-3"><div className="h-4 w-1/3 rounded-lg bg-gray-200" /><div className="h-6 w-2/3 rounded-lg bg-gray-200" /></div>
                          <div className="w-16 h-14 rounded-2xl bg-indigo-100" />
                        </div>
                        <div className="mt-5 h-4 w-full rounded-lg bg-gray-100" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <React.Fragment key={user?.uid}><PreferencesForm profile={profile} onSave={handleApplyPreferences} onFindJobs={handleFetchJobs} setView={setView} /></React.Fragment>
              )}
            </motion.div>
          )}

          {view === "dashboard" && profile && !restoreError && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="py-5 sm:py-10"
            >
              <Dashboard 
                profile={profile} 
                matches={matches} 
                isRefreshing={isFetchingJobs}
                sourceWarning={sourceWarning}
                onRefresh={handleRefreshMatches}
                onUpdateStatus={saveJobStatus} 
                onUpdateDetails={handleUpdateDetails} 
                onJobAdded={handleJobAdded}
                unsavedChanges={unsavedChanges}
                onSyncToCloud={handleSyncToCloud}
                isSyncing={isSyncing}
                tab={dashboardTab}
                onTabChange={setDashboardTab}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className={`mt-8 border-t border-gray-200/70 bg-white ${navigation ? 'max-md:pb-16' : ''}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-1 text-sm text-gray-600">
          <p>© 2026 DACH Matcher</p>
          <div className="flex flex-wrap items-center justify-center gap-x-1">
            <button type="button" onClick={() => setShowPrivacy(true)} className="min-h-11 px-3 hover:text-indigo-700">GDPR & Privacy</button>
            <button type="button" onClick={() => setLegalPage("terms")} className="min-h-11 px-3 hover:text-indigo-700">Terms</button>
            {hasImprint && <button type="button" onClick={() => setLegalPage("imprint")} className="min-h-11 px-3 hover:text-indigo-700">Imprint</button>}
            {user && <button type="button" onClick={() => setShowBetaFeedback(true)} className="min-h-11 px-3 hover:text-indigo-700">Feedback</button>}
          </div>
        </div>
      </footer>

      {navigation && <BottomNavigation {...navigation} />}
      <div aria-live="polite" className="fixed inset-x-0 bottom-20 md:bottom-6 z-50 px-4 flex justify-center pointer-events-none">
        {skippedJob && (
          <div className="pointer-events-auto max-w-md flex items-center gap-2 pl-5 pr-2 py-1.5 rounded-2xl bg-gray-900 text-white text-sm shadow-xl">
            <span className="py-2 line-clamp-2">{skippedJob.text}</span>
            {skippedJob.undo && <button type="button" onClick={() => void skippedJob.undo!()} className="shrink-0 min-h-11 px-4 rounded-xl font-semibold text-indigo-200 hover:bg-white/10">Undo</button>}
          </div>
        )}
      </div>

      {showPrivacy && (
        <div key={`${user?.uid||'signed-out'}:${profile?.userId||'no-profile'}`}><PrivacyModal 
          profile={profile}
          onUpdate={handlePrivacySave}
          onDelete={user ? handleDeleteEverything : undefined}
          isGuest={!!user?.isAnonymous}
          onClose={() => setShowPrivacy(false)}
        /></div>
      )}
      {leavingGuest && user?.isAnonymous && <LeaveGuestDialog onLeave={handleDeleteEverything} onCancel={() => setLeavingGuest(false)} />}
      <React.Suspense fallback={null}>
        {legalPage && <LegalInfo page={legalPage} onClose={() => setLegalPage(null)} />}
        {showBetaFeedback && user && <BetaFeedback key={user.uid} userId={user.uid} onClose={() => setShowBetaFeedback(false)} />}
      </React.Suspense>
    </div>
  );
}
