const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});
for(const c of ['om','sa','eg'])for(let n=1;n<=5;n++){await p.goto(`file://${process.cwd()}/kit.html?c=${c}&n=${n}`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
await p.screenshot({path:`out/carousel_${c}_${n}.jpg`,type:'jpeg',quality:92});}
await b.close();})();
