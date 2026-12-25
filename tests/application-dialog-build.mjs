import {build} from 'esbuild';
const offline={name:'offline',setup(b){b.onLoad({filter:/\/src\/lib\/firebase\.ts$/},()=>({contents:'export const auth={},db={};export const signInAsGuest=async()=>{throw Error("Fixture guest disabled")};export const signInWithGoogle=async()=>{throw Error("Fixture auth disabled")};',loader:'js'}));}};
await build({entryPoints:['tests/application-dialog-render.test.tsx'],bundle:true,platform:'node',packages:'external',format:'esm',outfile:'.test-build/application-dialog-render.test.mjs',plugins:[offline]});
await build({entryPoints:['tests/application-dialog-harness.tsx'],bundle:true,platform:'browser',format:'esm',outfile:'.test-build/application-dialog-harness.js',plugins:[offline]});
