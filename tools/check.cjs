// Run with node tools/check.cjs from the root of the public repository.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const archive = { ...JSON.parse(fs.readFileSync('private/records.json', 'utf8')),
                  ...JSON.parse(fs.readFileSync('private/stories.json', 'utf8')) };
const setup = ['tree', 'views', 'sources', 'app']
  .map((n) => fs.readFileSync(n + '.js', 'utf8'))
  .join('\n')
  .split(/document\.addEventListener\(["']click["']/)[0];
vm.runInNewContext(
  setup +
    `
for(const ref of Object.keys(archive.sources))assert.ok(/^https?:/.test(reference(ref).url),ref)
for(const refs of [...Object.values(storySources),...Object.values(childSources)])for(const id of refs.split(' ')) reference(id);
for(const p of records){
 assert(p.name&&p.routes.length&&grades[p.grade]);
 assert.equal(p.supported,p.routes.some(r=>r.valid))
 if(p.private) assert(!p.birth&&!p.death)
 for(let [,,,refs] of p.events)for(let id of refs||[])assert(p.refs.includes(id))
}
for(let size of [390,1360]){
 innerWidth=size;
 for(let side of ['Both sides','Harper','Foster']){
  for(let i=1;i<=16;i++){
    state.side=side;state.active=new Set(all.filter((g,j)=>i===16?j<2:(i&(1<<j))));state.sure=i===16;
    recompute();buildNodes();
    const ids=new Set(nodes.map(n=>n.p.id))
    assert(visible.length===ids.size&&visible.every(p=>ids.has(p.id)))
    for(let n of nodes)for(let m of nodes){
      if(n.index<m.index&&n.depth===m.depth)assert(Math.abs(n.x-m.x)>=(n.narrow&&m.narrow?90:WIDTH),'Overlapping names '+n.p.id+' '+m.p.id)
    }
  }
 }
}
clearFilters()
for(let person of records){
 state.trace=person.id;recompute();buildNodes();
 const ids=new Set(nodes.map(n=>n.p.id));
 assert(ids.has(1)&&ids.has(person.id)&&visible.length===ids.size)
}
console.log(records.length+' people, '+records.filter(p=>p.supported).length+' on supported paths, '+Object.keys(archive.sources).length+' citations. All checks passed.')
`,
  { archive, assert, console, URL, innerWidth: 1360 },
);
