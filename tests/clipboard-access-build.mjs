import {build} from 'esbuild';
// Execute the actual click handler with a small hook/element double, not a browser or React DOM.
const hooks={name:'copy-click-hooks',setup(b){b.onResolve({filter:/^react$/},()=>({path:'react',namespace:'copy-hooks'}));b.onLoad({filter:/.*/,namespace:'copy-hooks'},()=>({contents:`
 export const useRef=current=>({current});
 export const useState=initial=>[initial,value=>globalThis.__copyReceipts.push(value)];
 export const useEffect=fn=>{fn()};
 export default {createElement:(type,props,...children)=>({type,props:{...props,children}})};
`,loader:'js'}));}};
await build({entryPoints:['tests/clipboard-access.test.tsx'],bundle:true,platform:'node',packages:'external',format:'esm',outfile:'.test-build/clipboard-access.test.mjs',plugins:[hooks],jsx:'transform'});
