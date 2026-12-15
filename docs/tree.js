const $=id=>document.getElementById(id),tau=Math.PI*2,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let seed=7362;
function ran(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
function pick(items){return items[Math.floor(ran()*items.length)]}

function circle(c,x,y,r,col){if(c.gpu)return c.shape(0,x,y,r,col);c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,tau);c.fill()}
function glow(c,x,y,r,col='255,164,49',alpha=.6){
 if(c.gpu)return c.shape(1,x,y,r,col,alpha);let g=c.createRadialGradient(x,y,0,x,y,r);
 for(const [p,a] of [[0,1],[.09,.8],[.23,.45],[.5,.14],[1,0]])g.addColorStop(p,'rgba('+col+','+(alpha*a)+')');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function line(c,x,y,u,v,color,width){if(c.gpu)return c.line(x,y,u,v,color,width);c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
function spark(c,x,y,r,col){if(c.gpu)return c.shape(2,x,y,r,col);
 c.fillStyle=col;c.beginPath();c.moveTo(x,y-r);
 c.quadraticCurveTo(x+r*.06,y-r*.08,x+r*.75,y);
 c.quadraticCurveTo(x+r*.06,y+r*.08,x,y+r);
 c.quadraticCurveTo(x-r*.06,y+r*.08,x-r*.75,y);
 c.quadraticCurveTo(x-r*.06,y-r*.08,x,y-r);c.fill()
}
function pine(c,x,y,a,len,light){
 const vx=Math.cos(a),vy=Math.sin(a);
 line(c,x,y,x+vx*len,y+vy*len,light?'#aa8c47':'#244033',1.6);
 let shade=pick(light?['#a29f68','#84a481','#d6bc76','#6d997c','#628c70']:['#0d3a32','#154c3d','#28543e','#255846','#43735b','#52735a','#2b6656']);
 c.beginPath();c.strokeStyle=shade;c.lineWidth=1.25;
 for(let s of [-1,1])for(let j=0;j<20;j++){
  let t=ran(),b=a+s*(.28+ran()*.85),l=(.55+ran()*.7)*(1.2-.5*t)*len*.29;
  let u=x+t*len*vx,v=y+t*len*vy;c.moveTo(u,v);c.lineTo(u+l*Math.cos(b),v+l*Math.sin(b))
 }c.stroke()
}
// A perspective camera looking down slightly onto a rotating world of pine boughs,
// light, ornaments and a continuous twisted foil strip. Units are thousandths of tree height.
let stage=$('forest'),pen;
function fallback2D(error){
 console.warn('Canvas2D fallback',error);
 const old=stage;stage=old.cloneNode(false);old.replaceWith(stage);
 pen=stage.getContext('2d');
 requestAnimationFrame(()=>paint(performance.now(),true))
}
try{pen=treeBatch(stage,fallback2D)}catch(e){fallback2D(e)}
const sin=Math.sin,cos=Math.cos,abs=Math.abs,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t),smooth=(x,a,b)=>ease(clamp((x-a)/(b-a)));
let orient=false;
let ww,hh,cx,cy,unit,ys,dpr,span,photoWidth,topY,lowY,spin=0,targetSpin=0,yaw=0,clock=0,last=0;
let opened=false,ending=false,spread=0,finale=0,lastAction=0,drag=null,hovered=false;
const objects=[],ribbon=[],snow=[],floorDust=[],slices=Array.from({length:105},()=>[]);
const texture=(w,fn)=>{
 let sheet=document.createElement('canvas');sheet.width=sheet.height=w;
 let g=sheet.getContext('2d');g.translate(w/2,w/2);g.lineCap='round';g.lineJoin='round';fn(g);return sheet
};
const light=texture(96,g=>glow(g,0,0,48,'255,158,40',1));
const bloom=texture(128,g=>{glow(g,0,0,64,'255,154,45',.52);glow(g,0,0,25,'255,201,84',.98);circle(g,0,0,6,'#fffbd8')});
const glint=texture(128,g=>{glow(g,0,0,64,'255,164,46',.57);spark(g,0,0,48,'#fff8d3');g.rotate(.785);spark(g,0,0,17,'#fff5bf')});
const leaves=Array.from({length:22},(_,j)=>texture(192,g=>{
 const bright=j%3===0;
 glow(g,0,0,95,'2,22,18',.97);
 for(let i=0;i<13;i++){
 let a=Math.PI/2+(i-6)*.225+ran()*.24;
 let l=28+ran()*49;
 pine(g,-cos(a)*18,-sin(a)*24,a,l,bright&&i%4===0);
 }
 for(let i=0;i<45;i++)circle(g,ran()*109-54,ran()*67-28,ran()*1.45,pick(['#fff0a9','#b28e36','#5b9d77','#fdb63a']))
}));
// Ornaments are kept in one transparent atlas. Each pivot is at the bail of the object.
const atlas=new Image();
atlas.src=typeof ornamentAtlas==='string'?ornamentAtlas:'noel.webp';
const bails=[[.515,.075],[.50,.074],[.50,.056],[.501,.078],[.50,.181],[.50,.066]];
const gold=1,ruby=0,finial=2,north=3,bells=4,lace=5;
// A damped spherical pendulum, with two tilt coordinates. The pivot's change
// of velocity drives each swing. Phi and psi stay in camera world axes.
function suspend(p,x,z,drop,dt,weight,azimuth){
 if(p.phi===undefined||reduce){
 Object.assign(p,{phi:0,psi:0,omega:0,eta:0,vx:0,vz:0,px:x,pz:z,twist:0,twistV:0,az:azimuth,va:0});
 return
 }
 if(dt<.001)return;
 const velocityX=clamp((x-p.px)/dt,-1500,1500),velocityZ=clamp((z-p.pz)/dt,-1500,1500);
 const deltaA=Math.atan2(sin(azimuth-p.az),cos(azimuth-p.az));
 const w=clamp(deltaA/dt,-5,5);
 const decay=1-Math.exp(-dt*15);
 const dvx=(velocityX-p.vx)*decay,dvz=(velocityZ-p.vz)*decay,dw=(w-p.va)*decay;
 p.vx+=dvx;p.vz+=dvz;p.va+=dw;p.px=x;p.pz=z;p.az=azimuth;
 const L=clamp(drop,46,165),gain=.31/L;
 p.omega=clamp(p.omega-dvx*gain,-2.6,2.6);
 p.eta=clamp(p.eta-dvz*gain,-2.6,2.6);
 p.twistV=clamp(p.twistV-dw*.54,-2.4,2.4);
 const n=Math.ceil(dt*120),h=dt/n,g=5350/L;
 for(let i=0;i<n;i++){
 p.omega+=h*(-g*sin(p.phi)-(4.15-weight)*p.omega);
 p.eta+=h*(-g*sin(p.psi)-(4.15-weight)*p.eta);
 p.twistV+=h*(-33*p.twist-(3.85-weight*.4)*p.twistV);
 p.phi=clamp(p.phi+h*p.omega,-.39,.39);p.psi=clamp(p.psi+h*p.eta,-.36,.36);
 p.twist=clamp(p.twist+h*p.twistV,-.36,.36)
 }
}

const sprig=texture(256,g=>{
 // A curved twig and its short secondary shoots, ending at the gold loop.
 g.translate(119,0);g.scale(1.52,1.52);
 line(g,0,0,-146,-14,'#70512c',2.7);
 for(let i=0;i<19;i++){
 let x=-i*7-3;
 pine(g,x,x*.1,(i%2?.7:-.45),20+i*.93,i%5===0)
 }
 for(let j=0;j<22;j++){
 let x=-ran()*104;circle(g,x,x*.1+ran()*23-10,.6+ran(),'#f5cd77')
 }
});
function twig(c,x,y,s,dir,k,opacity){
 if(opacity<=.015)return;
 c.save();c.translate(x,y);c.scale(dir*s*k,s*k);c.globalAlpha*=opacity*.74;
 c.drawImage(sprig,-139,-72,144,144);
 sprite(c,bloom,0,0,31);c.restore()
}
function wire(c,x0,y0,x1,y1,s,brightness=1){
 const old=c.globalAlpha;c.globalAlpha*=brightness;
 line(c,x0,y0,x1,y1,'rgba(43,22,8,.65)',s*2.65);
 line(c,x0,y0,x1,y1,'rgba(255,218,139,.92)',Math.max(.62,s*1.3));
 circle(c,x0,y0,s*2.55,'#f6cb79');
 c.globalAlpha=old
}
function paintOrnament(c,o,m,t,alpha){
 if(!atlas.naturalWidth)return;
 const type=o.tex,L=o.drop*unit*o.k,tw=o.angle+o.twist;
 const flat=type===lace||type===north;
 let face=flat?.19+.81*abs(cos(tw)):type===bells?.64+.36*abs(cos(tw)):1;
 const pivotX=o.u,pivotY=o.v-L;
 const tilt=o.phi+(reduce?0:.015*sin(t*1.05+o.seed));

 if(m>unit*53&&abs(pivotX-cx)>unit*35)twig(c,pivotX,pivotY,unit*o.k,Math.sign(pivotX-cx),.72,1-spread);
 c.save();c.translate(pivotX,pivotY);c.rotate(-tilt);
 const drop=L*cos(o.psi),w=m*(1+o.f*.18),offset=.5-bails[type][1];
 wire(c,0,0,0,drop-offset*w+1,unit,.86);
 c.translate(0,drop);c.scale(face,1);
 const aw=atlas.naturalWidth/3;
 if(type===ruby||type===finial||type===bells){
 c.globalAlpha=alpha*.37;
 sprite(c,light,-w*.06,-w*.058,w*1.46);c.globalAlpha=alpha
 }
 c.drawImage(atlas,(type%3)*aw,Math.floor(type/3)*aw,aw,aw,-w*bails[type][0],-w*.5,w,w);
 if(type===ruby||type===gold){
 c.globalAlpha=.64*alpha;
 let shineX=w*(-.18+.058*sin(tw*1.7));
 sprite(c,bloom,shineX,-w*.12,w*.51);
 }
 const pulse=Math.pow(Math.max(0,cos(tw*2.25+t*.45+o.seed)),12);
 if(pulse>.01){
  c.globalAlpha=alpha*pulse*.84;
  sprite(c,glint,w*(-.14+.07*sin(tw)),w*(type===finial?-.23:-.105),w*.57)
 }
 c.restore()
}
// Snow is sampled at different focal distances, both behind and in front
// of the canopy. Diffuse discs are pre-rendered once for the camera near field.
const haze=[0,1,2,3,4].map(i=>texture(96,g=>{
 let r=42,core=[.56,.36,.24,.15,.07][i],grad=g.createRadialGradient(0,0,0,0,0,r);
 grad.addColorStop(0,'rgba(250,252,251,.99)');grad.addColorStop(core,'rgba(242,248,248,.78)');
 grad.addColorStop(core+(1-core)*.4,'rgba(224,235,244,.30)');grad.addColorStop(1,'rgba(207,228,235,0)');
 circle(g,0,0,r,grad)
}));
function makeWeather(){
 for(let i=0;i<635;i++){
 let z=ran()**1.49,blur=z>.97?4:z>.90?3:z>.76?2:z>.55?1:0;
 snow.push({x:ran(),y:ran(),z,phase:ran()*tau,phase2:ran()*tau,fall:7+ran()*11+z*35,blur,
 size:(1.85+ran()*2.64)*(1+z*.96)*(blur===4?4.4:blur===3?2.25:1),
 brightness:(.44+ran()*.5)*[.85,.94,.88,.58,.32][blur]})
 }
}
function snowfall(c,t,front){
 let density=clamp(ww*hh/1090000,.41,1),s=Math.min(1.15,Math.max(.74,hh/876));
 const drift=19*sin(.19*t)+8*sin(.51*t);
 for(let i=0;i<snow.length*density;i++){
 let f=snow[i],{x,y,z,phase:a,phase2:b,blur}=f;
 if((z>.69)!==front)continue;
 let flutter=sin(t*(.48+z*.51)+a),breeze=sin(t*.35+b);
 let u=x*(ww+64)+(drift+14*flutter+13*breeze+t*5.5)*(.32+z*1.44);
 let v=y*(hh+72)+t*f.fall*(.87+.18*s)+3*sin(t*.53+a);
 u=(u+ww+64)%(ww+64)-32;v=(v+hh+72)%(hh+72)-36;
 let dist=(u-cx)/ww;
 let alpha=f.brightness*(.8+.19*sin(t*1.42+b))*(.74+.26*smooth(abs(dist),.06,.32));
 c.globalAlpha=alpha;
 let size=f.size*s*(.94+.09*flutter);
 c.drawImage(haze[blur],u-size*.5,v-size*.53,size,size*(1.04+.12*breeze))
 }
 c.globalAlpha=1
}
function sky(c,t){if(c.gpu){c.sky();snowfall(c,t,false);return}
 const skyGlow=c.createRadialGradient(cx,cy,0,cx,cy,ys*690);
 skyGlow.addColorStop(0,'rgba(40,98,90,.23)');skyGlow.addColorStop(.58,'rgba(29,70,71,.14)');skyGlow.addColorStop(1,'rgba(4,22,27,0)');
 c.fillStyle=skyGlow;c.fillRect(0,0,ww,hh);
 snowfall(c,t,false)
}
function northStar(c,t){
 const pulse=1+.07*sin(t*1.73);
 glow(c,0,0,175*pulse,'252,173,67',.37);
 glow(c,0,0,75*pulse,'255,209,104',.62);
 c.save();
 for(let i=0;i<24;i++){
 c.rotate(tau/24);
 let r=i%6===5?96:i%3===2?66:34+16*cos(i*5+t*.48);
 line(c,0,0,0,r,'rgba(254,209,122,.62)',i%3===2?1.2:.73)
 }
 c.restore();
 if(atlas.naturalWidth){
 let a=atlas.naturalWidth/3;c.drawImage(atlas,0,a,a,a,-70,-72,140,140)
 }
 glow(c,0,0,48*pulse,'255,208,95',.84);
 spark(c,0,0,26*pulse,'#fff8d7')
}

function obj(kind,y,a,r,size,tex,fly=0){
 let o={kind,y,a,r,size,tex,fly,seed:ran()*tau,phase:ran(),u:0,v:0,z:0,k:1};objects.push(o);return o
}
function populate(){
 for(let i=0;i<23;i++){
 const n=13+i*1.65,Y=53+i*37.2;
 for(let j=0;j<n;j++){
 let a=j*tau/n+i*2.4,y=Y+ran()*30,r=(y*.391)*( .76+ran()*.25)+9;
 obj('pine',y,a,r,90+ran()*54+y*.054,pick(leaves));
 if(j%2===0)obj('pine',y,a+.1,r*.61,115+y*.075,pick(leaves))
 }}
 for(let i=0;i<2350;i++){
 let y=42+ran()**.65*838,a=ran()*tau,r=(y*.405+25)*(.78+ran()*.28);
 let o=obj('dust',y,a,r,1.3+ran()**2*4.7,pick(['#fff3bf','#ffbc4d','#cd9a49','#fede83','#ffdb91']),ran()<.44?ran():0)
 }
 for(let i=0;i<460;i++){
 let y=48+ran()**.7*828;
 obj('lamp',y,ran()*tau,(y*.412+22)*(.85+ran()*.21),21+ran()**2*55,i%6?bloom:glint,i%3===0?ran():0)
 }

 // Heavy glass sits near branch ends. Delicate ornaments occupy their own arcs.
 for(let i=0;i<36;i++){
 let y=114+i*20.25,a=i*2.399+1.1;
 obj('decor',y,a,y*.424+34,32+ran()*27,pick([ruby,ruby,gold]),.45+ran()*.55)
 }
 for(let i=0;i<19;i++){
 let y=180+i*35.1,a=2.1+i*2.399;
 obj('decor',y,a,y*.434+36,59+ran()*28,[lace,finial,north,gold,ruby][i%5],.64+ran()*.34)
 }
 for(let [y,a,tex,s] of [[270,-1.29,ruby,73],[308,.16,finial,88],[460,1.16,lace,74],[506,-.92,gold,69],[717,-.035,gold,86],[463,.44,ruby,67],[612,.33,bells,114],[747,-1.09,finial,97],[775,.58,ruby,104],[741,1.25,north,78],[367,2.89,bells,87],[678,3.65,bells,98]]){
 obj('decor',y,a,y*.439+44,s,tex,.58+ran()*.4)
 }
 for(let j=0;j<630;j++){
 let y=65+ran()**.67*803;
 obj('lamp',y,ran()*tau,y*.427+28,22+ran()**3*64,j%12===0?glint:bloom,ran()<.36?ran():0)
 }
 for(let i=0;i<=650;i++){
 let t=i/650,y=53+t*810;
 let p=obj('silk',y,1.7-t*tau*4.38,31+y*.456,1,null,1);
 p.t=t;p.idx=i;ribbon.push(p)
 }
 makeWeather();
 for(let i=0;i<530;i++)floorDust.push([ran()*tau,ran()**.56*493,ran()**2,ran()*tau])
}
populate();
function resizeWorld(){
 ww=$('scene').clientWidth;hh=$('scene').clientHeight;
 dpr=Math.min(devicePixelRatio||1,2.25,Math.sqrt(3400000/(ww*hh)));
 stage.width=Math.round(ww*dpr);stage.height=Math.round(hh*dpr);
 let header=$('heading').getBoundingClientRect();
 topY=ending&&ww/hh<=1.2?Math.max(65,hh*.105):header.bottom+3;lowY=document.querySelector('footer').getBoundingClientRect().top-8;
 let h=Math.max(115,lowY-topY-10);
 ys=Math.min(h/1105,ww/630);
 unit=Math.min(ys*1.115,ww/935);
 cx=ww*.5;cy=topY+h*.5;
 span=Math.min(ww*.407,ys*1040);
 photoWidth=Math.min(ww*.176,ys*148);
 let starSize=Math.max(42,110*unit);
 Object.assign($('star').style,{width:starSize+'px',height:starSize+'px',left:cx+'px',top:cy-ys*465+'px'});
 $('wish').style.top=cy+'px';
}
function push3D(o,x,y,z){
 // True perspective, with a slight downward pitch. Positive z points toward the viewer.
 let zz=z-(y-464)*.078;
 let k=2120/(2120-zz);
 o.u=cx+x*unit*k;o.v=cy+((y-464)*ys+z*unit*.083)*k;o.z=zz;o.k=k;
 slices[clamp(52+Math.floor(zz/14),0,104)].push(o)
}
function prepare(t,turn,dt){
 const extend=span/unit;
 for(let slice of slices)slice.length=0;
 for(const o of objects){
 let {a,r,y,kind,fly,phase,seed}=o;
 let f=spread*fly,angle=turn+a,depth=r,side=r;
 if(kind==='silk'){
 let q=o.t,bend=sin(q*tau*2.36+t*.68);
 angle+=spread*(q*tau*1.9+.34*sin(q*11+t*.35));
 side=mix(r,extend*(.23+.78*Math.pow(sin(q*Math.PI),.69)),spread);
 depth=mix(r,399+105*sin(q*8),spread);
 y+=spread*(bend*54+cos(angle-turn+.22+t*.28)*116*sin(q*Math.PI)+52*sin(q*7.2+t*.34));
 let tip=Math.min(1,.13+q*12,.06+(1-q)*20);
 o.w=tip*(4+7*Math.pow(q,.65))*(.46+.54*abs(cos(a*1.05+t*.43)))*(1+.34*spread)*ys;
 }else if(kind==='pine'){
 side*=1-.34*spread;depth=side;
 }else{
 let core=r*(1-.34*spread);
 side=mix(core,extend*(.55+.48*phase),f);
 depth=mix(core,330+phase*223,f);
 angle+=f*(.5*sin(seed+t*.82)+1.25);
 y+=f*(55*sin(t*.67+seed)+62*(phase-.5));
 }
 let x=sin(angle)*side,z=cos(angle)*depth;
 if(f>0){
 const margin=kind==='silk'?23:38;
 const projected=(2120-z)/2120;
 const cap=464+(510-margin)*projected-z*.083*unit/ys;
 const base=464-(508-margin)*projected-z*.083*unit/ys;
 const reach=125;let curved=y>cap-reach?cap-reach+reach*Math.tanh((y-cap+reach)/reach):y<base+reach?base+reach-reach*Math.tanh((base+reach-y)/reach):y;
 y=mix(y,curved,smooth(spread,0,.9))
 }
 if(kind==='decor'){
 o.drop=o.size*(.695+.22*phase+.18*f);
 o.angle=angle;
 suspend(o,x,z,o.drop,dt,o.tex===lace?.25:o.tex===bells?1.17:.86,angle)
 }
 o.side=sin(angle);o.f=f;
 push3D(o,x,y,z)
 }
}
function sprite(ctx,im,x,y,s){ctx.drawImage(im,x-s*.5,y-s*.5,s,s)}
const silkGold=Array.from({length:48},(_,i)=>['rgb(228,'+Math.round(110+i*74/47)+',35)','rgb(255,'+Math.round(150+95*i/47)+','+Math.round(57+118*i/47)+')']);
function drawSilk(c,o,t){
 let i=o.idx,p=ribbon[i-1];if(!p)return;
 let dx=o.u-p.u,dy=o.v-p.v,len=Math.hypot(dx,dy)||1;
 let nx=-dy/len,ny=dx/len;
 let width=o.w*o.k,shine=.5+.5*cos(o.a*2.12+t*.94),v=clamp(.73+o.z/1200);
 v*=(1-.62*finale)*Math.min(1,.1+o.t*25,.05+(1-o.t)*24);c.globalAlpha=.29*v;sprite(c,light,o.u,o.v,Math.max(width*4.8,unit*25));
 c.globalAlpha=v;let tone=silkGold[Math.round(47*shine)];
 line(c,p.u-dx*.14,p.v-dy*.14,o.u+dx*.14,o.v+dy*.14,tone[0],width+1);
 line(c,p.u-dx*.16,p.v-dy*.16,o.u+dx*.16,o.v+dy*.16,tone[1],width*.74);
 for(let side of [-.5,.53]){
 let off=width*side;
 line(c,p.u+nx*off,p.v+ny*off,o.u+nx*off,o.v+ny*off,'#ffedb5',Math.max(.7,unit*1.7))
 }
 let trail=width*1.8+unit*9*sin(i*.065+t);
 line(c,p.u+nx*trail,p.v+ny*trail,o.u+nx*trail,o.v+ny*trail,'#fed08a',Math.max(.65,unit*1.5));

 if(i%3===0){sprite(c,bloom,o.u+nx*trail,o.v+ny*trail,unit*41*o.k)}
 for(let j=0;j<3;j++){
 let n=unit*(8+22*o.phase)*sin(o.seed*5+j*7.32+t*.76);
 let xx=o.u+nx*n+unit*6*sin(i+j),yy=o.v+ny*n+unit*6*cos(i-j);
 let sz=unit*(1.1+2.5*abs(cos(o.seed+t*.72+j)));
 sprite(c,flecks.get(j%2?'#ffcb63':'#fff1b8'),xx,yy,sz*1.2)
 }

 if((i+Math.floor(t*36))%89===0){sprite(c,glint,o.u,o.v,unit*66*o.k)}
}

const flecks=new Map(['#fff3bf','#ffbc4d','#cd9a49','#fede83','#ffdb91','#ffcb63','#fff1b8'].map(color=>[color,texture(12,g=>circle(g,0,0,5.6,color))]));
function world(c,t){
 c.save();c.globalAlpha=1-.28*finale;
 let alpha=c.globalAlpha;
 c.save();c.translate(cx,cy+ys*475);c.scale(unit,unit*.123);glow(c,0,0,587,'252,170,55',.48);c.restore();
 for(let [a,r,b,d] of floorDust){
 c.globalAlpha=alpha*(.55+.43*sin(t*1.6+d));let x=cx+r*sin(a+t*.038)*unit,y=cy+ys*471+r*unit*.095*cos(a+t*.038);
 if(b>.94)sprite(c,bloom,x,y,unit*29);else {c.fillStyle='#ffda84';let s=unit*(1.2+3*b);c.fillRect(x,y,s,s)}
 }
 c.globalAlpha=alpha;
 glow(c,cx,cy+ys*20,unit*480,'138,175,105',.14);
 for(let list of slices)for(let o of list){
 if(o.kind==='picture'){paintPrint(c,o,t);continue}
 const {u,v,k,z,tex,size,kind,seed,side}=o;
 const m=k*unit*size,lit=clamp(.86+z*.00072,.38,1);
 if(kind==='pine'){
 c.globalAlpha=alpha*lit;
 c.save();c.translate(u,v);c.rotate(-side*.97);
 let s=m*(1-.31*spread);sprite(c,tex,0,0,s);c.restore()
 }else if(kind==='dust'){
 c.globalAlpha=alpha*lit*(.69+.3*sin(seed+t*1.61));sprite(c,flecks.get(tex),u,v,m)
 }else if(kind==='lamp'){
 let blink=.72+.27*sin(t*1.8+seed);c.globalAlpha=alpha*lit*blink;sprite(c,tex,u,v,m*blink*1.21)
 }else if(kind==='decor'){
 c.globalAlpha=alpha*lit;
 paintOrnament(c,o,m,t,alpha*lit);
 }else{drawSilk(c,o,t)}
 }
 c.globalAlpha=.6;glow(c,cx,cy-465*ys,unit*185,'255,163,42',.34);c.globalAlpha=1;c.translate(cx,cy-465*ys);c.scale(unit,unit);
 northStar(c,t);
 c.restore()
}
