// Makes the daily Connections puzzles in advance and rewrites connections/daily.js.
// Usage (from the repo root, with `python3 -m http.server 8123` running): node connections/tools/make-daily.js FROM TO
//   e.g. node connections/tools/make-daily.js 2026-12-19 2027-12-18
// Days before FROM are kept as they are. A category never comes back within 7 days, and none is used more than CAP times in
// the whole list, so no few categories (population, 2 colours...) take over.
const {chromium}=require('playwright'),fs=require('fs');
const [FROM,TO]=process.argv.slice(2),URL=process.env.URL||'http://localhost:8123/connections/index.html';
const file='connections/daily.js',src=fs.readFileSync(file,'utf8');
const head=src.slice(0,src.indexOf('const CX_FIXED='));
const old=JSON.parse(src.slice(src.indexOf('const CX_FIXED=')+15).replace(/;\s*$/,''));
(async()=>{const b=await chromium.launch();const p=await b.newPage();
await p.route(/firebase|gstatic|googleapis/,r=>r.abort());
await p.goto(URL);await p.waitForTimeout(3000);
const out=await p.evaluate(({FROM,TO,old})=>{
  const labels=old.labels.slice(),days={},num=l=>{let i=labels.indexOf(l);if(i<0){i=labels.length;labels.push(l)}return i};
  const keys=Object.keys(old.days).filter(k=>k<FROM).sort();keys.forEach(k=>days[k]=old.days[k]);
  const dates=[];for(let d=new Date(FROM+'T12:00:00Z');d<=new Date(TO+'T12:00:00Z');d=new Date(d.getTime()+864e5))dates.push(d.toISOString().slice(0,10));
  const eligible=new Set();CATS.forEach(k=>{if(EASY.has(k.label)&&SOV.filter(i=>k.set[i]).length>=4&&(EASY0.has(k.label)||TIER7[k.fam]!=null))eligible.add(k.label)});
  const size={};CATS.forEach(k=>size[k.label]=SOV.filter(i=>k.set[i]).length);
  const CAP=Math.ceil((dates.length*4)/eligible.size*1.6),used={},recent=[],log=[];
  // the checked categories: no other four of the 16 may share one (exactly four), unless it is (or contains) a real group
  prepRule(false);
  const CHK=[...new Set([...CHECK7,...CATS.filter(k=>OBVIOUS.has(k.label))])];
  const wide=k=>{const w=SUPER[k.label]||[];return w.map(l=>CATS.find(x=>x.label===l)).filter(Boolean)};
  function make(seed){const r=rngFrom(seed),P=pools7();if(P.some(t=>!t.length))return null;
    for(let a=0;a<300;a++){
      const ks=P.map(t=>{const f=t[Math.floor(r()*t.length)];return f[Math.floor(r()*f.length)]});
      if(new Set(ks.map(k=>k.fam)).size<4)continue;
      const ex=ks.map((kg,g)=>MEMBERS.get(kg).filter(i=>ks.every((k,h)=>h===g||!k.set[i])));
      if(ex.some(e=>e.length<4))continue;
      const own=new Set(ks.map(k=>k.id));ks.forEach(k=>wide(k).forEach(w=>own.add(w.id)));
      const chk=CHK.filter(k=>!own.has(k.id));
      for(let t=0;t<60;t++){
        const ms=ex.map(e=>{const big=shuffle(e.filter(isBig),r),small=shuffle(e.filter(i=>!isBig(i)),r);return [...big,...small].slice(0,4)});
        const all=ms.flat();if(new Set(all).size<16)continue;
        if(chk.some(k=>all.filter(i=>k.set[i]).length===4))continue;
        const groups=ms.map((m,g)=>({k:ks[g].id,t:g,m:m.map(i=>C[i].c)}));return {seed,groups}}}
    return null}
  const labelsOf=g=>g.map(x=>labels[x[0]]);
  const prev=Object.keys(days).sort().slice(-7).map(k=>labelsOf(days[k]));prev.forEach(r=>recent.push(r));
  for(const date of dates){let done=null;
    for(let cap=CAP;!done&&cap<CAP*3;cap+=2){
      CX_AVOID=new Set([...recent.slice(-7).flat(),...Object.keys(used).filter(l=>used[l]>=Math.min(cap,Math.max(4,Math.round(size[l]*0.7))+(cap-CAP)))]);
      const base=seedOf('connections-daily-'+date);
      for(let s=0;s<40&&!done;s++)done=make((base+s*104729)>>>0)}
    CX_AVOID=null;if(!done){log.push('FAIL '+date);continue}
    const ls=done.groups.map(g=>CATS[g.k].label);days[date]=done.groups.map((g,i)=>[num(ls[i]),...g.m]);
    recent.push(ls);ls.forEach(l=>used[l]=(used[l]||0)+1)}
  // days not made keep nothing: the page makes them from the date
  return {data:{labels,days},used,log,CAP,eligible:eligible.size}},{FROM,TO,old});
const keep=Object.keys(out.data.days).sort();const days={};keep.forEach(k=>days[k]=out.data.days[k]);
fs.writeFileSync(file,head+'const CX_FIXED='+JSON.stringify({labels:out.data.labels,days})+';\n');
console.log('cap',out.CAP,'eligible',out.eligible,'fails',out.log);
console.log(Object.entries(out.used).sort((a,b)=>b[1]-a[1]).slice(0,12).map(e=>e.join(': ')).join('\n'));
await b.close()})();
