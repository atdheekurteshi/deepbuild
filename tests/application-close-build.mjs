import {build} from 'esbuild';import {readFile} from 'node:fs/promises';
const hooks={name:'application-close-hooks',setup(b){b.onLoad({filter:/\/src\/App\.tsx$/},async a=>{const s=await readFile(a.path,'utf8');return{loader:'tsx',contents:`import React,{useState} from 'react';import {useConfirmedSave} from './lib/useConfirmedSave';import {applicationBaseline} from './lib/applicationEdits';
const icon=()=>null;
const DialogFocus=icon, ReportJob=icon, ChevronDown=icon, ExternalLink=icon, AlertCircle=icon, BookOpen=icon, BrainCircuit=icon, Calendar=icon, CheckCircle=icon, Clock=icon, DollarSign=icon, Edit3=icon,
 FileEdit=icon, FileText=icon, Plane=icon, Save=icon, Send=icon, Sparkles=icon, Users=icon, XCircle=icon;
const motion={div:'div'},StatusSelector='fixture-status-selector';
`+s.slice(s.indexOf('export const MarkAppliedModal'),s.indexOf('const Dashboard ='))};});b.onResolve({filter:/^react$/},()=>({path:'react',namespace:'application-hooks'}));b.onLoad({filter:/.*/,namespace:'application-hooks'},()=>({loader:'js',contents:`export const useState=v=>globalThis.__appHooks.state(v);export const useRef=v=>globalThis.__appHooks.ref(v);export const useEffect=(f,d)=>globalThis.__appHooks.effect(f,d);export default {useRef,createElement:(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}})};`}));}};
await build({entryPoints:['tests/application-close.test.tsx'],bundle:true,platform:'node',format:'esm',outfile:'.test-build/application-close.test.mjs',plugins:[hooks],jsx:'transform',tsconfigRaw:{compilerOptions:{jsx:'react'}}});
