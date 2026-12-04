// Picks, for every flag of data/flags.js, the fewest decimals svgo may keep so the flag looks the same (Héctor 2026-12-04):
// each flag is drawn at 128 x 128 px as it is and rounded to 0, 1, 2 decimals; the first one whose picture is almost the same
// (average change under 2 of 255 per pixel, at most 40 pixels clearly different) is kept, else 3. Writes flag-precision.json.
//   cd data/tools && npm install && npx playwright install chromium     (once; Playwright only for this tool)
//   node data/tools/pick-precision.js && node data/tools/build-flags.js
const fs=require('fs'),path=require('path'),vm=require('vm'),{optimize}=require('svgo'),{chromium}=require('playwright');
const DATA=path.join(__dirname,'..'),box={};vm.runInNewContext(fs.readFileSync(path.join(DATA,'flags.js'),'utf8')+';this.FLAG_SVG=FLAG_SVG',box);
const orig=box.FLAG_SVG,cand={},SZ=128,MEAN=2,BIG=40;
for(const k in orig){cand[k]={};for(const fp of [0,1,2])cand[k][fp]=optimize(orig[k],{multipass:true,floatPrecision:fp,plugins:['preset-default']}).data}
(async()=>{const b=await chromium.launch(),pg=await b.newPage();
  const pick=await pg.evaluate(async({orig,cand,SZ,MEAN,BIG})=>{
    const img=s=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src='data:image/svg+xml;utf8,'+encodeURIComponent(s)});
    const px=async s=>{const i=await img(s),c=document.createElement('canvas');c.width=c.height=SZ;const x=c.getContext('2d');if(i)x.drawImage(i,0,0,SZ,SZ);return x.getImageData(0,0,SZ,SZ).data};
    const out={};for(const k of Object.keys(orig).sort()){const a=await px(orig[k]);out[k]=3;
      for(const fp of [0,1,2]){const c=await px(cand[k][fp]);let s=0,big=0;
        for(let i=0;i<a.length;i+=4){const d=(Math.abs(a[i]-c[i])+Math.abs(a[i+1]-c[i+1])+Math.abs(a[i+2]-c[i+2]))/3;s+=d;if(d>48)big++}
        if(s/(SZ*SZ)<MEAN&&big<=BIG){out[k]=fp;break}}}
    return out},{orig,cand,SZ,MEAN,BIG});
  fs.writeFileSync(path.join(__dirname,'flag-precision.json'),JSON.stringify(pick)+'\n');await b.close();
  console.log(Object.keys(pick).length+' flags measured; now run node data/tools/build-flags.js')})();
