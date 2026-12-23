import {build} from 'esbuild';
const doubles={name:'artifact-control-doubles',setup(b){
 b.onResolve({filter:/^react$/},()=>({path:'react',namespace:'hook'}));b.onLoad({filter:/.*/,namespace:'hook'},()=>({loader:'js',contents:`export const useState=v=>globalThis.__artifactHooks.state(v);export const useRef=v=>globalThis.__artifactHooks.ref(v);export const useEffect=(f,d)=>globalThis.__artifactHooks.effect(f,d);`}));
 b.onLoad({filter:/\/src\/lib\/firebase\.ts$/},()=>({loader:'js',contents:`export const auth={get currentUser(){return globalThis.__artifactUser;}};`}));b.onResolve({filter:/^firebase\/auth$/},()=>({path:'auth',namespace:'auth'}));b.onLoad({filter:/.*/,namespace:'auth'},()=>({loader:'js',contents:`export const onAuthStateChanged=(_auth,next,error)=>{const observer={next,error,closed:false};globalThis.__artifactObservers.push(observer);return()=>observer.closed=true;};`}));
}};
await build({entryPoints:['tests/artifact-controls.test.ts'],bundle:true,platform:'node',format:'esm',outfile:'.test-build/artifact-controls.test.mjs',plugins:[doubles]});
