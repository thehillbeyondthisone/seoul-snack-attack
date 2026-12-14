import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BUILDINGS } from './building-catalog.js';
import { REVIEW_COMPONENTS, ribbon } from './building-assembly.js';
import { harborPath, harborHeightAt, harborBayExtra, harborKerbTop, HARBOR_PLACEMENTS, HARBOR_SHOPS, HARBOR_COURTS, HARBOR_PROPS, HARBOR_PLAYGROUND } from './harbor-layout.js';
import { HARBOR_LANES, HARBOR_JUNCTIONS, harborLaneGeometry, harborJunctionGeometry, openHarborJunctions, harborRoutesHeightAt, harborRoutesGraph } from './harbor-routes.js';
import { harborBowlingLayout } from '../game/harbor-bowling-layout.js';
import { harborRampLayout, openHarborRampApron, harborRampGroundHeight } from './harbor-ramp-layout.js';
import { loadHarborRamp } from './harbor-loading-ramp.js';
import { harborCourtyardLayout, courtyardGroundHeight } from './harbor-courtyard-layout.js';
import { loadHarborCourtyard } from './harbor-courtyard.js';

export async function loadHarborAssembly(manager,{routes=false,bowlingEnabled=true}={}){
  const group=new THREE.Group();group.name='Harbor terraces · authored layout study';
  if(routes)group.name='Naru Harbor · coast, terraces & market cut';
  const collision=[],collisionMeshes=[],lights=[],entrances=[],placements=HARBOR_PLACEMENTS;
  const ramp=routes?harborRampLayout():null;
  const courtyardLayout=routes?harborCourtyardLayout():null;
  const bowling=routes&&bowlingEnabled?harborBowlingLayout(HARBOR_COURTS.find(c=>c.id==='quay-court')):null;
  const playground=bowling?{...HARBOR_PLAYGROUND,target:[13,20],props:[...bowling.looseProps,...HARBOR_PLAYGROUND.props.slice(3)]}:HARBOR_PLAYGROUND;
  if(bowling){
    const [w,h,d]=bowling.signSize;
    collision.push({name:'Crate Club reset stand',center:[bowling.resetPoint[0],bowling.groundY+h/2,bowling.resetPoint[1]],size:[d,h,w]});
  }
  const asphalt=new THREE.MeshStandardMaterial({name:'asphalt',color:0x343940,roughness:.9});
  const paving=new THREE.MeshStandardMaterial({color:0x898574,roughness:.95});
  function surface(name,g,m,solid=true){
    const mesh=new THREE.Mesh(g,m);mesh.name=name;group.add(mesh);
    if(solid)collisionMeshes.push({name,positions:Array.from({length:g.attributes.position.count},(_,i)=>[g.attributes.position.getX(i),g.attributes.position.getY(i),g.attributes.position.getZ(i)]),indices:g.index?Array.from(g.index.array):Array.from({length:g.attributes.position.count},(_,i)=>i)});
  }
  function pad(name,x,z,y,w,d){surface(name,new THREE.BoxGeometry(w,.5,d).translate(x,y+.025,z),paving);}
  const path=harborPath(),inside=p=>6+harborBayExtra(p[0],p[1]);
  surface('Harbor driving loop',ribbon(path,-6,inside,.05),asphalt);
  surface('Outer promenade',ribbon(path,-8.4,-6,.275),paving);
  const innerPavement=ribbon(path,inside,p=>inside(p)+2.4,.275);
  for(let i=0;i<path.length;i++)innerPavement.attributes.position.setY(i*2,path[i][2]+harborKerbTop(path[i][0],path[i][1]));
  if(routes){openHarborJunctions(innerPavement,path);openHarborRampApron(innerPavement,path,ramp);}
  innerPavement.computeVertexNormals();surface('Inner pavement and pedestrian bay ramps',innerPavement,paving);
  for(const side of [-1,1]){
    const edge=p=>side<0?-6:inside(p),g=ribbon(path,edge,edge,.05),v=g.attributes.position;
    for(let i=1;i<v.count;i+=2){const p=path[(i-1)/2];v.setY(i,v.getY(i)+(side<0?.225:harborKerbTop(p[0],p[1])-.05));}
    if(routes&&side>0){openHarborJunctions(g,path);openHarborRampApron(g,path,ramp);}
    g.computeVertexNormals();surface('Harbor kerb',g,paving);
  }
  surface('Loop centre cue',ribbon(path,-.045,.045,.06),new THREE.MeshBasicMaterial({color:0xd6c78a}),false);
  if(routes){
    const a=ramp.apron;
    const apron=new THREE.PlaneGeometry(a.maxX-a.minX,a.maxZ-a.minZ).rotateX(-Math.PI/2).translate((a.minX+a.maxX)/2,a.y,(a.minZ+a.maxZ)/2);
    const av=apron.attributes.position,uv=apron.attributes.uv;
    for(let i=0;i<av.count;i++)uv.setXY(i,av.getX(i)/3,av.getZ(i)/3);
    surface('Workshop flush loading apron',apron,asphalt);
    for(const lane of HARBOR_LANES){
      // Separate edge strips share the asphalt boundary. A broad underlying
      // ribbon can poke through the road as its grade and curvature change.
      for(const side of [-1,1])surface(lane.name+' shoulder',harborLaneGeometry(lane.points,1,.055,side*(lane.width/2+.5)),paving);
      surface(lane.name,harborLaneGeometry(lane.points,lane.width),asphalt);
    }
    // Flush, sloped junction aprons replace the removed raised pavement.
    for(const j of HARBOR_JUNCTIONS){
      surface('Open terrace junction',harborJunctionGeometry(j),asphalt);
    }
  }
  const verts=[],indices=[];
  const groundHeight=routes?harborRoutesHeightAt:harborHeightAt;
  for(let z=-110;z<=110;z+=2)for(let x=-140;x<=140;x+=2){
    const height=groundHeight(x,z,routes ? .18 : 0);
    const rampHeight=ramp?harborRampGroundHeight(x,z,height,ramp):height;
    verts.push(x,(courtyardLayout?courtyardGroundHeight(x,z,rampHeight,courtyardLayout):rampHeight)-.04,z);
  }
  for(let r=0;r<110;r++)for(let c=0;c<140;c++){const a=r*141+c,b=a+1,d=a+141,e=d+1;indices.push(a,d,e,a,e,b);}
  const land=new THREE.BufferGeometry();land.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));land.setIndex(indices);land.computeVertexNormals();
  surface('Authored terrain',land,new THREE.MeshStandardMaterial({color:0x657b58,roughness:1}));
  surface('Harbor water',new THREE.PlaneGeometry(340,70).rotateX(-Math.PI/2).translate(0,-.7,-127),new THREE.MeshStandardMaterial({color:0x3e7382,roughness:.45}),false);
  for(const c of HARBOR_COURTS){
    pad(c.id,c.x,c.z,c.y,c.width,c.depth);
    if(bowling&&c.id===bowling.courtId)continue;
    surface(c.id+' throw target',new THREE.RingGeometry(1.7,1.8,48).rotateX(-Math.PI/2).translate(c.x+1,c.y+.3,c.z),new THREE.MeshBasicMaterial({color:0x3fd2e6,side:THREE.DoubleSide}),false);
  }
  await Promise.all(BUILDINGS.map(async spec=>{
    const lots=placements.filter(p=>p.id===spec.id),manifest=REVIEW_COMPONENTS[spec.id];if(!lots.length)return;
    const [gltf,response]=await Promise.all([new GLTFLoader(manager).loadAsync(`assets/world/${spec.id}.glb`),fetch(`assets/world/${spec.id}.json`)]);
    if(!response.ok)throw new Error(`Harbor asset metadata ${spec.id}: ${response.status}`);
    const meta=await response.json();gltf.scene.updateMatrixWorld(true);
    for(const lot of lots){
      const matrix=new THREE.Matrix4().makeRotationY(lot.angle).setPosition(lot.x,lot.y,lot.z),transform=p=>new THREE.Vector3(...p).applyMatrix4(matrix).toArray();
      gltf.scene.traverse(o=>{if(!o.isMesh||manifest.nodes.includes(o.name.replaceAll('_',' ')))return;const mesh=new THREE.Mesh(o.geometry,o.material);mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(matrix,o.matrixWorld);group.add(mesh);});
      for(const b of meta.collision){if(manifest.collision.includes(b.name))continue;collision.push({...b,name:lot.key+'/'+b.name,center:transform(b.center)});}
      for(const m of meta.collisionMeshes||[])collisionMeshes.push({...m,name:lot.key+'/'+m.name,positions:m.positions.map(transform)});
      for(const l of meta.lights)lights.push({...l,position:transform(l.position)});
      entrances.push({id:lot.key,asset:spec.id,position:transform(meta.entry.center),front:[Math.sin(lot.angle),0,Math.cos(lot.angle)]});
      // Shop pad fronts meet the raised outer edge of the 2.4 m bay ramp.
      // A 14 m pad protruded into its slope and trapped the courier's capsule.
      const padDepth=HARBOR_SHOPS.some(s=>s.entranceId===lot.key)?12:14;
      pad(lot.key+' stepped foundation',lot.x,lot.z,lot.y,spec.footprint[0]+2,padDepth);
    }
  }));
  const loadingRamp=ramp?await loadHarborRamp(manager,group,collision,collisionMeshes,ramp):null;
  const courtyard=courtyardLayout?await loadHarborCourtyard(manager,group,collision,collisionMeshes,courtyardLayout):null;
  const network=routes?harborRoutesGraph():null;
  return {gltf:{scene:group},metadata:{id:routes?'harbor-routes':'harbor-study',name:group.name,assembly:true,harborStudy:true,harborRoutes:routes,stuntBlock:true,buildings:placements.length,placements,entrances,lights,collision,collisionMeshes,
    shopBindings:HARBOR_SHOPS,courts:HARBOR_COURTS,playground,...(bowling?{bowling}:{}),...(loadingRamp?{loadingRamp}:{}),...(courtyard?{courtyard}:{}),
    bounds:[[-140,-6,-110],[140,35,110]],roadWidth:12,roadNodes:network?.nodes||path.map(([x,z,y],i)=>({id:`harbor-${i}`,position:[x,y+.05,z],district:0})),
    ...(routes?{roadEdges:network.edges,lanes:HARBOR_LANES}:{}),
    spawn:{position:[-36,.85,-80],heading:Math.PI/2},
    stuntFixture:{dropoffEntranceId:'harbor-dumpling',propPositions:HARBOR_PROPS.map(p=>p.point),line:{rampX:0,safeZ:-80}},
    cameras:{corner:{position:[-85,42,-95],target:[0,3,0]},side:{position:[0,175,20],target:[0,0,0]}},
  }};
}
