import {build} from 'esbuild';
const offline={name:'offline-cv-auth',setup(b){b.onLoad({filter:/\/src\/lib\/firebase\.ts$/},()=>({contents:'export const auth={currentUser:{uid:"fixture",getIdToken:async()=>"fixture-token"}},db={};export const signInAsGuest=async()=>{throw Error("Fixture guest disabled")};export const signInWithGoogle=async()=>{throw Error("Fixture disabled")};',loader:'js'}));}};
await build({entryPoints:['tests/cv-access-harness.tsx'],bundle:true,format:'esm',outfile:'.test-build/cv-access-harness.js',plugins:[offline]});
