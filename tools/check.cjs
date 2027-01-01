// Run with node tools/check.cjs from the root of the public repository.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const archive = { ...JSON.parse(fs.readFileSync('private/records.json', 'utf8')),
                  ...JSON.parse(fs.readFileSync('private/stories.json', 'utf8')) };
const setup = ['icons', 'tree', 'views', 'sources', 'app']
  .map((n) => fs.readFileSync(n + '.js', 'utf8'))
  .join('\n')
  .split(/document\.addEventListener\(["']click["']/)[0];
vm.runInNewContext(
  setup +
    `
for(const ref of Object.keys(archive.sources))assert.ok(/^https?:/.test(reference(ref).url) ||
  (/^PK[0-9]+$/.test(ref) && reference(ref).url === '' &&
   reference(ref).type === 'Family papers' && [primaryLink(ref),citations(ref)].every(x =>
    x.includes('<button ') && x.includes('data-paper="'+ref+'"') && !x.includes('href='))),ref)
for(const refs of [...Object.values(storySources),...Object.values(childSources)])for(const id of refs.split(' ')) reference(id);
for(const p of records){
 assert(p.name&&p.routes.length&&grades[p.grade]);
 assert.equal(p.supported,p.routes.some(r=>r.valid))
 if(p.private) assert(!p.birth&&!p.death)
 for(let [,,,refs] of p.events)for(let id of refs||[])assert(p.refs.includes(id))
}
for (const [width,height] of [[320,568],[390,844],[768,1024],[844,390],[1024,768],[1280,800],[1440,900]]) {
 innerWidth=width;
 innerHeight=height;
 for(let side of ['Both sides','Harper','Foster']){
  for(let i=1;i<=16;i++){
    state.side=side;state.active=new Set(all.filter((g,j)=>i===16?j<2:(i&(1<<j))));state.sure=i===16;
    recompute();buildNodes();
    const ids=new Set(nodes.map(n=>n.p.id))
    if (width===390 && i===15) {
      const recent=nodes.filter(n=>n.depth<=2);
      const left=Math.min(...recent.map(n=>n.x-(n.narrow?45:WIDTH/2)));
      const right=Math.max(...recent.map(n=>n.x+(n.narrow?45:WIDTH/2)));
      assert(right-left<=width, 'Recent generations must fit at phone width');
    }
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
// Round-trip real filter choices without putting text searches in the fragment.
function roundTrip(view) {
 const hash=routeHash(view,0);
 assert(!hash.includes('private-query'));
 readFilters(view, new URLSearchParams(hash.split('?')[1]));
 assert.equal(routeHash(view,0), hash);
}
clearFilters();
assert.equal(routeHash('tree',1),'#tree/1');
state.trace=records.at(-1).id;
roundTrip('tree');
clearFilters();
state.side='Foster';
state.active=new Set(['supported','family']);
state.sure=true;
viewState.query=sourceState.q='private-query';
viewState.sort='Generation';
roundTrip('people');
assert(state.sure && state.side==='Foster');
viewState.kind='Birth';
viewState.era='1800s';
roundTrip('timeline');
viewState.region='North Carolina';
viewState.placeKind='Birthplaces';
roundTrip('places');
sourceState.type='Censuses';
sourceState.limit=sourceBatch*2;
roundTrip('sources');
readFilters('tree', new URLSearchParams('side=unknown&evidence=invalid'));
assert.equal(state.side,'Both sides');
assert.equal(state.active.size,all.length);
console.log(records.length+' people, '+records.filter(p=>p.supported).length+' on supported paths, '+Object.keys(archive.sources).length+' citations. All checks passed.')
`,
  { archive, assert, console, URL, URLSearchParams, innerWidth: 1360, innerHeight: 900 },
);
