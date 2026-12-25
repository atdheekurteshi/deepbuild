import {build} from 'esbuild';
// The actual PreferencesForm is bundled; Firebase initialization is replaced only in this fixture.
const offline={name:'offline-fixture',setup(b){b.onLoad({filter:/\/src\/lib\/firebase\.ts$/},()=>({contents:'export const auth={},db={};export const signInAsGuest=async()=>{throw Error("Fixture guest disabled")};export const signInWithGoogle=()=>{throw Error("Fixture must not authenticate")};export const signInAsGuest=()=>{throw Error("Fixture must not authenticate")};',loader:'js'}));}};
await build({entryPoints:['tests/preference-lifecycle-harness.tsx'],bundle:true,format:'esm',outfile:'.test-build/preference-lifecycle-harness.js',plugins:[offline]});
await build({entryPoints:['tests/preference-lifecycle-render.test.tsx'],bundle:true,platform:'node',packages:'external',format:'esm',outfile:'.test-build/preference-lifecycle-render.test.mjs',plugins:[offline]});
const {writeFileSync}=await import('node:fs');
writeFileSync('.test-build/index.html','<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline preference journey fixture</title><div id="root"></div><script type="module" src="./preference-lifecycle-harness.js"></script></html>');
