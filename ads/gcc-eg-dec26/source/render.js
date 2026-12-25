const {chromium}=require('playwright');const {spawn}=require('child_process');
(async()=>{const c=process.argv[2];const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+process.cwd()+'/reel.html?c='+c);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1500);
const D=await p.evaluate(()=>window.DUR);const N=Math.round(D*30);
const ff=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-','-i',`mix_${c}.wav`,'-c:v','libx264','-crf','19','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',`reel_${c}.mp4`],{stdio:['pipe','inherit','inherit']});
for(let i=0;i<N;i++){await p.evaluate(t=>render(t),i/30);const buf=await p.screenshot({type:'jpeg',quality:92});if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));if(i%300==0)console.log(c,i,N);}
ff.stdin.end();await new Promise(r=>ff.on('close',r));await b.close();console.log('done',c);})();
