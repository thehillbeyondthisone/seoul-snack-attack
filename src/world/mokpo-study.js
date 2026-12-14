import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { terrainSampler, routeIndex, ribbonGeometry } from './geodata-study.js';
import { valleyBuildingGeometry, districtFrame } from './rural-valley.js';
import { adaptValleyForCourier } from './valley-courier.js';
import { studySurface } from '../vehicle/rural-profile.js';
import { createMokpoNeighborhoodArt } from './mokpo-neighborhood-art.js';
import { createMokpoActivityLayout } from './mokpo-activity-layout.js';

const smooth=v=>{const t=THREE.MathUtils.clamp(v,0,1);return t*t*(3-2*t);};
export function createMokpoWorld(data,{buildings=null,metadata,neighborhoodArt=true,artTextures=null,surfaceTextures=null,apronBlend=4,extraCollision=[]}={}) {
  const group=new THREE.Group(),index=routeIndex(data.route),sample=terrainSampler(data),parts=[];
  group.name='Mokpo · source footprint / terrain comparison';
  const districts=data.districts,placements=data.placements;
  function courtFrame(d,x,z){const f=districtFrame(d,x,z);return {...f,inside:Math.abs(f.along)<=d.halfLength&&f.offset>=2&&f.offset<=d.depth};}
  // Retain the 4 m study grade by default. A longer approach keeps the truck's
  // belly clear when reversing. Reserve the last 8 m in front of each shop
  // for level footing at the doorway and both watering spots.
  function courtY(d,x,z){
    const q=index.nearest(x,z,true);
    const apronLimit=Math.max(4,d.buildingDistance-4-8);
    const width=apronLimit<apronBlend && apronBlend>4
      ? THREE.MathUtils.lerp(apronLimit,apronBlend,smooth((Math.abs(courtFrame(d,x,z).along)-6)/4))
      : apronBlend;
    return THREE.MathUtils.lerp(q.y,d.center[1],smooth((q.distance-4)/width))+.025;
  }
  function groundY(x,z){
    const raw=sample(x,z),q=index.nearest(x,z,true),blend=1-smooth((q.distance-18)/18);
    let h=THREE.MathUtils.lerp(raw,q.y-.38,blend);
    for(const d of districts){const f=courtFrame(d,x,z);
      if(Math.abs(f.along)<d.halfLength+12&&f.offset> -3&&f.offset<d.depth+12){
        const fade=(1-smooth((Math.abs(f.along)-d.halfLength)/12))*(1-smooth((f.offset-d.depth)/12));
        h=THREE.MathUtils.lerp(h,courtY(d,x,z)-.38,fade);
      }
    }
    return h;
  }
  const materials=[];
  function mesh(name,g,color,solid=true){const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color,roughness:.95,side:THREE.DoubleSide}));m.name=name;group.add(m);materials.push(m.material);if(solid)parts.push(g);return m;}
  function surface(m,family){
    const maps=surfaceTextures?.[family];if(!maps)return m;
    const p=m.geometry.attributes.position,uv=new Float32Array(p.count*2);
    for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i)/maps.tileM;uv[i*2+1]=p.getZ(i)/maps.tileM;}
    m.geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
    Object.assign(m.material,{map:maps.map,normalMap:maps.normal,roughnessMap:maps.rough});m.material.normalScale.setScalar(family==='grass'?.4:.65);m.material.color.multiplyScalar(1/maps.meanLinear);return m;
  }
  const e=data.extent,cols=Math.ceil(e.width/8)+1,rows=Math.ceil(e.depth/8)+1,pos=[],colors=[],triangles=[];
  const low=new THREE.Color('#899b79'),high=new THREE.Color('#496f58'),color=new THREE.Color();
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=e.minX+i/(cols-1)*e.width,z=e.minZ+j/(rows-1)*e.depth;let y=groundY(x,z);
    // The 8 m terrain grid needs one full cell of clearance around the finer
    // apron. Otherwise interpolation brings bright terrain triangles through
    // its asphalt at the corners, even with a lowered sample at its centre.
    for(const d of districts){const f=courtFrame(d,x,z);if(Math.abs(f.along)<d.halfLength+10&&f.offset>-8&&f.offset<d.depth+10)y=Math.min(y,courtY(d,x,z)-.5);}
    pos.push(x,y,z);
    color.copy(low).lerp(high,THREE.MathUtils.clamp((sample(x,z)-10)/90,0,1));colors.push(color.r,color.g,color.b);
    if(i&&j){const k=j*cols+i;triangles.push(k-cols-1,k-1,k-cols,k-cols,k-1,k);}
  }
  const terrain=new THREE.BufferGeometry();terrain.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));terrain.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));terrain.setIndex(triangles);terrain.computeVertexNormals();
  surface(mesh('Copernicus crop with explicit road/forecourt bench edits',terrain,'#ffffff'),'grass').material.vertexColors=true;
  // The raw DSM already flattens the sea to zero. Water is visual, not a collider.
  const sea=new THREE.PlaneGeometry(1800,1800).rotateX(-Math.PI/2).translate(0,.04,900);
  mesh('Sea level · visual',sea,'#4e929b',false);
  const road=ribbonGeometry(index.points,-4,4);
  surface(mesh('8 m game road on the mapped two-route loop',road,'#505655'),'asphalt');
  // End the shoulder on the rendered triangles, including the deliberately
  // lowered apron grid. Using groundY here leaves a ledge up to 1.37 m high.
  function verge(side,shoulder){
    const [a,b]=[side*6,side*13].sort((a,b)=>a-b);
    const g=ribbonGeometry(index.points,a,b,-.025),p=g.attributes.position,t=terrain.attributes.position;
    const tint=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      let y=p.getY(i);
      const outer=Math.abs(i%2?b:a)===13;
      if(outer){
        // The terrain diagonals run between the NE and SW corners.
        const s=(x-e.minX)/e.width*(cols-1),r=(z-e.minZ)/e.depth*(rows-1);
        const u=s-Math.floor(s),v=r-Math.floor(r),k=Math.floor(s)+Math.floor(r)*cols;
        y=(u+v<1?t.getY(k)*(1-u-v)+t.getY(k+1)*u+t.getY(k+cols)*v
          :t.getY(k+cols+1)*(u+v-1)+t.getY(k+1)*(1-v)+t.getY(k+cols)*(1-u))-.06;
      }
      for(const d of districts){
        const {along,offset}=courtFrame(d,x,z),edge=Math.abs(along)-d.halfLength;
        if(edge<4&&offset>0&&offset<d.depth+4){
          // Sink the grass below the apron, including where a chord spans
          // the concave half of the transition on a tight bend.
          const under=Math.min(y,courtY(d,x,z)-(outer ? .8 : .38));
          y=THREE.MathUtils.lerp(under,y,smooth(edge/4));
        }
      }
      p.setY(i,y);
      // Ribbons are paired left/right. The adjacent ribbon's opposite
      // vertex is the shared seam, including on the reversed side.
      if(!outer)shoulder.attributes.position.setY(i^1,y);
      color.copy(low).lerp(high,THREE.MathUtils.clamp((sample(x,z)-10)/90,0,1));
      tint.push(color.r,color.g,color.b);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));g.computeVertexNormals();
    shoulder.computeVertexNormals();
    surface(mesh('Copernicus crop · grass verge',g,'#ffffff'),'grass').material.vertexColors=true;
  }
  for(const side of [-1,1]){
    const shoulder=ribbonGeometry(index.points,...[side*4,side*6].sort((a,b)=>a-b),-.025);
    if(apronBlend>4)verge(side,shoulder);
    surface(mesh('Flush shoulder',shoulder,'#aaa99b'),'gravel');
    mesh('Edge line',ribbonGeometry(index.points,side*3.7-.055,side*3.7+.055,.015),'#e5ddbf',false);
  }
  mesh('Centre guidance',ribbonGeometry(index.points,-.065,.065,.018),'#d4b967',false);
  for(const d of districts){
    const p=[],ix=[],xs=24,zs=20;
    for(let j=0;j<=zs;j++)for(let i=0;i<=xs;i++){
      const along=(i/xs*2-1)*d.halfLength,offset=2+j/zs*(d.depth-2);
      const x=d.center[0]+Math.sin(d.heading)*along-Math.cos(d.heading)*offset*d.side;
      const z=d.center[2]+Math.cos(d.heading)*along+Math.sin(d.heading)*offset*d.side;
      p.push(x,courtY(d,x,z),z);
      if(i&&j){const k=j*(xs+1)+i;ix.push(k-xs-2,k-1,k-xs-1,k-xs-1,k-1,k);}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();
    surface(mesh(d.name+' · authored access apron',g,'#9b9b8b'),'asphalt');
  }
  const heroIds=new Set(placements.map(p=>p.sourceFootprintId)),suppressed=[],background=[],artRecords=[];
  for(const b of data.buildings){
    if(heroIds.has(b.id))continue;
    const poly=b.points.slice(0,-1),cx=poly.reduce((s,p)=>s+p[0],0)/poly.length,cz=poly.reduce((s,p)=>s+p[1],0)/poly.length;
    if(poly.some(([x,z])=>index.nearest(x,z,true).distance<6.5||districts.some(d=>{const f=courtFrame(d,x,z);return Math.abs(f.along)<d.halfLength+3&&f.offset>0&&f.offset<d.depth+3;}))){suppressed.push(b.id);continue;}
    const area=Math.abs(poly.reduce((s,p,i)=>{const q=poly[(i+1)%poly.length];return s+p[0]*q[1]-q[0]*p[1];},0)/2);
    const base=Math.min(...poly.map(([x,z])=>groundY(x,z)))-1;
    const floor=Math.max(...poly.map(([x,z])=>groundY(x,z)))+.1;
    const h=area>200?7:area>80?5.5:3.7; // Explicit assumed heights, absent from source.
    artRecords.push({id:b.id,poly,holes:b.holes,cx,cz,area,base,floor,h});
    const shape=new THREE.Shape(poly.map(([x,z])=>new THREE.Vector2(x,-z)));
    for(const hole of b.holes??[])shape.holes.push(new THREE.Path(hole.map(([x,z])=>new THREE.Vector2(x,-z))));
    const g=new THREE.ExtrudeGeometry(shape,{depth:floor-base+h,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,base,0);
    const c=new THREE.Color(['#c3b395','#b5bfad','#d2c7a9','#9dacb2'][background.length%4]);
    const cols=new Float32Array(g.attributes.position.count*3);for(let i=0;i<cols.length;i+=3)cols.set([c.r,c.g,c.b],i);g.setAttribute('color',new THREE.BufferAttribute(cols,3));background.push(g);
  }
  if(background.length){const merged=mergeGeometries(background),m=mesh('Detected source footprints · assumed low-rise heights',merged,'#ffffff');m.material.vertexColors=true;m.visible=!neighborhoodArt;background.forEach(g=>g.dispose());}
  const art=neighborhoodArt?createMokpoNeighborhoodArt({records:artRecords,index,groundY,sample,districts,placements,courtY,metadata,textures:artTextures}):null;
  if(art){group.add(art.group);parts.push(...art.parts);}
  const buildingData=valleyBuildingGeometry({placements},metadata);parts.push(...buildingData.parts);
  // A caller can supply world-space geometry for its own landmarks. Like
  // the valley proxies these are single-use once baked into the static BVH.
  parts.push(...extraCollision);
  if(buildings)group.add(buildings);
  const flat=parts.map(g=>{const f=g.index?g.toNonIndexed():g.clone();for(const a of Object.keys(f.attributes))if(a!=='position')f.deleteAttribute(a);return f;});
  const collision=mergeGeometries(flat),bvh=new MeshBVH(collision),ray=new THREE.Ray();flat.forEach(g=>g.dispose());buildingData.parts.forEach(g=>g.dispose());art?.parts.forEach(g=>g.dispose());
  extraCollision.forEach(g=>g.dispose());
  const world={group,index,route:data.route,road,collision,bvh,placements,districts,entrances:buildingData.entrances,killY:-30,
    groundY,courtY,sourceFootprintCount:data.buildings.length,backgroundCount:background.length,suppressedFootprints:suppressed,artStats:art?.stats,
    raycast(origin,dir,far=150){ray.origin.copy(origin);ray.direction.copy(dir);return bvh.raycastFirst(ray,THREE.DoubleSide,0,far);},
    findGround(x,z){return this.raycast(new THREE.Vector3(x,250,z),new THREE.Vector3(0,-1,0),500);},
    surfaceAt(p){return districts.some(d=>courtFrame(d,p.x,p.z).inside)?studySurface(0):studySurface(index.nearest(p.x,p.z,true).distance+3);},
    getSafeReset(p){const q=index.nearest(p.x,p.z,true);return {position:new THREE.Vector3(q.x,q.y+2,q.z),heading:q.heading};},
    districtSpawn(id){
      const d=districts.find(d=>d.id===id),lot=placements.find(p=>p.districtId===id);
      const front=new THREE.Vector3(Math.sin(lot.angle),0,Math.cos(lot.angle));
      const p=new THREE.Vector3(lot.x,lot.y,lot.z).addScaledVector(front,10);
      p.y=courtY(d,p.x,p.z)+2;
      return {position:p,heading:d.heading};
    },
    dispose(){collision.dispose();const gs=new Set(),ms=new Set(),ts=new Set();group.traverse(o=>{if(!o.isMesh)return;gs.add(o.geometry);for(const m of [].concat(o.material)){ms.add(m);for(const t of Object.values(m))if(t?.isTexture)ts.add(t);}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());},
  };
  world.spawn=world.districtSpawn('mokpo-pickup');
  world.activityLayout=createMokpoActivityLayout({placements,districts,metadata,courtY});
  if(apronBlend>4){
    // The extended grade reaches the planter approaches and the harbor-view
    // walk. Follow the actual triangles so the painted markers stay visible.
    for(const {approach} of world.activityLayout.planters){
      approach.y=world.findGround(approach.x,approach.z).point.y;
    }
    const walk=world.activityLayout.lookout,route=[walk.route[0]];
    for(let j=1;j<walk.route.length;j++){
      const a=walk.route[j-1],b=walk.route[j],steps=Math.ceil(a.distanceTo(b)/1.35);
      for(let i=1;i<=steps;i++){
        const p=a.clone().lerp(b,i/steps);
        p.y=world.findGround(p.x,p.z).point.y;
        route.push(p);
      }
    }
    walk.route=route;
    walk.length=route.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(route[i]),0);
  }
  return adaptValleyForCourier(world);
}
