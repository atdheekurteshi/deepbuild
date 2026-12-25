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
import {createLoginAttempt} from "./lib/loginAttempt";
import { auth, signInWithGoogle, db } from "./lib/firebase";
import { UserProfile, JobPosting, JobMatch, SystemFeedback, CompanySource, AppSettings } from "./types";
import { 
  Search, 
  FileText, 
  Briefcase, 
  CheckCircle, 
  ChevronRight, 
  LogOut, 
  Globe, 
  Plus,
  X,
  BrainCircuit,
  Loader2,
  Table as TableIcon,
  Save,
  Clock,
  XCircle,
  Award,
  Archive,
  ChevronDown,
  Calendar,
  MessageSquare,
  Edit3,
  BarChart3,
  Star,
  Shield,
  Trash2,
  Info,
  CheckCircle2,
  ThumbsDown,
  Filter,
  Eye,
  Settings,
  User as UserIcon,
  Activity,
  AlertCircle,
  Upload,
  BellRing,
  ChevronLeft,
  LayoutDashboard,
  FileEdit,
  Users,
  Sparkles,
  DollarSign,
  Send,
  FileCheck,
  Plane,
  Copy,
  Check,
  BookOpen,
  Target,
  TrendingUp,
  Compass,
  HelpCircle,
  Lightbulb
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { 
  collection, 
  query, 
  where, 
  getDocs,
  getDocsFromServer, 
  doc, 
  getDoc,
  getDocFromServer, 
  setDoc,
  addDoc,
  updateDoc, 
  deleteDoc,
  orderBy,
  limit,
  documentId,
  startAfter,
  runTransaction,
} from "firebase/firestore";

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

const BetaFeedbackModal = ({ userId, onClose }: { userId: string, onClose: () => void }) => {
  const [data, setData] = useState({
    relevantRatio: "some",
    linksReal: true,
    applyCount: 0,
    wouldPay: false,
    targetPrice: "",
    missingFeatures: ""
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await addDoc(collection(db, "beta_feedback"), {
        ...data,
        userId,
        createdAt: new Date().toISOString()
      });
      await trackEvent(userId, "feedback_submitted");
      alert("Thank you for your feedback! It helps us improve for everyone.");
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-md z-[100] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[3rem] w-full max-w-xl overflow-hidden shadow-2xl p-10 space-y-8"
      >
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600 mx-auto mb-4">
            <Award size={32} />
          </div>
          <h3 className="text-2xl font-bold text-gray-900">Beta Validation</h3>
          <p className="text-sm text-gray-500">How can we make this better for your job search?</p>
        </div>

        <div className="space-y-6">
          <div className="space-y-3">
            <label className="text-xs font-black uppercase text-gray-400">Were the jobs relevant to your profile?</label>
            <div className="grid grid-cols-3 gap-3">
              {['mostly', 'some', 'none'].map(v => (
                <button
                  key={v}
                  onClick={() => setData({...data, relevantRatio: v})}
                  className={`py-3 rounded-2xl font-bold text-sm transition-all border ${data.relevantRatio === v ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-gray-50 text-gray-500 border-gray-100 hover:bg-gray-100'}`}
                >
                  {v.charAt(0).toUpperCase() + v.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-2xl border border-gray-100">
            <span className="text-sm font-bold text-gray-700">Were the apply links real/active?</span>
            <input 
              type="checkbox" 
              checked={data.linksReal}
              onChange={(e) => setData({...data, linksReal: e.target.checked})}
              className="w-6 h-6 text-indigo-600 rounded-lg"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-700">How many of these will you apply to?</label>
            <input 
              type="number" 
              value={data.applyCount}
              onChange={(e) => setData({...data, applyCount: Number(e.target.value)})}
              className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl font-bold"
              min="0"
            />
          </div>

          <div className="space-y-3">
            <label className="text-sm font-bold text-gray-700">Would you pay for this matching service?</label>
            <div className="flex items-center space-x-4">
              <button 
                onClick={() => setData({...data, wouldPay: true})}
                className={`flex-1 py-3 rounded-2xl font-bold text-sm border ${data.wouldPay ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-500'}`}
              >Yes</button>
              <button 
                onClick={() => setData({...data, wouldPay: false})}
                className={`flex-1 py-3 rounded-2xl font-bold text-sm border ${!data.wouldPay ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-500'}`}
              >No</button>
            </div>
            {data.wouldPay && (
              <input 
                placeholder="What price feels fair? (e.g. €20/month or €5 per success)"
                value={data.targetPrice}
                onChange={(e) => setData({...data, targetPrice: e.target.value})}
                className="w-full p-4 bg-indigo-50/30 border border-indigo-100 rounded-2xl text-sm italic"
              />
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-gray-700">What was missing? (Feature requests)</label>
            <textarea 
              rows={3}
              value={data.missingFeatures}
              onChange={(e) => setData({...data, missingFeatures: e.target.value})}
              className="w-full p-4 bg-gray-50 border border-gray-100 rounded-2xl text-sm resize-none"
              placeholder="e.g. Browser extension, automated follow-up emails..."
            />
          </div>
        </div>

        <div className="flex space-x-4 pt-4">
          <button 
            onClick={onClose}
            className="flex-1 py-4 font-bold text-gray-400 hover:text-gray-600"
          >Maybe later</button>
          <button 
            disabled={submitting}
            onClick={handleSubmit}
            className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl font-bold shadow-lg shadow-indigo-100 active:scale-95 transition-all flex items-center justify-center"
          >
            {submitting ? <Loader2 className="animate-spin" /> : "Submit Feedback"}
          </button>
        </div>
      </motion.div>
    </div>
  );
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

// Components
const Header = ({ user, isAdmin, currentView, setView, onLogin, onLogout, loginBusy }:  { 
  user: User | null; 
  isAdmin: boolean;
  currentView: string;
  setView: (v: any) => void;
  onLogin: () => void; 
  onLogout: () => void;
  loginBusy:boolean;
}) => (
  <header className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-gray-100 bg-white/90 backdrop-blur-md sticky top-0 z-50 transition-all">
    <div 
      tabIndex={0}
      role="button"
      className="flex items-center space-x-3 cursor-pointer group focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded-xl p-1"
      onClick={(e) => {
        e.preventDefault();
        setView("hero");
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setView("hero");
        }
      }}
    >
      <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-indigo-200 group-hover:scale-105 transition-transform shrink-0">
        <Star size={22} />
      </div>
      <span className="font-sans font-bold text-xl tracking-tight text-gray-900 group-hover:text-indigo-600 transition-colors">DACH Matcher</span>
    </div>
    
    <div className="flex items-center space-x-3 sm:space-x-4">
      {isAdmin && (
        <button 
          type="button"
          onClick={() => setView(currentView === "admin" ? "dashboard" : "admin")}
          className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl text-sm font-bold min-h-[48px] transition-all focus:outline-none focus:ring-2 focus:ring-indigo-500 ${currentView === 'admin' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Shield size={18} />
          <span className="hidden sm:inline">{currentView === 'admin' ? 'Exit Admin' : 'Admin'}</span>
        </button>
      )}
      {user ? (
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-3 bg-gray-50 border border-gray-200/80 rounded-full py-1 px-3 shadow-xs">
            <div className="w-9 h-9 rounded-full overflow-hidden bg-indigo-900 border border-indigo-800 flex items-center justify-center shrink-0 shadow-inner">
              <img 
                src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" 
                alt="DACH Candidate avatar" 
                className="w-full h-full object-cover"
                onError={(e) => {
                  // Fallback avatar if external image is offline
                  e.currentTarget.style.display = 'none';
                }}
              />
              <span className="text-white font-black text-[10px] uppercase" title="DACH Candidate">DACH</span>
            </div>
            <div className="text-right hidden sm:block">
              <p className="text-xs font-black text-gray-900 leading-none mb-0.5">{user.displayName || 'Candidate'}</p>
              <p className="text-[9px] text-indigo-600 font-bold uppercase tracking-widest">{isAdmin ? 'Administrator' : 'DACH Candidate (AT/DE/CH)'}</p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onLogout}
            className="p-3 hover:bg-red-50 rounded-full transition-colors text-gray-400 hover:text-red-500 min-h-[48px] min-w-[48px] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-red-500"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut size={20} />
          </button>
        </div>
      ) : (
        <button 
          type="button"
          onClick={onLogin}
          disabled={loginBusy}
          aria-busy={loginBusy}
          className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white px-6 py-2.5 rounded-full font-bold text-sm min-h-[48px] transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 flex items-center justify-center"
        >
          {loginBusy?"Signing in...":"Login"}
        </button>
      )}
    </div>
  </header>
);

const Hero = ({ onStart }: { onStart: () => void }) => (
  <section className="max-w-4xl mx-auto px-6 py-20 text-center">
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6 }}
    >
      <div className="inline-flex items-center space-x-2 bg-indigo-50 text-indigo-700 px-4 py-1.5 rounded-full text-sm font-medium mb-6">
        <Globe size={16} />
        <span>Designed for Austria, Germany & Switzerland</span>
      </div>
      <h1 className="text-4xl md:text-6xl font-bold text-gray-900 tracking-tight mb-6 leading-tight">
        Upload your CV. <span className="text-indigo-600 font-extrabold">Get matching jobs</span> with direct apply links.
      </h1>
      <p className="text-lg md:text-xl text-gray-600 mb-10 max-w-3xl mx-auto leading-relaxed">
        Stop wasting hours searching LinkedIn, StepStone, karriere.at, Google and company pages. Our AI reads your CV and finds realistic jobs you can apply to today.
      </p>
      <div className="flex flex-col sm:flex-row items-center justify-center space-x-0 sm:space-x-4 space-y-4 sm:space-y-0 mb-12">
        <button 
          type="button"
          onClick={onStart}
          className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-4 rounded-2xl font-semibold text-lg transition-all shadow-xl shadow-indigo-100 active:scale-95 cursor-pointer"
        >
          Start Matching Now
        </button>
      </div>

      {/* Trust Badges */}
      <div className="bg-gray-50 border border-gray-100 rounded-3xl p-6 max-w-2xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-4 text-center">
        {[
          { label: "We do not auto-apply", detail: "You stay in control" },
          { label: "100% Delete anytime", detail: "Remove CV in 1 click" },
          { label: "Explainable", detail: "Every match is parsed" },
          { label: "Direct Links Only", detail: "No random job-boards" },
          { label: "GDPR Compliant", detail: "Hosted securely" }
        ].map((badge, index) => (
          <div key={index} className="flex flex-col items-center justify-center">
            <Shield className="text-indigo-600 mb-1.5" size={18} />
            <span className="text-[10px] font-bold text-gray-900 block leading-tight">{badge.label}</span>
            <span className="text-[8px] text-gray-500 block mt-0.5">{badge.detail}</span>
          </div>
        ))}
      </div>
    </motion.div>
    
    <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8">
      {[
        { icon: Search, title: "Deep Search", desc: "We scan company career pages (ATS) for the freshest roles." },
        { icon: BrainCircuit, title: "AI Score", desc: "Get a detailed 0-100 match score based on your unique skills." },
        { icon: CheckCircle, title: "Interview Ready", desc: "Automated prep packs for every role you target." }
      ].map((feature, i) => (
        <motion.div 
          key={i}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 + i * 0.1 }}
          className="p-6 bg-white border border-gray-100 rounded-3xl text-left hover:shadow-lg transition-shadow"
        >
          <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 mb-4">
            <feature.icon size={24} />
          </div>
          <h3 className="font-bold text-gray-900 mb-2">{feature.title}</h3>
          <p className="text-gray-600 text-sm leading-relaxed">{feature.desc}</p>
        </motion.div>
      ))}
    </div>
  </section>
);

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
    retention: true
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
    <div className="max-w-2xl mx-auto p-8 bg-white border border-gray-100 rounded-[2.5rem] shadow-sm">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-3">
          <div className="p-3 bg-indigo-50 rounded-2xl text-indigo-600">
            <FileText size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Paste your Resume Content</h2>
            <p className="text-sm text-gray-500">Copy-paste the text from your PDF or DOCX file.</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center space-x-1 text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-100">
          <Shield size={14} />
          <span className="text-[10px] font-black uppercase tracking-widest">Secure Processing</span>
        </div>
      </div>
      
      {/* Interactive Resume File Upload Zone */}
      <div 
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`mb-6 p-8 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center text-gray-500 group transition-all cursor-pointer ${
          dragActive 
            ? "border-indigo-500 bg-indigo-50/50" 
            : "border-gray-200 bg-gray-50 hover:border-indigo-300 hover:bg-indigo-50/30"
        }`}
      >
        {isFileLoading ? (
          <div className="flex flex-col items-center">
            <div aria-hidden="true" className="h-8 w-48 rounded-lg bg-indigo-100 animate-pulse mb-2" />
            <p className="text-sm font-medium text-indigo-600">Extracting text from resume file...</p>
            <p className="text-[10px] text-gray-400">This might take a few seconds</p>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <Upload size={32} className={`mb-2 group-hover:text-indigo-500 transition-colors ${dragActive ? "text-indigo-500 animate-bounce" : "text-gray-400"}`} />
            <p className="text-sm font-medium text-gray-700">
              Drag and drop your <span className="font-semibold text-indigo-600">PDF, DOCX, or TXT</span> here
            </p>
            <button type="button" disabled={isLoading||isFileLoading||!consent.processing} onClick={()=>fileInputRef.current?.click()} className="min-h-[44px] px-4 py-3 mt-2 rounded-xl border border-indigo-200 text-indigo-700 disabled:opacity-50">Choose CV file</button>
            <p className="text-xs text-gray-500 mt-1">Agree to processing below, then choose a file. Existing text stays if loading fails.</p>
          </div>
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
        <div role="status" className="mb-6 p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-emerald-800 text-xs flex items-center space-x-2 animate-fadeIn">
          <CheckCircle size={14} className="text-emerald-500 shrink-0" />
          <span>{fileSuccess}</span>
        </div>
      )}

      {(isFileLoading||isLoading)&&<div><p role="status">Waiting for CV processing confirmation...</p><button type="button" onClick={cancelCv} className="underline px-4 py-3">Cancel CV processing</button></div>}
      <textarea
        aria-label="CV text"
        value={text}
        onChange={(e) => {
          cvGuard.current.cancel();setIsFileLoading(false);setFileSuccess(null);
          setText(e.target.value);
          if (error) setError(null);
          onTextChange();
        }}
        className="w-full h-64 p-5 border border-gray-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all font-sans text-sm resize-none mb-6"
        maxLength={MAX_CV_TEXT}
        disabled={isLoading}
        placeholder="Paste CV text here..."
      />

      <p className="text-xs text-gray-500 mb-3">Tips below use simple text patterns, not a recruiter assessment or a prediction of job success.</p>
      {/* Quick Resume Tips Block */}
      <div className="mb-6 bg-slate-50/70 p-6 rounded-[2rem] border border-slate-100 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
              <Sparkles size={16} className="animate-pulse" />
            </div>
            <span className="text-sm font-bold text-slate-800">Quick Resume Tips</span>
          </div>
          {text.trim() && (
            <div className="text-xs font-semibold text-slate-600 bg-white px-3 py-1 rounded-full border border-slate-100 shadow-sm flex items-center space-x-1.5">
              <span>Local formatting checklist:</span>
              <span className={`font-black ${score >= 80 ? 'text-emerald-600' : score >= 50 ? 'text-amber-500' : 'text-slate-600'}`}>
                {score} / 100 heuristic points
              </span>
            </div>
          )}
        </div>

        {text.trim() && (
          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${score} / 100 heuristic points` }}
              className={`h-full transition-all ${score >= 80 ? 'bg-emerald-500' : score >= 50 ? 'bg-amber-400' : 'bg-indigo-500'}`}
              transition={{ duration: 0.4 }}
            />
          </div>
        )}

        <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
          {tips.map((tip) => (
            <div
              key={tip.id}
              className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start space-x-3 transition-colors ${
                tip.status === "success"
                  ? "bg-emerald-50/50 border-emerald-100 text-emerald-800"
                  : tip.status === "warning"
                  ? "bg-amber-50/60 border-amber-100 text-slate-700"
                  : "bg-white border-slate-100 text-slate-500"
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {tip.status === "success" ? (
                  <CheckCircle size={15} className="text-emerald-500" />
                ) : tip.status === "warning" ? (
                  <Info size={15} className="text-amber-500" />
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
      </div>

      {error && (
        <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-2xl flex items-center space-x-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className="p-6 bg-gray-50 rounded-[2rem] mb-6 space-y-4 border border-gray-100">
        <h3 className="text-xs font-black uppercase tracking-widest text-gray-400">Privacy & Consent</h3>
        
        <div className="space-y-3">
          <div className="flex items-start space-x-3">
            <input 
              type="checkbox" 
              id="gdpr-consent" 
              checked={consent.processing}
              onChange={(e) => {if(!e.target.checked){if(cvGuard.current.pending())cancelCv();setFileSuccess(null);}setConsent({...consent, processing: e.target.checked});}}
              className="mt-1 w-5 h-5 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 cursor-pointer"
            />
            <label htmlFor="gdpr-consent" className="text-xs text-gray-600 leading-relaxed cursor-pointer">
              I agree that my CV will be processed to extract profile data and generate job matches. (Required)
            </label>
          </div>

          <div className="flex items-start space-x-3">
            <input 
              type="checkbox" 
              id="alerts-consent"
              disabled={isLoading || isFileLoading} 
              checked={consent.alerts}
              onChange={(e) => setConsent({...consent, alerts: e.target.checked})}
              className="mt-1 w-5 h-5 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 cursor-pointer"
            />
            <label htmlFor="alerts-consent" className="text-xs text-gray-600 leading-relaxed cursor-pointer">
              I want to receive email alerts when new jobs match my profile. (Optional)
            </label>
          </div>

          <div className="flex items-start space-x-3">
            <input 
              type="checkbox" 
              id="retention-consent"
              disabled={isLoading || isFileLoading} 
              checked={consent.retention}
              onChange={(e) => setConsent({...consent, retention: e.target.checked})}
              className="mt-1 w-5 h-5 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 cursor-pointer"
            />
            <label htmlFor="retention-consent" className="text-xs text-gray-600 leading-relaxed cursor-pointer">
              Keep my data for 1 year to improve future matches. If unchecked, request a 30-day retention preference. Automatic deletion still requires operational verification. (Optional)
            </label>
          </div>
        </div>

        <div className="pt-2 border-t border-gray-100">
          <p className="text-[10px] text-gray-400 leading-tight">
            Note: Admin accessibility is restricted. Support staff can only view your data if you explicitly grant access in your privacy settings.
          </p>
        </div>
      </div>
      
      <button 
        type="button"
        onClick={handleSubmit}
        disabled={parseBlocked || isLoading || isFileLoading || !text.trim() || !consent.processing}
        className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-4 rounded-2xl font-bold transition-all flex items-center justify-center space-x-2 active:scale-[0.98] shadow-lg shadow-indigo-100"
      >
        {isLoading ? (
          <>
            <span aria-hidden="true" className="w-5 h-5 rounded bg-indigo-200 animate-pulse" />
            <span>Parsing CV...</span>
          </>
        ) : (
          <>
            <span>Parse CV</span>
            <ChevronRight size={20} />
          </>
        )}
      </button>
    </div>
  );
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
    <div className="max-w-4xl mx-auto p-10 bg-white border border-gray-100 rounded-[3rem] shadow-sm">
      <div className="flex items-center space-x-3 mb-10">
        <div className="p-4 bg-indigo-600 rounded-2xl text-white shadow-lg shadow-indigo-100">
          <Settings size={28} />
        </div>
        <div>
          <h2 className="text-3xl font-black text-gray-900 tracking-tight">Your Search Preferences</h2>
          <p className="text-gray-500 font-medium">Refine your criteria to get the most relevant job matches.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-12"><fieldset disabled={isSaving} className="space-y-12">
        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full"></span>
            <span>Location & Work Mode</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="preference-targetCountry" className="text-xs font-black text-gray-400 uppercase tracking-widest">Target Country</label>
              <select 
                id="preference-targetCountry" name="targetCountry" 
                value={formData.targetCountry} 
                onChange={handleChange}
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              >
                <option value="Austria">Austria 🇦🇹</option>
                <option value="Germany">Germany 🇩🇪</option>
                <option value="Switzerland">Switzerland 🇨🇭</option>
                <option value="Europe">Anywhere in Europe 🇪🇺</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-targetCityOrRemote" className="text-xs font-black text-gray-400 uppercase tracking-widest">Target City</label>
              <input 
                id="preference-targetCityOrRemote" name="targetCityOrRemote" 
                value={formData.targetCityOrRemote} 
                onChange={handleChange}
                placeholder="e.g. Vienna, Salzburg"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-workModePreference" className="text-xs font-black text-gray-400 uppercase tracking-widest">Remote Preference</label>
              <select 
                id="preference-workModePreference" name="workModePreference" 
                value={formData.workModePreference} 
                onChange={handleChange}
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              >
                <option value="any">Flexible (Remote/Hybrid/On-site)</option>
                <option value="remote">Fully Remote Only</option>
                <option value="hybrid">Hybrid Preferred</option>
                <option value="on-site">On-site Only</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-employmentType" className="text-xs font-black text-gray-400 uppercase tracking-widest">Employment Type</label>
              <select 
                id="preference-employmentType" name="employmentType" 
                value={formData.employmentType} 
                onChange={handleChange}
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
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
          <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full"></span>
            <span>Role & Compensation</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="preference-seniority" className="text-xs font-black text-gray-400 uppercase tracking-widest">Target Seniority</label>
              <select 
                id="preference-seniority" name="seniority" 
                value={formData.seniority} 
                onChange={handleChange}
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              >
                <option value="junior">Junior</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead / Architect</option>
                <option value="executive">Director / VP / C-Level</option>
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-minSalary" className="text-xs font-black text-gray-400 uppercase tracking-widest">Minimum Annual Gross Salary (€)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">€</span>
                <input 
                  id="preference-minSalary" type="number"
                  min={0} max={100000000} name="minSalary" 
                  value={formData.minSalary} 
                  onChange={handleChange}
                  className="w-full p-4 pl-10 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
                />
              </div>
            </div>

            <div className="md:col-span-2 space-y-2">
              <label htmlFor="preference-preferredTitles" className="text-xs font-black text-gray-400 uppercase tracking-widest">Preferred Job Titles (Comma separated)</label>
              <input 
                id="preference-preferredTitles" value={formData.preferredTitles?.join(", ")} 
                onChange={(e) => handleArrayChange("preferredTitles", e.target.value)}
                placeholder="e.g. Senior Software Engineer, Technical Lead"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>

            <div className="md:col-span-2 space-y-2">
              <label htmlFor="preference-rolesToAvoid" className="text-xs font-black text-gray-400 uppercase tracking-widest">Roles to Avoid (Comma separated)</label>
              <input 
                id="preference-rolesToAvoid" value={formData.rolesToAvoid?.join(", ")} 
                onChange={(e) => handleArrayChange("rolesToAvoid", e.target.value)}
                placeholder="e.g. Sales, Frontend-only roles"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-indigo-600 rounded-full"></span>
            <span>Qualifications & Logistics</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="preference-languages" className="text-xs font-black text-gray-400 uppercase tracking-widest">Languages (Comma separated)</label>
              <input 
                id="preference-languages" value={formData.languages?.join(", ")} 
                onChange={(e) => handleArrayChange("languages", e.target.value)}
                placeholder="e.g. English (C2), German (B2)"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-visaStatus" className="text-xs font-black text-gray-400 uppercase tracking-widest">Work Authorization / Visa Status</label>
              <input 
                id="preference-visaStatus" name="visaStatus" 
                value={formData.visaStatus} 
                onChange={handleChange}
                placeholder="e.g. EU Citizen, Red-White-Red Card"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-noticePeriod" className="text-xs font-black text-gray-400 uppercase tracking-widest">Notice Period</label>
              <input 
                id="preference-noticePeriod" name="noticePeriod" 
                value={formData.noticePeriod} 
                onChange={handleChange}
                placeholder="e.g. 1 month, immediately"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="preference-companiesToExclude" className="text-xs font-black text-gray-400 uppercase tracking-widest">Companies to Exclude (Comma separated)</label>
              <input 
                id="preference-companiesToExclude" value={formData.companiesToExclude?.join(", ")} 
                onChange={(e) => handleArrayChange("companiesToExclude", e.target.value)}
                placeholder="Current employer or competitors"
                className="w-full p-4 bg-gray-50 border-none rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-900"
              />
            </div>
          </div>
        </section>

        {saveError && (
          <div role="alert" className="p-4 bg-red-50 border border-red-100 text-red-600 text-sm rounded-2xl flex items-center space-x-2">
            <AlertCircle size={16} />
            <span>{saveError}</span>
          </div>
        )}

        {saveSuccess && (
          <div className="p-4 bg-emerald-50 border border-emerald-100 text-emerald-600 text-sm rounded-2xl flex items-center space-x-2">
            <div className="w-4 h-4 bg-emerald-500 rounded-full flex items-center justify-center text-white text-[10px]">✓</div>
            <span>Preferences saved successfully!</span>
          </div>
        )}

        <div className="pt-8 border-t border-gray-100 flex flex-col md:flex-row items-center justify-between gap-6">
          <button 
            type="button"
            onClick={() => setView("input")}
            className="flex items-center space-x-2 text-gray-400 font-bold hover:text-gray-600 transition-colors"
          >
            <ChevronLeft size={20} />
            <span>Back to CV</span>
          </button>
          
          <button 
            type="submit"
            disabled={isSaving}
            className="w-full md:w-auto px-10 py-5 bg-indigo-600 text-white rounded-[2rem] font-bold shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center space-x-3 active:scale-95 disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <span>Save Preferences</span>
                <ChevronRight size={20} />
              </>
            )}
          </button>
        </div>

        {saveSuccess && (
          <div className="mt-8 p-10 bg-indigo-600 rounded-[3rem] text-center text-white shadow-2xl shadow-indigo-200">
            <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-6">
              <Search size={32} />
            </div>
            <h3 className="text-2xl font-black mb-2">Ready to Scan?</h3>
            <p className="text-indigo-100 mb-8 font-medium">Your preferences are saved. Start a new search when you are ready. Existing saved results remain available.</p>
            <button
              type="button"
              onClick={onFindJobs}
              className="w-full py-5 bg-white text-indigo-600 rounded-2xl font-black text-lg hover:bg-indigo-50 transition-all active:scale-95 shadow-xl"
            >
              Find My Jobs
            </button>
          </div>
        )}
      </fieldset></form>
    </div>
  );
};

const StatusSelector = ({ status, onStatusChange }: { status: JobMatch['status'], onStatusChange: (s: JobMatch['status']) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const statuses: { value: JobMatch['status']; label: string; color: string }[] = [
    { value: 'new', label: 'New Match', color: 'text-blue-600 bg-blue-50' },
    { value: 'saved', label: 'Saved', color: 'text-amber-600 bg-amber-50' },
    { value: 'skipped', label: 'Skipped', color: 'text-gray-400 bg-gray-50' },
    { value: 'applied', label: 'Applied', color: 'text-indigo-600 bg-indigo-50' },
    { value: 'follow_up_needed', label: 'Follow Up', color: 'text-purple-600 bg-purple-50' },
    { value: 'interview_scheduled', label: 'Interview', color: 'text-pink-600 bg-pink-50' },
    { value: 'offer', label: 'Offer', color: 'text-emerald-600 bg-emerald-50' },
    { value: 'rejected', label: 'Rejected', color: 'text-red-600 bg-red-50' },
    { value: 'archived', label: 'Archived', color: 'text-gray-600 bg-gray-50' },
  ];

  const current = statuses.find(s => s.value === status) || statuses[0];

  return (
    <div className="relative">
      <button 
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold border border-transparent transition-all hover:border-gray-200 ${current.color}`}
      >
        <span>{current.label}</span>
        <ChevronDown size={14} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="absolute right-0 mt-2 w-48 bg-white border border-gray-100 rounded-2xl shadow-xl z-20 overflow-hidden"
            >
              {statuses.map((s) => (
                <button
                  key={s.value}
                  onClick={() => {
                    onStatusChange(s.value);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 text-xs font-bold hover:bg-gray-50 flex items-center justify-between ${s.value === status ? s.color : 'text-gray-600'}`}
                >
                  {s.label}
                  {s.value === status && <CheckCircle size={14} />}
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export const TailoringModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("cv_tailored",profile,job,profileArtifactFetch);
  const [activeTab, setActiveTab] = useState<"highlights" | "ats">("highlights");



  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] w-full max-w-4xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="p-8 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div>
            <h3 className="text-xl font-bold text-gray-900">CV Tailoring Guide</h3>
            <p className="text-sm text-gray-500">Optimizing for {job.company} • {job.title}</p>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-2">
            <XCircle size={24} />
          </button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-600 mb-4" size={40} />
            <p className="text-gray-500 font-medium">Gemini is rewriting your highlights...</p>
          </div>
        ) : data ? (
          <div className="flex-1 overflow-y-auto">
            <div className="flex border-b border-gray-100 px-8">
              <button 
                onClick={() => setActiveTab("highlights")}
                className={`py-4 text-sm font-bold border-b-2 transition-all mr-6 ${activeTab === 'highlights' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-400'}`}
              >
                Key Adjustments
              </button>
              <button 
                onClick={() => setActiveTab("ats")}
                className={`py-4 text-sm font-bold border-b-2 transition-all ${activeTab === 'ats' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-400'}`}
              >
                ATS Export (Plain Text)
              </button>
            </div>

            <div className="p-8 space-y-10">
              {activeTab === 'highlights' ? (
                <>
                  <section className="space-y-4">
                    <h4 className="text-xs font-black uppercase tracking-widest text-indigo-400">Tailored Summary</h4>
                    <div className="p-6 bg-indigo-50/50 border border-indigo-100 rounded-3xl text-sm text-gray-700 leading-relaxed italic">
                      "{data.summary}"
                    </div>
                  </section>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <section className="space-y-4">
                      <h4 className="text-xs font-black uppercase tracking-widest text-emerald-400">Rewritten Bullet Points</h4>
                      <div className="space-y-3">
                        {data.tailoredBullets?.map((b: string, i: number) => (
                          <div key={i} className="flex items-start space-x-3 text-sm text-gray-600 bg-emerald-50/30 p-3 rounded-xl border border-emerald-50">
                            <CheckCircle size={14} className="mt-1 text-emerald-500 flex-shrink-0" />
                            <span>{b}</span>
                          </div>
                        ))}
                      </div>
                    </section>

                    <div className="space-y-10">
                      <section className="space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-widest text-blue-400">Reordered Skills</h4>
                        <div className="flex flex-wrap gap-2">
                          {data.reorderedSkills?.map((s: string, i: number) => (
                            <span key={i} className="px-3 py-1 bg-blue-50 text-blue-700 text-[11px] font-bold rounded-lg border border-blue-100">
                              {s}
                            </span>
                          ))}
                        </div>
                      </section>

                      <section className="space-y-4">
                        <h4 className="text-xs font-black uppercase tracking-widest text-amber-400">Missing Keywords</h4>
                        <div className="flex flex-wrap gap-2">
                          {data.missingKeywords?.map((s: string, i: number) => (
                            <span key={i} className="px-3 py-1 bg-amber-50 text-amber-700 text-[11px] font-bold rounded-lg border border-amber-100 italic">
                              {s}
                            </span>
                          ))}
                        </div>
                      </section>
                    </div>
                  </div>

                  {data.exaggerationWarnings?.length > 0 && (
                    <section className="p-6 bg-red-50 border border-red-100 rounded-3xl space-y-3">
                      <h4 className="text-xs font-black uppercase tracking-widest text-red-500 flex items-center space-x-2">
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
                    <h4 className="text-xs font-black uppercase tracking-widest text-gray-400">ATS Optimized CV Text</h4>
                    <CopyTextButton text={data.atsExportText} label="Copy CV text" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
                  </div>
                  <pre className="p-8 bg-gray-900 text-gray-300 rounded-3xl text-xs font-mono whitespace-pre-wrap leading-relaxed border border-gray-800">
                    {data.atsExportText}
                  </pre>
                </section>
              )}
            </div>
          </div>
        ) : (
          <div className="p-20 text-center text-gray-500">Failed to generate tailoring. Please try again.</div>
        )}

        <div className="p-8 bg-gray-50 border-t border-gray-100 flex justify-between items-center bg-white sticky bottom-0">
          <p className="text-[10px] text-gray-400 max-w-sm italic">
            Note: This content is generated based strictly on your uploaded CV. Do not use these bullet points if they misrepresent your actual experience.
          </p>
          <button disabled={!data||loading||!!error} 
            onClick={onClose}
            className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all"
          >
            Finished Review
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const PrivacyModal = ({ profile, onUpdate, onClose }: { 
  profile: UserProfile | null; 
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
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[80] flex items-center justify-center p-6">
      <motion.div role="dialog" aria-modal="true" aria-label="Privacy preferences"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="p-8 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-indigo-50 rounded-xl text-indigo-600"><Shield size={24} /></div>
            <div>
              <h3 className="text-xl font-bold text-gray-900">Privacy & Data Controls</h3>
              <p className="text-sm text-gray-500">Manage how we handle your personal information</p>
            </div>
          </div>
          <button disabled={busy} onClick={onClose} className="text-gray-400 hover:text-gray-600 p-2">
            <XCircle size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-8 space-y-8">
          <section className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-widest text-gray-400">Data Usage Explanation</h4>
            <div className="p-6 bg-gray-50 rounded-3xl space-y-3 text-sm text-gray-600 leading-relaxed border border-gray-100">
              <p>To provide high-quality matching, we process the following data from your CV:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Professional skills and seniority levels</li>
                <li>Work history (roles, companies, dates)</li>
                <li>Educational background</li>
                <li>Contact information (email, phone)</li>
              </ul>
              <p className="font-bold text-indigo-600">When enabled and requested, optional AI tools send profile and job information to the configured AI provider. Review processing consent before using them. Retention choices are preferences; operational deletion and provider handling still require verification.</p>
            </div>
          </section>

          {profile ? (
            <>
              <fieldset disabled={busy} className="space-y-6">
                <label className="flex items-center justify-between font-bold">CV processing consent
                  <input type="checkbox" aria-label="CV processing consent" checked={settings.cvProcessingConsent} onChange={e=>setSettings({...settings,cvProcessingConsent:e.target.checked})}/>
                </label>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-gray-900">Email Notifications</p>
                    <p className="text-xs text-gray-500">Receive alerts for new matching jobs</p>
                  </div>
                  <input 
                    type="checkbox"
                    aria-label="Email notifications" checked={settings?.emailAlertsConsent}
                    onChange={(e) => setSettings({...settings, emailAlertsConsent: e.target.checked})}
                    className="w-6 h-6 text-indigo-600 rounded-lg"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold text-gray-900">Support Access</p>
                    <p className="text-xs text-gray-500">Store your support-access preference. Actual access enforcement still requires verification.</p>
                  </div>
                  <input 
                    type="checkbox"
                    aria-label="Support access preference" checked={settings?.supportAccessGranted}
                    onChange={(e) => setSettings({...settings, supportAccessGranted: e.target.checked})}
                    className="w-6 h-6 text-indigo-600 rounded-lg"
                  />
                </div>

                <div className="space-y-2">
                  <p className="font-bold text-gray-900">Data Retention</p>
                  <p className="text-xs text-gray-500 mb-3">Choose a stored retention preference. Automatic deletion is not verified.</p>
                  <select 
                    aria-label="Data retention preference" value={settings?.dataRetentionDays}
                    onChange={(e) => setSettings({...settings, dataRetentionDays: Number(e.target.value)})}
                    className="w-full p-4 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-gray-700"
                  >
                    <option value={30}>30 Days</option>
                    <option value={90}>90 Days (Recommended)</option>
                    <option value={365}>1 Year</option>
                    <option value={-1}>Forever</option>
                  </select>
                </div>
              </fieldset>

              <section aria-label="Deletion availability" className="p-4 border rounded-2xl text-sm">
                Deletion is currently unavailable. Uploaded-file removal, complete profile/match cleanup and authentication-account deletion have not been verified. Signing out does not delete your account. No deletion request is sent from this panel.
              </section>
            </>
          ) : (
            <div className="p-6 bg-indigo-50 rounded-3xl text-sm text-indigo-700 text-center">
              Please sign in and upload your CV as a first step to see personal privacy controls.
            </div>
          )}
        </div>

        {saveError&&<p role="alert" className="px-8 text-red-700">{saveError}</p>}
        <div className="p-8 bg-gray-50 border-t border-gray-100 flex space-x-4">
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
              className="flex-1 py-4 px-6 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all"
            >
              {busy?'Saving preferences…':'Save Preferences'}
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

interface AdminCuratorCardProps {
  profile: UserProfile;
  match: JobPosting & { matchData: JobMatch };
  onApprove: (matchId: string) => Promise<void> | void;
  onReject: (matchId: string) => Promise<void> | void;
  onUpdateScore: (matchId: string, score: number) => Promise<void> | void;
}

const AdminCuratorCard: React.FC<AdminCuratorCardProps> = ({ profile, match, onApprove, onReject, onUpdateScore }) => {
  const [manualScore, setManualScore] = useState(match.matchData.manualScore || match.matchData.score);
  const [isEditing, setIsEditing] = useState(false);
  const matchId = `${match.matchData.userId}_${match.id}`;

  return (
    <div className={`bg-white border ${match.matchData.score < 60 ? 'border-amber-100 shadow-amber-50' : 'border-gray-100'} rounded-3xl p-6 shadow-sm hover:shadow-md transition-all relative overflow-hidden`}>
      {(match.isDuplicate || match.brokenLinkReported || match.status === 'expired') && (
        <div className="absolute top-0 right-0 left-0 bg-red-50 px-4 py-1 flex items-center justify-center space-x-2 border-b border-red-100">
          <AlertCircle size={12} className="text-red-500" />
          <span className="text-[10px] font-black uppercase text-red-600 tracking-widest">
            {match.isDuplicate ? 'Duplicate' : match.brokenLinkReported ? 'Broken Link' : 'Expired'}
          </span>
        </div>
      )}
      
      <div className={`flex items-start justify-between mb-4 ${ (match.isDuplicate || match.brokenLinkReported || match.status === 'expired') ? 'mt-6' : ''}`}>
        <div className="flex-1">
          <div className="flex items-center space-x-2 mb-1">
            <h4 className="font-bold text-gray-900">{match.title}</h4>
            <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">{match.company}</span>
          </div>
          <p className="text-xs text-gray-500 line-clamp-1">{match.location} • {match.source}</p>
        </div>
        <div className="flex flex-col items-end">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-black text-gray-400 uppercase">Score:</span>
            {isEditing ? (
              <input 
                type="number"
                value={manualScore}
                onChange={(e) => setManualScore(Number(e.target.value))}
                onBlur={() => {
                  onUpdateScore(matchId, manualScore);
                  setIsEditing(false);
                }}
                className="w-16 p-1 border rounded text-center text-sm font-bold text-indigo-600"
                autoFocus
                min="0"
                max="100"
              />
            ) : (
              <span 
                onClick={() => setIsEditing(true)}
                className="text-lg font-black text-indigo-600 cursor-pointer hover:bg-indigo-50 px-2 rounded"
              >
                {manualScore}
              </span>
            )}
          </div>
          {match.matchData.score < 60 && <span className="text-[9px] font-black text-amber-500 uppercase tracking-tighter">Low Quality Match</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="p-3 bg-gray-50 rounded-2xl">
          <p className="text-[10px] font-black uppercase text-gray-400 mb-1">User Profile</p>
          <p className="text-sm font-bold text-gray-800">{profile.fullName}</p>
          <p className="text-xs text-gray-500 capitalize">{profile.seniority} • Confidence: {Math.round((profile.parsingConfidence || 0) * 100)}%</p>
        </div>
        <div className="p-3 bg-gray-50 rounded-2xl">
          <p className="text-[10px] font-black uppercase text-gray-400 mb-1">Match Reasoning</p>
          <p className="text-[10px] text-gray-600 line-clamp-2 italic">"{match.matchData.explanation}"</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button 
          onClick={() => onApprove(matchId)}
          className="flex-1 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all flex items-center justify-center space-x-1"
        >
          <CheckCircle2 size={14} />
          <span>Approve Match</span>
        </button>
        <button 
          onClick={() => onReject(matchId)}
          className="flex-1 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl text-xs font-bold hover:bg-red-100 transition-all flex items-center justify-center space-x-1"
        >
          <ThumbsDown size={14} />
          <span>Reject Match</span>
        </button>
      </div>
    </div>
  );
};

const SourceModal = ({ source, onClose, onSave }: { source: Partial<CompanySource> | null, onClose: () => void, onSave: (s: any) => void }) => {
  const [formData, setFormData] = useState<Partial<CompanySource>>(source || {
    name: '',
    country: 'Austria',
    industry: '',
    careerPageUrl: '',
    atsType: 'greenhouse',
    enabled: true
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="bg-white rounded-[3rem] w-full max-w-2xl overflow-hidden shadow-2xl"
      >
        <div className="p-8 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-2xl font-bold text-gray-900">{source?.id ? 'Edit Source' : 'Add New Job Source'}</h3>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors"><X size={24} /></button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-gray-400">Company Name</label>
              <input 
                required
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-gray-400">Country</label>
              <input 
                value={formData.country}
                onChange={e => setFormData({ ...formData, country: e.target.value })}
                className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-gray-400">Industry</label>
              <input 
                value={formData.industry}
                onChange={e => setFormData({ ...formData, industry: e.target.value })}
                className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-black uppercase text-gray-400">ATS / Source Type</label>
              <select 
                value={formData.atsType}
                onChange={e => setFormData({ ...formData, atsType: e.target.value as any })}
                className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold appearance-none"
              >
                <option value="greenhouse">Greenhouse</option>
                <option value="lever">Lever</option>
                <option value="ashby">Ashby</option>
                <option value="structured_data">Structured Data (URL)</option>
                <option value="manual">Manual / Direct URL</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black uppercase text-gray-400">Career Page / Apply URL</label>
            <input 
              required
              value={formData.careerPageUrl}
              onChange={e => setFormData({ ...formData, careerPageUrl: e.target.value })}
              className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold"
              placeholder="https://company.com/careers"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black uppercase text-gray-400">ATS Token / ID (Internal)</label>
            <input 
              value={formData.atsToken}
              onChange={e => setFormData({ ...formData, atsToken: e.target.value })}
              className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-mono text-sm"
              placeholder="e.g. runtastic, n26, etc."
            />
          </div>

          <div className="flex items-center space-x-3">
            <label className="relative inline-flex items-center cursor-pointer">
              <input 
                type="checkbox" 
                checked={formData.enabled}
                onChange={e => setFormData({ ...formData, enabled: e.target.checked })}
                className="sr-only peer" 
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              <span className="ml-3 text-sm font-bold text-gray-700">Source Enabled</span>
            </label>
          </div>

          <div className="flex gap-4 pt-4">
            <button 
              type="button"
              onClick={onClose}
              className="flex-1 py-4 bg-gray-50 text-gray-700 rounded-2xl font-bold hover:bg-gray-100 transition-all"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="flex-1 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all"
            >
              {source?.id ? 'Udpate Source' : 'Add Source'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState<"curation" | "profiles" | "feedback" | "analytics" | "sources" | "settings">("curation");
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [curationQueue, setCurationQueue] = useState<{ profile: UserProfile, match: JobPosting & { matchData: JobMatch } }[]>([]);
  const [feedback, setFeedback] = useState<SystemFeedback[]>([]);
  const [analytics, setAnalytics] = useState<any[]>([]);
  const [betaFeedback, setBetaFeedback] = useState<any[]>([]);
  const [sources, setSources] = useState<CompanySource[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ autoPublishMatches: false, betaMode: true, updatedAt: new Date().toISOString() });
  const [curationFilter, setCurationFilter] = useState<"all" | "low_confidence" | "broken_links" | "duplicates" | "expired">("all");
  const [loading, setLoading] = useState(true);
  const [showSourceModal, setShowSourceModal] = useState(false);
  const [editingSource, setEditingSource] = useState<CompanySource | null>(null);

  useEffect(() => {
    // Disabled automatic admin data fetching for stability
    setLoading(false);
    /*
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch Settings
...
        setCurationQueue(allCurationItems);

      } catch (e) {
        console.error("Admin Load Error:", e);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    */
  }, []);

  const metrics = {
    cvUploads: (analytics || []).filter(a => a.type === 'cv_upload').length,
    jobsGenerated: (analytics || []).filter(a => a.type === 'jobs_generated').length,
    savedJobs: (analytics || []).filter(a => a.type === 'job_saved').length,
    clicks: (analytics || []).filter(a => a.type === 'apply_link_clicked' || a.type === 'cv_tailoring_clicked' || a.type === 'interview_prep_clicked').length,
    timeSaved: ((analytics || []).filter(a => a.type === 'jobs_generated').length * 45) / 60, // Estimate 45 min saved per search
    conversion: (betaFeedback || []).filter(b => b.wouldPay).length / ((betaFeedback || []).length || 1) * 100
  };

  const handleApprove = async (matchId: string) => {
    try {
      await updateDoc(doc(db, "matches", matchId), { curationStatus: "approved", updatedAt: new Date().toISOString() });
      setCurationQueue(prev => prev.filter(item => `${item.match.matchData.userId}_${item.match.id}` !== matchId));
    } catch (e) { console.error(e); }
  };

  const handleReject = async (matchId: string) => {
    try {
      await updateDoc(doc(db, "matches", matchId), { curationStatus: "rejected", updatedAt: new Date().toISOString() });
      setCurationQueue(prev => prev.filter(item => `${item.match.matchData.userId}_${item.match.id}` !== matchId));
    } catch (e) { console.error(e); }
  };

  const handleToggleAutoPublish = async () => {
    const newVal = !settings.autoPublishMatches;
    try {
      await updateDoc(doc(db, "settings", "global"), { autoPublishMatches: newVal, updatedAt: new Date().toISOString() });
      setSettings({...settings, autoPublishMatches: newVal});
    } catch (e) { console.error(e); }
  };

  const handleSaveSource = async (s: Partial<CompanySource>) => {
    try {
      if (s.id) {
        const { id, ...data } = s;
        await updateDoc(doc(db, "sources", id), data);
        setSources(prev => prev.map(source => source.id === id ? { ...source, ...data } : source));
      } else {
        const docRef = await addDoc(collection(db, "sources"), { ...s, lastFetchedAt: null });
        setSources(prev => [{ ...s, id: docRef.id } as CompanySource, ...prev]);
      }
      setShowSourceModal(false);
      setEditingSource(null);
    } catch (e) { console.error(e); }
  };

  const handleDeleteSource = async (id: string) => {
    if (!confirm("Delete this source?")) return;
    try {
      await deleteDoc(doc(db, "sources", id));
      setSources(prev => prev.filter(s => s.id !== id));
    } catch (e) { console.error(e); }
  };

  const handleUpdateScore = async (jobId: string, score: number) => {
    // In a real app, we need matchId. Here we find matches for this jobId.
    try {
      const q = query(collection(db, "matches"), where("jobId", "==", jobId));
      const snap = await getDocs(q);
      snap.forEach(async (d) => {
        await updateDoc(doc(db, "matches", d.id), { manualScore: score });
      });
    } catch (e) { console.error(e); }
  };

  return (
    <div className="min-h-screen bg-gray-50 pt-24 pb-20">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex items-center justify-between mb-10">
          <div>
            <div className="flex items-center space-x-2 text-indigo-600 mb-2">
              <Shield size={20} />
              <span className="text-xs font-black uppercase tracking-widest">Operator Console</span>
            </div>
            <h2 className="text-4xl font-bold text-gray-900 tracking-tight">System Curation</h2>
          </div>
          
          <div className="flex bg-white p-1 rounded-2xl border border-gray-100 shadow-sm overflow-x-auto max-w-full">
            {[
              { id: 'curation', label: 'Curation Queue', icon: Activity },
              { id: 'profiles', label: 'Users & CVs', icon: UserIcon },
              { id: 'feedback', label: 'User Feedback', icon: MessageSquare },
              { id: 'analytics', label: 'Beta Analytics', icon: BarChart3 },
              { id: 'sources', label: 'Job Sources', icon: Globe },
              { id: 'settings', label: 'Settings', icon: Settings },
            ].map(tab => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center space-x-2 px-6 py-3 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'text-gray-500 hover:bg-gray-50'}`}
              >
                <tab.icon size={18} />
                <span className="hidden lg:inline">{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-600 mb-4" size={40} />
            <p className="text-gray-500 font-medium">Synchronizing system state...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8">
              {activeTab === 'curation' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h3 className="text-xl font-bold text-gray-900">Pending Review ({(curationQueue || []).length})</h3>
                    <div className="flex p-1 bg-white border border-gray-100 rounded-xl overflow-x-auto shadow-sm">
                      {[
                        { id: 'all', label: 'All Jobs' },
                        { id: 'low_confidence', label: 'Low Score' },
                        { id: 'broken_links', label: 'Broken' },
                        { id: 'duplicates', label: 'Duplicates' },
                        { id: 'expired', label: 'Expired' }
                      ].map(f => (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => setCurationFilter(f.id as any)}
                          className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${curationFilter === f.id ? 'bg-indigo-50 text-indigo-600' : 'text-gray-400 hover:bg-gray-50'}`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {curationQueue.filter(item => {
                      if (curationFilter === 'all') return true;
                      if (curationFilter === 'low_confidence') return item.match.matchData.score < 60 || (item.profile.parsingConfidence || 0) < 0.6;
                      if (curationFilter === 'broken_links') return item.match.brokenLinkReported;
                      if (curationFilter === 'duplicates') return item.match.isDuplicate;
                      if (curationFilter === 'expired') return item.match.status === 'expired';
                      return true;
                    }).length > 0 ? curationQueue.filter(item => {
                      if (curationFilter === 'all') return true;
                      if (curationFilter === 'low_confidence') return item.match.matchData.score < 60 || (item.profile.parsingConfidence || 0) < 0.6;
                      if (curationFilter === 'broken_links') return item.match.brokenLinkReported;
                      if (curationFilter === 'duplicates') return item.match.isDuplicate;
                      if (curationFilter === 'expired') return item.match.status === 'expired';
                      return true;
                    }).map((item, i) => (
                      <AdminCuratorCard 
                        key={i} 
                        profile={item.profile} 
                        match={item.match} 
                        onApprove={handleApprove}
                        onReject={handleReject}
                        onUpdateScore={handleUpdateScore}
                      />
                    )) : (
                      <div className="col-span-2 py-20 bg-white border border-dashed border-gray-200 rounded-[3rem] flex flex-col items-center justify-center text-center">
                        <CheckCircle2 size={48} className="text-emerald-200 mb-4" />
                        <p className="text-gray-900 font-bold text-lg">Nothing match filter</p>
                        <p className="text-gray-400 text-sm max-w-xs">No items currently match your selected curation filter.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'profiles' && (
                <div className="bg-white border border-gray-100 rounded-[3rem] overflow-hidden shadow-sm">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-100">
                        <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400">User</th>
                        <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400">Confidence</th>
                        <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400">Last Active</th>
                        <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {profiles.map((p, i) => (
                        <tr key={i} className="hover:bg-gray-50 transition-colors group">
                          <td className="px-8 py-6">
                            <div>
                              <p className="font-bold text-gray-900">{p.fullName}</p>
                              <p className="text-xs text-gray-400">{p.email}</p>
                            </div>
                          </td>
                          <td className="px-8 py-6">
                            <div className="flex items-center space-x-2">
                              <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden w-24">
                                <div 
                                  className={`h-full ${ (p.parsingConfidence || 0) > 0.8 ? 'bg-emerald-500' : (p.parsingConfidence || 0) > 0.5 ? 'bg-amber-500' : 'bg-red-500'}`}
                                  style={{ width: `${(p.parsingConfidence || 0) * 100}%` }}
                                ></div>
                              </div>
                              <span className="text-xs font-bold text-gray-600">{Math.round((p.parsingConfidence || 0) * 100)}%</span>
                            </div>
                          </td>
                          <td className="px-8 py-6">
                            <span className="text-xs font-medium text-gray-500">{new Date(p.updatedAt).toLocaleDateString()}</span>
                          </td>
                          <td className="px-8 py-6 text-right">
                            <button type="button" className="p-2 text-gray-300 group-hover:text-indigo-600 transition-colors"><Eye size={18} /></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === 'feedback' && (
                <div className="space-y-4">
                  {feedback.length > 0 ? feedback.map((f, i) => (
                    <div key={i} className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                            <AlertCircle size={20} />
                          </div>
                          <div>
                            <p className="text-xs font-black uppercase text-gray-400">{f.category.replace('_', ' ')}</p>
                            <p className="text-xs text-gray-500">{new Date(f.createdAt).toLocaleString()}</p>
                          </div>
                        </div>
                        <button type="button" className="text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:underline">View Affected Match</button>
                      </div>
                      <p className="text-sm font-medium text-gray-700 leading-relaxed bg-gray-50 p-4 rounded-2xl italic">
                        "{f.comment}"
                      </p>
                    </div>
                  )) : (
                    <div className="py-20 text-center text-gray-400 font-medium">No user feedback received yet.</div>
                  )}
                </div>
              )}
              {activeTab === 'analytics' && (
                <div className="space-y-10">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
                      <p className="text-xs font-black uppercase text-gray-400 mb-1">Conversion Ratio</p>
                      <p className="text-3xl font-black text-indigo-600">{metrics.conversion.toFixed(1)}%</p>
                      <p className="text-[10px] text-gray-500 mt-2">Users willing to pay</p>
                    </div>
                    <div className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
                      <p className="text-xs font-black uppercase text-gray-400 mb-1">Total Time Saved</p>
                      <p className="text-3xl font-black text-emerald-600">{metrics.timeSaved.toFixed(1)}h</p>
                      <p className="text-[10px] text-gray-500 mt-2">Aggregated candidate hours</p>
                    </div>
                    <div className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
                      <p className="text-xs font-black uppercase text-gray-400 mb-1">Clicks per CV upload</p>
                      <p className="text-3xl font-black text-amber-600">{(metrics.clicks / (metrics.cvUploads || 1)).toFixed(1)}</p>
                      <p className="text-[10px] text-gray-500 mt-2">Action Density</p>
                    </div>
                  </div>

                  <div className="p-8 bg-white border border-gray-100 rounded-[3rem] shadow-sm">
                    <h4 className="text-lg font-bold text-gray-900 mb-6">Aggregate Match Statuses</h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                      {[
                        { label: 'Saved', type: 'job_saved', color: 'text-amber-600' },
                        { label: 'Applied', type: 'job_applied', color: 'text-indigo-600' },
                        { label: 'Feedback', type: 'bad_match_reported', color: 'text-red-600' },
                        { label: 'Generated', type: 'jobs_generated', color: 'text-blue-600' }
                      ].map((s, i) => (
                        <div key={i} className="p-4 bg-gray-50 rounded-2xl">
                           <p className="text-[10px] font-black uppercase text-gray-400 mb-1">{s.label}</p>
                           <p className={`text-2xl font-black ${s.color}`}>{(analytics || []).filter(a => a.type === s.type).length}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-lg font-bold text-gray-900 px-2">Beta Feedback Feed</h4>
                    <div className="space-y-4">
                      {betaFeedback.map((f, i) => (
                        <div key={i} className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm space-y-4">
                          <div className="flex justify-between items-start">
                            <div className="flex items-center space-x-2">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${f.wouldPay ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-50 text-gray-400'}`}>
                                {f.wouldPay ? 'Payer Potential' : 'Free Tier Only'}
                              </span>
                              <span className="text-[10px] text-gray-400 font-mono">{f.targetPrice || "N/A"}</span>
                            </div>
                            <span className="text-[10px] text-gray-400">{new Date(f.createdAt).toLocaleDateString()}</span>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="p-3 bg-gray-50 rounded-2xl">
                              <p className="text-[10px] font-black uppercase text-gray-400">Relevance</p>
                              <p className="text-xs font-bold text-gray-700 capitalize">{f.relevantRatio}</p>
                            </div>
                            <div className="p-3 bg-gray-50 rounded-2xl">
                              <p className="text-[10px] font-black uppercase text-gray-400">Apply Target</p>
                              <p className="text-xs font-bold text-gray-700">{f.applyCount} jobs</p>
                            </div>
                          </div>
                          <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase text-gray-400">Missing Features / Comments</p>
                            <p className="text-xs text-gray-600 bg-amber-50/50 p-3 rounded-xl italic">"{f.missingFeatures || "No comment left."}"</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {activeTab === 'sources' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold text-gray-900">Manage Company Sources ({(sources || []).length})</h3>
                    <button 
                      onClick={() => { setEditingSource(null); setShowSourceModal(true); }}
                      className="px-6 py-3 bg-indigo-600 text-white rounded-2xl text-sm font-bold flex items-center space-x-2 shadow-lg shadow-indigo-100"
                    >
                      <Plus size={18} />
                      <span>Add Source</span>
                    </button>
                  </div>

                  <div className="bg-white border border-gray-100 rounded-[3rem] overflow-hidden shadow-sm">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-100">
                          <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400">Company / Industry</th>
                          <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400">ATS / Type</th>
                          <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400">Status</th>
                          <th className="px-8 py-5 text-xs font-black uppercase tracking-widest text-gray-400 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {sources.map((s) => (
                          <tr key={s.id} className="hover:bg-gray-50 transition-colors group">
                            <td className="px-8 py-6">
                              <div>
                                <p className="font-bold text-gray-900">{s.name}</p>
                                <p className="text-xs text-gray-400">{s.industry} • {s.country}</p>
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <span className="px-2 py-1 bg-indigo-50 text-indigo-600 rounded-lg text-[10px] font-black uppercase tracking-widest">{s.atsType}</span>
                              {s.atsToken && <p className="text-[10px] text-gray-400 mt-1 font-mono uppercase">{s.atsToken}</p>}
                            </td>
                            <td className="px-8 py-6">
                              <div className="flex items-center space-x-2">
                                <div className={`w-2 h-2 rounded-full ${s.enabled ? 'bg-emerald-500' : 'bg-gray-300'}`} />
                                <span className={`text-xs font-bold ${s.enabled ? 'text-emerald-600' : 'text-gray-400'}`}>{s.enabled ? 'Enabled' : 'Disabled'}</span>
                              </div>
                            </td>
                            <td className="px-8 py-6 text-right space-x-2">
                              <button 
                                onClick={() => { setEditingSource(s); setShowSourceModal(true); }}
                                className="p-2 text-gray-300 hover:text-indigo-600 transition-colors"
                              >
                                <Edit3 size={18} />
                              </button>
                              <button 
                                onClick={() => handleDeleteSource(s.id)}
                                className="p-2 text-gray-300 hover:text-red-500 transition-colors"
                              >
                                <Trash2 size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="space-y-8">
                  <div className="p-10 bg-white border border-gray-100 rounded-[3rem] shadow-sm space-y-8">
                    <div className="space-y-2">
                      <h3 className="text-2xl font-bold text-gray-900">System Settings</h3>
                      <p className="text-gray-500">Configure global matching and publication behavior.</p>
                    </div>

                    <div className="space-y-6">
                      <div className="flex items-center justify-between p-6 bg-gray-50 rounded-3xl border border-gray-100">
                        <div className="space-y-1">
                          <p className="font-bold text-gray-900">Auto-Publish Matches</p>
                          <p className="text-xs text-gray-500">Enable to deliver matches immediately to candidates without manual review.</p>
                        </div>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            checked={settings.autoPublishMatches}
                            onChange={handleToggleAutoPublish}
                            className="sr-only peer" 
                          />
                          <div className="w-14 h-7 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[4px] after:left-[4px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                        </label>
                      </div>

                      <div className="flex items-center justify-between p-6 bg-gray-50 rounded-3xl border border-gray-100 opacity-50">
                        <div className="space-y-1">
                          <p className="font-bold text-gray-900">Beta Mode Enforcement</p>
                          <p className="text-xs text-gray-500">Control feature flags for current beta participants.</p>
                        </div>
                        <div className="w-14 h-7 bg-indigo-600 rounded-full relative">
                           <div className="absolute top-[4px] right-[4px] bg-white rounded-full h-5 w-5" />
                        </div>
                      </div>
                    </div>

                    <div className="p-6 bg-amber-50 rounded-3xl border border-amber-100 flex items-start space-x-4">
                      <AlertCircle className="text-amber-500 shrink-0 mt-1" size={20} />
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-amber-900">Beta Requirement</p>
                        <p className="text-[10px] text-amber-700 leading-relaxed">
                          For the current beta phase, Auto-Publish is disabled by default to ensure maximum quality of job deliveries. Manual review is highly encouraged.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 space-y-8">
              <div className="p-8 bg-indigo-900 text-white rounded-[3rem] shadow-xl shadow-indigo-100">
                <h3 className="text-xl font-bold mb-6">Quality Metrics</h3>
                <div className="space-y-6">
                  <div className="flex justify-between items-end border-b border-indigo-800 pb-4">
                    <div>
                      <p className="text-indigo-300 text-xs font-bold uppercase tracking-wider mb-1">Queue Status</p>
                      <p className="text-3xl font-black">{(curationQueue || []).length}</p>
                    </div>
                    <div className="text-xs text-indigo-300 font-medium bg-white/10 px-2 py-1 rounded-lg">Items Pending</div>
                  </div>
                  <div className="flex justify-between items-end border-b border-indigo-800 pb-4">
                    <div>
                      <p className="text-indigo-300 text-xs font-bold uppercase tracking-wider mb-1">Avg. Confidence</p>
                      <p className="text-3xl font-black">
                        {(profiles || []).length > 0 ? (profiles.reduce((acc, p) => acc + (p.parsingConfidence || 0), 0) / profiles.length * 100).toFixed(1) : 0}%
                      </p>
                    </div>
                    <div className="text-xs text-emerald-400 font-bold bg-white/10 px-2 py-1 rounded-lg">+2.1% ↑</div>
                  </div>
                </div>
              </div>

              <div className="p-8 bg-white border border-gray-100 rounded-[3rem] shadow-sm">
                <h3 className="font-bold text-gray-900 mb-4">Broken Apply Links</h3>
                {feedback.filter(f => f.category === 'broken_link').length > 0 ? (
                  <div className="space-y-4">
                    {feedback.filter(f => f.category === 'broken_link').slice(0, 3).map((f, i) => (
                      <div key={i} className="flex items-start space-x-3 text-xs text-gray-500 bg-red-50 p-3 rounded-2xl border border-red-100">
                        <XCircle size={14} className="text-red-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{f.comment}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center space-x-3 text-emerald-600 bg-emerald-50 p-4 rounded-2xl border border-emerald-100 italic text-xs font-medium">
                    <CheckCircle2 size={16} />
                    <span>No reports. Data is healthy.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {showSourceModal && (
        <SourceModal 
          source={editingSource} 
          onClose={() => { setShowSourceModal(false); setEditingSource(null); }} 
          onSave={handleSaveSource} 
        />
      )}
    </div>
  );
};

export const InterviewPrepModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("interview_prep",profile,job,profileArtifactFetch);



  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] w-full max-w-5xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
      >
        <div className="p-8 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div>
            <h3 className="text-xl font-bold text-gray-900">Interview Prep Pack</h3>
            <p className="text-sm text-gray-500">Master your interview with {job.company}</p>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="text-gray-400 hover:text-gray-600 p-2">
            <XCircle size={24} />
          </button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20">
            <Loader2 className="animate-spin text-indigo-600 mb-4" size={40} />
            <p className="text-gray-500 font-medium">Analyzing gaps and preparing technical prep...</p>
          </div>
        ) : data ? (
          <div className="flex-1 overflow-y-auto p-8 space-y-12">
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
                      <h5 className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-3">HR & Culture</h5>
                      <div className="space-y-3">
                        {data.hrQuestions?.map((q: any, i: number) => (
                          <div key={i} className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                            <p className="text-sm font-bold text-gray-800 mb-1">Q: {q.q}</p>
                            <p className="text-xs text-gray-500 leading-relaxed">💡 {q.advice}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h5 className="text-[10px] font-black uppercase tracking-widest text-emerald-400 mb-3">Technical & Expertise</h5>
                      <div className="grid grid-cols-1 gap-3">
                        {data.technicalQuestions?.map((q: any, i: number) => (
                          <div key={i} className="p-4 bg-emerald-50/30 rounded-2xl border border-emerald-50">
                            <p className="text-sm font-bold text-emerald-900 mb-1">Q: {q.q}</p>
                            <span className="text-[9px] px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-md font-bold uppercase">{q.topic}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h5 className="text-[10px] font-black uppercase tracking-widest text-purple-400 mb-3">Role-Specific Deep Dives</h5>
                      <div className="space-y-3">
                        {data.roleSpecificQuestions?.map((q: any, i: number) => (
                          <div key={i} className="p-4 bg-purple-50/30 rounded-2xl border border-purple-50">
                            <p className="text-sm font-bold text-purple-900 mb-1">Q: {q.q}</p>
                            <p className="text-xs text-purple-600/70">{q.context}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="space-y-4">
                  <div className="flex items-center space-x-3">
                    <div className="p-2 bg-pink-50 rounded-xl text-pink-600"><Star size={18} /></div>
                    <h4 className="text-lg font-bold text-gray-900">STAR Achievement Examples</h4>
                  </div>
                  <div className="space-y-4">
                    {data.starExamples?.map((s: any, i: number) => (
                      <div key={i} className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <span className="text-[9px] font-black text-gray-400 uppercase">Situation</span>
                            <p className="text-xs text-gray-600 leading-relaxed">{s.situation}</p>
                          </div>
                          <div className="space-y-1">
                            <span className="text-[9px] font-black text-gray-400 uppercase">Task</span>
                            <p className="text-xs text-gray-600 leading-relaxed">{s.task}</p>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[9px] font-black text-indigo-400 uppercase">Action Taken</span>
                          <p className="text-xs text-gray-700 leading-relaxed font-medium">{s.action}</p>
                        </div>
                        <div className="p-3 bg-emerald-50 rounded-xl">
                          <span className="text-[9px] font-black text-emerald-600 uppercase">Quantified Result</span>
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
                  <h4 className="text-xs font-black uppercase tracking-widest text-red-500">Critical Mismatches (Gaps)</h4>
                  <div className="space-y-4">
                    {data.gapsAndChallenges?.map((g: any, i: number) => (
                      <div key={i} className="space-y-2">
                        <p className="text-xs font-bold text-red-900">Gap: {g.gap}</p>
                        <div className="p-3 bg-white/50 rounded-xl border border-red-50">
                          <p className="text-[10px] text-red-700 font-medium italic underline mb-1">Likely Challenge:</p>
                          <p className="text-[11px] text-gray-700">"{g.challenge}"</p>
                          <p className="text-[10px] text-emerald-600 font-bold mt-2">Best Defense:</p>
                          <p className="text-[11px] text-emerald-700">{g.suggestedDefense}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-widest text-amber-500">Salary Strategy</h4>
                  <div className="p-5 bg-amber-50/50 border border-amber-100 rounded-3xl text-[11px] text-amber-900 leading-relaxed">
                    {data.salaryAdvice}
                  </div>
                </section>

                <section className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-widest text-gray-400">Post-Interview Email</h4>
                  <div className="p-5 bg-gray-900 text-gray-300 rounded-3xl text-[10px] font-mono whitespace-pre-wrap leading-relaxed">
                    {data.followUpEmail}
                  </div>
                  <CopyTextButton text={data.followUpEmail} label="Copy email template" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
                </section>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-20 text-center text-gray-500">Preparation pack could not be generated.</div>
        )}

        <div className="p-8 bg-gray-50 border-t border-gray-100 flex justify-between items-center bg-white sticky bottom-0">
          <div className="text-[10px] text-gray-400 italic">
            Focus Concept: <span className="font-bold text-gray-500">{data?.answerStructure || "STAR Method"}</span>
          </div>
          <button disabled={!data||loading||!!error} 
            onClick={onClose}
            className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold hover:bg-indigo-700 shadow-lg shadow-indigo-100 active:scale-95 transition-all"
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
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-2xl"><FileText size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI Cover Letter & DIN 5008 Anschreiben</h3>
              <p className="text-xs text-gray-500">Tailored German/English application letter for {job.company}</p>
            </div>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-indigo-600" />
            <p className="text-sm font-bold text-gray-700">Drafting German DIN 5008 Anschreiben & Pitch...</p>
          </div>
        ) : data ? (
          <div className="p-6 overflow-y-auto space-y-6">
            <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600">Subject Line</p>
                <p className="text-sm font-bold text-gray-900 mt-0.5">{data.subjectLine}</p>
              </div>
              <CopyTextButton text={data.subjectLine} label="Copy subject" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-gray-500">Formatted Cover Letter</span>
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
          <div className="p-12 text-center text-gray-500">Failed to generate cover letter.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 2. AI Salary Benchmark & Tax Calculator --- */
const SalaryBenchmarkModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("salary_benchmark",profile,job,profileArtifactFetch);



  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl"><DollarSign size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI DACH Salary & Tax Benchmark</h3>
              <p className="text-xs text-gray-500">Gross-to-Net calculator & negotiation insights for {job.company}</p>
            </div>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-emerald-600" />
            <p className="text-sm font-bold text-gray-700">Calculating DACH Market Salary & Tax Adjustments...</p>
          </div>
        ) : data ? (
          <div className="p-6 overflow-y-auto space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider">Gross Range (Yearly)</span>
                <p className="text-xl font-black text-emerald-900 mt-1">{data.estimatedGrossRangeYearly}</p>
                <p className="text-[10px] text-emerald-600 font-bold mt-1">{data.country}</p>
              </div>
              <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl">
                <span className="text-[10px] font-black uppercase text-indigo-700 tracking-wider">Salary Structure</span>
                <p className="text-sm font-bold text-indigo-900 mt-1">{data.monthlyStructure}</p>
              </div>
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl">
                <span className="text-[10px] font-black uppercase text-amber-700 tracking-wider">Est. Net Monthly</span>
                <p className="text-xl font-black text-amber-900 mt-1">{data.estimatedNetMonthly}</p>
                <p className="text-[10px] text-amber-700 mt-1">After AT/DE/CH taxes</p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-500">Key Negotiation Leverage Points</h4>
              <div className="space-y-2">
                {data.keyNegotiationPoints?.map((p: string, i: number) => (
                  <div key={i} className="flex items-start space-x-2 p-3 bg-gray-50 rounded-xl border border-gray-100">
                    <CheckCircle size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                    <span className="text-xs font-medium text-gray-800">{p}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-500">Interview Negotiation Script (German)</h4>
              <div className="p-4 bg-gray-900 text-gray-100 rounded-2xl text-xs font-mono leading-relaxed">
                {data.negotiationScriptGerman}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-500">Failed to calculate salary benchmark.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 3. AI Skill Gap & 14-Day Micro-learning Roadmap --- */
const SkillGapRoadmapModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("skill_gap",profile,job,profileArtifactFetch);



  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl"><BookOpen size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI Skill Gap & 14-Day Roadmap</h3>
              <p className="text-xs text-gray-500">Actionable plan to bridge qualification gaps for {job.title}</p>
            </div>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-amber-600" />
            <p className="text-sm font-bold text-gray-700">Analyzing Skill Gaps & Building 14-Day Roadmap...</p>
          </div>
        ) : data ? (
          <div className="p-6 overflow-y-auto space-y-6">
            <div className="p-4 bg-amber-50/80 border border-amber-200/80 rounded-2xl flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-700">Missing Mandatory Skills</span>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {data.missingRequiredSkills?.map((s: string, i: number) => (
                    <span key={i} className="px-2.5 py-1 bg-white text-amber-900 border border-amber-300 rounded-lg text-xs font-bold">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black text-amber-800">{data.overallMatchScore}%</span>
                <span className="block text-[9px] text-amber-600 font-bold uppercase">Current Match</span>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-500">14-Day Micro-Learning Action Plan</h4>
              <div className="space-y-3">
                {data.roadmapDays?.map((item: any, idx: number) => (
                  <div key={idx} className="p-4 bg-gray-50 border border-gray-100 rounded-2xl space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-md text-[10px] font-bold">{item.day}</span>
                      <span className="text-xs font-bold text-gray-700">{item.focus}</span>
                    </div>
                    <p className="text-xs text-gray-800 mt-2">{item.action}</p>
                    {item.freeResource && (
                      <p className="text-[11px] text-indigo-600 font-bold mt-1">Resource: {item.freeResource}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-500">Failed to analyze skill gaps.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 4. AI Cold Outreach & Recruiter Message Drafter --- */
const ColdOutreachModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("cold_outreach",profile,job,profileArtifactFetch);






  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-2xl"><Send size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI XING & LinkedIn Recruiter Outreach</h3>
              <p className="text-xs text-gray-500">Personalized outreach messages for recruiters at {job.company}</p>
            </div>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-blue-600" />
            <p className="text-sm font-bold text-gray-700">Drafting German (Sie) & LinkedIn InMail messages...</p>
          </div>
        ) : data ? (
          <div className="p-6 overflow-y-auto space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-blue-700">XING Message (German - Formal "Sie")</span>
                <CopyTextButton text={data.xingMessageGerman} label="Copy XING message" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
              </div>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-800 leading-relaxed font-sans whitespace-pre-wrap">
                {data.xingMessageGerman}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-indigo-700">LinkedIn InMail (English/German)</span>
                <CopyTextButton text={data.linkedInMessageEnglish} label="Copy LinkedIn message" isCurrent={()=>auth.currentUser?.uid===profile.userId}/>
              </div>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-800 leading-relaxed font-sans whitespace-pre-wrap">
                {data.linkedInMessageEnglish}
              </div>
            </div>

            {data.followUpMessage && (
              <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl space-y-1">
                <span className="text-[10px] font-black uppercase text-amber-700">5-Day Follow Up Message</span>
                <p className="text-xs text-amber-900">{data.followUpMessage}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="p-12 text-center text-gray-500">Failed to generate outreach messages.</div>
        )}
      </motion.div>
    </div>
  );
};

/* --- 5. AI DACH Visa & Relocation Eligibility Calculator --- */
const VisaRelocationModal = ({ profile, job, onClose }: { profile: UserProfile, job: any, onClose: () => void }) => {
  const {data,loading,error,retry,cancel}=useArtifact("visa_guide",profile,job,profileArtifactFetch);



  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-purple-50 text-purple-600 rounded-2xl"><Plane size={22} /></div>
            <div>
              <h3 className="text-lg font-bold text-gray-900">AI DACH Visa & Relocation Checker</h3>
              <p className="text-xs text-gray-500">Work permit & immigration point analysis for {job.location || 'DACH'}</p>
            </div>
          </div>
          <button aria-label="Close tool" onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100"><X size={20} /></button>
        </div>

        <ArtifactRecovery loading={loading} error={error} retry={retry} cancel={cancel}/>
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-4">
            <Loader2 size={36} className="animate-spin text-purple-600" />
            <p className="text-sm font-bold text-gray-700">Evaluating Rot-Weiß-Rot / Chancenkarte / EU Blue Card Points...</p>
          </div>
        ) : data ? (
          <div className="p-6 overflow-y-auto space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 bg-purple-50 border border-purple-100 rounded-2xl">
                <span className="text-[10px] font-black uppercase text-purple-700 tracking-wider">Visa Category</span>
                <p className="text-sm font-bold text-purple-900 mt-1">{data.visaCategory}</p>
                <p className="text-[10px] text-purple-600 font-bold mt-0.5">{data.targetCountry}</p>
              </div>
              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl">
                <span className="text-[10px] font-black uppercase text-emerald-700 tracking-wider">Estimated Score & Status</span>
                <p className="text-lg font-black text-emerald-900 mt-1">{data.estimatedPointsScore}</p>
                <span className="inline-block px-2 py-0.5 bg-emerald-200 text-emerald-800 rounded-md text-[10px] font-bold mt-1">{data.eligibilityStatus}</span>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-500">Required Documents Checklist</h4>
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
              <h4 className="text-xs font-black uppercase tracking-wider text-gray-500">Local Registration & Setup (Anmeldung, E-Card, Tax)</h4>
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl text-xs text-gray-700 leading-relaxed">
                {data.localRegistrationAdvice}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-gray-500">Failed to evaluate visa eligibility.</div>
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
    <div role="dialog" aria-modal="true" aria-label="Mark as Applied" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-6 bg-opacity-50">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-white rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl flex flex-col"
      >
        <div className="p-6 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900 flex items-center space-x-2">
            <span className="w-1.5 h-5 bg-emerald-500 rounded-full"></span>
            <span>Mark as Applied</span>
          </h3>
          <button aria-label="Close Mark as Applied" disabled={save.busy} onClick={()=>save.dismiss(onClose)} className="text-gray-400 hover:text-gray-600 transition-colors">
            <XCircle size={22} />
          </button>
        </div>

        {save.error&&<p role="alert" className="px-6 text-red-700">{save.error}</p>}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1.5 flex flex-col">
            <label htmlFor="application-mark-0" className="text-xs font-bold text-gray-500 uppercase tracking-wider">Application Date *</label>
            <input id="application-mark-0" disabled={save.busy}
              type="date"
              required
              value={applicationCalendarDay(appliedAt) ?? ''}
              onChange={e => edit('appliedAt',()=>setAppliedAt(e.target.value))}
              className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
            />
          </div>

          <div className="space-y-1.5 flex flex-col">
            <label htmlFor="application-mark-1" className="text-xs font-bold text-gray-500 uppercase tracking-wider">Notes</label>
            <textarea id="application-mark-1" disabled={save.busy} maxLength={20000}
              rows={3}
              value={notes}
              onChange={e => edit('notes',()=>setNotes(e.target.value))}
              placeholder="e.g. Applied via corporate site, referred by contact..."
              className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium"
            />
          </div>

          <div className="space-y-1.5 flex flex-col">
            <label htmlFor="application-mark-2" className="text-xs font-bold text-gray-500 uppercase tracking-wider">Follow-up Date (Optional)</label>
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
              className="flex-1 px-4 py-3 border border-gray-100 rounded-xl font-bold text-gray-500 hover:bg-gray-50 transition-all text-xs"
            >
              Cancel
            </button>
            <button disabled={save.busy}
              type="submit"
              className="flex-1 px-4 py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 shadow-md transition-all text-xs"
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
    <div role="dialog" aria-modal="true" aria-label="Application Details" className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-center justify-center p-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-[2.5rem] w-full max-w-lg overflow-hidden shadow-2xl"
      >
        <div className="p-8 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900">Application Details</h3>
          <button aria-label="Close Application Details" disabled={save.busy} onClick={()=>save.dismiss(onClose)} className="text-gray-400 hover:text-gray-600">
            <XCircle size={24} />
          </button>
        </div>
        
        <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="application-details-0" className="text-xs font-bold text-gray-400 uppercase tracking-wider">Application Date</label>
              <input id="application-details-0" disabled={save.busy}
                type="date"
                value={data.appliedAt.split('T')[0]}
                onChange={e => {const value=e.target.value;edit('appliedAt',()=>setData(current=>({...current, appliedAt:value})));}}
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="application-details-1" className="text-xs font-bold text-gray-400 uppercase tracking-wider">CV Version</label>
              <input id="application-details-1" disabled={save.busy}
                type="text"
                value={data.cvVersionUsed}
                onChange={e => {const value=e.target.value;edit('cvVersionUsed',()=>setData(current=>({...current, cvVersionUsed:value})));}}
                placeholder="e.g. V1, Tailored"
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label htmlFor="application-details-2" className="text-xs font-bold text-gray-400 uppercase tracking-wider">Interview Date</label>
              <input id="application-details-2" disabled={save.busy}
                type="date"
                value={data.interviewDate.split('T')[0]}
                onChange={e => {const value=e.target.value;edit('interviewDate',()=>setData(current=>({...current, interviewDate:value})));}}
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="application-details-3" className="text-xs font-bold text-gray-400 uppercase tracking-wider">Follow-up Date</label>
              <input id="application-details-3" disabled={save.busy}
                type="date"
                value={data.followUpDate.split('T')[0]}
                onChange={e => {const value=e.target.value;edit('followUpDate',()=>setData(current=>({...current, followUpDate:value})));}}
                className="w-full p-3 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
          </div>
          
          <div className="space-y-2">
             <label htmlFor="application-details-4" className="text-xs font-bold text-gray-400 uppercase tracking-wider">Notes</label>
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
        <div className="p-8 bg-gray-50 border-t border-gray-100 flex space-x-4">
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
  return (
    <motion.div 
      layout
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="bg-white border border-gray-100 p-6 rounded-3xl shadow-sm hover:shadow-md transition-shadow group"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center justify-between mb-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-indigo-600">{job.company}</span>
                  <span className="text-gray-300">•</span>
                  <span className="text-xs text-gray-400">{job.location}</span>
                  {job.remoteType && job.remoteType !== 'unknown' && (
                    <span className="px-2 py-0.5 bg-gray-100 text-gray-500 rounded-lg text-[10px] font-bold uppercase tracking-wider">
                      {job.remoteType}
                    </span>
                  )}
                  {job.matchData.recommendedAction && (
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                      job.matchData.recommendedAction === 'apply now' ? 'bg-emerald-100 text-emerald-700' : 
                      job.matchData.recommendedAction === 'maybe apply' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                      {job.matchData.recommendedAction}
                    </span>
                  )}
                  <div className="flex items-center space-x-1 ml-2">
                    <div className={`w-1.5 h-1.5 rounded-full ${job.sourceTrustLevel === 'high' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                    <span className="text-[9px] font-black uppercase text-gray-400 tracking-tighter">
                      {job.sourceType === 'manual' ? 'Added by you' : `Verified ${job.source === 'lever' || job.source === 'greenhouse' ? 'ATS' : 'Source'}`} 
                      {job.applyLinkQuality && <span className="ml-1 text-indigo-300">({job.applyLinkQuality.replace(/_/g, ' ')})</span>}
                    </span>
                  </div>
                </div>
            <StatusSelector 
              status={job.matchData.status || 'new'} 
              onStatusChange={(s) => {
                if (s === 'applied') {
                  setShowMarkAppliedModal(true);
                } else {
                  changeStatus(s);
                }
              }} 
            />
          </div>
          
          <h4 className="text-xl font-bold text-gray-900 mb-2 group-hover:text-indigo-600 transition-colors">
            {job.title}
          </h4>
          
          <p className="text-sm text-gray-600 mb-4 line-clamp-2">
            {job.matchData?.explanation || job.description.slice(0, 150) + "..."}
          </p>
          
          {job.matchData?.score > 0 && !isTracker && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div className="space-y-1.5">
                <span className="text-[10px] uppercase font-black text-emerald-600 tracking-wider">Top Reasons</span>
                <ul className="space-y-1">
                  {job.matchData.reasons?.slice(0, 3).map((r: string, i: number) => (
                    <li key={i} className="text-[11px] text-gray-600 flex items-start gap-1.5">
                      <div className="mt-1 w-1 h-1 bg-emerald-400 rounded-full flex-shrink-0" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <span className="text-[10px] uppercase font-black text-amber-600 tracking-wider">Potential Risks</span>
                <ul className="space-y-1">
                  {job.matchData.risks?.slice(0, 3).map((r: string, i: number) => (
                    <li key={i} className="text-[11px] text-gray-600 flex items-start gap-1.5">
                      <div className="mt-1 w-1 h-1 bg-amber-400 rounded-full flex-shrink-0" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {isTracker && (
            <div className="flex flex-wrap gap-4 mb-4 p-4 bg-gray-50 rounded-2xl border border-gray-100">
               <div className="flex items-center space-x-2 text-[11px] text-gray-500 font-medium">
                  <Calendar size={14} className="text-indigo-400" />
                  <span>Applied: {formatApplicationCalendarDate(job.matchData.appliedAt)}</span>
               </div>
               {job.matchData.interviewDate && (
                 <div className="flex items-center space-x-2 text-[11px] text-gray-500 font-medium">
                    <Clock size={14} className="text-pink-400" />
                    <span>Interview: {formatApplicationCalendarDate(job.matchData.interviewDate)}</span>
                 </div>
               )}
               <button 
                 type="button"
                 onClick={() => setShowDetails(true)}
                 className="flex items-center space-x-2 text-[11px] text-indigo-600 font-bold hover:underline"
               >
                  <Edit3 size={14} />
                  <span>Update Tracker</span>
               </button>
            </div>
          )}

          {statusSave.error&&<p role="alert" className="text-red-700">{statusSave.error}</p>}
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

          {/* AI Accelerators Suite Ribbon */}
          <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap items-center gap-2 bg-gradient-to-r from-indigo-50/60 via-purple-50/40 to-blue-50/60 p-3 rounded-2xl">
            <span className="text-[10px] font-black uppercase text-indigo-700 flex items-center space-x-1 mr-1">
              <Sparkles size={12} className="animate-pulse" />
              <span>AI Career Accelerators:</span>
            </span>
            <button 
              type="button" 
              onClick={() => setShowTailoring(true)} 
              className="px-2.5 py-1 bg-white text-indigo-700 border border-indigo-200/80 hover:bg-indigo-50 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <FileText size={12} />
              <span>Tailor CV</span>
            </button>
            <button 
              type="button" 
              onClick={() => setShowCoverLetter(true)} 
              className="px-2.5 py-1 bg-white text-purple-700 border border-purple-200/80 hover:bg-purple-50 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <FileEdit size={12} />
              <span>Anschreiben</span>
            </button>
            <button 
              type="button" 
              onClick={() => setShowPrep(true)} 
              className="px-2.5 py-1 bg-white text-pink-700 border border-pink-200/80 hover:bg-pink-50 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <BrainCircuit size={12} />
              <span>Interview Prep</span>
            </button>
            <button 
              type="button" 
              onClick={() => setShowSalary(true)} 
              className="px-2.5 py-1 bg-white text-emerald-700 border border-emerald-200/80 hover:bg-emerald-50 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <DollarSign size={12} />
              <span>Salary & Tax</span>
            </button>
            <button 
              type="button" 
              onClick={() => setShowSkillGap(true)} 
              className="px-2.5 py-1 bg-white text-amber-700 border border-amber-200/80 hover:bg-amber-50 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <BookOpen size={12} />
              <span>Skill Roadmap</span>
            </button>
            <button 
              type="button" 
              onClick={() => setShowOutreach(true)} 
              className="px-2.5 py-1 bg-white text-blue-700 border border-blue-200/80 hover:bg-blue-50 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <Send size={12} />
              <span>XING & LinkedIn</span>
            </button>
            <button 
              type="button" 
              onClick={() => setShowVisa(true)} 
              className="px-2.5 py-1 bg-white text-purple-800 border border-purple-300/80 hover:bg-purple-100 rounded-xl text-[11px] font-bold flex items-center space-x-1 shadow-2xs active:scale-95 transition-all"
            >
              <Plane size={12} />
              <span>Visa Check</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-4">
            {job.salaryText && (
              <div className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-lg border border-emerald-100 flex items-center">
                {job.salaryText}
              </div>
            )}
            <div className="px-2 py-1 bg-gray-50 text-gray-400 text-[9px] font-bold rounded-lg border border-gray-100 flex items-center space-x-1">
              <Clock size={10} />
              <span>Fetched {Math.round((new Date().getTime() - new Date(job.fetchedAt).getTime()) / (1000 * 60 * 60))}h ago</span>
            </div>
            
            <div className="flex-1 min-w-[12px]" />

            <div className="flex flex-wrap items-center gap-2">
              <button 
                type="button"
                disabled={statusSave.busy} onClick={() => changeStatus('saved')}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                  job.matchData.status === 'saved' 
                    ? 'bg-amber-150 text-amber-800 border border-amber-300 shadow-sm' 
                    : 'bg-gray-50 text-gray-600 hover:bg-amber-50 hover:text-amber-700 border border-transparent'
                }`}
                title="Save for Later"
              >
                <Save size={14} />
                <span>{job.matchData.status === 'saved' ? 'Saved' : 'Save'}</span>
              </button>

              <button 
                type="button"
                disabled={statusSave.busy} onClick={() => changeStatus('skipped')}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                  job.matchData.status === 'skipped' 
                    ? 'bg-red-100 text-red-800 border border-red-200' 
                    : 'bg-gray-50 text-gray-600 hover:bg-red-50 hover:text-red-700 border border-transparent'
                }`}
                title="Skip Job"
              >
                <XCircle size={14} />
                <span>{job.matchData.status === 'skipped' ? 'Skipped' : 'Skip'}</span>
              </button>

              <button 
                type="button"
                onClick={() => setShowMarkAppliedModal(true)}
                className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                  job.matchData.status === 'applied' 
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                    : 'bg-gray-50 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 border border-transparent'
                }`}
              >
                <CheckCircle size={14} />
                <span>{job.matchData.status === 'applied' ? 'Applied' : 'Mark Applied'}</span>
              </button>

              <a 
                href={(!job.applyUrl || job.applyUrl === "#") ? "https://www.example.com" : job.applyUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                onClick={(e) => {
                  trackEvent(profile.userId, "apply_link_clicked", { jobId: job.id });
                  if (!job.applyUrl || job.applyUrl === "#") {
                    e.preventDefault();
                  }
                }}
                className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 shadow-sm transition-all active:scale-95 text-center whitespace-nowrap"
              >
                Apply on Company Site
              </a>
            </div>
          </div>
          
          {(job.matchData.reasons?.length > 0 || job.matchData.risks?.length > 0) && (
            <div className="mt-6 pt-6 border-t border-gray-50 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">Why it matches</span>
                </div>
                <ul className="space-y-2">
                  {job.matchData.reasons.map((r: string, i: number) => (
                    <li key={i} className="text-xs text-gray-600 leading-tight flex items-start space-x-2">
                      <span className="text-emerald-400">✓</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <div className="w-1.5 h-1.5 bg-amber-500 rounded-full" />
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-600">Possible gaps/risks</span>
                </div>
                <ul className="space-y-2">
                  {job.matchData.risks.map((r: string, i: number) => (
                    <li key={i} className="text-xs text-gray-600 leading-tight flex items-start space-x-2">
                      <span className="text-amber-400">!</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 mt-6">
             <button 
              type="button"
              onClick={() => {
                setShowTailoring(true);
                trackEvent(profile.userId, "cv_tailoring_clicked", { jobId: job.id });
              }}
              className={`bg-white border border-gray-100 text-gray-500 px-4 py-2 rounded-xl text-[10px] uppercase font-black tracking-widest transition-all active:scale-95 hover:bg-gray-50 hover:text-indigo-600 hover:border-indigo-100 flex items-center space-x-2`}
            >
              <FileEdit size={14} />
              <span>Tailor CV</span>
            </button>
            <button 
              type="button"
              onClick={() => {
                setShowPrep(true);
                trackEvent(profile.userId, "interview_prep_clicked", { jobId: job.id });
              }}
              className={`bg-white border border-gray-100 text-gray-500 px-4 py-2 rounded-xl text-[10px] uppercase font-black tracking-widest transition-all active:scale-95 hover:bg-indigo-50/50 hover:text-indigo-600 hover:border-indigo-100 flex items-center space-x-2`}
            >
              <Users size={14} />
              <span>Prep Interview</span>
            </button>
            <button 
              onClick={async () => {
                const comment = prompt("What's wrong? (e.g. broken link, duplicate, irrelevant role)");
                if (comment) {
                  try {
                    await setDoc(doc(collection(db, "feedback")), {
                      userId: profile.userId,
                      jobId: job.id,
                      category: comment.toLowerCase().includes("link") ? "broken_link" : 
                                comment.toLowerCase().includes("duplicate") ? "duplicate" : 
                                comment.toLowerCase().includes("match") ? "bad_match" : "other",
                      comment,
                      createdAt: new Date().toISOString()
                    });
                    trackEvent(profile.userId, "bad_match_reported", { jobId: job.id, category: comment });
                    if (comment.toLowerCase().includes("link")) {
                       await updateDoc(doc(db, "jobs", job.id), { brokenLinkReported: true });
                       trackEvent(profile.userId, "broken_link_reported", { jobId: job.id });
                    }
                    alert("Feedback sent to curator. Thank you!");
                  } catch (e) { console.error(e); }
                }
              }}
              className="p-2 text-gray-300 hover:text-red-400 transition-colors ml-auto tooltip"
              title="Report Issue"
            >
              <AlertCircle size={16} />
            </button>
          </div>
        </div>
        
        <div className="flex flex-col items-center justify-center p-3 bg-indigo-50 rounded-2xl min-w-[70px]">
          <span className="text-2xl font-black text-indigo-700">{job.matchData?.score || 0}</span>
          <span className="text-[8px] uppercase font-black tracking-tighter text-indigo-300">Score</span>
        </div>
      </div>
    </motion.div>
  );
};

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
  sourceWarning = null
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
}) => {
  const [activeTab, setActiveTab] = useState<"search" | "tracker">("search");
  
  const defaultFilters = { minScore: null as number | null, applyNowOnly: false, workMode: 'any', hasSalary: false, statusOnly: false };
  const [searchFilters, setSearchFilters] = useState(defaultFilters);
  const [trackerFilters, setTrackerFilters] = useState(defaultFilters);
  const [reviewFollowUps, setReviewFollowUps] = useState(false);

  const isSearch = activeTab === 'search';
  const { minScore, applyNowOnly, workMode, hasSalary, statusOnly } = isSearch ? searchFilters : trackerFilters;
  const setFilters = isSearch ? setSearchFilters : setTrackerFilters;
  const reviewingFollowUps = !isSearch && reviewFollowUps;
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
    <div className="max-w-6xl mx-auto px-6 py-10">
      <SourceHealthNotice message={sourceWarning} />
      <div className="mb-12">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
          <h2 className="text-4xl font-bold text-gray-900 tracking-tight">Career Dashboard</h2>
          <button 
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onRefresh();
            }}
            disabled={isRefreshing}
            className="flex items-center space-x-2 px-6 py-3 bg-white border border-gray-100 rounded-2xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all shadow-sm active:scale-95 disabled:opacity-50"
          >
            <Activity className={isRefreshing ? "animate-spin" : ""} size={18} />
            <span>{isRefreshing ? "Scanning Markets..." : "Refresh Matches"}</span>
          </button>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {[
            { label: 'New Matches', count: counters.new, icon: BrainCircuit, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Saved', count: counters.saved, icon: Save, color: 'text-amber-600', bg: 'bg-amber-50' },
            { label: 'Applied', count: counters.applied, icon: Briefcase, color: 'text-indigo-600', bg: 'bg-indigo-50' },
            { label: 'Interviews', count: counters.interviews, icon: Clock, color: 'text-pink-600', bg: 'bg-pink-50' },
            { label: 'Follow Ups', count: counters.followUps, icon: MessageSquare, color: 'text-purple-600', bg: 'bg-purple-50' },
            { label: 'Rejected', count: counters.rejected, icon: XCircle, color: 'text-red-600', bg: 'bg-red-50' },
            { label: 'Offers', count: counters.offers, icon: Star, color: 'text-emerald-600', bg: 'bg-emerald-50' },
          ].map((c, i) => (
            <div key={i} className="p-4 bg-white border border-gray-100 rounded-3xl shadow-sm">
              <div className={`w-10 h-10 ${c.bg} ${c.color} rounded-2xl flex items-center justify-center mb-3`}>
                <c.icon size={20} />
              </div>
              <p className="text-[10px] uppercase font-black tracking-wider text-gray-400">{c.label}</p>
              <p className="text-2xl font-black text-gray-900">{c.count}</p>
            </div>
          ))}
        </div>
      </div>

      {unsavedChanges.length > 0 && (
        <div className="mb-8 p-6 bg-amber-50 border border-amber-100 rounded-[2.5rem] flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-white rounded-2xl text-amber-650 shadow-sm">
              <AlertCircle size={24} className="text-amber-500" />
            </div>
            <div>
              <p className="text-sm font-black text-amber-900 uppercase tracking-widest mb-1">Unsaved Tracker Changes ({unsavedChanges.length})</p>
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
        <div className="mb-8 p-6 bg-purple-50 border border-purple-100 rounded-[2.5rem] flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center space-x-4">
            <div className="p-3 bg-white rounded-2xl text-purple-600 shadow-sm">
              <BellRing size={24} />
            </div>
            <div>
              <p className="text-sm font-black text-purple-900 uppercase tracking-widest mb-1">Follow-ups Due</p>
              <p className="text-xs text-purple-700">You have {dueFollowUps.length} application{dueFollowUps.length > 1 ? 's' : ''} waiting for a follow-up.</p>
            </div>
          </div>
          <button 
            type="button"
            aria-pressed={reviewingFollowUps}
            onClick={() => { setActiveTab("tracker"); setReviewFollowUps(true); }}
            className="px-6 py-3 bg-purple-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-purple-100 hover:bg-purple-700 transition-all active:scale-95"
          >
            Review Tracker
          </button>
        </div>
      )}

      <div className="flex border-b border-gray-100 mb-8 overflow-x-auto">
        <button 
          type="button"
          onClick={() => { setActiveTab("search"); setReviewFollowUps(false); }}
          aria-pressed={isSearch}
          className={`px-6 py-4 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${activeTab === 'search' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
        >
          Matching Search
        </button>
        <button 
          type="button"
          onClick={() => { setActiveTab("tracker"); setReviewFollowUps(false); }}
          aria-pressed={!isSearch}
          className={`px-6 py-4 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${activeTab === 'tracker' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
        >
          Application Tracker
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
        <div className="lg:col-span-1 space-y-6">
          {!reviewingFollowUps && <div className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center space-x-2">
              <span className="w-1.5 h-6 bg-indigo-600 rounded-full"></span>
              <span>Filters</span>
            </h3>
            
            <div className="space-y-6">
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400">Match Quality</label>
                <div className="flex flex-col gap-2">
                  <button 
                    type="button"
                    aria-pressed={minScore === 80}
                    onClick={() => setFilters(current => ({ ...current, minScore: current.minScore === 80 ? null : 80 }))}
                    className={`text-left px-4 py-3 rounded-xl text-xs font-bold transition-all ${minScore === 80 ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
                  >
                    Score &gt; 80
                  </button>
                  <button 
                    type="button"
                    aria-pressed={applyNowOnly}
                    onClick={() => setFilters(current => ({ ...current, applyNowOnly: !current.applyNowOnly }))}
                    className={`text-left px-4 py-3 rounded-xl text-xs font-bold transition-all ${applyNowOnly ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-100' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
                  >
                    Recommended: Apply Now
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <label htmlFor="dashboard-work-mode" className="text-[10px] font-black uppercase tracking-widest text-gray-400">Work Mode</label>
                <select id="dashboard-work-mode" 
                  value={workMode}
                  onChange={event => {
                    const workMode = event.target.value;
                    setFilters(current => ({ ...current, workMode }));
                  }}
                  className="w-full p-3 bg-gray-50 border-none rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-xs"
                >
                  <option value="any">Any Mode</option>
                  <option value="remote">Fully Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="on-site">On-site</option>
                </select>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400">Extras</label>
                <div className="space-y-2">
                  <label className="flex items-center space-x-3 p-3 bg-gray-50 rounded-xl cursor-pointer hover:bg-gray-100 transition-all">
                    <input type="checkbox" checked={hasSalary} onChange={() => setFilters(current => ({ ...current, hasSalary: !current.hasSalary }))} className="w-4 h-4 text-indigo-600 rounded-lg" />
                    <span className="text-xs font-bold text-gray-700">Salary Disclosed</span>
                  </label>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-gray-400">Quick Views</label>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    aria-pressed={statusOnly}
                    onClick={() => setFilters(current => ({ ...current, statusOnly: !current.statusOnly }))}
                    className={`text-left px-4 py-3 rounded-xl text-xs font-bold transition-all ${statusOnly ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}
                  >
                    {isSearch ? 'Show Saved Only' : 'Show Applied Only'}
                  </button>
                </div>
              </div>

              <button 
                type="button"
                onClick={() => setFilters(defaultFilters)}
                className="w-full py-3 text-xs font-bold text-indigo-600 hover:underline"
              >
                Clear All Filters
              </button>
            </div>
          </div>}

          <div className="p-6 bg-white border border-gray-100 rounded-3xl shadow-sm">
            <h3 className="font-bold text-gray-900 mb-4 flex items-center space-x-2">
              <span className="w-1.5 h-6 bg-indigo-600 rounded-full"></span>
              <span>Your Profile</span>
            </h3>
            {/* Same profile content... */}
            <div className="space-y-4">
              <div>
                <span className="text-xs text-gray-400 uppercase font-bold tracking-wider">Level</span>
                <p className="font-medium text-gray-900 capitalize">{profile.seniority}</p>
              </div>
              <div>
                <span className="text-xs text-gray-400 uppercase font-bold tracking-wider">Skills</span>
                <div className="flex flex-wrap gap-2 mt-2">
                  {profile.skills.slice(0, 8).map((s, i) => (
                    <span key={i} className="px-2.5 py-1 bg-gray-50 text-gray-600 rounded-lg text-xs font-medium">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3">
          {activeTab === 'search' ? (
            <>
              <AddJobByUrl profile={profile} onAdded={onJobAdded} />
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Active Matches</h2>
                <div className="text-sm font-medium text-gray-500">
                  Showing {filteredMatches.length} roles
                </div>
              </div>

              <div className="space-y-4">
                {filteredMatches.map((job) => (
                    <JobCard key={job.id} profile={profile} job={job} onUpdateStatus={onUpdateStatus} onUpdateDetails={onUpdateDetails} />
                  ))}
                {filteredMatches.length === 0 && (
                  <div className="py-20 text-center bg-white border border-gray-100 rounded-[3rem]">
                    <Search className="mx-auto text-gray-200 mb-4" size={48} />
                    <p className="text-gray-900 font-bold">{viewMatches.length ? 'No matches fit these filters' : 'No approved matches yet'}</p>
                    {viewMatches.length > 0 && <p className="text-gray-500 text-sm">Clear filters to review all available matches.</p>}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900 tracking-tight">{reviewingFollowUps ? 'Follow-ups Due' : 'In Progress'}</h2>
                <div role="status" className="text-sm font-medium text-gray-500">
                  {filteredMatches.length} {reviewingFollowUps ? 'due for follow-up' : 'active applications'}
                </div>
              </div>
              {reviewingFollowUps && (
                <button type="button" onClick={() => setReviewFollowUps(false)} className="mb-4 min-h-11 rounded-xl border border-indigo-200 px-4 text-sm font-bold text-indigo-700 focus-visible:outline-indigo-600">
                  Return to tracker filters
                </button>
              )}

              <div className="space-y-4">
                {filteredMatches.map((job) => (
                  <JobCard key={job.id} profile={profile} job={job} onUpdateStatus={onUpdateStatus} onUpdateDetails={onUpdateDetails} isTracker />
                ))}
                {filteredMatches.length === 0 && (
                  <div className="py-20 text-center bg-white border border-gray-100 rounded-[3rem]">
                    <Search className="mx-auto text-gray-200 mb-4" size={48} />
                    <p className="text-gray-900 font-bold">{reviewingFollowUps ? 'No follow-ups due' : viewMatches.length ? 'No applications match your filters' : 'No applications tracked yet'}</p>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const ProfileRecoveryNotice=({busy,error,onReload}:{busy:boolean;error:string|null;onReload:()=>void})=><section aria-label="Saved profile recovery" className="max-w-2xl mx-auto p-6 border border-amber-300 rounded-2xl">
  <p role="status">Profile save needs verification. Your draft is kept. Reload saved profile before processing or saving again; review the stored version before continuing.</p>
  {error&&<p role="alert">{error}</p>}<button type="button" disabled={busy} onClick={onReload} className="underline min-h-12 px-3 py-3">{busy?'Loading saved profile...':'Reload saved profile'}</button>
</section>;

export const AuthEntryNotice=({error,busy,onReload}:{error:string|null;busy:boolean;onReload:()=>void})=><section aria-label="Sign-in status" className="max-w-2xl mx-auto px-6 py-4">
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
  const [authError,setAuthError]=useState<string|null>(null);
  const loginAttempt=React.useRef<ReturnType<typeof createLoginAttempt>|null>(null);
  loginAttempt.current ??= createLoginAttempt(signInWithGoogle,{busy:setLoginBusy,error:setAuthError});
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
    accountGeneration.current++;profileWriteGuard.current.invalidate();loginAttempt.current!.invalidate();
    setLoginBusy(false);setIsAdminUser(false);setUser(null);setProfile(null);setMatches([]);setSourceWarning(null);setRestoreError(null);setHasParsedCv(false);setHasFetchedJobs(false);setLastParsedText(null);setParseError(null);setView('hero');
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

    return () => { generation++;loginAttempt.current!.invalidate();unsubscribe(); };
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
          setView("input");
        }
      } else {
        if (view !== "hero") {
          setView("hero");
        }
      }
    }
  }, [user, authLoading, view]);

  const handleLogin = () => loginAttempt.current!.run();

  const handleLogout = async () => {
    loginAttempt.current!.invalidate();setLoginBusy(false);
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
  const saveJobStatus = (jobId: string, status: JobMatch['status'], baseline: ReturnType<typeof applicationBaseline>) =>
    saveApplicationEdit(jobId, {status}, baseline);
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
      if(generation===accountGeneration.current)alert(err.message || "Something went wrong while scanning. Please try again.");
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
        <p className="text-gray-500 font-medium">Loading DACH Matcher...</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <Header 
        user={user} 
        isAdmin={isAdminUser} 
        currentView={view} 
        setView={setView} 
        onLogin={handleLogin} 
        onLogout={handleLogout}
        loginBusy={loginBusy} 
      />
      
      <main>
        {user&&profileRecovery&&<ProfileRecoveryNotice busy={profileRecovering} error={profileRecoveryError} onReload={reloadSavedProfile}/>}
        <AuthEntryNotice error={authError} busy={loginBusy} onReload={()=>window.location.reload()}/>
        {restoreError && (
          <div role="alert" className="max-w-2xl mx-auto my-8 p-6 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950">
            <p>{restoreError}</p>
            <button onClick={() => window.location.reload()} className="mt-4 px-6 py-3 rounded-xl bg-indigo-700 text-white font-bold">Reload saved results</button>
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
              <AdminDashboard />
            </motion.div>
          )}

          {view === "hero" && (
            <motion.div key="hero" exit={{ opacity: 0, y: -20 }}>
              <Hero onStart={() => user
                ? setView("input")
                : document.getElementById("sign-in")?.scrollIntoView({ behavior: "smooth", block: "center" })} />
              {!user && (
                <div id="sign-in" className="max-w-2xl mx-auto px-6 -mt-10">
                  <div className="p-8 bg-indigo-900 text-white rounded-[2.5rem] shadow-2xl flex flex-col md:flex-row items-center justify-between gap-6">
                    <div>
                      <h3 className="text-xl font-bold mb-2">Ready to find your next role?</h3>
                      <p className="text-indigo-200 text-sm">Sign in to unlock personalized AI matching for Austria.</p>
                    </div>
                    <button 
                      onClick={handleLogin}
                      disabled={loginBusy}
                      aria-busy={loginBusy}
                      className="whitespace-nowrap bg-white text-indigo-900 px-8 py-4 rounded-2xl font-bold hover:bg-indigo-50 transition-colors shadow-lg active:scale-95"
                    >
                      {loginBusy?"Signing in...":"Login with Google"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {view === "input" && (
            <motion.div 
              key={`input:${user?.uid||"signed-out"}`} 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="py-20 px-6"
            >
              <CVInput parseBlocked={profileRecovery} onParse={handleParseCV} onTextChange={handleCVTextChange} />
            </motion.div>
          )}

          {view === "preferences" && profile && (
            <motion.div 
              key="preferences" 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="py-20 px-6"
            >
              {isFetchingJobs ? (
                <div className="max-w-md mx-auto text-center py-20">
                  <div className="relative mb-8">
                    <div className="absolute inset-0 bg-indigo-100 rounded-full blur-3xl opacity-30 animate-pulse"></div>
                    <Loader2 className="animate-spin text-indigo-600 mx-auto relative z-10" size={64} strokeWidth={3} />
                  </div>
                  <h3 className="text-3xl font-black text-gray-900 mb-4 tracking-tight">Scanning the DACH Market...</h3>
                  <p className="text-gray-500 font-medium text-lg leading-relaxed">
                    We are analyzing Greenhouse, Lever, and Ashby boards, and using AI to find the best roles that match your profile.
                  </p>
                  <div className="mt-8 flex items-center justify-center space-x-2 text-xs font-black text-indigo-400 uppercase tracking-widest">
                    <span className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce"></span>
                    <span>Checking direct apply links</span>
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
              className="py-10"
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
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="py-20 border-t border-gray-100 bg-white mt-auto">
        <div className="max-w-6xl mx-auto px-6 text-center">
          <p className="text-gray-400 text-sm mb-4">© 2026 DACH Matcher. Designed for high-traction candidates.</p>
          <div className="flex items-center justify-center space-x-6 text-gray-400">
            <button onClick={() => setShowPrivacy(true)} className="hover:text-indigo-600 transition-colors">GDPR & Privacy</button>
            <button onClick={(e) => e.preventDefault()} className="hover:text-indigo-600 transition-colors">Terms</button>
            <button onClick={(e) => e.preventDefault()} className="hover:text-indigo-600 transition-colors">Feedback</button>
          </div>
        </div>
      </footer>

      {showPrivacy && (
        <div key={`${user?.uid||'signed-out'}:${profile?.userId||'no-profile'}`}><PrivacyModal 
          profile={profile}
          onUpdate={handlePrivacySave}
          onClose={() => setShowPrivacy(false)}
        /></div>
      )}
      {showBetaFeedback && user && (
        <BetaFeedbackModal 
          userId={user.uid}
          onClose={() => setShowBetaFeedback(false)}
        />
      )}
    </div>
  );
}
