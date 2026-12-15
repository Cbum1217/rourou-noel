const video=$('video'),monitor=$('monitor'),intro=$('intro'),tracking=$('tracking'),cursor=$('cursor');
let detectorPromise,stream,run=0,seq=0,active=false,animation,detector;
let sx,sy,candidate=-1,pose='',since=0,cool=0,samples=[],pinched=false,prevTime=0,oldFrame=-1,lastHand=0;
async function makeDetector(mainOnly=false){
 const local=typeof embedded!=='undefined';
 function src(file,mime){
 if(!local)return new URL(file,location.href).href;
 const bytes=Uint8Array.from(atob(embedded[file]),c=>c.charCodeAt(0));
 return URL.createObjectURL(new Blob([bytes],{type:mime}))
 }
 const bundle=src('vision_bundle.mjs','text/javascript');
 const paths={wasmLoaderPath:src('vision_wasm_internal.js','text/javascript'),wasmBinaryPath:src('vision_wasm_internal.wasm','application/wasm')};
 let modelAssetPath=src('hand.task','application/octet-stream');
 // Load both large binaries together. Network time must not use up the
 // worker's initialization deadline or force recognition onto the UI thread.
 const blobs=[];
 if(!local){
  let received=0,percent=-1;
  async function download(url,type){
   const response=await fetch(url);
   if(!response.ok)throw Error('Vision asset unavailable');
   if(!response.body)return new Blob([await response.arrayBuffer()],{type});
   const reader=response.body.getReader(),parts=[];
   while(true){
    const {done,value}=await reader.read();if(done)break;
    parts.push(value);received+=value.byteLength;
    const progress=Math.min(99,Math.floor(received*100/(9574032+7819105)));
    if(active&&progress!==percent){percent=progress;tracking.textContent='加载手势 '+percent+'%'}
   }
   return new Blob(parts,{type})
  }
  const files=await Promise.all([download(paths.wasmBinaryPath,'application/wasm'),download(modelAssetPath,'application/octet-stream')]);
  for(const file of files)blobs.push(URL.createObjectURL(file));
  [paths.wasmBinaryPath,modelAssetPath]=blobs;
  if(active)tracking.textContent='正在启动手势…'
 }
 const options={baseOptions:{modelAssetPath,delegate:'CPU'},numHands:1,runningMode:'VIDEO',minHandDetectionConfidence:.52,minHandPresenceConfidence:.5,minTrackingConfidence:.5};
 try{return await createTracker(bundle,paths,options,mainOnly)}
 finally{for(const url of blobs)URL.revokeObjectURL(url)}
}
function unmark(){
 cursor.classList.remove("locked");
 cursor.hidden=true;
 if(candidate>=0)cards[candidate].classList.remove('mark');
 candidate=-1
}
function resetHand(){
 clearMotion();spin=targetSpin=0;wristRate=0;
 unmark();sx=sy=undefined;pose='';samples=[];pinched=false
}
function stopCamera(){
 run++;seq++;active=false;busy=false;armed=false;spin=targetSpin=0;$("hint").textContent=opened?"左右拖动旋转，点照片放大":"轻点照片，左右拖动旋转圣诞树";cancelAnimationFrame(animation);
 if(stream)stream.getTracks().forEach(t=>t.stop());
 video.srcObject=null;stream=null;resetHand();
 document.body.classList.remove('hasCam');monitor.hidden=true;
 $('camera').querySelector('span').textContent='手势互动';
 $('camera').setAttribute('aria-pressed','false')
}
function dismiss(){
 seq++;intro.hidden=true;$('scene').inert=false;$('camera').focus({preventScroll:true})
}
$('camera').onclick=()=>{
 if(active){stopCamera();return}
 $('start').disabled=false;
 $('start').textContent='开启摄像头';intro.hidden=false;$('scene').inert=true;$('start').focus({preventScroll:true})
};
$('cancel').onclick=dismiss;intro.onclick=e=>{if(e.target===intro)dismiss()};$('stop').onclick=stopCamera;
$('start').onclick=async()=>{
 if(!navigator.mediaDevices?.getUserMedia){dismiss();tell('这里无法使用摄像头，请用 Safari 或 Chrome 打开网页。也可以直接点照片。',5200);return}
 const id=++seq;let token;
 $('start').disabled=true;$('start').textContent='等待摄像头授权…';
 try{
 let s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}}});
 if(seq!==id){s.getTracks().forEach(t=>t.stop());return}
 stream=s;video.srcObject=s;active=true;monitor.hidden=false;tracking.textContent='正在准备手势…';
 document.body.classList.add('hasCam');spin=targetSpin=0;
 $('camera').querySelector('span').textContent='关闭手势';$('camera').setAttribute('aria-pressed','true');
 dismiss();token=++run;
 s.getVideoTracks()[0].onended=()=>{if(token===run)stopCamera()};
 await video.play();
 if(token!==run)return;
 detectorPromise??=makeDetector().catch(e=>{detectorPromise=null;throw e});
 const timeout=new Promise((_,reject)=>setTimeout(()=>reject(Error('load timeout')),180000));
 detector=await Promise.race([detectorPromise,timeout]);
 if(token!==run)return;
 offThread=detector.background;tracking.textContent='请先握拳';armed=false;album(false);prevTime=0;oldFrame=-1;cool=0;loop(performance.now())
 }catch(e){
 if(token===undefined?seq!==id:token!==run)return;
 let msg=active?'手势识别未能加载，请更新浏览器或稍后重试。':e.name==='NotAllowedError'?'摄像头权限未开启，仍可点照片或自动播放。':'无法打开摄像头，请检查设备是否被占用。';
 stopCamera();dismiss();tell(msg,5000)
 }
};
// One frame in flight at a time. Transfer ownership to a dedicated worker;
// video never leaves this browser and no frame is placed in a recording queue.
function visionThread(){
 let tracker;
 self.onmessage=async({data:q})=>{
 try{
 if(q.init){
 if(q.init.assets){
 const url=(name,type)=>URL.createObjectURL(new Blob([Uint8Array.from(atob(q.init.assets[name]),v=>v.charCodeAt(0))],{type}));
 q.init.bundle=url('vision_bundle.mjs','text/javascript');
 q.init.paths={wasmLoaderPath:url('vision_wasm_internal.js','text/javascript'),wasmBinaryPath:url('vision_wasm_internal.wasm','application/wasm')};
 q.init.options.baseOptions.modelAssetPath=url('hand.task','application/octet-stream');
 }
 const {HandLandmarker}=await import(q.init.bundle);
 tracker=await HandLandmarker.createFromOptions(q.init.paths,q.init.options);
 self.postMessage({ready:true})
 }else{
 const r=tracker.detectForVideo(q.frame,q.now);
 self.postMessage({hand:r.landmarks[0],id:q.id})
 }
 }catch(e){self.postMessage({failure:String(e.message).slice(0,140)})}
 finally{if(q.frame)q.frame.close()}
 }
}
let busy=false,job=0,sessionStamp=0,offThread=false;
async function workerDetector(init){
 const workerURL=URL.createObjectURL(new Blob(['('+visionThread.toString()+')()'],{type:'text/javascript'}));
 const w=new Worker(workerURL);URL.revokeObjectURL(workerURL);
 let pending;
 try{
 await new Promise((ok,fail)=>{
 const timer=setTimeout(()=>fail(Error('init')),35000);
 w.onerror=()=>{clearTimeout(timer);fail(Error('init'))};
 w.onmessage=e=>{clearTimeout(timer);e.data.ready?ok():fail(Error(e.data.failure))};
 w.postMessage({init})
 })
 }catch(e){w.terminate();throw e}
 w.onerror=()=>{if(pending){pending.reject(Error('worker'));pending=null}};
 w.onmessage=({data})=>{
 if(!pending)return;
 const req=pending;pending=null;
 if(data.failure)req.reject(Error('worker'));else req.resolve(data.hand)
 };
 return {background:true,async read(video,now){
 const frame=await createImageBitmap(video);
 return new Promise((resolve,reject)=>{
 pending={resolve,reject};
 try{w.postMessage({frame,now,id:job},[frame])}catch(e){frame.close();pending=null;reject(e)}
 })
 },close(){w.terminate()}}
}
async function createTracker(bundle,paths,options,mainOnly){
 if(!mainOnly&&window.Worker&&window.OffscreenCanvas&&window.createImageBitmap){
 try{return await workerDetector({bundle,paths,options,assets:location.protocol==='file:'&&typeof embedded!=='undefined'?embedded:null})}catch{}
 }
 const {HandLandmarker}=await import(bundle);
 const api=await HandLandmarker.createFromOptions(paths,options);
 return {background:false,read(video,now){return api.detectForVideo(video,now).landmarks[0]},close(){api.close()}}
}
async function frameStep(stamp,token){
 busy=true;
 try{
 const hand=await detector.read(video,stamp);
 if(!active||token!==run)return;
 const now=performance.now();
 if(hand){lastHand=now;interpret(hand,now)}
 else if(now-lastHand>185){
 targetSpin=0;
 if(now-lastHand>325){tracking.textContent=armed?'请把手放入画面':'请先握拳';resetHand()}
 }
 } catch(e){
 if(!active||token!==run)return;
 if(detector?.background){
 detector.close();detectorPromise=makeDetector(true);
 try{detector=await detectorPromise;offThread=false}
 catch{detectorPromise=null;stopCamera();tell('手势识别暂停，请点照片继续。')}
 }else{stopCamera();tell('手势识别暂停，请点照片继续。')}
 }finally{if(token===run)busy=false}
}
function loop(now){
 if(!active)return;
 if(!viewer.hidden&&!cursor.hidden)unmark();
 if(!busy&&video.readyState>=2&&now-prevTime>=(offThread?36:56)&&video.currentTime!==oldFrame){
 prevTime=now;oldFrame=video.currentTime;job++;
 frameStep(now,run)
 }
 if(now-lastHand>230)targetSpin=0;
 animation=requestAnimationFrame(loop)
}


// Only relative wrist-to-knuckle vectors control yaw. Screen-space palm translation
// has its own low-pass filter and never contributes to angular velocity.
let armed=false,wristRate=0,maySelect=0,latched=false;
function describeHand(p){
 const ar=video.videoWidth&&video.videoHeight?video.videoWidth/video.videoHeight:4/3;
 const distance=(a,b)=>Math.hypot((p[a].x-p[b].x)*ar,p[a].y-p[b].y);
 const palm=Math.max(.025,distance(0,9)*.64+distance(5,17)*.36);
 const fingers=[8,12,16,20].map(i=>{
 const length=distance(i,i-3)/Math.max(.001,distance(i,i-1)+distance(i-1,i-2)+distance(i-2,i-3));
 return length>.77&&distance(i,0)>distance(i-2,0)+palm*.17&&distance(i,0)>palm*1.15
 });
 const [index,middle,ring,little]=fingers;
 const d=distance(4,8)/palm;
 const thumb=distance(4,17)>1.06*palm&&distance(4,9)>.62*palm&&distance(4,5)>.42*palm;
 const v=index&&middle&&!thumb&&!ring&&!little&&distance(8,12)>.26*palm;
 const fist=!fingers.some(Boolean)&&[8,12,16,20].every(i=>distance(i,0)<1.48*palm);
 const pinch=d<(pinched?.46:.325)&&!fist&&(middle||ring||little||distance(8,0)>palm*1.08);
 const open=thumb&&fingers.every(Boolean)&&d>.58;
 const kind=v?'peace':fist?'fist':pinch?'pinch':open?'open':'move';
 const x=(p[5].x+2*p[9].x+p[13].x)/4,y=(p[5].y+2*p[9].y+p[13].y)/4;
 // Mirror the preview so screen-right tilt produces screen-right rotation.
 const degrees=Math.atan2((p[0].x-x)*ar,p[0].y-y)*180/Math.PI;
 return {kind,x:1-x,y,degrees,d}
}
function statusText(value,hint){
 if(tracking.textContent!==value)tracking.textContent=value;
 if(hint&&$('hint').textContent!==hint)$('hint').textContent=hint
}
let neutral=0,turning=false,tiltedSince=0,returnAt=0,lastTime=0,angleAvg=0,windowTrack=[],lock=-1,lockAt=0,lastD=1,driftUntil=0,proposed=-1,proposalTime=0,home=0;
let pointerX=0,pointerY=0,aimX=0,aimY=0,cursorFrame=0,calibrate=[];
function clearMotion(){
 turning=false;targetSpin=0;tiltedSince=0;angleAvg=0;lastTime=0;windowTrack=[];lock=-1;lastD=1;driftUntil=0;proposed=-1;
 cursor.classList.remove('lean','locked')
}
function moveBeam(now){
 if(cursor.hidden){cursorFrame=0;return}
 const k=1-Math.exp(-clamp(now-home,1,64)/31);home=now;
 pointerX=mix(pointerX,aimX,k);pointerY=mix(pointerY,aimY,k);
 cursor.style.transform='translate3d('+pointerX.toFixed(1)+'px,'+pointerY.toFixed(1)+'px,0) translate(-50%,-50%)';
 cursorFrame=requestAnimationFrame(moveBeam)
}
function beam(x,y){
 aimX=x;aimY=y;
 if(cursor.hidden||!cursorFrame){pointerX=x;pointerY=y;cursor.hidden=false;home=performance.now()}
 if(!cursorFrame)cursorFrame=requestAnimationFrame(moveBeam)
}
function interpret(p,now){
 const {kind,x,y,degrees,d}=describeHand(p);
 const dt=lastTime?clamp(now-lastTime,8,125):50;lastTime=now;
 const dx=1-p[0].x,dy=p[0].y;
 if(kind!==pose){pose=kind;since=now;latched=false}
 const hold=now-since;
 if(kind!=='pinch'&&d>.52)pinched=false;
 const closing=d<.65&&d<lastD-.042;lastD=d;
 if(!armed||!viewer.hidden||!opened||kind==='peace'||kind==='fist'){
 clearMotion();
 if(!armed){
 unmark();statusText('请先握拳','面对镜头握拳，开始看圣诞树');
 if(kind==='fist'&&hold>=280){orient=true;armed=true;latched=true;album(false);calibrate=[];neutral=0;chime(76);statusText('已开始','张开五指，展开彩带和照片')}
 return
 }
 if(kind==='peace'){
 unmark();statusText('保持比耶','保持比耶，收下肉肉的祝福');
 if(hold>520&&!latched){latched=true;endWish()}return
 }
 if(kind==='fist'){
 unmark();calibrate=[];
 if(!latched&&hold>240){latched=true;album(false);pinched=false}
 statusText('握拳收拢','张开五指展开，或比耶看祝福');return
 }
 if(!viewer.hidden){
 unmark();statusText('张手返回');
 if(kind==='open'&&hold>385&&now>cool){closeViewer();album(true);maySelect=now+300;pinched=false}
 return
 }
 unmark();statusText('请张开五指','张开五指展开，或比耶看祝福');
 if(kind==='open'){
 if(abs(degrees)<22)calibrate.push(degrees);
 if(hold>205){
 neutral=clamp(calibrate.slice(-6).reduce((s,v)=>s+v,0)/Math.max(1,Math.min(calibrate.length,6)),-11,11);
 album(true);maySelect=now+500;sx=x;sy=y;returnAt=now+280
 }
 }else calibrate=[];
 return
 }
 // Wrist rotation changes the wrist-to-knuckle axis. A translation displaces
 // both ends together. Use the last 190 ms to tell those motions apart.
 windowTrack.push({t:now,dx,dy,x,y});
 while(windowTrack.length>1&&now-windowTrack[0].t>190)windowTrack.shift();
 const past=windowTrack[0],wx=dx-past.dx,kx=x-past.x;
 const common=wx*kx>0&&Math.abs(wx)>.019&&Math.abs(wx-kx)<Math.abs(wx)*.86;
 if(common||Math.abs(dy-past.dy)>.052&&abs(degrees-neutral)<24)driftUntil=now+140;
 const roll=degrees-neutral;
 angleAvg=mix(angleAvg,roll,1-Math.exp(-dt/49));
 const magnitude=abs(angleAvg);
 if(!turning){
 const entry=now<driftUntil?31:17;
 if(kind==='open'&&magnitude>entry&&magnitude<112&&now>=returnAt){
 if(!tiltedSince)tiltedSince=now;
 if(now-tiltedSince>=62||magnitude>32){turning=true;lock=-1;unmark()}
 }else tiltedSince=0
 }
 if(turning){
 if(magnitude<10||abs(roll)<8||magnitude>=118||kind==='pinch'||(kind!=='open'&&hold>125)){
 turning=false;tiltedSince=0;targetSpin=0;returnAt=now+165;proposed=-1;
 }else{
 const accel=smooth(magnitude,10,48);
 targetSpin=Math.sign(angleAvg)*(.14+1.86*accel);
 statusText(targetSpin>0?'向右旋转':'向左旋转','回正停下，再移动手掌选照片');
 unmark();return
 }
 }
 targetSpin=0;
 if(now<returnAt||tiltedSince){
 if(now<returnAt){unmark();sx=x;sy=y}
 return
 }
 // A partly closing pinch picks up the currently highlighted print and
 // cannot change targets just because the index finger folds inward.
 if(lock>=0&&(d>.77||now-lockAt>560)){lock=-1;cursor.classList.remove('locked')}
 if(lock<0&&candidate>=0&&now>=maySelect&&(closing||kind==='pinch'||d<.49)){
 lock=candidate;lockAt=now;cursor.classList.add('locked')
 }
 if(lock>=0){
 if(kind==='pinch'&&hold>=92&&!pinched&&candidate===lock&&now>=maySelect){
 const which=lock;lock=-1;pinched=true;show(which);cool=now+930;statusText('张手返回')
 }
 return
 }
 const k=1-Math.exp(-dt/(sx===undefined||Math.hypot(x-sx,y-sy)>.034?37:76));
 sx=sx===undefined?x:mix(sx,x,k);sy=sy===undefined?y:mix(sy,y,k);
 const u=clamp(.5+(sx-.5)*1.85,.025,.975)*ww,v=clamp(.5+(sy-.5)*1.88,.045,.955)*hh;
 beam(u,v);
 let best=Infinity,idx=-1;
 positions.forEach((q,i)=>{
 if(q.occluded)return;
 const dist=Math.hypot(q.x-u,q.y-v);
 const radius=Math.max(44,q.w*.94,Math.min(ww,hh)*.136);
 if(dist>radius+(candidate===i?radius*.28:0))return;
 const score=dist-(candidate===i?clamp(q.w*.23,12,30):0);
 if(score<best){best=score;idx=i}
 });
 if(now<maySelect-100)idx=-1;
 if(idx!==proposed){proposed=idx;proposalTime=now}
 if(idx!==candidate&&(candidate<0||now-proposalTime>68)){
 if(candidate>=0)cards[candidate].classList.remove('mark');
 candidate=idx;if(idx>=0)cards[idx].classList.add('mark')
 }
 statusText(candidate>=0?'捏合放大':'移向照片','转腕旋转，回正选片，捏合放大')
}


document.addEventListener('visibilitychange',()=>{if(document.hidden&&(active||!intro.hidden)){stopCamera();if(!intro.hidden)dismiss()}});
window.addEventListener('pagehide',stopCamera);

