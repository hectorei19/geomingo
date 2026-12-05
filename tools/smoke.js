// Opens every page in a phone-size browser, today and on days to come, and fails if a page shows a JavaScript error or
// stays empty (Héctor 2026-12-05, point 5 of the code review). Runs on GitHub for every pull request
// (.github/workflows/check.yml). Firebase's database is blocked here, so the check never touches the real rankings or
// stats; the pages must still open without it, as they do for a player offline.
//   npm i --no-save playwright && npx playwright install chromium && node tools/smoke.js
const http=require('http'),fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const ROOT=path.join(__dirname,'..'),PORT=8899;
const ALL=['/','/countries/','/capitals/','/connections/','/top10/','/silhouette/','/customs/','/flagpie/','/impostor/','/compass/','/privacy/'];
// SMOKE_PAGES=/customs/,/top10/ checks only those pages
const PAGES=process.env.SMOKE_PAGES?process.env.SMOKE_PAGES.split(','):ALL;
// today, tomorrow, and further days (a daily puzzle that runs out or breaks on a later day shows up here)
const DAYS=[0,1,7,30,60,120];
const TYPES={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';
  const f=path.join(ROOT,u);if(!f.startsWith(ROOT)){s.writeHead(403);return s.end()}
  fs.readFile(f,(e,d)=>{if(e){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream'});s.end(d)})});
// only for a computer that cannot reach gstatic.com: FIREBASE_SDK_DIR = a folder with firebase-*-compat.js (npm pack firebase)
const SDK=process.env.FIREBASE_SDK_DIR;
(async()=>{await new Promise(r=>server.listen(PORT,r));const b=await chromium.launch(),bad=[];let n=0;
  for(const d of DAYS){const when=new Date(Date.now()+d*864e5);when.setUTCHours(9,0,0,0);
    for(const p of PAGES){const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),pg=await ctx.newPage(),errs=[];
      await pg.clock.setFixedTime(when);
      pg.on('pageerror',e=>errs.push(e.message));
      await pg.route('**/*',r=>{const u=r.request().url();
        if(u.startsWith('http://localhost:'+PORT))return r.continue();
        const m=SDK&&u.match(/gstatic\.com\/firebasejs\/[^/]+\/([a-z-]+\.js)/);
        if(m)return r.fulfill({body:fs.readFileSync(path.join(SDK,m[1])),contentType:'text/javascript'});
        // the Firebase SDK and the fonts may load; the database, sign-in and visit counters may not
        if(!SDK&&/^https:\/\/(www\.gstatic\.com\/firebasejs\/|fonts\.(googleapis|gstatic)\.com\/)/.test(u))return r.continue();
        return r.abort()});
      try{await pg.goto('http://localhost:'+PORT+p,{waitUntil:'load',timeout:30000});await pg.waitForTimeout(2500);
        const text=await pg.evaluate(()=>document.body.innerText.trim().length);
        if(text<80)errs.push('the page is almost empty ('+text+' characters)')}
      catch(e){errs.push('did not open: '+e.message.split('\n')[0])}
      const day=when.toISOString().slice(0,10);n++;
      for(const e of errs)bad.push(p+' on '+day+': '+e);
      await ctx.close()}}
  await b.close();server.close();
  if(bad.length){console.log(bad.length+' problem'+(bad.length===1?'':'s')+' found:\n- '+bad.join('\n- '));process.exit(1)}
  console.log('All good: '+PAGES.length+' pages × '+DAYS.length+' days ('+n+' visits) opened with no error.')})();
