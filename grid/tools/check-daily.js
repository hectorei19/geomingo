// Checks the daily grids fixed in advance of Countries and Capitals (DAILY_FIXED) against today's data.
// A fixed day that no longer passes the game's check (an empty or "blockable" square) is silently replaced by a
// grid made at random, so run this after every change to data/ or to the categories, before opening the pull request:
//   node grid/tools/check-daily.js            (checks from tomorrow, Madrid time)
//   node grid/tools/check-daily.js 2026-12-07 (checks from that day, with the page's clock set to it)
// It lists: fixed days that fail, squares with fewer than 2 answers, and two days with the same 8 categories.
// Exit code 1 when something is wrong. Needs Playwright (require('playwright')); serves the repo itself.
const http=require('http'),fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const ROOT=path.resolve(__dirname,'../..');
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const madrid=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid'}).format(d);
const from=process.argv[2]||madrid(new Date(Date.now()+864e5));
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));
  if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
  r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
srv.listen(0,'127.0.0.1',async()=>{const base='http://127.0.0.1:'+srv.address().port;let bad=0;
  const b=await chromium.launch();
  for(const game of ['countries','capitals']){
    const p=await b.newPage();await p.clock.install({time:new Date(from+'T12:00:00Z')});
    await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    await p.goto(base+'/'+game+'/',{waitUntil:'load'});await p.waitForTimeout(1500);
    const res=await p.evaluate(from=>{const L=DAILY_FIXED.labels,D=DAILY_FIXED.days,fail=[],thin=[],dup=[],seen={};
      for(const key of Object.keys(D).sort()){if(key<from)continue;
        const sig=D[key].map(i=>L[i]).sort().join('|');if(seen[sig])dup.push(seen[sig]+' = '+key);else seen[sig]=key;
        const g=fixedDaily(key);if(!g){fail.push(key);continue}
        g.answers.forEach((a,i)=>{if(a.length<2)thin.push(key+' square '+(i+1))})}
      return {n:Object.keys(D).filter(k=>k>=from).length,fail,thin,dup}},from);
    await p.close();
    console.log(`${game}: ${res.n} fixed days from ${from}`);
    if(res.fail.length)console.log('  no longer pass the check ('+res.fail.length+'): '+res.fail.join(' '));
    if(res.thin.length)console.log('  squares with fewer than 2 answers ('+res.thin.length+'): '+res.thin.join(', '));
    if(res.dup.length)console.log('  same 8 categories ('+res.dup.length+'): '+res.dup.join(', '));
    if(!res.fail.length&&!res.thin.length&&!res.dup.length)console.log('  all good');
    bad+=res.fail.length+res.thin.length+res.dup.length}
  await b.close();srv.close();process.exit(bad?1:0)});
