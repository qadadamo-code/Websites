const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:4000},deviceScaleFactor:Number(process.argv[2]||1)});
await p.goto('file://'+process.cwd()+'/static.html');await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
for(const id of ['post','story']){await (await p.$('#'+id)).screenshot({path:`out/${id}.jpg`,type:'jpeg',quality:93});}
await b.close();})();
