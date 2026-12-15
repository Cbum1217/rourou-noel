const shots=[
 [2,'平安果旁的小模特',0,207,-6,0],
 [6,'把鼻尖藏进梦里',-134,401,8,50],
 [9,'楼上有人找我吗？',135,395,-8,34],
 [4,'躲猫猫，被你找到啦',-215,613,-9,100],
 [8,'刚醒，还想睡一会儿',207,603,7,2],
 [1,'小白袜，摆摆好',-342,825,7,55],
 [7,'举爪做了个好梦',-112,838,-5,20],
 [5,'啊呜，好大一个哈欠',111,817,8,83],
 [3,'翻个面，看看你',345,820,-8,100]
];
let current=0,playing=false,timer,notice,focusBack;
const viewer=$('viewer'),prints=$('prints'),big=$('big'),audioBtn=$('sound');
const cards=shots.map(([file,desc,x,y,tilt,focus],i)=>{
 let b=document.createElement('button');b.className='photo';b.setAttribute('aria-label','查看照片，'+desc);
 b.innerHTML='<span class="paper"><img draggable="false" alt="" src="t'+file+'.jpg"></span>';
 b.querySelector('img').style.objectPosition='50% '+focus+'%';
 b.style.setProperty('--speed',3+i*.28+'s');b.style.setProperty('--delay',-i*.67+'s');
 b.onclick=()=>show(i);prints.appendChild(b);return b
});
const anchors=[
 // y, azimuth, expanded y, expanded azimuth, radius
 [190,.04,162,-.98,.88],
 [342,-.96,271,.56,.84],
 [373,.9,154,2.16,.86],
 [535,-.14,492,-.62,.79],
 [617,1.12,538,1.26,.91],
 [632,-1.18,685,-2.27,.97],
 [763,-.44,766,.51,.89],
 [720,2.43,380,-1.94,1.01],
 [452,-2.63,731,2.17,.93]
];
const positions=anchors.map(()=>({}));
const endWide=[[-.64,-.84],[-.234,-.96],[.61,-.78],[-.92,-.18],[.94,-.14],[-.87,.52],[-.56,.94],[.51,.91],[.89,.57]];
const endTall=[[-.834,-.81],[-.267,-.94],[.69,-.87],[-.98,-.47],[.98,-.48],[-.95,.48],[-.58,.87],[.12,.95],[.9,.78]];
// Paper fronts and backs are separate prints. They are inserted into the
// same depth buckets as the needles, lights, suspended bells and ribbon.
function makePrint(i,front){
 const stamp=document.createElement('canvas');
 stamp.width=360;stamp.height=396;
 let g=stamp.getContext('2d');
 const paper=g.createLinearGradient(0,0,350,385);
 paper.addColorStop(0,front?'#fff9ec':'#efdcb8');
 paper.addColorStop(.47,front?'#fff4dd':'#eedbb8');
 paper.addColorStop(1,front?'#e8d4b0':'#c5a97d');g.fillStyle=paper;g.fillRect(0,0,360,396);
 for(let j=0;j<8000;j++){g.fillStyle=j%2?'#fff9db22':'#63442116';g.fillRect(ran()*360,ran()*396,1+ran(),ran()*1.6)}
 if(front){
 let im=cards[i].querySelector('img'),len=Math.min(im.naturalWidth,im.naturalHeight);
 if(len)g.drawImage(im,(im.naturalWidth-len)*.5,(im.naturalHeight-len)*shots[i][5]/100,len,len,15,16,330,330);
 g.strokeStyle='#603b1a43';g.lineWidth=2;g.strokeRect(15,16,330,330);
 spark(g,180,370,12,'#996e40')
 }else{
 g.strokeStyle='#a17c4d';g.lineWidth=2;g.strokeRect(15,15,330,366);g.strokeRect(21,21,318,354);
 for(let x of [36,324])for(let y of [36,360])spark(g,x,y,12,'#977044');
 g.save();g.translate(180,160);g.rotate(-.18);
 const wax=g.createRadialGradient(-19,-29,7,0,0,69);wax.addColorStop(0,'#ad4633');wax.addColorStop(1,'#662019');
 circle(g,0,0,71,wax);g.strokeStyle='#d8825e';g.lineWidth=3;g.beginPath();g.arc(0,0,61,0,tau);g.stroke();
 for(let [x,y] of [[-35,-8],[-14,-32],[12,-31],[35,-9]]){
 g.beginPath();g.ellipse(x,y,9,13,x*.015,0,tau);g.fillStyle='#f4d599';g.fill()
 }
 g.fillStyle='#f4d599';g.beginPath();g.moveTo(-28,21);g.bezierCurveTo(-14,-16,13,-16,28,21);g.bezierCurveTo(38,53,0,27,-12,37);g.quadraticCurveTo(-36,43,-28,21);g.fill();
 g.restore();
 g.font='italic 48px Georgia,serif';g.fillStyle='#684623';g.textAlign='center';g.fillText('Noël',180,299)
 }
 g.fillStyle='#7f4519';g.fillRect(165,0,30,26);let clip=g.createLinearGradient(166,0,195,0);
 clip.addColorStop(0,'#9e692b');clip.addColorStop(.35,'#ffe2a2');clip.addColorStop(1,'#a36f30');
 g.fillStyle=clip;g.fillRect(166,0,28,23);circle(g,180,10,5,'#795125');
 return stamp
}
const backPrint=makePrint(0,false);
const mounts=anchors.map((_,i)=>{
 let q=positions[i];q.kind='picture';q.id=i;
 let im=cards[i].querySelector('img');
 function load(){q.front=makePrint(i,true);if(reduce)requestAnimationFrame(()=>paint(performance.now(),true))}
 if(im.complete&&im.naturalWidth)load();else im.addEventListener('load',load,{once:true});
 return q
});
const resting=[-.06,-.48,.46,-.04,.61,-.56,-.27,2.64,-2.57];
const unfurled=[-.32,.26,.57,-.23,.67,-2.81,.4,-.68,2.83];
function paintPrint(c,p,t){
 const i=p.id,sz=p.w,turn=p.yaw;
 const cosFace=cos(turn);
 const front=cosFace>=0,edge=Math.max(.018,abs(cosFace));
 const selected=p.focus||0;
 if(!p.occluded&&abs(p.rootX-cx)>unit*18){
 twig(c,p.rootX,p.rootY,unit,Math.sign(p.rootX-cx),.93,1-Math.max(spread,finale))
 }
 let angle=p.tilt*Math.PI/180-p.phi*(1-finale);
 let tall=sz*1.1;
 c.save();
 c.globalAlpha=1;
 c.translate(p.rootX,p.rootY);c.rotate(angle);
 let dist=p.drop*cos(p.psi);
 if(finale<.985){
 wire(c,0,0,0,dist-tall*.5+sz*.027,sz/94,(1-finale)*.93);
 circle(c,0,dist-tall*.5,sz*.032,'#c49651')
 }
 c.translate(0,dist);c.scale(1+selected*.093,1+selected*.093);
 // Project a tangent plane with its own yaw, roll, pitch and card thickness.
 c.transform(edge,(front?1:-1)*-sin(turn)*(.081+p.psi*.34),(p.psi*.15)*sin(turn),1-.12*abs(p.psi),0,0);
 if(selected>.025){
 c.globalAlpha=selected;
 c.shadowBlur=13*dpr;c.shadowColor='#ffc355';
 c.fillStyle='#ffde8e';c.fillRect(-sz*.54,-tall*.54,sz*1.08,tall*1.08);
 c.shadowBlur=0;c.globalAlpha=1
 }
 const thickness=clamp(abs(sin(turn))*.015/edge,0,.76);
 c.fillStyle=front?'#987647':'#fff1c9';
 c.fillRect(-sz*(.5+thickness*.5),-tall*.5,sz*(1+thickness),tall*1.004);
 const paper=front?p.front:backPrint;
 if(paper)c.drawImage(paper,-sz*.5,-tall*.5,sz,tall);
 if(c.gpu)c.wash(-sz*.5,-tall*.5,sz,tall,(1-edge)*.21*(1-finale));else{c.fillStyle='rgba(37,19,8,'+((1-edge)*.21*(1-finale))+')';
 c.fillRect(-sz*.5,-tall*.5,sz,tall)}
 c.restore()
}
function arrange(turn,t,dt){
 const tall=ww<ys*1350,h=ys*1000;
 const ring=Math.min(ww*.384,h*.952),ps=Math.min(ww*.168,h*.153,(lowY-topY)*.122);
 const fw=Math.min(ww*.199,h*.178),area=lowY-topY;
 const wh=tall&&finale>0?$('wish').offsetHeight:0;
 for(let i=0;i<cards.length;i++){
 let [y0,a0,y1,a1,rad]=anchors[i],a=a0+turn,b=a1+turn,r=y0*.436+58;
 let f=spread;
 let x=mix(r*sin(a)*unit,span*rad*sin(b),f);
 let z=mix(r*cos(a),cos(b)*425*rad,f);
 let y=mix(y0,y1+10*sin(t*.92+i*4.3),f);
 let k=2120/(2120-z),sz=mix(photoWidth,fw,f)*k;
 let px=cx+x*k,py=cy+(ys*(y-464)+z*unit*.083)*k;
 let [dx,dy]=(tall?endTall:endWide)[i];
 let targetX=cx+ring*dx,targetY=cy+dy*(area*.5-ps*.5);
 if(tall&&area<490&&(i===0||i===2))targetY-=ps*.33;
 if(tall&&abs(dy)<.6&&finale>0)targetY=cy+Math.sign(dy)*Math.min(area*.5-ps*.53,wh*.5+ps*.52);
 let p=positions[i];
 p.x=mix(px,targetX,finale);p.y=mix(py,targetY,finale);
 p.w=mix(sz,ps,finale);p.z=z;
 let az=turn+mix(resting[i],unfurled[i],f);
 p.base=az;
 p.occluded=z<0&&abs(px-cx)<(y*.37+4)*unit*(1-.34*f)&&finale<.5;
 p.drop=p.w*mix(.72+.042*(i%3),.55,finale);
 p.tilt=shots[i][4]*(.52+finale*.82)+.55*sin(t*1.23+i)*(1-finale);
 }
 // Give prints room to move as the spiral opens. No collision response on the tree.
 let relax=smooth(spread,.34,.94)*(1-finale);
 for(let pass=0;pass<6&&relax>0;pass++){
 for(let i=0;i<positions.length;i++){
 let p=positions[i];
 for(let j=i+1;j<positions.length;j++){
 let q=positions[j],x=p.x-q.x,y=p.y-q.y,s=(p.w+q.w)*.565;
 let ox=s-abs(x),oy=s*1.1-abs(y);
 if(ox>0&&oy>0){
 if(ox<oy){let d=(x>=0?1:-1)*ox*.505*relax;p.x+=d;q.x-=d}
 else {let d=(y>=0?1:-1)*oy*.505*relax;p.y+=d;q.y-=d}
 }
 }
 p.x=clamp(p.x,p.w*.66,ww-p.w*.66);p.y=clamp(p.y,topY+p.w*.63,lowY-p.w*.64)
 }}
 for(let p of positions){
 const card=cards[p.id];
 p.rootX=p.x;p.rootY=p.y-p.drop;
 suspend(p,(p.rootX-cx)/unit,p.z,p.drop/unit,dt,.14,p.base);
 const angle=p.tilt*Math.PI/180-p.phi*(1-finale);
 p.x=p.rootX-sin(angle)*p.drop*cos(p.psi);p.y=p.rootY+cos(angle)*p.drop*cos(p.psi);
 const angle3D=p.base+p.twist;
 if(finale===0||p.exitAngle===undefined)p.exitAngle=Math.atan2(sin(angle3D),cos(angle3D));
 p.yaw=p.exitAngle*(1-finale);
 p.highlight=card.classList.contains('mark')||(!document.body.classList.contains('hasCam')&&(card.matches(':focus-visible')||card.matches(':hover')&&!drag));
 p.focus=mix(p.focus||0,+p.highlight,reduce?1:1-Math.exp(-dt*18));
 const mag=p.w/120,ex=Math.max(.26,abs(cos(p.yaw)));
 const hitW=Math.max(p.w*ex,Math.min(44,p.w));
 card.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,0) translate(-50%,-50%) rotate('+angle+'rad) scale('+hitW/120+','+mag+')';
 card.style.zIndex=String(600+Math.round(p.z));
 card.style.pointerEvents=p.occluded?'none':'auto';card.tabIndex=p.occluded?-1:0;
 let zSort=p.z+(p.z>=0?76:0)*(1-spread);
 if(!p.occluded&&spread>.05)zSort=mix(zSort,580+p.z*.255,smooth(spread,.05,.94)*smooth(abs(p.x-cx),ys*70,ys*230));
 if(p.highlight&&!p.occluded)zSort=723;
 let index=clamp(Math.floor(52+mix(zSort,726,finale)/14),0,104);
 slices[index].push(p)
 }
}


let nextFrame=0,frameWindow=0,ticks=0,slow=0;
function monitorRate(ms){
 if(ms-last>300||!frameWindow){frameWindow=ms;ticks=0;return}
 ticks++;
 if(ms-frameWindow<2000)return;
 const hz=ticks*1000/(ms-frameWindow);
 frameWindow=ms;ticks=0;
 slow=hz<51?slow+1:0;
 if(slow>=2&&pen.gpu&&dpr>1.16){
  slow=0;dpr=Math.max(1.15,dpr*.86);
  stage.width=Math.round(ww*dpr);stage.height=Math.round(hh*dpr)
 }
}
function paint(ms,force=false){
 if(!force){
  if(ms<nextFrame-1)return;
  nextFrame=ms-nextFrame>17?ms+1000/60:nextFrame+1000/60;
  if(!reduce)monitorRate(ms)
 }
 const dt=Math.min(.08,Math.max(0,(ms-last)/1000));last=ms;
 if(!reduce)clock+=dt;
 let glide=reduce?1:1-Math.exp(-dt*3.75);
 spread+=(Number(opened)-spread)*glide;
 finale+=(Number(ending)-finale)*glide;
 if(abs(spread-Number(opened))<.001)spread=Number(opened);
 if(abs(finale-Number(ending))<.001)finale=Number(ending);
 if(!drag){
 if(orient){
 const off=Math.atan2(sin(yaw),cos(yaw));
 yaw-=off*(reduce?1:1-Math.exp(-dt*5.2));
 if(abs(off)<.008||reduce||opened||ending){orient=false;if(!opened)yaw=0}
 }
 spin=mix(spin,targetSpin,1-Math.exp(-dt*(targetSpin?13:25)));if(!targetSpin&&abs(spin)<.012)spin=0;
 if(!reduce&&!hovered&&!document.body.classList.contains('hasCam')&&!opened&&ms>lastAction+3000)yaw+=dt*(ending?.126:.105);
 yaw+=spin*dt
 }
 let c=pen;
 c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,ww,hh);
 prepare(clock,yaw,dt);arrange(yaw,clock,dt);
 try{sky(c,clock);world(c,clock);snowfall(c,clock,true);if(c.gpu)c.flush()}
 catch(e){if(!c.gpu)throw e;fallback2D(e)}
}
function tick(ms){
 if(!document.hidden&&$('viewer').hidden&&(!reduce||spread!==Number(opened)||finale!==Number(ending)||spin||targetSpin||orient||drag||document.body.classList.contains("hasCam")))paint(ms);
 requestAnimationFrame(tick)
}
function rotateBy(angle){
 if(ending)return;
 orient=false;yaw+=angle;lastAction=performance.now();if(reduce)paint(lastAction,true);
}
function endWish(){
 if(!viewer.hidden)closeViewer();
 if(typeof stopCamera==='function')stopCamera();
 ending=true;opened=false;spin=targetSpin=0;
 document.body.classList.add('ending');$('wish').setAttribute('aria-hidden','false');$('star').hidden=true;
 $('again').focus({preventScroll:true});chime(79);layout();
}
function restart(){
 ending=false;document.body.classList.remove('ending');$('wish').setAttribute('aria-hidden','true');
 yaw=0;lastAction=performance.now();album(false);$('toggle').focus({preventScroll:true})
}
function layout(){
 if(ww!==$('scene').clientWidth||hh!==$('scene').clientHeight){
 for(const p of positions)p.phi=undefined
 }
 resizeWorld();paint(performance.now(),true)
}
atlas.addEventListener('load',()=>requestAnimationFrame(layout));
function album(value){
 if(!viewer.hidden)closeViewer();
 if(typeof unmark==='function')unmark();
 spin=targetSpin=0;opened=value;lastAction=performance.now();
 $('toggle').querySelector('span').textContent=opened?'收拢圣诞树':'展开圣诞树';
 $('toggle').querySelector('use').setAttribute('href',opened?'#tree':'#album');
 $('hint').textContent=opened?'左右拖动旋转，点照片放大':'轻点照片，左右拖动旋转圣诞树';
 $('star').hidden=opened;chime(opened?76:69);
 layout()
}
$('toggle').onclick=()=>album(!opened);$('star').onclick=()=>album(true);
$('finish').onclick=endWish;$('again').onclick=restart;
$('scene').addEventListener('pointerdown',e=>{
 if(e.target.closest('header,footer')||ending||drag||e.button!==0)return;
 drag={id:e.pointerId,x:e.clientX,pos:e.clientX,move:false,stamp:performance.now()};
 spin=targetSpin=0;lastAction=performance.now()
});
$('scene').addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 if(!drag.move&&abs(e.clientX-drag.x)>6){
 drag.move=true;$('scene').setPointerCapture(e.pointerId)
 }
 if(drag.move){
 rotateBy((e.clientX-drag.pos)*4.35/Math.min(ww,ys*1000));
 drag.pos=e.clientX
 }
});
let preventUntil=0;
function letGo(e){
 if(!drag||drag.id!==e.pointerId)return;
 if(drag.move)preventUntil=performance.now()+240;
 drag=null
}
window.addEventListener('pointerup',letGo);window.addEventListener('pointercancel',letGo);
$('scene').addEventListener('click',e=>{if(performance.now()<preventUntil){e.stopPropagation();e.preventDefault()}},true);
$('prints').addEventListener('pointerover',e=>{if(e.pointerType==='mouse')hovered=true});
$('prints').addEventListener('pointerout',()=>hovered=false);
window.addEventListener('keydown',e=>{
 if(!$('viewer').hidden||!$('intro').hidden)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')rotateBy(e.key==='ArrowLeft'?-.28:.28);
 if(e.key==='Escape'&&ending)restart()
});

function tell(str,time=3600){clearTimeout(notice);$('message').textContent=str;$('message').hidden=false;notice=setTimeout(()=>$('message').hidden=true,time)}
let slideNumber=0;
const nextPhoto=new Image();
nextPhoto.fetchPriority='low';
function render(){
 const [id,title]=shots[current],slide=++slideNumber;
 big.style.setProperty('--ratio',({1:1,2:999/1263,6:4/3})[id]||.75);
 big.style.aspectRatio=({1:'1 / 1',2:'999 / 1263',6:'4 / 3'})[id]||'3 / 4';
 big.alt=title;
 if(typeof library!=='undefined')big.src=library[id];
 else{
  // Show the cached print while the full photo travels over a slower connection.
  const preview=cards[current].querySelector('img'),full=new Image();
  if(preview.naturalWidth)big.src=preview.src;
  else big.src=id+'.jpg';
  full.onload=()=>{if(slide===slideNumber&&!viewer.hidden)big.src=full.src};
  full.fetchPriority='high';full.src=id+'.jpg';
  if(playing)nextPhoto.src=shots[(current+1)%shots.length][0]+'.jpg'
 }
 $('caption').textContent=title;$('count').textContent='0'+(current+1)+' / 09';
 if(!reduce&&$('print').animate)$('print').animate([{opacity:.38,transform:'scale(.96)'},{opacity:1,transform:'scale(1)'}],{duration:380,easing:'ease-out'});
}
function schedule(){
 clearTimeout(timer);
 if(playing)timer=setTimeout(()=>step(1),4800);
 $('playback').querySelector('span').textContent=playing?'暂停':'播放';
 $('playback').querySelector('use').setAttribute('href',playing?'#pause':'#play')
}
function show(i,auto=false){
 if(viewer.hidden)focusBack=document.activeElement;
 if(typeof unmark==="function")unmark();
 current=i;playing=auto;viewer.hidden=false;$('scene').inert=true;
 render();schedule();$('exit').focus({preventScroll:true});chime(72)
}
function step(dir){current=(current+dir+shots.length)%shots.length;render();schedule();chime(67+current%3*2)}
function closeViewer(){
 playing=false;clearTimeout(timer);viewer.hidden=true;$('scene').inert=false;
 if(focusBack)focusBack.focus({preventScroll:true});paint(performance.now(),true)
}
$('exit').onclick=closeViewer;$('auto').onclick=()=>show(0,true);
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('playback').onclick=()=>{playing=!playing;schedule()};
let swipe;

viewer.addEventListener('pointerdown',e=>{swipe=e.target.closest('button')?null:[e.clientX,e.clientY]});
viewer.addEventListener('pointerup',e=>{
 if(!swipe)return;let dx=e.clientX-swipe[0],dy=e.clientY-swipe[1];swipe=null;
 if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy))step(dx<0?1:-1);
 else if(e.target===viewer&&Math.abs(dx)<10&&Math.abs(dy)<10)closeViewer()
});
viewer.addEventListener('pointercancel',()=>swipe=null);
document.addEventListener('keydown',e=>{
 if(!$('intro').hidden){if(e.key==='Escape')dismiss();return}
 if(e.key==='Escape'&&!ending){if(!viewer.hidden)closeViewer();else if(opened)album(false)}
 if(!viewer.hidden){
 if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1);
 if(e.key===' '&&!e.target.closest('button')){e.preventDefault();$('playback').click()}
 }
});
if(!document.fullscreenEnabled)$('expand').hidden=true;
$('expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{tell('这个浏览器没有开启全屏功能')}};
document.addEventListener('fullscreenchange',()=>{$('expand').title=document.fullscreenElement?'退出全屏':'全屏';$('expand').setAttribute('aria-label',$('expand').title);layout()});
let audio,master,musicOn=false,musicTimer,noteIndex=0;
function tone(n,vol,duration){
 const time=audio.currentTime;
 for(const [ratio,gain] of [[1,1],[2,.18],[3.01,.045]]){
 let o=audio.createOscillator(),g=audio.createGain();
 o.frequency.value=440*2**((n-69)/12)*ratio;
 g.gain.setValueAtTime(.0001,time);g.gain.exponentialRampToValueAtTime(vol*gain,time+.022);g.gain.exponentialRampToValueAtTime(.0001,time+duration/Math.sqrt(ratio));
 o.connect(g).connect(master);o.start(time);o.stop(time+duration+.1)
 }}
function chime(note){if(musicOn)tone(note+12,.035,1.6)}
const song=[[67,3,48],[69,1],[67,2],[64,6],[67,3,48],[69,1],[67,2],[64,6],[74,4,43],[74,2],[71,6],[72,4,48],[72,2],[67,6],[69,4,53],[69,2],[72,3],[71,1],[69,2],[67,3,48],[69,1],[67,2],[64,6],[69,4,53],[69,2],[72,3],[71,1],[69,2],[67,3,48],[69,1],[67,2],[64,6],[74,4,43],[74,2],[77,3],[74,1],[71,2],[72,6,48],[76,6],[72,2,48],[67,2],[64,2],[67,3,43],[65,1],[62,2],[60,10,48]];
function nextNote(){
 if(!musicOn)return;let [n,len,bass]=song[noteIndex++%song.length];tone(n+12,.084,3.4);
 if(bass){tone(bass+12,.05,4.6);tone(bass+19,.026,3.6)}
 musicTimer=setTimeout(nextNote,len*292)
}
audioBtn.onclick=async()=>{
 try{
 if(!audio){audio=new(window.AudioContext||window.webkitAudioContext)();master=audio.createGain();master.connect(audio.destination)}
 await audio.resume();musicOn=!musicOn;clearTimeout(musicTimer);
 master.gain.setTargetAtTime(musicOn?.84:0,audio.currentTime,.055);
 if(musicOn)nextNote();
 audioBtn.title=musicOn?'关闭音乐':'播放音乐';audioBtn.setAttribute('aria-label',audioBtn.title);audioBtn.setAttribute('aria-pressed',String(musicOn))
 }catch{tell('当前浏览器无法播放音乐')}
};
layout();requestAnimationFrame(tick);window.addEventListener('resize',layout);
if(document.fonts)document.fonts.ready.then(layout);
document.addEventListener('visibilitychange',()=>{if(audio&&musicOn){if(document.hidden)audio.suspend();else audio.resume().catch(()=>{})}});

