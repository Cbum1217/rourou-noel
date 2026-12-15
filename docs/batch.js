// One instanced strip per sprite. The CPU still projects the pendulums and
// sorts the slices, so front/back occlusion and the order of the lights stay intact.
function treeBatch(canvas,onLoss){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true});
 if(!gl)throw Error('WebGL2 unavailable');
 const dbg=gl.getExtension('WEBGL_debug_renderer_info');
 if(dbg&&/SwiftShader|llvmpipe|software/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)))throw Error('Software GL');
 const program=gl.createProgram();
 function shader(type,body){
  const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+body);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);gl.deleteShader(s)
 }
 shader(gl.VERTEX_SHADER,`
 layout(location=0) in vec2 start;
 layout(location=1) in vec4 basis;
 layout(location=2) in vec4 region;
 layout(location=3) in vec4 rgba;
 uniform vec2 screen;
 out vec2 uv;out vec4 color;out vec2 pos;flat out vec2 size;
 void main(){
  vec2 p=vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 pt=start+mat2(basis.xy,basis.zw)*p;
  gl_Position=vec4(pt/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=(region.xy+p*region.zw)/2048.;
  color=vec4(rgba.rgb*rgba.a,rgba.a);
  size=region.zw;pos=(p-.5)*(-size+2.);
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 in vec2 uv;in vec4 color;in vec2 pos;flat in vec2 size;
 uniform sampler2D sheet;
 out vec4 pixel;
 void main(){
  if(size.x>0.){pixel=texture(sheet,uv)*color;}
  else{
   vec2 edge=clamp(.5-.5*size-abs(pos),0.,1.);
   pixel=color*edge.x*edge.y;
  }
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);const viewport=gl.getUniformLocation(program,'screen');
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 const data=new Float32Array(16384*14);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
 [0,2,6,10].forEach((offset,i)=>{
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i?4:2,gl.FLOAT,false,56,offset*4);gl.vertexAttribDivisor(i,1)
 });
 const T=gl.TEXTURE_2D;
 gl.bindTexture(T,gl.createTexture());gl.texStorage2D(T,5,gl.RGBA8,2048,2048);
 gl.texParameteri(T,gl.TEXTURE_MAX_LEVEL,4);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
 const sources=new WeakMap(),white=[1,1,1,1],palette=new Map();
 let dirty=false,slot=0,leavesUsed=0,offset=0;
 const grid=new Uint8Array(61*35);
 function register(im){
  const w=im.width,h=im.height;
  let x,y;
  if(w===360){x=slot%5*384;y=Math.floor(slot++/5)*416}
  else if(w===960){x=0;y=832}
  else if(w===192&&leavesUsed<22){x=992+leavesUsed%5*208;y=832+Math.floor(leavesUsed++/5)*208}
  else{
   const cols=Math.ceil(w/16)+1,rows=Math.ceil(h/16)+1;
   find:for(let j=0;j<=35-rows;j++)for(let i=0;i<=61-cols;i++){
    let ok=true;
    for(let r=j;r<j+rows&&ok;r++)for(let l=i;l<i+cols;l++)if(grid[r*61+l]){ok=false;break}
    if(ok){x=i*16;y=1488+j*16;for(let r=j;r<j+rows;r++)grid.fill(1,r*61+i,r*61+i+cols);break find}
   }
  }
  if(x==null||y+h+8>2048)throw Error('Texture atlas capacity exceeded');
  x+=8;y+=8;gl.texSubImage2D(T,0,x,y,gl.RGBA,gl.UNSIGNED_BYTE,im);dirty=true;
  const entry={x,y,w,h};sources.set(im,entry);return entry
 }
 function rgb(s){
  let v=palette.get(s);if(v)return v;
  const a=s[0]==='#'?s.slice(1).match(/../g).map(k=>parseInt(k,16)):s.match(/[\d.]+/g).map(Number);
  v=[a[0]/255,a[1]/255,a[2]/255,a[3]??1];palette.set(s,v);return v
 }
 let a=1,b=0,c=0,d=1,e=0,f=0,top=0;
 const stack=new Float64Array(80);
 function write(x,y,u,v,h,k,s,t,w,l,col,alpha){
  let i=offset;
  data[i++]=a*x+c*y+e;data[i++]=b*x+d*y+f;
  data[i++]=a*u+c*v;data[i++]=b*u+d*v;data[i++]=a*h+c*k;data[i++]=b*h+d*k;
  data[i++]=s;data[i++]=t;data[i++]=w;data[i++]=l;
  data[i++]=col[0];data[i++]=col[1];data[i++]=col[2];data[i++]=col[3]*alpha;
  offset=i
 }
 const discs=new Map();
 function stamp(key,n,fn){
  if(!discs.has(key))discs.set(key,texture(n,fn));return discs.get(key)
 }
 function quad(x,y,w,h,col,alpha){
  const dx=1/(Math.hypot(a,b)*dpr||1),dy=1/(Math.hypot(c,d)*dpr||1);
  write(x-dx,y-dy,w+2*dx,0,0,h+2*dy,0,0,-w/dx,-h/dy,col,alpha)
 }
 canvas.addEventListener('webglcontextlost',onLoss,{once:true});
 return {
  gpu:true,globalAlpha:1,fillStyle:'#ffffff',shadowBlur:0,
  save(){stack[top++]=a;stack[top++]=b;stack[top++]=c;stack[top++]=d;stack[top++]=e;stack[top++]=f;stack[top++]=this.globalAlpha},
  restore(){this.globalAlpha=stack[--top];f=stack[--top];e=stack[--top];d=stack[--top];c=stack[--top];b=stack[--top];a=stack[--top]},
  setTransform(){a=d=1;b=c=e=f=top=offset=0;this.globalAlpha=1},
  translate(x,y){e+=a*x+c*y;f+=b*x+d*y},
  scale(x,y){a*=x;b*=x;c*=y;d*=y},
  rotate(r){const x=Math.cos(r),y=Math.sin(r);this.transform(x,y,-y,x)},
  transform(i,j,k,l){let m=a*i+c*j,n=b*i+d*j;c=a*k+c*l;d=b*k+d*l;a=m;b=n},
  clearRect(){gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(viewport,ww,hh);gl.clear(gl.COLOR_BUFFER_BIT)},
  drawImage(im,x,y,w,h,X,Y,W,H){
   const q=sources.get(im)||register(im);
   if(X===undefined)write(x,y,w,0,0,h,q.x,q.y,q.w,q.h,white,this.globalAlpha);
   else write(X,Y,W,0,0,H,q.x+x,q.y+y,w,h,white,this.globalAlpha)
  },
  line(x,y,X,Y,col,width){
   const u=X-x,v=Y-y,len=Math.sqrt(u*u+v*v)||.001;
   const nx=u/len,ny=v/len;
   const dx=1/(Math.hypot(a*nx+c*ny,b*nx+d*ny)*dpr||1),dy=1/(Math.hypot(c*nx-a*ny,d*nx-b*ny)*dpr||1);
   let w=width+2*dy;
   write(x+ny*w*.5-nx*dx,y-nx*w*.5-ny*dx,u+2*nx*dx,v+2*ny*dx,-ny*w,nx*w,0,0,-len/dx,-width/dy,rgb(col),this.globalAlpha)
  },
  fillRect(x,y,w,h){
   if(this.shadowBlur){
    const halo=stamp('focus',112,g=>{g.shadowColor='#ffc355';g.shadowBlur=9;g.fillStyle='#ffde8e';g.fillRect(-39,-39,78,78)});
    this.drawImage(halo,x-.22*w,y-.22*h,w*1.44,h*1.44)
   }
   quad(x,y,w,h,rgb(this.fillStyle),this.globalAlpha)
  },
  wash(x,y,w,h,alpha){quad(x,y,w,h,rgb('#251308'),alpha*this.globalAlpha)},
  shape(kind,x,y,r,col,alpha=1){
   const im=kind===0?stamp('dot',40,g=>circle(g,0,0,19,'#fff')):
    kind===1?stamp('soft',160,g=>glow(g,0,0,80,'255,255,255',1)):stamp('star',64,g=>spark(g,0,0,32,'#fff'));
   const q=sources.get(im)||register(im);
   write(x-r,y-r,2*r,0,0,2*r,q.x,q.y,q.w,q.h,rgb(col),alpha*this.globalAlpha)
  },
  sky(){
   const im=stamp('sky',160,g=>{const grad=g.createRadialGradient(0,0,0,0,0,80);
   grad.addColorStop(0,'rgba(40,98,90,.23)');grad.addColorStop(.58,'rgba(29,70,71,.14)');grad.addColorStop(1,'rgba(4,22,27,0)');
   g.fillStyle=grad;g.fillRect(-80,-80,160,160)});
   sprite(this,im,cx,cy,ys*1380)
  },
  flush(){
   if(dirty){gl.generateMipmap(T);dirty=false}
   if(offset>data.length)throw Error('Frame capacity exceeded');
   gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,offset);
   gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,offset/14)
  }
 }
}

