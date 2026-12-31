// The viewer: the 3D stage, opening files, measuring, cutting, parts and saving. Building is in build.js.
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {builder} from './build.js';
import {icon} from './icons.js';
clearTimeout(window.lateTimer);
const $=i=>document.getElementById(i), V=(x,y,z)=>new T.Vector3(x,y,z);
$('msg').hidden=true;
document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i,b.dataset.n||24)));
const store={get(k,d){try{return localStorage.getItem('cad-'+k)??d}catch{return d}},set(k,v){try{localStorage.setItem('cad-'+k,v)}catch{}}};

// ---------- messages ----------
function say(t,{bar=null,ok=false}={}){$('msg').hidden=!t;$('msgt').textContent=t||'';$('bar').hidden=bar===null;if(bar!==null){if(bar<0)$('bar').removeAttribute('value');else $('bar').value=bar}$('msgx').hidden=!ok}
$('msgx').onclick=()=>say('');
let toastTimer;function toast(t,ms=2600){const o=$('toast'),c=$('coach');o.style.top=c.hidden?'':c.offsetTop+c.offsetHeight+12+'px';o.textContent=t;o.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>o.hidden=true,ms)}
const paint=()=>new Promise(r=>setTimeout(r,40));

// ---------- scene (Z is up, millimetres) ----------
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,stencil:true,preserveDrawingBuffer:false})}
catch(e){say('This browser has 3D graphics turned off, so the model cannot be drawn.');throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.autoClear=false;renderer.localClippingEnabled=true;
const stage=$('stage');stage.prepend(renderer.domElement);
const canvas=renderer.domElement, scene=new T.Scene(), root=new T.Group(), extra=new T.Group();
renderer.toneMapping=T.NoToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
scene.add(root,extra,new T.HemisphereLight(0xffffff,0x9fb4ff,.7));
const sun=new T.DirectionalLight(0xffffff,1.1),lamp=new T.DirectionalLight(0xffffff,1.1);scene.add(sun,sun.target,lamp,lamp.target);lamp.castShadow=true;lamp.shadow.mapSize.set(1024,1024);lamp.shadow.radius=5;lamp.shadow.bias=-.0006;
const persp=new T.PerspectiveCamera(32,1,1,1e4), ortho=new T.OrthographicCamera(-1,1,1,-1,.1,1e4);
persp.up.set(0,0,1);ortho.up.set(0,0,1);persp.position.set(200,-300,200);
let cam=persp;
const ctl=new OrbitControls(cam,canvas);ctl.enableDamping=false;ctl.zoomToCursor=true;
let dirty=true;const redraw=()=>{dirty=true};ctl.addEventListener('change',redraw);
const bgs={blue:[0x2448c4,'#2f5ff0','#8fb0ff','#ffffff'],paper:[0xe9edfb,'#ffffff','#b9c6ee','#3a4a80'],night:[0x14171f,'#20242f','#475069','#dfe5f7']};
let bg=store.get('bg3','blue');if(!bgs[bg])bg='blue';

// ---------- model state ----------
let parts=[],box=new T.Box3(),center=V(0,0,0),radius=100,mode='edges',unit=store.get('unit','mm'),fileName='',canScale=false,scaled=false,tab='build',matOn=store.get('mat-on','1')==='1';
const colors=[0xff8a3d,0x5cc4ff,0xffd84d,0x57d6a0,0xff7a90,0xb59bff,0xf1f4ff];
// "ZTrim-BLACK.step" should come in black.
const named={black:0x2a2e39,white:0xf4f6ff,orange:0xff6b1a,red:0xf0476c,blue:0x3aa6ff,green:0x2fc58b,yellow:0xffd21f,gray:0xaab2c5,grey:0xaab2c5,silver:0xc9ced6,purple:0x9b7bff,pink:0xff8fc0,brown:0x9a6a42};
const wordColor=n=>{const w=(n||'').toLowerCase().split(/[^a-z]+/).find(q=>named[q]);return w?named[w]:null};
const plane=new T.Plane(V(-1,0,0),0);let cutAxis='',cutFlip=false;

const fx=(n,d)=>n.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d});
function frac(inch){let n=Math.round(inch*16);if(!n)return'';const w=Math.floor(n/16);n%=16;let d=16;while(n&&n%2===0){n/=2;d/=2}return [w||'',n?n+'/'+d:''].filter(String).join(' ')+' in'}
const mmT=v=>fx(v,2)+' mm', inT=v=>fx(v/25.4,3)+' in';
const len=v=>unit==='mm'?mmT(v):inT(v);
const other=v=>{const f=frac(v/25.4);return(unit==='mm'?inT(v):mmT(v))+(f?', about '+f:'')};

// Every move or turn of a part is also kept in geo.xf, so edits can be made in the file's own position.
function track(geo){geo.xf=new T.Matrix4();const go=geo.applyMatrix4;geo.applyMatrix4=function(m){this.xf.premultiply(m);return go.call(this,m)}}
function dropPart(p){p.mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});root.remove(p.mesh)}
function meshGeometry(m){const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(m.pos,3));g.setAttribute('normal',new T.BufferAttribute(m.nor,3));g.setIndex(new T.BufferAttribute(m.idx,1));return g}
// Show the solids the CAD engine sent. Parts it does not know about, such as triangle files, are left alone.
function syncBodies(list,preview){
  const ids=new Set(list.map(b=>b.id));for(const p of parts)if(p.body&&!ids.has(p.body))dropPart(p);parts=parts.filter(p=>!p.body||ids.has(p.body));
  if(+$('ex').value)$('ex').value=0;
  for(const b of list){let p=parts.find(p=>p.body===b.id);const color=b.color?new T.Color(b.color):null;
    if(b.mesh){const g=meshGeometry(b.mesh);
      if(!p){addPart(b.name,g,color||colors[parts.length%colors.length],b.mesh.faces);p=parts.at(-1);p.body=p.file=b.id}
      else{for(const o of[...p.mesh.children]){p.mesh.remove(o);if(o===p.edges)o.geometry.dispose();o.material.dispose()}p.geo.dispose();track(g);g.computeBoundingBox();g.computeBoundingSphere();p.edges=p.caps=p.topo=null;p.mesh.geometry=p.geo=g;p.faces=b.mesh.faces;p.tris=g.index.count/3}
      p.vol=b.mesh.volume;p.line=b.mesh.line;p.edgeAt=b.mesh.edges;p.pieces=b.mesh.pieces;p.sig=b.mesh.sig;p.holes=b.mesh.holes||[]}
    if(p){p.name=b.name;if(color)p.mesh.material.color.copy(color);p.mesh.position.set(0,0,0)}}
  root.updateMatrixWorld(true);if(!preview){measureBox();mat()}else{const b=new T.Box3();for(const p of parts)b.union(p.geo.boundingBox);if(!b.isEmpty())far=Math.max(radius,b.getBoundingSphere(new T.Sphere()).radius+b.getCenter(V()).distanceTo(center))}setCut();if(!preview){listParts();facts();fitButton()}redraw()}
function addPart(name,geo,color,faces){
  geo.computeBoundingBox();geo.computeBoundingSphere();track(geo);
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.42,metalness:.04,envMapIntensity:.55,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
  m.renderOrder=3;m.castShadow=true;root.add(m);
  parts.push({name:name||'Part '+(parts.length+1),mesh:m,geo,faces:faces?.length?faces:null,tris:(geo.index?geo.index.count:geo.attributes.position.count)/3,topo:null,show:true,first:geo.boundingBox.clone()});
}
function clearModel(){parts.forEach(dropPart);parts=[];clearMarks()}
function edgesFor(p){
  if(p.edges||p.tris>350000)return;
  // Solids from the engine come with their true edges; triangle files get edges wherever the surface bends sharply.
  let g;if(p.line){g=new T.BufferGeometry();const skip=p.edgeAt&&p.edgeAt.some(e=>!e);let a=p.line;if(skip){const out=[];for(const e of p.edgeAt)if(e)out.push(p.line.subarray(e[0]*3,e[1]*3));let n=0;for(const o of out)n+=o.length;a=new Float32Array(n);n=0;for(const o of out){a.set(o,n);n+=o.length}}g.setAttribute('position',new T.BufferAttribute(a,3))}else g=new T.EdgesGeometry(p.geo,28);
  p.edges=new T.LineSegments(g,new T.LineBasicMaterial({color:0x14204a,transparent:true,opacity:.75}));p.edges.renderOrder=4;p.mesh.add(p.edges)}
function stencilFor(p){
  if(p.caps)return;
  p.caps=[[T.BackSide,T.IncrementWrapStencilOp],[T.FrontSide,T.DecrementWrapStencilOp]].map(([side,op])=>{
    const m=new T.Mesh(p.geo,new T.MeshBasicMaterial({side,depthWrite:false,depthTest:false,colorWrite:false,stencilWrite:true,stencilFunc:T.AlwaysStencilFunc,stencilFail:op,stencilZFail:op,stencilZPass:op,clippingPlanes:[plane]}));
    m.renderOrder=1;m.userData.cap=true;p.mesh.add(m);return m})}
const hatch=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#ffd21f';g.fillRect(0,0,64,64);g.strokeStyle='#8a6a00';g.lineWidth=6;for(const o of[-64,0,64]){g.beginPath();g.moveTo(o,64);g.lineTo(o+64,0);g.stroke()}const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t})();
const cap=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:hatch,side:T.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:T.NotEqualStencilFunc,stencilFail:T.ReplaceStencilOp,stencilZFail:T.ReplaceStencilOp,stencilZPass:T.ReplaceStencilOp}));
cap.renderOrder=2;cap.onAfterRender=r=>r.clearStencil();cap.visible=false;scene.add(cap);

function style(){
  const clip=cutAxis?[plane]:[];
  for(const p of parts){
    const m=p.mesh.material;p.mesh.visible=p.show;
    m.wireframe=mode==='wire';m.transparent=mode==='xray';m.opacity=mode==='xray'?.28:1;m.depthWrite=mode!=='xray';m.clippingPlanes=clip;m.needsUpdate=true;
    if(mode==='edges'||mode==='xray')edgesFor(p);
    if(p.edges){p.edges.visible=mode==='edges'||mode==='xray';p.edges.material.clippingPlanes=clip;p.edges.material.needsUpdate=true}
    if(cutAxis)stencilFor(p);
    p.caps?.forEach(c=>c.visible=!!cutAxis&&mode!=='xray'&&mode!=='wire');
  }
  cap.visible=!!cutAxis&&mode!=='xray'&&mode!=='wire';redraw()}
let least=null; // while a lesson is on, the mat is sized for what is about to be built
function measureBox(){box.makeEmpty();for(const p of parts)box.union(p.geo.boundingBox);if(box.isEmpty())box.set(V(-40,-40,0),V(40,40,20));if(least&&build.learn.live())box.union(least);box.getCenter(center);far=radius=Math.max(box.getSize(V()).length()/2,.001)}
let far=100; // how far out anything on the stage reaches, previews included
function explode(){const k=$('ex').value/100,us=pieces();for(const u of us)for(const p of u.parts)p.mesh.position.copy((us.length>1?u.box:p.geo.boundingBox).getCenter(V()).sub(center).multiplyScalar(k));root.updateMatrixWorld(true);clearMarks();setCut();redraw()}
function shown(){const b=new T.Box3();root.updateMatrixWorld(true);for(const p of parts)if(p.show)b.union(p.geo.boundingBox.clone().translate(p.mesh.position));return b.isEmpty()?box.clone():b}
function setCut(){
  $('cutc').hidden=!cutAxis;for(const b of $('axes').children)b.classList.toggle('on',b.dataset.a===cutAxis);
  if(cutAxis){const b=shown(),t=$('cpos').value/1000,lo=b.min[cutAxis],hi=b.max[cutAxis],at=lo+(hi-lo)*Math.min(.9995,Math.max(.0005,t)),s=cutFlip?1:-1;
    plane.normal.set(0,0,0);plane.normal[cutAxis]=s;plane.constant=-s*at;
    $('cval').textContent=len(at-lo)+' from the edge';
    const size=radius*6;cap.scale.setScalar(size);hatch.repeat.setScalar(120);cap.position.copy(b.getCenter(V()));cap.position[cutAxis]=at;cap.quaternion.setFromUnitVectors(V(0,0,1),plane.normal)}
  style()}

// ---------- camera ----------
let fly=null;const still=matchMedia('(prefers-reduced-motion:reduce)');
// The stage runs behind the bars, so the picture is centered in the open space between them.
const inset={top:60,bottom:200,left:0};
function room(){const w=stage.clientWidth,h=stage.clientHeight;return{w,h,ow:Math.max(80,w-inset.left),oh:Math.max(80,h-inset.top-inset.bottom)}}
function fit(dir,quick,about){
  const b=about||shown(),c=b.getCenter(V()),r=Math.max(b.getSize(V()).length()/2,.001),{h,ow,oh}=room();
  const d=(dir||cam.position.clone().sub(ctl.target)).normalize(),half=T.MathUtils.degToRad(persp.fov/2),k=Math.min(ow,oh)/h;
  const dist=r*1.02/Math.sin(Math.atan(Math.tan(half)*k));
  const zoom=k/(r*1.04);
  const to={p:c.clone().addScaledVector(d,dist),t:c,z:zoom};
  if(quick||still.matches){cam.position.copy(to.p);ctl.target.copy(to.t);ortho.zoom=to.z;ortho.updateProjectionMatrix();fly=null;ctl.update();redraw();return}
  fly={s:performance.now(),d0:cam.position.clone().sub(ctl.target),d1:to.p.clone().sub(to.t),t0:ctl.target.clone(),t1:to.t,z0:ortho.zoom,z1:to.z}}
function stepFly(n){
  const k=Math.min(1,(n-fly.s)/320),e=k*k*(3-2*k);
  ctl.target.lerpVectors(fly.t0,fly.t1,e);
  const L=T.MathUtils.lerp(fly.d0.length(),fly.d1.length(),e),d=fly.d0.clone().normalize().lerp(fly.d1.clone().normalize(),e);
  if(d.length()<.05)d.set(0,-.05,.1);
  cam.position.copy(ctl.target).addScaledVector(d.normalize(),L);
  ortho.zoom=T.MathUtils.lerp(fly.z0,fly.z1,e);ortho.updateProjectionMatrix();if(k>=1)fly=null;ctl.update();dirty=true}
const views={Front:V(0,-1,0),Back:V(0,1,0),Left:V(-1,0,0),Right:V(1,0,0),Top:V(0,-.0008,1),Bottom:V(0,.0008,-1),Corner:V(.75,-1,.7)};
let sizeWas='';
function resize(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;const wide=matchMedia('(min-width:860px)').matches,sheet=!$('sheet').hidden;
  const coach=$('coach');coach.style.top=$('top').offsetHeight+2+'px';inset.top=$('top').offsetHeight+(coach.hidden?0:coach.offsetHeight*(document.body.classList.contains('lesson')?1:.75));inset.bottom=wide&&sheet?$('dockwrap').offsetHeight+16:$('bottom').offsetHeight;inset.left=wide&&sheet?$('sheet').offsetWidth+24:0;
  const key=[w,h].join();if(key!==sizeWas){sizeWas=key;renderer.setSize(w,h);persp.aspect=w/h;ortho.left=-w/h;ortho.right=w/h}
  const dx=-inset.left/2,dy=(inset.bottom-inset.top)/2;persp.setViewOffset(w,h,dx,dy,w,h);ortho.setViewOffset(w,h,dx,dy,w,h);redraw()}
const sized=new ResizeObserver(resize);sized.observe(stage);sized.observe($('bottom'));

// ---------- view cube ----------
const cubeScene=new T.Scene(),cubeCam=new T.OrthographicCamera(-1.05,1.05,1.05,-1.05,.1,10),CUBE=84;cubeCam.up.set(0,0,1);
const face=t=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,128,128);g.strokeStyle='#c9d3f5';g.lineWidth=8;g.strokeRect(4,4,120,120);g.fillStyle='#17224d';g.font='600 31px Fredoka, Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(t,64,66);const x=new T.CanvasTexture(c);x.colorSpace=T.SRGBColorSpace;return new T.MeshBasicMaterial({map:x})};
const cubeY=()=>$('top').offsetHeight+8;
const cubeNames=['Right','Left','Top','Bottom','Front','Back'];
const cube=new T.Mesh(new T.BoxGeometry(1.1,1.1,1.1),cubeNames.map(face));cube.rotation.x=Math.PI/2;cubeScene.add(cube);
document.fonts?.ready.then(()=>{cube.material=cubeNames.map(face);redraw()});

// ---------- the cutting mat: a real-size grid under the parts ----------
const matMesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,depthWrite:true,polygonOffset:true,polygonOffsetFactor:4,polygonOffsetUnits:4})),shade=new T.Mesh(matMesh.geometry,new T.ShadowMaterial({opacity:.2,color:0x0a1540,polygonOffset:true,polygonOffsetFactor:3,polygonOffsetUnits:3,depthWrite:false}));matMesh.renderOrder=0;shade.renderOrder=.5;shade.receiveShadow=true;scene.add(matMesh,shade);
let matKey='',cell=10;
function mat(){
  const s=box.getSize(V()),want=Math.max(s.x,s.y,s.z*.7,1)/8,steps=unit==='mm'?[1,2,5,10,20,50,100,200,500,1000]:[1/16,1/8,1/4,1/2,1,2,4,8,16,32].map(v=>v*25.4);cell=steps.find(v=>v>=want*.62)||steps.at(-1);
  const c=[Math.round(center.x/cell),Math.round(center.y/cell)],nx=20,ny=20,key=[cell,c,bg,unit].join();matMesh.position.set(c[0]*cell,c[1]*cell,box.min.z);shade.position.copy(matMesh.position);const size=(nx+1.6)*cell;matMesh.scale.set(size,size,1);shade.scale.copy(matMesh.scale);
  lamp.position.set(center.x-radius*.8,center.y-radius*.6,box.min.z+radius*3.2);lamp.target.position.set(center.x,center.y,box.min.z);const o=lamp.shadow.camera;o.left=o.bottom=-radius*1.7;o.right=o.top=radius*1.7;o.near=radius*.2;o.far=radius*7;o.updateProjectionMatrix();
  if(key===matKey)return;matKey=key;const[,face,line,ink]=bgs[bg],P=1536,cv=document.createElement('canvas');cv.width=cv.height=P;const g=cv.getContext('2d'),k=P/(nx+1.6),m=.8*k;
  g.fillStyle=face;g.beginPath();g.roundRect(2,2,P-4,P-4,k*.7);g.fill();g.strokeStyle=line;for(let i=0;i<=nx;i++){const at=v=>m+v*k,five=n=>n%5===0;g.lineWidth=five(c[0]-nx/2+i)?4:1.4;g.globalAlpha=five(c[0]-nx/2+i)?.8:.5;g.beginPath();g.moveTo(at(i),m);g.lineTo(at(i),P-m);g.stroke();g.lineWidth=five(c[1]-ny/2+i)?4:1.4;g.globalAlpha=five(c[1]-ny/2+i)?.8:.5;g.beginPath();g.moveTo(m,P-at(i));g.lineTo(P-m,P-at(i));g.stroke()}
  g.globalAlpha=.9;g.fillStyle=ink;g.font='600 27px Fredoka, Arial';g.textAlign='center';g.textBaseline='middle';const T1=v=>{const q=v*cell;return unit==='mm'?String(+q.toFixed(1)):String(+(q/25.4).toFixed(3))};
  for(let i=0;i<=nx;i++){const a=c[0]-nx/2+i,b=c[1]-ny/2+i;if(a%5===0)g.fillText(T1(a),m+i*k,P-m*.48);if(b%5===0){g.save();g.translate(m*.48,P-m-i*k);g.rotate(-Math.PI/2);g.fillText(T1(b),0,0);g.restore()}}
  const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=renderer.capabilities.getMaxAnisotropy();matMesh.material.map?.dispose();matMesh.material.map=t;matMesh.material.needsUpdate=true}

// ---------- draw ----------
let spinning=null; // the sample fan turns until it is touched
function draw(){
  const w=stage.clientWidth,h=stage.clientHeight,d=cam.position.distanceTo(ctl.target),end=d+far*8+ctl.target.distanceTo(center)*2;
  if(cam===persp){persp.near=Math.max(d-far*5-ctl.target.distanceTo(center),d/400,1e-4);persp.far=end;persp.updateProjectionMatrix()}else{ortho.near=-end;ortho.far=end*2;ortho.updateProjectionMatrix()}
  sun.position.copy(cam.position).add(V(-.35,.1,.5).multiplyScalar(d));sun.target.position.copy(ctl.target);
  const above=matOn&&cam.position.z>box.min.z&&(cam===persp||cam.position.z-ctl.target.z>1e-3*d);matMesh.visible=above;shade.visible=above&&!cutAxis&&mode!=='xray'&&mode!=='wire';lamp.castShadow=shade.visible&&parts.reduce((a,p)=>a+p.tris,0)<600000;
  renderer.setViewport(0,0,w,h);renderer.setScissorTest(false);renderer.setClearColor(bgs[bg][0]);renderer.clear();renderer.render(scene,cam);
  cubeCam.position.copy(cam.position).sub(ctl.target).normalize().multiplyScalar(4);cubeCam.lookAt(0,0,0);
  renderer.clearDepth();renderer.shadowMap.autoUpdate=false;renderer.setViewport(w-CUBE-10,h-CUBE-cubeY(),CUBE,CUBE);renderer.render(cubeScene,cubeCam);renderer.setViewport(0,0,w,h);renderer.shadowMap.autoUpdate=true;
  drawMarks(w,h);build.overlay()}
renderer.setAnimationLoop(n=>{if(fly)stepFly(n);if(spinning){if(!spinning.t)spinning.t=n;for(const p of spinning.parts)p.mesh.rotation.z=(n-spinning.t)*.0016;dirty=true;if(n-spinning.t>45000)spinning=null}if(dirty){dirty=false;draw()}});

// ---------- measuring ----------
let how='face',lines=[],pend=null,picks=[],lastRead=null;
const NS='http://www.w3.org/2000/svg',svg=$('marks');
const el=(n,a,t)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(t!=null)e.textContent=t;return e};
function drawMarks(w,h){
  svg.replaceChildren();const P=v=>{const q=v.clone().project(cam);return[(q.x+1)*w/2,(1-q.y)*h/2,q.z<1]};
  const dot=v=>{const[x,y,o]=P(v);if(o)svg.append(el('circle',{cx:x,cy:y,r:6,fill:'#ffd21f',stroke:'#17224d','stroke-width':2}))};
  const tag=(x,y,t)=>{const W=t.length*8.2+18;svg.append(el('rect',{x:x-W/2,y:y-14,width:W,height:28,rx:14,fill:'#ffd21f'}),el('text',{x,y:y+1},t))};
  for(const l of lines){const a=P(l.a),b=P(l.b);if(!a[2]||!b[2])continue;
    for(const[c,k]of[['#17224d',6],['#ffd21f',3]])svg.append(el('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:c,'stroke-width':k}));dot(l.a);dot(l.b);tag((a[0]+b[0])/2,(a[1]+b[1])/2-22,len(l.v))}
  if(pend)dot(pend);
  if(how==='face'&&picks.length){const f=picks.at(-1);if(f.kind==='round'){const[x,y,o]=P(f.c);dot(f.c);if(o)tag(x,y+26,'⌀ '+len(f.r*2))}}}
function clearMarks(){lines=[];pend=null;picks=[];lastRead=null;for(const o of[...extra.children]){o.geometry.dispose();o.material.dispose();extra.remove(o)}readout();redraw()}
function readout(){
  const n=lines.length||picks.length||pend;$('mundo').disabled=$('clear').disabled=!n;
  if(lastRead){const r=lastRead();$('mbig').textContent=r[0];$('msub').textContent=r[1]}
  else{$('mbig').textContent=how==='face'?'Tap a hole or a face':pend?'Now tap the second point':'Tap the first point';
    $('msub').textContent=how==='face'?'Holes give the diameter. Tap a second hole for center to center, or a second flat face for the gap.':'Points snap to the nearest corner.'}
  $('hint').textContent=tab==='build'?build.hint():tab==='measure'?(how==='face'?'Tap a hole or face':pend?'Tap the second point':'Tap two points'):''}

const ray=new T.Raycaster();
function cast(x,y){
  const w=stage.clientWidth,h=stage.clientHeight;ray.setFromCamera(new T.Vector2(x/w*2-1,1-y/h*2),cam);
  if(cam===ortho)ray.near=-1e9;else ray.near=0;
  let best=null;
  for(const p of parts){if(!p.show)continue;for(const q of ray.intersectObject(p.mesh,false)){if(cutAxis&&plane.distanceToPoint(q.point)<-1e-6)continue;if(!best||q.distance<best.distance){best=q;best.part=p}break}}
  return best}
const triIdx=(p,t)=>p.geo.index?[0,1,2].map(k=>p.geo.index.getX(t*3+k)):[t*3,t*3+1,t*3+2];
const vert=(p,i)=>V().fromBufferAttribute(p.geo.attributes.position,i);
function triN(p,t){const[a,b,c]=triIdx(p,t).map(i=>vert(p,i));const n=b.sub(a).cross(c.sub(a));const l=n.length();return{n:l?n.divideScalar(l):n,area:l/2}}
// Which triangles share an edge, worked out once per part.
function topo(p){
  if(p.topo)return p.topo;
  const n=p.tris,pos=p.geo.attributes.position,q=1e5/Math.max(p.geo.boundingSphere.radius,1e-6),seen=new Map(),id=new Uint32Array(pos.count);
  for(let i=0;i<pos.count;i++){const k=Math.round(pos.getX(i)*q)+','+Math.round(pos.getY(i)*q)+','+Math.round(pos.getZ(i)*q);let v=seen.get(k);if(v===undefined){v=seen.size;seen.set(k,v)}id[i]=v}
  const nb=new Int32Array(n*3).fill(-1),E=new Map(),N=seen.size;let open=0;
  for(let t=0;t<n;t++){const v=triIdx(p,t).map(i=>id[i]);if(v[0]===v[1]||v[1]===v[2]||v[0]===v[2])continue;
    for(let k=0;k<3;k++){const a=v[k],b=v[(k+1)%3],key=Math.min(a,b)*N+Math.max(a,b),o=E.get(key);if(o===undefined)E.set(key,t*3+k);else if(o>=0){nb[t*3+k]=o/3|0;nb[o]=t;E.set(key,-1)}}}
  for(const v of E.values())if(v>=0)open++;
  return p.topo={nb,open}}
function grow(p,seed,ok){const{nb}=topo(p),got=new Set([seed]),q=[seed];while(q.length&&got.size<60000){const t=q.pop();for(let k=0;k<3;k++){const u=nb[t*3+k];if(u>=0&&!got.has(u)&&ok(t,u)){got.add(u);q.push(u)}}}return[...got]}
function round(p,tris){
  const N=tris.map(t=>triN(p,t)).filter(o=>o.area>1e-9);if(N.length<4)return null;
  const n0=N[0].n,ax=V(0,0,0);for(const{n}of N){const c=n0.clone().cross(n);if(c.dot(ax)<0)c.negate();ax.add(c)}
  if(ax.length()<.05)return null;ax.normalize();
  if(N.some(o=>Math.abs(o.n.dot(ax))>.03))return null;
  const u=Math.abs(ax.x)<.9?V(1,0,0):V(0,1,0);u.cross(ax).normalize();const v=ax.clone().cross(u);
  const pts=[],o=vert(p,triIdx(p,tris[0])[0]);let lo=1/0,hi=-1/0;
  for(const t of tris)for(const i of triIdx(p,t)){const w=vert(p,i).sub(o),h=w.dot(ax);lo=Math.min(lo,h);hi=Math.max(hi,h);pts.push([w.dot(u),w.dot(v)])}
  // least-squares circle
  let sx=0,sy=0;for(const[x,y]of pts){sx+=x;sy+=y}sx/=pts.length;sy/=pts.length;
  let a=0,b=0,c=0,d=0,e=0;for(const[X,Y]of pts){const x=X-sx,y=Y-sy,z=x*x+y*y;a+=x*x;b+=x*y;c+=y*y;d+=x*z;e+=y*z}
  const D=a*c-b*b;if(Math.abs(D)<1e-12)return null;
  const cx=(d*c-e*b)/D/2,cy=(e*a-d*b)/D/2,r=Math.sqrt(cx*cx+cy*cy+(a+c)/pts.length);
  for(const[X,Y]of pts)if(Math.abs(Math.hypot(X-sx-cx,Y-sy-cy)-r)>Math.max(r*.012,1e-3))return null;
  const C=o.clone().addScaledVector(u,cx+sx).addScaledVector(v,cy+sy).addScaledVector(ax,(lo+hi)/2);
  const T0=vert(p,triIdx(p,tris[0])[0]).sub(C);return{kind:'round',c:C,ax,r,depth:hi-lo,hole:n0.dot(T0.addScaledVector(ax,-T0.dot(ax)))<0}}
function readFace(hit){
  const p=hit.part,t=hit.faceIndex,s=triN(p,t);let tris,out=null;
  const big=p.tris>700000;
  if(p.faces){const f=p.faces.find(f=>t>=f[0]&&t<=f[1]);tris=[];for(let i=f?f[0]:t;i<=(f?f[1]:t);i++)tris.push(i);
    out=round(p,tris);if(!out&&tris.every(i=>{const o=triN(p,i);return o.area<1e-7||o.n.dot(s.n)>.9995}))out={kind:'flat'}}
  else if(big){tris=[t];out={kind:'flat',part:true}}
  else{
    tris=grow(p,t,(_,u)=>{const o=triN(p,u);return o.area<1e-9||o.n.dot(s.n)>.99995});
    const inn=new Set(tris),{nb}=topo(p),soft=new Set();for(const i of tris)for(let k=0;k<3;k++){const u=nb[i*3+k];if(u>=0&&!inn.has(u)&&triN(p,u).n.dot(s.n)>Math.cos(.62))soft.add(u)}
    if(soft.size){const g=grow(p,t,(a,u)=>triN(p,a).n.dot(triN(p,u).n)>Math.cos(.62));out=round(p,g);if(out)tris=g;
      else{const A=x=>[...x].reduce((q,i)=>q+triN(p,i).area,0);if(A(soft)*3>A(tris)){tris=g;out={kind:'curved'}}}}
    out??={kind:'flat'}}
  out??={kind:'curved'};
  const off=p.mesh.position;if(out.c)out.c.add(off);
  out.n=s.n;out.at=hit.point.clone();out.area=tris.reduce((a,i)=>a+triN(p,i).area,0);
  const g=new Float32Array(tris.length*9);tris.forEach((i,j)=>triIdx(p,i).forEach((q,k)=>vert(p,q).add(off).toArray(g,j*9+k*3)));
  const G=new T.BufferGeometry();G.setAttribute('position',new T.BufferAttribute(g,3));
  const m=new T.Mesh(G,new T.MeshBasicMaterial({color:0xffd21f,side:T.DoubleSide,transparent:true,opacity:.85,clippingPlanes:cutAxis?[plane]:[]}));m.renderOrder=5;out.mesh=m;return out}
const areaT=a=>unit==='mm'?fx(a,1)+' mm²':fx(a/645.16,3)+' in²';
function single(f){return()=>f.kind==='round'?['⌀ '+len(f.r*2)+(f.hole?' hole':' round'),other(f.r*2)+'. '+(f.hole?'Depth ':'Length ')+len(f.depth)+'.']:f.kind==='flat'?['Flat face',f.part?'This part is very detailed, so only one small patch was picked.':'Area '+areaT(f.area)+'. Tap another flat face for the gap.']:['Curved face','Not a plain hole or cylinder. Area '+areaT(f.area)+'.']}
function pair(f,g){
  if(f.kind==='round'&&g.kind==='round'){
    if(Math.abs(f.ax.dot(g.ax))>.9995){const d=g.c.clone().sub(f.c);d.addScaledVector(f.ax,-d.dot(f.ax));const v=d.length();if(v<1e-3)return{read:()=>['Same center','⌀ '+len(f.r*2)+' and ⌀ '+len(g.r*2)]};
      return{line:{a:f.c.clone(),b:f.c.clone().add(d),v},read:()=>[len(v)+' center to center',other(v)+'. Holes ⌀ '+len(f.r*2)+' and ⌀ '+len(g.r*2)+'.']}}
    const a=T.MathUtils.radToDeg(Math.acos(Math.min(1,Math.abs(f.ax.dot(g.ax)))));return{read:()=>[fx(a,1)+'° between holes','They do not point the same way, so there is no single center distance.']}}
  if(f.kind==='flat'&&g.kind==='flat'){const c=f.n.dot(g.n);
    if(Math.abs(c)>.9995){const v=Math.abs(g.at.clone().sub(f.at).dot(f.n));return{line:v>1e-3?{a:f.at.clone(),b:f.at.clone().addScaledVector(f.n,g.at.clone().sub(f.at).dot(f.n)),v}:null,read:()=>[len(v)+' face to face',other(v)]}}
    const a=180-T.MathUtils.radToDeg(Math.acos(T.MathUtils.clamp(c,-1,1)));return{read:()=>[fx(a,1)+'° between faces','']}}
  return null}
async function tap(x,y){
  if(tab==='build'||tab==='files')return build.tap(x,y);
  if(tab!=='measure'){if(tab==='parts'){const h=cast(x,y);pickPart(h?.part)}return}
  const h=cast(x,y);if(!h)return;
  if(how==='dist'){
    const w=stage.clientWidth,H=stage.clientHeight;let pt=h.point.clone(),bd=26;
    for(const i of triIdx(h.part,h.faceIndex)){const v=vert(h.part,i).add(h.part.mesh.position);if(cutAxis&&plane.distanceToPoint(v)<-1e-6)continue;const q=v.clone().project(cam),d=Math.hypot((q.x+1)*w/2-x,(1-q.y)*H/2-y);if(d<bd){bd=d;pt=v}}
    if(!pend){pend=pt;lastRead=null}else{const a=pend,b=pt,v=a.distanceTo(b);pend=null;lines.push({a,b,v});const d=b.clone().sub(a);
      lastRead=()=>[len(v),other(v)+'. Across '+len(Math.abs(d.x))+', deep '+len(Math.abs(d.y))+', up '+len(Math.abs(d.z))+'.']}
  }else{
    if(!h.part.faces&&!h.part.topo&&h.part.tris>60000&&h.part.tris<=700000){say('Working out the faces…',{bar:-1});await paint()}
    const f=readFace(h);say('');
    if(picks.length===2){picks.forEach(q=>extra.remove(q.mesh));picks=[]}
    const r=picks.length?pair(picks[0],f):null;
    if(picks.length&&!r){picks.forEach(q=>extra.remove(q.mesh));picks=[]}
    picks.push(f);extra.add(f.mesh);if(r?.line)lines.push(r.line);lastRead=r?r.read:single(f)}
  readout();redraw()}
let down=null;
canvas.addEventListener('pointerdown',e=>{fly=null;spinning=null;down=down||!e.isPrimary?{x:-1e4,y:0}:{x:e.clientX,y:e.clientY}});
addEventListener('pointercancel',()=>down=null);
canvas.addEventListener('pointerup',e=>{const d=down;if(e.isPrimary)down=null;if(!d||!e.isPrimary||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)return;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,cx=x-(r.width-CUBE-10),cy=y-cubeY();
  if(cx>0&&cy>0&&cy<CUBE&&cx<CUBE){ray.near=0;ray.setFromCamera(new T.Vector2(cx/CUBE*2-1,1-cy/CUBE*2),cubeCam);const q=ray.intersectObject(cube)[0];if(q)return fit(views[cubeNames[q.face.materialIndex]])}
  tap(x,y)});

// ---------- reading files ----------
let wasm=null,worker=null;
async function stepReader(){
  if(!wasm){const r=await fetch('step-reader.wasm');if(!r.ok)throw new Error('The STEP reader did not download.');
    const rd=r.body.getReader(),bits=[];let n=0;for(;;){const{done,value}=await rd.read();if(done)break;bits.push(value);n+=value.length;say('Getting the STEP reader (first time only)…',{bar:Math.min(1,n/7604031)})}
    wasm=await new Blob(bits).arrayBuffer()}
  worker??=new Worker('step-reader.js');return worker}
async function readStep(buf,format){
  const w=await stepReader();say('Reading the CAD file…',{bar:-1});
  const r=await new Promise((ok,no)=>{w.onmessage=e=>ok(e.data);w.onerror=e=>no(new Error(e.message||'The STEP reader stopped.'));w.postMessage({wasm,bytes:buf,format})}).catch(e=>{w.terminate();worker=null;throw e});
  if(!r.ok)throw new Error(r.error);
  return r.meshes.filter(m=>m.idx.length).map(m=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(m.pos,3));g.setIndex(new T.BufferAttribute(m.idx,1));if(m.nor)g.setAttribute('normal',new T.BufferAttribute(m.nor,3));else g.computeVertexNormals();
    return{name:m.name,geo:g,color:m.color&&new T.Color().setRGB(...m.color,T.SRGBColorSpace),faces:m.faces}})}
const plain=g=>{const o=new T.BufferGeometry();const s=g.index?g.toNonIndexed():g;o.setAttribute('position',s.attributes.position.isInterleavedBufferAttribute?s.attributes.position.clone():s.attributes.position);o.computeVertexNormals();return o};
function fromTree(obj,turn){
  const out=[];obj.updateMatrixWorld(true);obj.traverse(o=>{if(!o.isMesh)return;const g=plain(o.geometry);if(!g.attributes.position?.count)return;g.applyMatrix4(o.matrixWorld);if(turn)g.applyMatrix4(turn);const m=Array.isArray(o.material)?o.material[0]:o.material;
    const c=m?.color;out.push({name:o.name,geo:g,color:c&&!(c.r>.99&&c.g>.99&&c.b>.99)?c.clone():null})});return out}
async function read3mf(buf){
  const{unzipSync,strFromU8}=await import('three/addons/libs/fflate.module.js'),zip=unzipSync(new Uint8Array(buf),{filter:f=>/\.(model|rels)$/i.test(f.name)});
  const docs={},norm=s=>s.replace(/^\//,'').toLowerCase();
  for(const k in zip)if(/\.model$/i.test(k)){const x=new DOMParser().parseFromString(strFromU8(zip[k]),'text/xml'),objs={},mats={};
    for(const b of x.getElementsByTagNameNS('*','basematerials'))mats[b.getAttribute('id')]=[...b.getElementsByTagNameNS('*','base')].map(q=>q.getAttribute('displaycolor'));
    for(const o of x.getElementsByTagNameNS('*','object'))objs[o.getAttribute('id')]=o;docs[norm(k)]={x,objs,mats}}
  const main=Object.keys(docs).find(k=>docs[k].x.getElementsByTagNameNS('*','item').length);if(!main)throw new Error('There is no model inside this 3MF.');
  const u={micron:.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000}[docs[main].x.documentElement.getAttribute('unit')||'millimeter']||1;
  const mat=s=>{const m=new T.Matrix4();if(s){const a=s.trim().split(/\s+/).map(Number);if(a.length===12)m.set(a[0],a[3],a[6],a[9],a[1],a[4],a[7],a[10],a[2],a[5],a[8],a[11],0,0,0,1)}return m};
  const pathOf=e=>{for(const a of e.attributes)if(a.localName==='path')return norm(a.value);return null},out=[];
  const walk=(file,id,m,name,deep)=>{const d=docs[file],o=d?.objs[id];if(!o||deep>20||o.getAttribute('type')==='support')return;const nm=o.getAttribute('name')||name;
    const kids=t=>[...o.children].filter(c=>c.localName===t);
    for(const M of kids('mesh')){const vs=M.getElementsByTagNameNS('*','vertex'),ts=M.getElementsByTagNameNS('*','triangle'),P=new Float32Array(ts.length*9),A=new Float32Array(vs.length*3);
      let i=0;for(const v of vs){A[i++]=+v.getAttribute('x');A[i++]=+v.getAttribute('y');A[i++]=+v.getAttribute('z')}
      i=0;for(const t of ts)for(const k of['v1','v2','v3']){const q=+t.getAttribute(k)*3;P[i++]=A[q];P[i++]=A[q+1];P[i++]=A[q+2]}
      if(!ts.length)continue;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(P,3));g.applyMatrix4(m);g.computeVertexNormals();
      const c=d.mats[o.getAttribute('pid')]?.[+o.getAttribute('pindex')||0];out.push({name:nm,geo:g,color:c?new T.Color(c.slice(0,7)):null})}
    for(const C of kids('components'))for(const c of C.children)walk(pathOf(c)||file,c.getAttribute('objectid'),m.clone().multiply(mat(c.getAttribute('transform'))),nm,deep+1)};
  const big=new T.Matrix4().makeScale(u,u,u);
  for(const it of docs[main].x.getElementsByTagNameNS('*','item'))walk(pathOf(it)||main,it.getAttribute('objectid'),big.clone().multiply(mat(it.getAttribute('transform'))),'',0);return out}
const L=n=>import(`three/addons/loaders/${n}.js`).then(m=>m[n]);
const native={sldprt:'SolidWorks',sldasm:'SolidWorks',f3d:'Fusion',f3z:'Fusion',ipt:'Inventor',iam:'Inventor',dwg:'AutoCAD',skp:'SketchUp',shapr:'Shapr3D',fcstd:'FreeCAD',scad:'OpenSCAD',catpart:'CATIA',prt:'NX or Creo',x_t:'Parasolid',dxf:'flat 2D DXF'};
async function parse(name,buf){
  const ext=name.split('.').pop().toLowerCase();
  if(['step','stp'].includes(ext))return[await readStep(buf,'step')];if(['iges','igs'].includes(ext))return[await readStep(buf,'iges')];if(['brep','brp'].includes(ext))return[await readStep(buf,'brep')];
  say('Reading the file…',{bar:-1});await paint();const text=()=>new TextDecoder().decode(buf);
  if(ext==='stl'){const g=new(await L('STLLoader'))().parse(buf);return[[{name:name.replace(/\.stl$/i,''),geo:plain(g)}],true]}
  if(ext==='3mf')return[await read3mf(buf)];
  if(ext==='obj')return[fromTree(new(await L('OBJLoader'))().parse(text())),true];
  if(ext==='ply')return[[{name,geo:plain(new(await L('PLYLoader'))().parse(buf))}],true];
  if(ext==='glb'||ext==='gltf'){const l=new(await L('GLTFLoader'))(),g=await l.parseAsync(ext==='glb'?buf:text(),'');return[fromTree(g.scene,new T.Matrix4().makeScale(1000,1000,1000).multiply(new T.Matrix4().makeRotationX(Math.PI/2)))]}
  if(native[ext])throw new Error(`This is a ${native[ext]} file, which can't be opened here. Export it, or ask for it, as a STEP file.`);
  throw new Error(`.${ext} files can't be opened here. Try STEP, STL or 3MF.`)}
let busy=false,docs=0;
async function openFiles(list,add){
  if(busy)return;busy=true;spinning=null;const fresh=[];let got=[],free=false,bad='';
  if(list.length===1&&/\.(cadproj|json)$/i.test(list[0].name)){try{const f=list[0],t=new TextDecoder().decode(f.buf||await f.arrayBuffer());await build.openProject(JSON.parse(t),f.name.replace(/\.[^.]+$/,''))}catch(e){bad=e instanceof SyntaxError?'That project file is damaged and could not be read.':e.message}busy=false;return say(bad,{ok:true})}
  try{for(const f of list)try{const buf=f.buf||await f.arrayBuffer();const keep=buf.slice(0);const[m,s]=await parse(f.name,buf);if(!m.length)throw new Error('There is no solid 3D shape in this file.');got.push(...m);
      // Files with no part names or colors: use the file's name, and one color for the whole file.
      const stem=f.name.replace(/\.[^.]+$/,''),plainName=n=>!n||/^Open CASCADE STEP translator/i.test(n)||n===f.name,tone=wordColor(f.name)??colors[((add?new Set(parts.map(p=>p.file)).size:0)+list.indexOf(f))%colors.length],bare=m.every(q=>!q.color);
      const doc=++docs+'';if(/\.(step|stp)$/i.test(f.name))fresh.push([doc,f.name,keep]);
      m.forEach((q,i)=>{q.doc=doc;if(plainName(q.name))q.name=m.length>1?stem+' '+(i+1):stem;if(bare)q.color=tone;q.file=f.name});free||=!!s;remember(f.name,keep)}catch(e){bad=f.name+': '+(e?.message||'could not be read.')}
    if(got.length){if(!add&&list.length>1&&!bad)rememberSet(list);say('Drawing…',{bar:-1});await paint();if(!add)await build.forget();fresh.forEach(a=>build.file(...a));load(got,add?fileName+' and more':list.length>1?groupName(list):list[0].name,free||(add&&canScale),add);if(build.wants())setTimeout(()=>build.opened())}
  }catch(e){bad=e.message}finally{busy=false}
  say(bad,{ok:true})}
function load(list,name,free,add){
  if(!add){clearModel();cutAxis='';scaled=false}
  $('ex').value=0;list.forEach(m=>{addPart(m.name,m.geo,m.color||colors[parts.length%colors.length],m.faces);Object.assign(parts.at(-1),{file:m.file||name,doc:m.doc,sample:m.sample})});
  if(!add)turned.identity();undoFit=null;
  for(const p of parts)p.mesh.position.set(0,0,0);
  fileName=name;canScale=free;if(!add){setKey=list.map(m=>m.file||'').filter((f,i,a)=>a.indexOf(f)===i).sort().join('|')||name;if(piledUp(pieces()))assemble()}const was=add?null:recall(setKey);if(was){turned.copy(was);const m=new T.Matrix4().makeRotationFromQuaternion(was);for(const p of parts){p.geo.applyMatrix4(m);p.geo.computeBoundingBox();p.geo.computeBoundingSphere()}}else if(add&&turned.w<.9999){const m=new T.Matrix4().makeRotationFromQuaternion(turned);for(const p of parts.slice(-list.length)){p.geo.applyMatrix4(m);p.geo.computeBoundingBox();p.geo.computeBoundingSphere()}}
  measureBox();mat();clearMarks();setCut();setName(name);listParts();facts();fitButton();if(add&&build.live())build.adopt();build.draw();resize();fit(views.Corner,true)}
function setName(n){fileName=n;$('fname').textContent=n.replace(/\.(cadproj)$/,'')}

// ---------- putting separate files together (a best guess from the shapes) ----------
// Each file is one piece; files whose names differ only by a color, such as a two-color print, are one piece.
// The deepest piece is the base. The others are centered over it, tried both ways up, and lowered until they touch.
let undoFit=null;
const pieceKey=f=>(f||'').replace(/\.[^.]+$/,'').toLowerCase().replace(/black|white|orange|red|blue|green|yellow|gr[ae]y|silver|gold|brown|purple|pink/g,'').replace(/[^a-z0-9]+/g,'');
function pieces(){const m=new Map();for(const p of parts){const k=p.body||pieceKey(p.file);if(!m.has(k))m.set(k,{key:k,parts:[],box:new T.Box3()});const u=m.get(k);u.parts.push(p);u.box.union(p.geo.boundingBox)}return[...m.values()]}
// Separate part files usually all sit on the same spot; a real assembly has its parts in place already.
function piledUp(us){if(us.length<2||us.length>8)return false;return us.every(u=>us.some(w=>{if(w===u)return false;const i=u.box.clone().intersect(w.box);if(i.isEmpty())return false;const v=b=>{const q=b.getSize(V());return q.x*q.y*q.z};return v(i)>.5*Math.min(v(u.box),v(w.box))}))}
const G=200;
function heights(u,over,cell,mid){ // lowest and highest point of a piece over each grid square, bottom of piece at 0
  const lo=new Float32Array(G*G).fill(1/0),hi=new Float32Array(G*G).fill(-1/0),c=u.box.getCenter(V()),sx=over?-1:1,z0=over?u.box.max.z:u.box.min.z,a=V(),b=V(),d=V();
  for(const p of u.parts)for(let t=0;t<p.tris;t++){const[i,j,k]=triIdx(p,t);[[a,i],[b,j],[d,k]].forEach(([v,n])=>{v.fromBufferAttribute(p.geo.attributes.position,n);v.set((v.x-c.x)*sx/cell+mid,(v.y-c.y)/cell+mid,(v.z-z0)*sx)});
    const D=(b.y-d.y)*(a.x-d.x)+(d.x-b.x)*(a.y-d.y);if(Math.abs(D)<1e-9)continue;
    const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,d.x))),x1=Math.min(G-1,Math.floor(Math.max(a.x,b.x,d.x))),y0=Math.max(0,Math.ceil(Math.min(a.y,b.y,d.y))),y1=Math.min(G-1,Math.floor(Math.max(a.y,b.y,d.y)));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const p1=((b.y-d.y)*(x-d.x)+(d.x-b.x)*(y-d.y))/D,p2=((d.y-a.y)*(x-d.x)+(a.x-d.x)*(y-d.y))/D,p3=1-p1-p2;if(p1<-1e-6||p2<-1e-6||p3<-1e-6)continue;const z=p1*a.z+p2*b.z+p3*d.z,n=y*G+x;if(z<lo[n])lo[n]=z;if(z>hi[n])hi[n]=z}}
  return{lo,hi,h:u.box.max.z-u.box.min.z}}
function seat(top,q,dx,dy){ // how low the piece can go, forgiving a sliver of overlap where parts snap together
  const d=[];for(let y=Math.max(0,-dy);y<Math.min(G,G-dy);y++)for(let x=Math.max(0,-dx);x<Math.min(G,G-dx);x++){const l=q.lo[y*G+x],t=top[(y+dy)*G+x+dx];if(l<1/0&&t>-1/0)d.push(t-l)}
  if(!d.length)return 0;const f=Float32Array.from(d).sort();return Math.max(0,f[Math.floor((f.length-1)*.996)])}
function assemble(){
  const us=pieces(),dim=u=>u.box.getSize(V()),base=us.reduce((a,b)=>dim(b).z>dim(a).z?b:a),span=Math.max(...us.map(u=>Math.max(dim(u).x,dim(u).y))),cell=span*1.12/G,mid=(G-1)/2;
  let left=us.filter(u=>u!==base).map(u=>({u,ways:[false,true].map(o=>heights(u,o,cell,mid))})),b=heights(base,false,cell,mid),top=b.hi,H=b.h;
  const reach=Math.round(span*.05/cell),c0=base.box.getCenter(V()),moves=[];
  while(left.length){let best=null;
    for(const it of left)it.ways.forEach((q,o)=>{let z=seat(top,q,0,0);
      for(let k=1;k<=reach;k++)for(const[dx,dy]of[[k,0],[-k,0],[0,k],[0,-k]]){const s=seat(top,q,dx,dy);if(s<z-.3)z=s} // slide-and-lock parts drop in off center first
      const up=Math.max(H,z+q.h)-H,score=up+z*1e-3+(o?1e-2*q.h:0);if(!best||score<best.score-1e-6)best={it,o,z,q,score}});
    left=left.filter(i=>i!==best.it);const c=best.it.u.box.getCenter(V()),R=new T.Matrix4();if(best.o)R.makeRotationY(Math.PI);
    const z0=best.o?-best.it.u.box.max.z:best.it.u.box.min.z,cx=best.o?-c.x:c.x;
    moves.push([best.it.u,new T.Matrix4().makeTranslation(c0.x-cx,c0.y-c.y,base.box.min.z+best.z-z0).multiply(R)]);
    top=top.slice();for(let n=0;n<G*G;n++)if(best.q.hi[n]>-1/0)top[n]=Math.max(top[n],best.z+best.q.hi[n]);H=Math.max(H,best.z+best.q.h)}
  for(const[u,m]of moves)move(u.parts,m);undoFit=moves.map(([u,m])=>[u.parts,m.clone().invert()])}
function move(list,m){for(const p of list){p.geo.applyMatrix4(m);p.geo.computeBoundingBox();p.geo.computeBoundingSphere();p.topo=null;p.vol=undefined;if(p.edges){p.mesh.remove(p.edges);p.edges.geometry.dispose();p.edges=null}}}
function fitButton(){const n=pieces().length;$('fitrow').hidden=n<2||n>8||parts.some(p=>p.body);$('asm').textContent=undoFit?'Back to how files were saved':'Put parts together'}
$('asm').onclick=async()=>{
  const T0=new T.Matrix4().makeRotationFromQuaternion(turned),back=T0.clone().invert();say('Working it out…',{bar:-1});await paint();
  move(parts,back);if(undoFit){for(const[l,m]of undoFit)move(l,m);undoFit=null}else assemble();move(parts,T0);
  measureBox();$('ex').value=0;explode();facts();fitButton();fit(views.Corner,true);say('')};

// ---------- files used before (kept on this device only) ----------
const dbp=new Promise((ok,no)=>{try{const r=indexedDB.open('cad-viewer',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'name'});r.onsuccess=()=>ok(r.result);r.onerror=no}catch(e){no(e)}});dbp.catch(()=>{});
const ask=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const groupName=l=>{let a=l[0].name;for(const f of l)while(a&&!f.name.startsWith(a))a=a.slice(0,-1);a=a.replace(/[-_ .]+$/,'');return(a.length>2?a+' ':'')+'('+l.length+' files)'};
async function rememberSet(l){try{const n=l.map(f=>f.name).sort();await ask((await files('readwrite')).put({name:'set|'+n.join('|'),title:groupName(l),set:n,time:Date.now()+1}));recents()}catch{}}
async function openSet(f){const got=(await Promise.all(f.set.map(async n=>ask((await files('readonly')).get(n))))).filter(Boolean);if(got.length<f.set.length)return say('Some files in this group were removed from this device. Open them again with Choose a file.',{ok:true});openFiles(got)}
const files=async m=>(await dbp).transaction('files',m).objectStore('files');
async function remember(name,buf,thumb){if(buf.byteLength>4e7)return;try{thumb??=(await ask((await files('readonly')).get(name)))?.thumb;await ask((await files('readwrite')).put({name,buf,thumb,time:Date.now()}));const all=(await ask((await files('readonly')).getAll())).sort((a,b)=>b.time-a.time);let room=2e8;for(const o of all.filter((o,i)=>i>=30||(room-=o.buf?.byteLength||0)<0))await ask((await files('readwrite')).delete(o.name));recents()}catch{}}
async function recents(){try{const all=(await ask((await files('readonly')).getAll())).sort((a,b)=>b.time-a.time);$('recent').hidden=!all.length;
  const grouped=new Set(all.flatMap(f=>f.set||[]));$('rlist').replaceChildren(...all.filter(f=>!grouped.has(f.name)).map(f=>{const li=document.createElement('li'),n=document.createElement('button'),x=document.createElement('button'),pic=document.createElement('i'),nm=document.createElement('span'),d=document.createElement('small'),label=f.title||f.name.replace(/\.cadproj$/,'');
    if(/^data:image\/(webp|png|jpeg);base64,/.test(f.thumb||'')){const im=new Image();im.src=f.thumb;im.alt='';pic.append(im)}else pic.innerHTML=icon(f.set?'parts':/\.cadproj$/.test(f.name)?'build':'import',30);
    n.className='n';nm.textContent=label;d.textContent=new Date(f.time).toLocaleDateString(undefined,{month:'short',day:'numeric'})+(f.set?': '+f.set.join(', '):'');n.append(pic,nm,d);n.onclick=()=>f.set?openSet(f):openFiles([f]);x.className='s';x.innerHTML=icon('no',16);x.setAttribute('aria-label','Remove '+label);x.onclick=async()=>{await ask((await files('readwrite')).delete(f.name));recents()};li.append(n,x);return li}))}catch{}}
// A small picture of what is on the stage, for the recent list.
function snapshot(){draw();const w=stage.clientWidth,h=stage.clientHeight,k=canvas.width/w,s=Math.min(room().ow,room().oh),x=(inset.left+(w-inset.left)/2-s/2)*k,y=(inset.top+(h-inset.top-inset.bottom)/2-s/2)*k,c=document.createElement('canvas');c.width=c.height=180;c.getContext('2d').drawImage(canvas,x,y,s*k,s*k,0,0,180,180);return c.toDataURL('image/jpeg',.72)}

// ---------- parts and facts ----------
function listParts(){
  $('pcount').textContent=parts.length===1?'1 part':parts.length+' parts';$('expl').hidden=parts.length<2;
  $('plist').replaceChildren(...parts.map(p=>{const li=document.createElement('li'),i=document.createElement('i'),n=document.createElement('button'),s=document.createElement('button'),o=document.createElement('button');p.li=li;
    i.style.background='#'+p.mesh.material.color.getHexString();n.className='n';n.textContent=p.name;n.onclick=()=>pickPart(p);
    s.className='s';s.textContent=p.show?'Hide':'Show';s.setAttribute('aria-label',s.textContent+' '+p.name);s.onclick=()=>{p.show=!p.show;after()};
    o.className='s';o.textContent='Only';o.setAttribute('aria-label','Show only '+p.name);o.onclick=()=>{parts.forEach(q=>q.show=q===p);after();fit()};li.append(i,n,s,o);return li}))}
function after(){clearMarks();listParts();setCut();facts()}
function pickPart(p){for(const q of parts){const on=q===p;q.li?.classList.toggle('pick',on);q.mesh.material.emissive.setHex(on?0x5a3a00:0)}p?.li?.scrollIntoView({block:'nearest'});$('hint').textContent=p&&tab==='parts'?p.name:'';redraw()}
const mats={'Birch plywood':.68,'PLA plastic':1.24,'PETG plastic':1.27,'ABS plastic':1.04,'ASA plastic':1.07,'Aluminum':2.7,'Steel':7.85,'Stainless steel':8,'Brass':8.5,'Copper':8.96};
$('mat').append(...Object.keys(mats).map(k=>new Option(k)));$('mat').value=store.get('mat','PLA plastic');if(!$('mat').value)$('mat').selectedIndex=0;
function volume(p){if(p.vol!==undefined)return p.vol;let v=0;const o=p.geo.boundingBox.min;for(let t=0;t<p.tris;t++){const[a,b,c]=triIdx(p,t).map(i=>vert(p,i).sub(o));v+=a.dot(b.cross(c))/6}return p.vol=Math.abs(v)}
function facts(){
  if(tab!=='parts')return;const vis=parts.filter(p=>p.show),b=new T.Box3();vis.forEach(p=>b.union(p.geo.boundingBox));const s=b.isEmpty()?V():b.getSize(V()),n=vis.reduce((a,p)=>a+p.tris,0),small=n<=700000;
  const open=small?vis.reduce((a,p)=>a+topo(p).open,0):0,v=vis.reduce((a,p)=>a+volume(p),0),g=v/1000*mats[$('mat').value];
  const rows=[['Width',len(s.x)],['Depth',len(s.y)],['Height',len(s.z)]];
  if(open)rows.push(['Weight','Unknown, model has gaps']);else rows.push(['Volume',unit==='mm'?fx(v/1000,2)+' cm³':fx(v/16387.064,3)+' in³'],['Weight if solid',g<1000?fx(g,1)+' g, '+fx(g/28.3495,2)+' oz':fx(g/1000,2)+' kg, '+fx(g/453.592,2)+' lb']);
  if(small)rows.push(['Closed solid',open?'No, '+open.toLocaleString('en-US')+' open edges':'Yes, no gaps found']);rows.push(['Detail',Math.round(n).toLocaleString('en-US')+' triangles']);
  $('facts').replaceChildren(...rows.flatMap(([a,c])=>{const t=document.createElement('dt'),d=document.createElement('dd');t.textContent=a;d.textContent=c;return[t,d]}));
  $('fixu').hidden=!canScale;$('toin').textContent=scaled?'Back to millimeters':'File was in inches'}
// How each file was last turned is remembered on this device, so it opens the same way next time.
const turned=new T.Quaternion();let setKey='';
const turns=()=>{try{const o=JSON.parse(store.get('turns','{}'));return o&&typeof o==='object'?o:{}}catch{return{}}};
function recall(name){const q=turns()[name];return Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)?new T.Quaternion(...q).normalize():null}
function turn(axis,angle){const q=new T.Quaternion().setFromAxisAngle(V(axis==='x'?1:0,axis==='y'?1:0,axis==='z'?1:0),angle);bake(new T.Matrix4().makeRotationFromQuaternion(q));turned.premultiply(q).normalize();
  const o=turns();delete o[setKey];if(Math.abs(turned.w)<.9999)o[setKey]=turned.toArray();store.set('turns',JSON.stringify(Object.fromEntries(Object.entries(o).slice(-60))))}
$('over').onclick=()=>build.live()?build.turnAll('y',180):turn('y',Math.PI);
function bake(m){for(const p of parts){p.geo.applyMatrix4(m);p.geo.computeBoundingBox();p.geo.computeBoundingSphere();p.vol=undefined;if(p.edges){p.mesh.remove(p.edges);p.edges.geometry.dispose();p.edges=null}p.topo=null}
  measureBox();mat();$('ex').value=0;explode();facts();fit(null,true)}
$('toin').onclick=()=>{scaled=!scaled;const k=scaled?25.4:1/25.4;undoFit?.forEach(e=>{const S=new T.Matrix4().makeScale(k,k,k);e[1].premultiply(S).multiply(S.clone().invert())});bake(new T.Matrix4().makeScale(k,k,k))};
document.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>build.live()?build.turnAll(b.dataset.r,90):turn(b.dataset.r,Math.PI/2));

// ---------- saving ----------
let dl=null;window.claude?.use?.('downloads').then(d=>dl=d).catch(()=>{});
async function save(name,blob){try{build.saved(name);
  if(dl)await dl.save({filename:name,data:blob});
  else if(window.claude)say('Saving is not available in this view.',{ok:true});
  else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}catch(e){if(!/declin|cancel|abort/i.test(e?.name+e?.message+e?.code))say('That did not save. Try again.',{ok:true})}}
const stem=()=>fileName.replace(/\.(step|stp|stl|3mf|obj|ply|glb|gltf|iges|igs|brep|brp|cadproj)$/i,'').replace(/[^\w .-]+/g,'')||'model';
function toSTL(){const vis=parts.filter(p=>p.show),n=vis.reduce((a,p)=>a+p.tris,0),b=new ArrayBuffer(84+n*50),d=new DataView(b);d.setUint32(80,n,true);let o=84;
  for(const p of vis)for(let t=0;t<p.tris;t++){for(const v of[triN(p,t).n,...triIdx(p,t).map(i=>vert(p,i))])for(const k of['x','y','z']){d.setFloat32(o,v[k],true);o+=4}o+=2}return b}
const picture=()=>{draw();canvas.toBlob(b=>b&&save(stem()+'.png',b),'image/png')};

// ---------- controls ----------
const names={files:'Files',build:'Build',look:'Look',measure:'Measure',parts:'Parts'};
$('tabs').append(...Object.entries(names).map(([k,t])=>{const b=document.createElement('button');b.innerHTML=icon(k,25);b.append(t);b.role='tab';b.id='tab-'+k;b.onclick=()=>show(k);return b}));
function show(k){
  if(k!=='build')build.leave();else if(+$('ex').value){$('ex').value=0;explode()}
  tab=k;document.querySelectorAll('[data-p]').forEach(s=>s.hidden=s.dataset.p!==k);$('sheet').hidden=k==='build';for(const b of $('tabs').children)b.setAttribute('aria-selected',b.id==='tab-'+k);$('sheet').scrollTop=0;if(k!=='parts')pickPart(null);facts();
  if(k!=='measure'&&(lines.length||picks.length||pend))clearMarks();readout();build.draw();resize()}
$('dirs').append(...['Front','Right','Back','Left','Top','Bottom','Corner'].map(n=>{const b=document.createElement('button');b.textContent=n==='Corner'?'3D':n;b.onclick=()=>fit(views[n]);return b}));
const modes={edges:'Edges',solid:'Smooth',xray:'X-ray',wire:'Mesh'};
$('modes').append(...Object.entries(modes).map(([k,t])=>{const b=document.createElement('button');b.textContent=t;b.classList.toggle('on',k===mode);b.onclick=()=>{mode=k;for(const c of $('modes').children)c.classList.toggle('on',c===b);style()};return b}));
const lens=()=>{const d=cam.position.distanceTo(ctl.target),k=Math.tan(T.MathUtils.degToRad(persp.fov/2)),to=cam===persp?ortho:persp;
  if(to===ortho){ortho.position.copy(cam.position);ortho.zoom=1/(d*k);ortho.updateProjectionMatrix()}else to.position.copy(ctl.target).addScaledVector(cam.position.clone().sub(ctl.target).normalize(),1/(ortho.zoom*k));
  cam=to;ctl.object=cam;ctl.update();$('lens').classList.toggle('on',cam===ortho);redraw()};
$('lens').onclick=lens;
const setBg=()=>{for(const b of $('bgs').children)b.classList.toggle('on',b.dataset.b===bg);stage.style.background='#'+bgs[bg][0].toString(16).padStart(6,'0');document.body.dataset.bg=bg;mat();redraw()};
for(const b of $('bgs').children)b.onclick=()=>{bg=b.dataset.b;store.set('bg3',bg);setBg()};
$('matb').onclick=()=>{matOn=!matOn;store.set('mat-on',matOn?'1':'0');$('matb').classList.toggle('on',matOn);redraw()};$('matb').classList.toggle('on',matOn);
$('unit').onclick=()=>{unit=unit==='mm'?'in':'mm';store.set('unit',unit);units()};
const units=()=>{$('unit').textContent=unit;readout();facts();setCut();mat();build.draw()};
for(const b of $('mm').children)b.onclick=()=>{how=b.dataset.m;for(const c of $('mm').children)c.classList.toggle('on',c===b);clearMarks()};
$('clear').onclick=clearMarks;
$('mundo').onclick=()=>{if(pend)pend=null;else if(how==='dist')lines.pop();else{const f=picks.pop();if(f)extra.remove(f.mesh);if(picks.length===1&&lines.length)lines.pop();else if(!f)lines.pop()}lastRead=how==='face'&&picks.length?single(picks.at(-1)):null;readout();redraw()};
for(const b of $('axes').children)b.onclick=()=>{cutAxis=b.dataset.a;$('cpos').value=500;clearMarks();setCut()};
$('cpos').oninput=setCut;$('flip').onclick=()=>{cutFlip=!cutFlip;setCut()};
$('ex').oninput=explode;$('all').onclick=()=>{parts.forEach(p=>p.show=true);after();fit()};
$('mat').onchange=()=>{store.set('mat',$('mat').value);facts()};$('fit').onclick=()=>fit();
let adding=false;const choose=a=>{adding=a;$('file').value='';$('file').click()};
$('pick').onclick=()=>choose(false);$('add').onclick=()=>choose(true);
$('file').onchange=()=>{const l=[...$('file').files];if(l.length)openFiles(l,adding)};
addEventListener('dragover',e=>{e.preventDefault();stage.classList.add('drop')});addEventListener('dragleave',e=>{if(!e.relatedTarget)stage.classList.remove('drop')});
addEventListener('drop',e=>{e.preventDefault();stage.classList.remove('drop');const l=[...e.dataTransfer.files];if(l.length)openFiles(l)});

// ---------- building (build.js) ----------
const clearExtra=()=>{for(const o of[...extra.children]){o.geometry.dispose();o.material.dispose();extra.remove(o)}redraw()};
const at=v=>{const q=v.clone().project(cam);return[(q.x+1)*stage.clientWidth/2,(1-q.y)*stage.clientHeight/2]};
const rayAt=(x,y)=>{ray.near=cam===ortho?-1e9:0;ray.setFromCamera(new T.Vector2(x/stage.clientWidth*2-1,1-y/stage.clientHeight*2),cam);return ray.ray.clone()};
const build=builder({T,V,$,say,toast,paint,stage,scene,extra,clearExtra,cast,readFace,syncBodies,redraw,remember,save,len,frac,fit,views,mat,icon,el,store,at,rayAt,snapshot,toSTL,picture,stem,setName,resize,topo,room,
  parts:()=>parts,cam:()=>cam,ctl,unit:()=>unit,tab:()=>tab,box:()=>box,radius:()=>radius,cell:()=>cell,hint:t=>$('hint').textContent=t,show,measured:()=>({lines:lines.length,picks:picks.length}),name:()=>fileName,bgInk:()=>bgs[bg][3],
  pickFile:()=>choose(false),volume,matFor(b){least=b?b.clone():null;measureBox();mat();redraw()},fitTo:(dir,b)=>fit(dir,false,b),clearAll(){spinning=null;clearModel();cutAxis='';scaled=false;canScale=false;undoFit=null;turned.identity();measureBox();setCut()},
  flat(on){if((cam===ortho)!==on)lens()},isFlat:()=>cam===ortho,
  pan(dx,dy,k,cx,cy){const h=stage.clientHeight,a=rayAt(cx,cy).origin;if(k!==1){ortho.zoom*=k;ortho.updateProjectionMatrix()}const b=rayAt(cx,cy).origin,m=a.sub(b),u=V().setFromMatrixColumn(ortho.matrixWorld,0),v=V().setFromMatrixColumn(ortho.matrixWorld,1),f=2/(h*ortho.zoom);m.addScaledVector(u,-dx*f).addScaledVector(v,dy*f);const n=V().setFromMatrixColumn(ortho.matrixWorld,2);m.addScaledVector(n,-m.dot(n));cam.position.add(m);ctl.target.add(m);redraw()},
  makeWorker:()=>new Worker('./edit/worker.js',{type:'module'})});

// ---------- sample: a little desk fan ----------
function sample(){
  const up=(s,h,z,o={})=>plain(new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelSize:.8,bevelThickness:.8,bevelSegments:3,curveSegments:40,...o})).translate(0,0,z),disc=r=>{const s=new T.Shape();s.absarc(0,0,r,0,Math.PI*2);return s},list=[];
  list.push({name:'Base',geo:up(disc(34),7,.8),color:new T.Color(0xf1f4ff)},{name:'Pole',geo:up(disc(4),52,8),color:new T.Color(0xc9ced6)},{name:'Motor',geo:up(disc(12),15,52),color:new T.Color(0x2a2e39)});
  const wing=new T.Shape();wing.moveTo(-7,0);wing.quadraticCurveTo(-3,3.4,7,.3);wing.quadraticCurveTo(-1,-.6,-7,0);
  for(let i=0;i<6;i++){const g=plain(new T.ExtrudeGeometry(wing,{depth:70,bevelEnabled:false,curveSegments:14}));g.rotateX(Math.PI/2).rotateY(.24).translate(0,-9,74).rotateZ(i*Math.PI/3);const tip=up((()=>{const s=new T.Shape();s.ellipse(0,0,10,4,0,Math.PI*2);return s})(),1,-.5,{bevelSize:.4,bevelThickness:.4});tip.rotateX(Math.PI/2).rotateY(.24).translate(0,-79,75).rotateZ(i*Math.PI/3);list.push({name:'Blade '+(i+1),geo:g,color:new T.Color(0xff6b1a),turns:true},{name:'Tip '+(i+1),geo:tip,color:new T.Color(0xffd21f),turns:true})}
  list.push({name:'Hub',geo:up(disc(14),6,71),color:new T.Color(0xffd21f),turns:true});list.forEach(m=>m.sample=true);load(list,'Sample fan',false);
  parts.forEach((p,i)=>p.turns=list[i].turns);if(!still.matches)spinning={parts:parts.filter(p=>p.turns)}}
$('demo').onclick=async()=>{await build.forget();sample();show('build')};
window.cadTest={openFiles,build,tap,at,state:()=>({parts,box,cam,lines,picks,toSTL,turned})};
if('serviceWorker'in navigator&&!window.claude)navigator.serviceWorker.register('./sw.js').catch(()=>{});
sample();setBg();units();show('build');recents();navigator.storage?.persist?.().catch(()=>{});document.fonts?.ready.then(()=>{matKey='';mat();redraw()});
