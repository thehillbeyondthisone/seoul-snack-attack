import {Matrix4,Quaternion,Vector3} from 'three';
import {SINGERS} from './night.js';

// These stops leave the band room to cross. Pull up before the kimchi row
// and after the gimbap singer's dishes. The whole shoulder remains walkable.
const pullUp={milk:-8,fish:-8,mandu:-9,kimchi:-11,cake:-8,roll:8};
const lane=1.95,shoulder=5.06,divisions=4;

function metres(path) {
  path.push(path[0]);
  const arc=[0];
  for(let i=1;i<path.length;i++)arc.push(arc[i-1]+path[i-1].distanceTo(path[i]));
  return arc;
}

function segment(arc,s) {
  let lo=0,hi=arc.length-1;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(arc[mid]>s)hi=mid;
    else lo=mid;
  }
  return lo;
}

function along(path,arc,s,out) {
  const length=arc.at(-1);
  s=(s%length+length)%length;
  const i=segment(arc,s);
  return out.lerpVectors(path[i],path[i+1],(s-arc[i])/(arc[i+1]-arc[i]));
}

export function createOctoRoute(world) {
  const points=world.index.points, n=points.length-1;
  const knot=(i)=>(i+n)%n;
  // For a Three vehicle looking down local +Z, screen right is local -X.
  const rights=points.slice(0,n).map((_,i)=>{
    const a=points[knot(i-1)],b=points[knot(i+1)];
    return new Vector3(a.z-b.z,0,b.x-a.x).normalize();
  });
  const controls=rights.map((right,i)=>points[i].clone().addScaledVector(right,lane));
  const knots=[],line=[],normals=[],frames=[];
  const total=n*divisions;
  // Periodic cubic B-spline, including across the road's seam.
  for(let i=0;i<n;i++)for(let j=0;j<divisions;j++){
    const t=j/divisions,u=1-t;
    const pt=controls[knot(i-1)].clone().multiplyScalar(u*u*u/6)
      .addScaledVector(controls[i],(4-6*t*t+3*t*t*t)/6)
      .addScaledVector(controls[knot(i+1)],(4-6*u*u+3*u*u*u)/6)
      .addScaledVector(controls[knot(i+2)],t*t*t/6);
    knots.push(pt);
  }
  // Ease the two hairpins over a physical distance. A fixed number of
  // knots would bunch up on the inside and swing the tail out of its lane.
  const pathArc=metres(knots),pt=new Vector3(),temp=new Vector3();
  for(let i=0;i<total;i++){
    pt.copy(knots[i]).multiplyScalar(.25);
    for(const j of [-2,-1,1,2]){
      pt.addScaledVector(along(knots,pathArc,pathArc[i]+j*1.1,temp),Math.abs(j)===2?.125:.25);
    }
    const {point,face}=world.findGround(pt.x,pt.z);
    line.push(point);
    normals.push(face.normal.y<0?face.normal.negate():face.normal);
  }
  const arc=metres(line);
  const length=arc[total];
  const left=new Vector3(),up=new Vector3(),ahead=new Vector3(),basis=new Matrix4();
  // Blend supporting faces over the wheelbase so neither the camber nor
  // the grade jumps on a triangle boundary. The heading spans 4.8 metres.
  for(let i=0;i<total;i++){
    up.set(0,0,0);
    for(let j=-4;j<=4;j++)up.addScaledVector(normals[(i+j+total)%total],5-Math.abs(j));
    up.normalize();
    along(line,arc,arc[i]+2.4,ahead).sub(along(line,arc,arc[i]-2.4,temp));
    left.crossVectors(up,ahead).normalize();
    ahead.crossVectors(left,up);
    frames.push(new Quaternion().setFromRotationMatrix(basis.makeBasis(left,up,ahead)));
  }
  frames.push(frames[0]);

  function sample(s,out={}) {
    s=(s%length+length)%length;
    const lo=segment(arc,s),hi=lo+1;
    const f=(s-arc[lo])/(arc[hi]-arc[lo]);
    (out.position??=new Vector3()).lerpVectors(line[lo],line[hi],f);
    (out.quaternion??=new Quaternion()).slerpQuaternions(frames[lo],frames[hi],f);
    (out.forward??=new Vector3()).set(0,0,1).applyQuaternion(out.quaternion);
    return out;
  }

  // Project a map pin or an airborne rider onto the actual lane in XZ.
  function nearest({x,z}) {
    let s=0,best=Infinity;
    for(let i=0;i<total;i++){
      const a=line[i],b=line[i+1],dx=b.x-a.x,dz=b.z-a.z;
      const u=x-a.x,v=z-a.z,t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)));
      const d=(u-dx*t)**2+(v-dz*t)**2;
      if(d<best){best=d;s=arc[i]+t*(arc[i+1]-arc[i]);}
    }
    return s%length;
  }

  const stops=SINGERS.map(({id,station})=>{
    const i=knot(Math.round(n*station)+pullUp[id]);
    const s=arc[i*divisions];
    const curb=points[i].clone().addScaledVector(rights[i],shoulder);
    return {id,s,point:sample(s).position,drop:world.findGround(curb.x,curb.z).point};
  }).sort((a,b)=>a.s-b.s);
  return {length,sample,nearest,stops};
}
