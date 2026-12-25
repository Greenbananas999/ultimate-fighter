// Grow trees with ez-tree and save plain geometry for Blender.
// node trees.mjs '<jobs>' <path to ez-tree.es.js> <folder for the results>
import fs from 'fs';
globalThis.document={createElementNS:()=>({addEventListener(){},removeEventListener(){},set src(v){}}),createElement:()=>({getContext:()=>null})};
globalThis.Image=class{};
const {Tree}=await import(process.argv[3]);
const jobs=JSON.parse(process.argv[2]);
for(const [name,preset,seed,over] of jobs){
  const t=new Tree(); t.loadPreset(preset); t.options.seed=seed;
  const merge=(a,b)=>{for(const k in b) if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])) merge(a[k],b[k]); else a[k]=b[k]};
  if(over) merge(t.options,over);
  t.generate();
  const out={};
  for(const [k,m] of [['branches',t.branchesMesh],['leaves',t.leavesMesh]]){const g=m.geometry;out[k]={p:Array.from(g.attributes.position.array,x=>+x.toFixed(4)),n:Array.from(g.attributes.normal.array,x=>+x.toFixed(3)),uv:Array.from(g.attributes.uv.array,x=>+x.toFixed(4)),i:Array.from(g.index.array)}}
  g(out);
  function g(o){const h=Math.max(...o.branches.p.filter((_,i)=>i%3===1));console.log(name,'height',h.toFixed(1),'branch tris',o.branches.i.length/3,'leaf tris',o.leaves.i.length/3)}
  fs.writeFileSync(`${process.argv[4]}/${name}.json`,JSON.stringify(out));
}
