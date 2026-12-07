// Local, dependency-free apart from the accompanying Three.js distribution.
import * as T from './assets/scene/three.module.min.js';

const DIR = new URL('./assets/scene/', import.meta.url);
const TAU = Math.PI * 2;
const rest = new T.Vector3(-1.07, .52, 1.10);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const mix = T.MathUtils.lerp;
const clamp = T.MathUtils.clamp;

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = object.receiveShadow = true;
  parent.add(object);
  return object;
}

function lathe(parent, profile, material, flutes = false) {
  const geometry = new T.LatheGeometry(profile.map(([r,y]) => new T.Vector2(r,y)), 96);
  if (flutes) {
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
      const t = clamp((y-.10)/.2,0,1) * clamp((.95-y)/.22,0,1);
      const k = 1 + t*.008*Math.cos(24*Math.atan2(x,z));
      pos.setXYZ(i,x*k,y,z*k);
    }
    geometry.computeVertexNormals();
  }
  return mesh(parent,geometry,material);
}

function lightBox(parent, position, width, height, power, color) {
  const material = new T.MeshBasicMaterial({color: new T.Color(color).multiplyScalar(power),side:T.DoubleSide});
  const panel = mesh(parent,new T.PlaneGeometry(width,height),material,...position);
  panel.lookAt(0,0,0);
}

function makeEnvironment(renderer) {
  const room = new T.Scene();
  room.background = new T.Color('#5a453e');
  lightBox(room,[-3.4,3,1.8],2.2,6.2,4,'#fff3d5');
  lightBox(room,[-4,2,-1.4],.55,6,2.8,'#fff8e7');
  lightBox(room,[3.5,4,-1.4],4.5,1.6,3.2,'#fff9e7');
  lightBox(room,[0,4,3],5,2,1.2,'#f4e2cb');
  lightBox(room,[1.5,-3,1],7,6,.8,'#ceb49e');
  lightBox(room,[2,1.5,3],.75,5,.1,'#30201a');
  const generator = new T.PMREMGenerator(renderer);
  const environment = generator.fromScene(room,.035);
  generator.dispose();
  room.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  return environment;
}

function shadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  const grad=ctx.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'rgba(49,26,18,.80)');
  grad.addColorStop(.38,'rgba(53,28,18,.56)');
  grad.addColorStop(.75,'rgba(67,42,29,.15)');
  grad.addColorStop(1,'rgba(67,42,29,0)');
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(canvas);
}

function seed(initial) {
  let state=initial;
  return () => {state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
}

function buildRoom(scene, maps, shadowMap) {
  const floor = mesh(scene,new T.PlaneGeometry(35,35),new T.MeshStandardMaterial({
    map:maps.stone,roughness:.83,bumpMap:maps.stone,bumpScale:.009
  }));
  floor.rotation.x=-Math.PI/2;
  function contact(x,z,w,d,y,opacity) {
    const s=mesh(scene,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({
      map:shadowMap,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
    }),x,y,z);
    s.rotation.x=-Math.PI/2;s.castShadow=s.receiveShadow=false;
    return s;
  }
  contact(-.52,-.56,2.85,2.8,.012,.81);
  contact(-1.05,1.11,1.35,1.23,.014,.71);
  const clothGeo = new T.PlaneGeometry(3.4,4.9,60,72);
  const cp=clothGeo.attributes.position;
  for(let i=0;i<cp.count;i++) {
    const x=cp.getX(i),y=cp.getY(i);
    const a=.038*Math.sin(6*x+1.3*y)+.026*Math.sin(9*x-.84*y);
    const ridge=.135*Math.exp(-Math.pow((x+.65+.12*Math.sin(y*2))/.19,2));
    cp.setXYZ(i,x+.025*Math.sin(y*3),y,.115+a+ridge);
  }
  clothGeo.computeVertexNormals();
  const cloth=mesh(scene,clothGeo,new T.MeshStandardMaterial({map:maps.cloth,bumpMap:maps.cloth,bumpScale:.013,roughness:1,side:T.DoubleSide}),-2.9,.001,-1.83);
  cloth.rotation.order='YXZ';cloth.rotation.x=-Math.PI/2;cloth.rotation.y=.36;
  return contact;
}

function roundedPath(w,h,r) {
  const shape=new T.Shape(),x=-w/2,y=-h/2;
  shape.moveTo(x+r,y);shape.lineTo(x+w-r,y);shape.quadraticCurveTo(x+w,y,x+w,y+r);
  shape.lineTo(x+w,y+h-r);shape.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  shape.lineTo(x+r,y+h);shape.quadraticCurveTo(x,y+h,x,y+h-r);
  shape.lineTo(x,y+r);shape.quadraticCurveTo(x,y,x+r,y);
  return shape;
}

function panel(parent,w,h,r,x,y,mat) {
  const geometry=new T.ShapeGeometry(roundedPath(w,h,r),10);
  const pos=geometry.attributes.position,uv=geometry.attributes.uv;
  for(let i=0;i<pos.count;i++) uv.setXY(i,pos.getX(i)/w+.5,pos.getY(i)/h+.5);
  const item=mesh(parent,geometry,mat,x,y,0);
  item.rotation.x=-Math.PI/2;
  return item;
}

// One continuous shell with an inner surface, rolled rim and convex underside.
function spoonBowl() {
  const vertices=[],indices=[],rings=[],segments=96;
  for(let j=0;j<=18;j++) rings.push([Math.max(.001,j/18),-.024]);
  rings.push([1.012,-.016],[1.016,-.009],[1.012,-.003],[1,0]);
  for(let j=17;j>=0;j--) rings.push([Math.max(.001,j/18),0]);
  rings.forEach(([r,offset],j)=>{
    for(let i=0;i<=segments;i++){
      const ang=TAU*i/segments,along=r*Math.cos(ang);
      const x=.495*along;
      const z=.342*r*Math.sin(ang)*(1-.17*along);
      const y=-.166*(1-r*r)+.035*along+offset;
      vertices.push(x,y,z);
      if(j && i){const k=j*(segments+1)+i;indices.push(k-segments-2,k-1,k,k-segments-2,k,k-segments-1);}
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

// Cross sections preserve the rounded grip and a flat face under the display.
function grip(sections) {
  const pos=[],idx=[],n=40;
  sections.forEach(([x,w,h,cy],j)=>{
    for(let i=0;i<=n;i++){
      const angle=TAU*i/n,c=Math.cos(angle),s=Math.sin(angle);
      const coord=(v,e)=>Math.sign(v)*Math.abs(v)**e;
      pos.push(x,cy+h*coord(c,.76),w*coord(s,.78));
      if(i && j){const k=j*(n+1)+i;idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1);}
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  return g;
}

function buildSpoon(scene,maps) {
  const body=new T.Group();scene.add(body);
  const steel=new T.MeshPhysicalMaterial({color:'#e7e9eb',metalness:1,roughness:.14,clearcoat:.38,clearcoatRoughness:.12});
  mesh(body,spoonBowl(),steel);
  mesh(body,grip([[.375,.122,.018,.025],[.49,.085,.024,.031],[.57,.077,.025,.026],[.70,.084,.028,.029],[.84,.108,.035,.044],[1.02,.127,.045,.049]]),steel);
  const burgundy=new T.MeshPhysicalMaterial({color:'#682335',roughness:.32,metalness:.04,clearcoat:.64,clearcoatRoughness:.22});
  mesh(body,grip([[.838,.006,.004,.05],[.844,.109,.057,.05],[.865,.139,.072,.05],[.905,.15,.079,.05],[1.04,.163,.091,.048],[1.25,.174,.1,.045],[1.60,.183,.105,.043],[2.04,.185,.106,.042],[2.44,.18,.101,.043],[2.68,.163,.093,.045],[2.81,.125,.081,.045],[2.88,.077,.059,.045],[2.91,.035,.032,.045],[2.921,.001,.001,.045]]),burgundy);
  const trim=new T.MeshStandardMaterial({color:'#9e766c',metalness:.83,roughness:.26});
  panel(body,.792,.235,.095,1.68,.151,trim);
  const screen=document.createElement('canvas');screen.width=512;screen.height=144;
  const display=new T.CanvasTexture(screen);display.colorSpace=T.SRGBColorSpace;display.anisotropy=4;
  panel(body,.768,.217,.081,1.68,.153,new T.MeshBasicMaterial({map:display,toneMapped:false}));
  const black=new T.MeshStandardMaterial({color:'#40232b',metalness:.14,roughness:.32});
  panel(body,.108,.107,.05,2.27,.147,black);
  panel(body,.042,.009,.004,2.27,.149,trim);
  const lamp=new T.MeshStandardMaterial({color:'#e8c5ab',emissive:'#91613d',emissiveIntensity:.43,roughness:.38});
  mesh(body,grip([[.905,.152,.082,.05],[.932,.154,.083,.05]]),lamp);
  const filling=mesh(body,new T.SphereGeometry(1,48,24),new T.MeshStandardMaterial({map:maps.powder,roughness:.96,bumpMap:maps.powder,bumpScale:.024}),-.047,-.07,0);
  const ctx=screen.getContext('2d');
  function show(state){
    const liquid=state.step>=2;
    const readout=liquid?(state.measured?state.temperature:'—'):state.weight;
    ctx.fillStyle='#181c1a';ctx.fillRect(0,0,512,144);
    ctx.fillStyle='#e7f1de';ctx.font='500 98px Consolas, monospace';
    ctx.textAlign='right';ctx.textBaseline='middle';ctx.fillText(readout.toString(),306,78);
    ctx.font='46px Segoe UI, sans-serif';ctx.textAlign='left';
    ctx.fillText(liquid?'°C':'g',327,84);display.needsUpdate=true;
    const glow=liquid&&state.measured?(state.temperature>55?'#f36a4f':'#9ac79d'):'#dcc5ac';
    lamp.color.set(glow);lamp.emissive.set(glow);lamp.emissiveIntensity=liquid&&state.measured?.65:.13;
    filling.visible=!liquid&&state.weight>0;
    const fullness=Math.min(state.weight/9,1);
    filling.scale.set(.30+.09*fullness,.028+.07*fullness,.18+.075*fullness);
    filling.material.color.set(state.step===1?'#f9f2da':'#ffffff');
    filling.material.map=state.step===1?maps.sugar:maps.powder;
    filling.material.bumpMap=filling.material.map;
  }
  return {body,show};
}

function ceramicMaterial(maps) {
  return new T.MeshPhysicalMaterial({map:maps.glaze,roughness:.29,clearcoat:.55,clearcoatRoughness:.22});
}

function buildCup(scene,maps) {
  const cup=new T.Group();cup.position.set(-.47,.095,-.57);scene.add(cup);
  const ceramic=ceramicMaterial(maps);
  const saucer=lathe(cup,[[0,-.025],[.43,-.028],[.48,-.064],[.54,-.066],[.59,-.032],[.98,.018],[1.15,.097],[1.23,.139],[1.26,.155],[1.263,.17],[1.246,.187],[1.19,.184],[.96,.117],[.69,.052],[.50,.032],[0,.031]],ceramic);
  const vessel=lathe(cup,[[0,.034],[.395,.033],[.438,.052],[.447,.096],[.47,.117],[.53,.13],[.595,.202],[.658,.359],[.682,.56],[.695,.81],[.705,.945],[.711,.981],[.705,.998],[.691,1.008],[.67,1.008],[.653,.992],[.65,.962],[.644,.825],[.634,.61],[.614,.37],[.576,.233],[.51,.184],[0,.17]],ceramic,true);
  const path=new T.CatmullRomCurve3([[.65,.831,0],[.86,.893,0],[1.048,.827,0],[1.104,.661,0],[1.034,.498,0],[.85,.402,0],[.642,.392,0]].map(v=>new T.Vector3(...v)));
  mesh(cup,new T.TubeGeometry(path,48,.084,16,false),ceramic);
  cup.rotation.y=-.26;
  const glazeLine=new T.MeshStandardMaterial({color:'#905f48',roughness:.39,metalness:.03});
  const footLine=mesh(cup,new T.TorusGeometry(1.23,.006,8,96),glazeLine,0,.178,0);
  footLine.rotation.x=-Math.PI/2;
  const liquid=mesh(cup,new T.CircleGeometry(.66,96),new T.MeshPhysicalMaterial({
    map:maps.cocoa,bumpMap:maps.cocoa,bumpScale:.011,roughness:.46,metalness:0,clearcoat:.27,clearcoatRoughness:.28
  }),0,.932,0);
  liquid.rotation.x=-Math.PI/2;
  const rim=lathe(cup,[[.650,.934],[.653,.936],[.656,.946],[.659,.946]],new T.MeshStandardMaterial({color:'#a96f4c',roughness:.38}));
  return {cup,liquid};
}

function buildIngredient(scene,maps) {
  const bowl=new T.Group();bowl.position.set(-1.09,.022,1.12);scene.add(bowl);
  const clay=new T.MeshPhysicalMaterial({color:'#9d5b4a',roughness:.41,clearcoat:.26,clearcoatRoughness:.46});
  lathe(bowl,[[0,.002],[.28,.001],[.31,.023],[.39,.05],[.465,.139],[.486,.22],[.48,.239],[.464,.243],[.45,.227],[.419,.161],[.365,.097],[.26,.057],[0,.054]],clay);
  const powder=mesh(bowl,new T.SphereGeometry(1,64,24),new T.MeshStandardMaterial({map:maps.powder,bumpMap:maps.powder,bumpScale:.022,roughness:1}),0,.139,0);
  powder.scale.set(.429,.085,.429);
  function update(step){
    const tex=step===1?maps.sugar:maps.powder;
    powder.material.map=tex;powder.material.bumpMap=tex;
  }
  return {update};
}

function sugarTexture() {
  const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=seed(28281);
  g.fillStyle='#d8c4a4';g.fillRect(0,0,128,128);
  for(let i=0;i<8600;i++){
    const shade=178+Math.floor(r()*75);g.fillStyle='rgb('+shade+','+(shade-4)+','+(shade-11)+')';
    g.fillRect(r()*128,r()*128,.8+r()*1.7,.6+r()*1.6);
  }
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

function scatter(scene,maps,contact) {
  const rng=seed(4761),geom=new T.IcosahedronGeometry(1,1);
  const grains=new T.InstancedMesh(geom,new T.MeshStandardMaterial({map:maps.powder,color:'#875c43',roughness:.94}),156);
  const dummy=new T.Object3D();
  for(let i=0;i<grains.count;i++){
    const a=rng()*TAU,dist=.37+Math.pow(rng(),1.6)*.63,s=.006+rng()*.012;
    dummy.position.set(-1.09+dist*Math.cos(a),.018,1.12+dist*Math.sin(a)*.81);
    dummy.rotation.set(rng(),rng()*TAU,rng());dummy.scale.set(s,s*.55,s*.82);dummy.updateMatrix();grains.setMatrixAt(i,dummy.matrix);
  }
  scene.add(grains);
  // Small broken chocolate squares and cocoa nibs, with a bevel catching the key light.
  const chocolate=new T.MeshStandardMaterial({color:'#462920',roughness:.52,metalness:.02});
  for(const [x,z,a,sc] of [[1.31,-1.04,.18,.82],[1.56,-.97,-.48,.65],[1.23,-.80,.26,.49]]){
    const shape=roundedPath(.47*sc,.33*sc,.028);
    const g=new T.ExtrudeGeometry(shape,{depth:.086*sc,bevelEnabled:true,bevelThickness:.02,bevelSize:.024,bevelSegments:3,curveSegments:6});
    const piece=mesh(scene,g,chocolate,x,.021,z);
    piece.rotation.order='YXZ';piece.rotation.x=-Math.PI/2;piece.rotation.y=a;
    contact(x,z,.66*sc,.51*sc,.009,.62);
  }
}

function streamParticles(scene,maps) {
  const geometry=new T.IcosahedronGeometry(1,0);
  const m=new T.MeshStandardMaterial({color:'#794730',roughness:.95});
  const drops=new T.InstancedMesh(geometry,m,34);
  scene.add(drops);drops.visible=false;
  const dummy=new T.Object3D(),random=seed(3781),seeds=Array.from({length:drops.count},()=>[random(),random(),random(),random()]);
  function draw(pos,phase,sugar) {
    drops.visible=phase>0&&phase<1;
    if(!drops.visible)return;
    m.color.set(sugar?'#efdeb9':'#683d2a');
    seeds.forEach(([offset,side,depth,size],i)=>{
      const t=clamp(phase*1.65-offset*.65,0,1);
      dummy.position.set(pos.x-.15+(side-.5)*.115*t,pos.y-.03-t*t*.60,pos.z+(depth-.5)*.111*t);
      const scale=t>0&&t<1?.007+.008*size:0;dummy.scale.setScalar(scale);dummy.updateMatrix();drops.setMatrixAt(i,dummy.matrix);
    });drops.instanceMatrix.needsUpdate=true;
  }
  return {draw};
}

export function initScene(container,callbacks={}) {
  const noop={act(){},update(){}};
  if(!container)return noop;
  let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:false});}
  catch{return noop;}
  const canvas=renderer.domElement;
  canvas.style.cssText='display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab;';
  canvas.setAttribute('aria-label','Объёмная ложка с весами, чашка какао и блюдце с ингредиентом');
  canvas.setAttribute('role','img');
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.8));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
  const scene=new T.Scene();scene.background=new T.Color('#dbc5aa');
  const env=makeEnvironment(renderer);scene.environment=env.texture;scene.environmentIntensity=.91;
  const camera=new T.OrthographicCamera(-2,2,2,-2,.1,40);
  camera.position.set(.10,7.4,6.4);camera.lookAt(0,.43,.05);
  const ambient=new T.HemisphereLight('#fff6e6','#a77c62',1.24);scene.add(ambient);
  const key=new T.DirectionalLight('#ffebcc',2.5);key.position.set(-4.4,6.4,2.6);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-3.9,right:3.9,top:3.9,bottom:-3.9,near:.3,far:19});
  key.shadow.normalBias=.015;key.shadow.bias=-.00026;scene.add(key);
  const fill=new T.DirectionalLight('#fff4e6',.43);fill.position.set(3,4,-3);scene.add(fill);

  let frame=0,dirty=true,visible=true,dead=false;
  function invalidate(){dirty=true;if(visible&&!document.hidden&&!dead&&!frame)frame=requestAnimationFrame(render);}
  const tl=new T.TextureLoader();
  function map(name,repeat=1) {
    const t=tl.load(new URL(name+'.webp',DIR).href,invalidate,undefined,invalidate);
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(6,renderer.capabilities.getMaxAnisotropy());
    if(repeat!==1){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);}
    return t;
  }
  const maps={stone:map('limestone',7),cloth:map('woven'),glaze:map('glaze'),powder:map('powder'),cocoa:map('cocoa'),sugar:sugarTexture()};
  const contact=buildRoom(scene,maps,shadowTexture());
  const {cup,liquid}=buildCup(scene,maps);
  const ingredient=buildIngredient(scene,maps);
  const spoon=buildSpoon(scene,maps);
  const spoonShadow=contact(.16,.91,3.30,.64,.018,.48);
  spoonShadow.rotation.z=.30;
  scatter(scene,maps,contact);
  const particles=streamParticles(scene,maps);
  let state={step:0,weight:0,temperature:72,measured:false};
  let animation=null,lastKind=null,drag=null,waterAngle=0;
  const hover=new T.Vector3(),aim=new T.Vector3();
  const clock=()=>performance.now();
  function position(t) {
    const body=spoon.body;
    body.position.copy(rest);body.rotation.set(0,.36,.105,'YXZ');
    if(state.step>=2){
      body.position.set(-.48,1.32,-.33);
      body.rotation.set(.02,-.02,.31,'YXZ');
    }
    if(animation){
      const action=animation.kind;
      const p=Math.sin(Math.PI*t);
      if(action==='pour'){
        const lift=clamp(t/.42,0,1),down=clamp((t-.57)/.43,0,1);
        const f=T.MathUtils.smootherstep(lift,0,1)*(1-T.MathUtils.smootherstep(down,0,1));
        const end=state.step>=2?new T.Vector3(-.48,1.32,-.33):rest;
        body.position.copy(rest).lerp(end,T.MathUtils.smootherstep(t,0,1));
        aim.set(-.48,1.56,-.51);body.position.lerp(aim,f);
        body.rotation.x=-.98*f;body.rotation.y=.36*(1-f);body.rotation.z=.105+.17*f;
      } else if(action==='scoop' || action==='tilt'){
        body.position.y+=action==='scoop'?-.23*p:.22*p;
        body.position.z-=.13*p;
        body.rotation.x=(action==='scoop'?-.18:1.0)*p;
        body.rotation.z+=(action==='scoop'?.11:-.09)*p;
      } else if(action==='stir'){
        body.position.x+=.27*Math.sin(TAU*t*1.5)*p;
        body.position.z+=.26*Math.cos(TAU*t*1.5)*p;
        body.position.y-=.40*p;
        body.rotation.z+=.34*p;
        liquid.rotation.z=waterAngle+t*1.22;
      } else if(action==='cool'){
        liquid.rotation.z=waterAngle+.14*t;
        body.position.y+=.045*p;
      }
    }
    if(drag){body.position.x+=hover.x;body.position.y+=hover.y;body.position.z+=hover.z;body.rotation.x+=hover.x*.55;}
    const dropping=animation&&(animation.kind==='pour'||animation.kind==='tilt');
    particles.draw(body.position,dropping?clamp((t-.38)/.39,0,1):0,animation?.wasSugar);
    spoonShadow.visible=state.step<2;
  }
  function render(time) {
    frame=0;
    if(dead||!visible||document.hidden)return;
    const t=animation?clamp((time-animation.start)/animation.duration,0,1):0;
    if(dirty||animation||drag){
      position(t);renderer.render(scene,camera);dirty=false;
    }
    if(animation&&t>=1){waterAngle=liquid.rotation.z;animation=null;dirty=true;}
    if(animation||dirty)frame=requestAnimationFrame(render);
  }
  function act(kind) {
    if(kind==='reset'){animation=null;waterAngle=0;liquid.rotation.z=0;}
    else{
      const lengths={scoop:680,tilt:660,pour:1190,stir:1270,cool:560};
      const duration=lengths[kind];
      if(duration){
        const wasSugar=kind==='pour'?lastKind===1||state.step===1:lastKind===1;
        waterAngle=liquid.rotation.z;
        animation={kind,start:clock(),duration:reduced.matches?140:duration,wasSugar};
      }
    }
    invalidate();
  }
  function update(next) {
    lastKind=state.step;
    state={...state,...next};
    spoon.show(state);ingredient.update(state.step);invalidate();
  }
  function resize(){
    const {width,height}=container.getBoundingClientRect();
    if(width<1||height<1)return;
    const aspect=width/height,span=Math.max(3.84,3.65*aspect);
    camera.left=-span/2;camera.right=span/2;camera.top=span/aspect/2;camera.bottom=-camera.top;
    camera.updateProjectionMatrix();renderer.setSize(width,height,false);invalidate();
  }
  container.append(canvas);
  const resizeObs=new ResizeObserver(resize);resizeObs.observe(container);
  const intersection=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible)invalidate();
  },{rootMargin:'80px'});intersection.observe(container);
  document.addEventListener('visibilitychange',invalidate);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;canvas.hidden=true;canvas.style.display='none';});
  // The surrounding page remains scrollable. Only a gesture starting on the spoon is captured.
  const ray=new T.Raycaster(),point=new T.Vector2();
  function spoonHit(e){
    const r=canvas.getBoundingClientRect();
    point.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
    ray.setFromCamera(point,camera);
    return ray.intersectObject(spoon.body,true).length>0;
  }
  function begin(contact, id) {
    if (drag || !spoonHit(contact)) return false;
    drag = {id, x:contact.clientX, y:contact.clientY, px:contact.clientX, py:contact.clientY, distance:0};
    hover.set(0,0,0);
    canvas.style.cursor='grabbing';
    invalidate();
    return true;
  }
  function move(contact) {
    const dx=contact.clientX-drag.x, dy=contact.clientY-drag.y;
    drag.distance+=Math.hypot(contact.clientX-drag.px,contact.clientY-drag.py);
    drag.px=contact.clientX; drag.py=contact.clientY;
    hover.set(clamp(dx/170,-.40,.40),clamp(-dy/200,-.14,.25),clamp(dy/150,-.23,.27));
    invalidate();
  }
  function cancel() { drag=null; canvas.style.cursor='grab'; invalidate(); }
  function release(contact) {
    const dx=contact.clientX-drag.x,dy=contact.clientY-drag.y,distance=drag.distance;
    cancel();
    if(state.step>=2){if(distance>13||Math.abs(dx)+Math.abs(dy)<8)callbacks.onStir?.();}
    else if(dx<-18&&Math.abs(dx)>Math.abs(dy))callbacks.onTilt?.();
    else if(dy>12||Math.abs(dx)+Math.abs(dy)<8)callbacks.onScoop?.();
  }
  // Native scroll is suppressed only when a finger lands on the spoon.
  canvas.addEventListener('touchstart', e=>{
    const contact=e.changedTouches[0];
    if (e.touches.length===1 && begin(contact,contact.identifier)) e.preventDefault();
  },{passive:false});
  const tracked=e=>Array.from(e.changedTouches).find(t=>t.identifier===drag?.id);
  canvas.addEventListener('touchmove', e=>{
    const contact=tracked(e);
    if(contact){e.preventDefault();move(contact);}
  },{passive:false});
  canvas.addEventListener('touchend', e=>{const contact=tracked(e);if(contact)release(contact);});
  canvas.addEventListener('touchcancel', cancel);
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch' && e.isPrimary && begin(e,e.pointerId)) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch')return;
    if(e.pointerId===drag?.id)move(e);
    else canvas.style.cursor=spoonHit(e)?'grab':'default';
  });
  canvas.addEventListener('pointerup',e=>{
    if(e.pointerType!=='touch' && e.pointerId===drag?.id)release(e);
  });
  canvas.addEventListener('pointercancel',e=>{if(e.pointerType!=='touch')cancel();});
  update(state);resize();
  return {update,act};
}
