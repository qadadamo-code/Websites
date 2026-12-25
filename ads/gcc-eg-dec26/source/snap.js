const {chromium}=require('playwright');
(async()=>{const [c,...ts]=process.argv.slice(2);const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+process.cwd()+'/reel.html?c='+c);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(800);
for(const t of ts){await p.evaluate(t=>render(t),+t);await p.waitForTimeout(150);await p.evaluate(t=>render(t),+t);await p.screenshot({path:`/tmp/s_${c}_${t}.jpg`,type:'jpeg',quality:80});}
await b.close();})();
