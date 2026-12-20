// Makes the per-game share images (brand/og/<game>.png, 1200x630): big game name, Mingo, the game's colour tile.
// Run: node brand/og/make.js   (needs playwright). The tile art is in brand/og/tiles/ (360x360, cut from the first images).
const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const OLD=path.join(__dirname,'tiles'),ROOT=path.join(__dirname,'..','..');
const src=fs.readFileSync(path.join(ROOT,'brand/mingo.js'),'utf8');
const mingoFn=src.slice(src.indexOf('function mingo('),src.indexOf('const esc='));
const G=[['countries','Countries','Fill the grid with countries'],['capitals','Capitals','Fill the grid with capitals'],
 ['connections','Connections','Find the 4 hidden groups'],['top10','Top 10','Name the 10 countries of a ranking'],
 ['silhouette','Silhouette','Name the country from its shape'],['customs','Customs','Guess the country from the clues'],
 ['flagpie','Flag Pie','Guess the flag from its colours'],['impostor','Impostor','Find the country that is lying'],
 ['compass','Compass','Find the capital with a compass']];
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1200,height:630}});
for(const [id,name,hint] of G){
 const tile='data:image/png;base64,'+fs.readFileSync(path.join(OLD,id+'.png')).toString('base64');
 const fs_=name.length>9?150:name.length>7?170:200;
 await p.setContent(`<style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#16202F;position:relative;overflow:hidden;font-family:Inter,"Public Sans",Arial,sans-serif}
 .t{position:absolute;left:0;top:0;width:360px;height:360px;background:url(${tile}) 0 0;border-radius:0;left:760px;top:120px;transform:scale(.68);transform-origin:top left}
 .k{position:absolute;left:80px;top:96px;color:#D4AD4B;font:800 28px Inter,Arial;letter-spacing:.14em}
 h1{display:inline-block;margin-left:-6px;color:#F6F1E4;font-weight:900;font-size:${fs_}px;line-height:1;letter-spacing:-.03em;white-space:nowrap}
 .c{position:absolute;left:80px;top:150px;width:640px}.h{margin-top:28px;width:640px;color:#B9C3D6;font-size:36px;line-height:1.25}
 .u{position:absolute;left:80px;bottom:70px;color:#F07884;font-size:34px;font-weight:700}
 .m{position:absolute;left:915px;top:170px}
 :root{--coral:#F07884;--coral-deep:#D85C69;--gold:#D4AD4B}
 .mg-body{fill:var(--coral)}.mg-deep{fill:var(--coral-deep)}.mg-neck{stroke:var(--coral);fill:none}.mg-leg{stroke:var(--coral-deep);fill:none}.mg-beak{fill:#F6F1E4}.mg-tip,.mg-eye{fill:#16202F}.mg-pass{fill:#24365F}.mg-gold{fill:none;stroke:var(--gold)}</style>
 <div class="k">GEOMINGO · DAILY</div><div class="c"><h1>${name}</h1><div class="h">${hint}</div></div><div class="u">geomingo.com</div><div class="t"></div><div class="m" id="m"></div>
 <script>${mingoFn};document.getElementById('m').innerHTML=mingo('pass',260);var h=document.querySelector('h1'),f=${fs_};while(h.offsetWidth>650&&f>60){f-=4;h.style.fontSize=f+'px'}</script>`);
 await p.screenshot({path:path.join(__dirname,id+'.png')});}
await b.close()})();
