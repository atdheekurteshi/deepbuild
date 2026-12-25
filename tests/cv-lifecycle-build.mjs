import {build} from 'esbuild';
const offline={name:'offline',setup(b){b.onLoad({filter:/\/src\/lib\/firebase\.ts$/},()=>({contents:'export const auth={},db={};export const signInAsGuest=async()=>{throw Error("Fixture guest disabled")};export const signInWithGoogle=async()=>{throw Error("Fixture auth disabled")};',loader:'js'}));}};
await build({entryPoints:['tests/cv-lifecycle-harness.tsx'],bundle:true,format:'esm',outfile:'.test-build/cv-lifecycle-harness.js',plugins:[offline]});
