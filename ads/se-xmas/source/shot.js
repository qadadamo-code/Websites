const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ids=process.argv.slice(2);
for(const id of ids){const [w,h]=id.startsWith('c')?[1080,1080]:(id==='story'?[1080,1920]:[1080,1350]);
const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});
await p.goto('file://'+process.cwd()+'/kit.html?s='+id);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
await p.locator('#stage').screenshot({path:'out/'+id+'.jpg',type:'jpeg',quality:92});await p.close();}
await b.close();})();
