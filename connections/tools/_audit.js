const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage();
await p.clock.install({time:new Date('2026-12-24T12:00:00Z')});
await p.route(/firebase|gstatic|googleapis/,r=>r.abort());
await p.goto('http://localhost:8123/connections/index.html');await p.waitForTimeout(3000);
const r=await p.evaluate(()=>{prepRule(false);
 const idx={};C.forEach((c,i)=>idx[c.c]=i);
 const CHK=[...new Set([...CHECK7,...CATS])];
 const wide=k=>(SUPER[k.label]||[]).map(l=>CATS.find(x=>x.label===l)).filter(Boolean);
 const bad=[];
 for(const key of Object.keys(CX_FIXED.days).sort()){if(key<'2026-12-24')continue;
  const f=CX_FIXED.days[key];const ks=f.map(g=>CATS.find(x=>x.label===CX_FIXED.labels[g[0]]));
  const issues=[];
  f.forEach((g,gi)=>{const k=ks[gi];if(!k){issues.push('nocat '+CX_FIXED.labels[g[0]]);return}
    const wrong=g.slice(1).filter(c=>!k.set[idx[c]]);if(wrong.length)issues.push('member '+k.label+': '+wrong.join())});
  const all=f.flatMap(g=>g.slice(1)).map(c=>idx[c]);
  const own=new Set(ks.filter(Boolean).map(k=>k.id));ks.filter(Boolean).forEach(k=>wide(k).forEach(w=>own.add(w.id)));
  CHK.filter(k=>!own.has(k.id)).forEach(k=>{if(all.filter(i=>k.set[i]).length===4)issues.push('stray '+k.label)});
  if(issues.length)bad.push([key,issues]);}
 return bad});
console.log(r.length,'bad days');console.log(r.map(x=>x[0]+': '+x[1].join(' | ')).join('\n'));await b.close()})()
