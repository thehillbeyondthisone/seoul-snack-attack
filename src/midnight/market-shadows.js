import * as THREE from 'three';

// Reuse the exact road and apron triangles under each dish. Even a small
// ground-aligned quad can disappear halfway through a bend or a kerb.
const STRIDE=7, BLOCK=24*3*STRIDE;
const DOWN=new THREE.Vector3(0,-1,0);

function makeBatch(length) {
  const geometry=new THREE.BufferGeometry();
  const data=new THREE.InterleavedBuffer(new Float32Array(length),STRIDE);
  data.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',new THREE.InterleavedBufferAttribute(data,3,0));
  geometry.setAttribute('footprint',new THREE.InterleavedBufferAttribute(data,4,3));
  return geometry;
}

export function marketShadows(group,world,foods) {
  const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false,
    vertexShader:`
      attribute vec4 footprint;
      varying vec4 contact;
      void main(){
        contact=footprint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec4 contact;
      void main(){
        float d=dot(contact.xy,contact.xy);
        if(d>=1.) discard;
        float penumbra=1.-smoothstep(contact.w,1.,sqrt(d));
        gl_FragColor=vec4(.004,.002,.011,contact.z*penumbra);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new THREE.Mesh(makeBatch(BLOCK*Math.max(4,foods.length)),material);
  mesh.name='Midnight market · shadows';
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=-1;
  group.add(mesh);

  const patches=foods.map(food=>({food,values:null,length:0,fade:0,opacity:0,
    center:new THREE.Vector3(),axis:new THREE.Vector3()}));
  const sphere=new THREE.Sphere(),point=new THREE.Vector3(),normal=new THREE.Vector3();
  const axis=new THREE.Vector3(),along=new THREE.Vector3(),surface=new THREE.Plane();
  let patch,rx,rz,core;
  function add(vertex) {
    const x=vertex.x-sphere.center.x,z=vertex.z-sphere.center.z;
    const a=patch.values,i=patch.length;
    vertex.toArray(a,i);
    a[i+3]=(x*along.x+z*along.z)/rx;
    a[i+4]=(z*along.x-x*along.z)/rz;
    a[i+5]=patch.opacity*patch.fade;a[i+6]=core;
    patch.length+=STRIDE;
  }
  const collect={
    intersectsBounds:bounds=>bounds.intersectsSphere(sphere),
    intersectsTriangle:triangle=>{
      triangle.closestPointToPoint(sphere.center,point);
      // Avoid projecting through the road onto buried terrain, or onto
      // overhead shop and awning colliders within the same query radius.
      if(!sphere.containsPoint(point) || Math.abs(surface.distanceToPoint(point))>.36 ||
        Math.abs(triangle.getNormal(normal).y)<.5) return false;
      if(patch.length===patch.values.length) {
        const more=new Float32Array(patch.length*2);
        more.set(patch.values);patch.values=more;
      }
      add(triangle.a);add(triangle.b);add(triangle.c);
      return false;
    }
  };

  function project(entry) {
    patch=entry;
    patch.length=0;
    patch.values??=new Float32Array(BLOCK);
    const {center,dish}=patch.food;
    const hit=world.raycast(center,DOWN,14);
    if(!hit || Math.abs(hit.face.normal.y)<.5)return;
    normal.copy(hit.face.normal);
    if(normal.y<0)normal.negate();
    // Project the cylinder's axis onto the slope. A tipped bottle leaves a
    // long oval. A flat tray rolled onto its edge leaves a narrow one.
    const dot=normal.dot(axis),cos=Math.min(1,Math.abs(dot)),sin=Math.sqrt(1-cos*cos);
    const r=dish.size.x*.5,h=dish.size.y*.5;
    const support=h*cos+r*sin;
    const gap=Math.max(0,hit.distance*normal.y-support);
    if(gap>=11)return;
    const blur=gap/(gap+2);
    const spread=1.48+.81*blur;
    rx=(r*cos+h*sin)*spread+.15;
    rz=r*spread+.15;
    along.copy(axis).addScaledVector(normal,-dot).setY(0);
    if(along.lengthSq()<1e-6)along.set(1,0,0);
    else along.normalize();
    patch.opacity=.81*(1-THREE.MathUtils.smoothstep(gap,5,11))/(1+gap*.36);
    core=.36*(1-blur);
    sphere.center.copy(hit.point);
    sphere.center.x-=normal.x*support;
    sphere.center.z-=normal.z*support;
    sphere.radius=Math.max(rx,rz)*1.15;
    surface.setFromNormalAndCoplanarPoint(normal,hit.point);
    world.bvh.shapecast(collect);
  }
  function update(view) {
    let dirty=false,total=0;
    for(const entry of patches) {
      const {food}=entry,d2=food.center.distanceToSquared(view);
      // Fade only beyond the playable radius. Quantize the transition to
      // keep a moving camera from invalidating every settled patch.
      const fade=d2>60**2?0:d2<44**2?1:Math.ceil((60-Math.sqrt(d2))*.5)/8;
      if(!fade && !entry.fade)continue;
      axis.setFromMatrixColumn(food.matrix,1);
      if(!fade) {
        entry.fade=0;
        dirty=true;
      } else {
        if(!entry.values || food.center.distanceToSquared(entry.center)>=.000025 ||
          axis.distanceToSquared(entry.axis)>=.000025) {
          entry.center.copy(food.center);entry.axis.copy(axis);entry.fade=fade;
          project(entry);
          dirty=true;
        } else if(fade!==entry.fade) {
          entry.fade=fade;
          for(let j=5;j<entry.length;j+=STRIDE)entry.values[j]=entry.opacity*fade;
          dirty=true;
        }
        total+=entry.length;
      }
    }
    if(!dirty)return;
    // Keep GPU and per-dish capacity across frames. Very dense crossings
    // can grow either buffer once instead of dropping support triangles.
    if(total>mesh.geometry.attributes.position.data.array.length){
      mesh.geometry.dispose();
      mesh.geometry=makeBatch(total*2);
    }
    const data=mesh.geometry.attributes.position.data;
    let length=0;
    for(const entry of patches)if(entry.fade && entry.length){
      data.array.set(entry.values.subarray(0,entry.length),length);
      length+=entry.length;
    }
    mesh.visible=length>0;
    mesh.geometry.setDrawRange(0,length/STRIDE);
    data.clearUpdateRanges();
    if(length)data.addUpdateRange(0,length);
    data.needsUpdate=true;
  }
  return {update,dispose(){mesh.geometry.dispose();material.dispose();mesh.removeFromParent();}};
}
