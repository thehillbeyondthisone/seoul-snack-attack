import {Vector3} from 'three';

// Only compose when the shutter opens or Reset is pressed. A clear ray to
// the center can still leave a pole between the lens and the courier's face.
// Sample a fan to cover the subject, then let the player orbit freely.
export function portraitAngle(world,target,yaw,pitch,range,wide) {
  const eye=new Vector3(),ray=new Vector3();
  const half=wide?2.38:.54, span=wide?1.37:.54;
  const clearance=wide?.16:.1;
  const divisions=wide?26:8;
  let best=yaw,limit=Infinity;
  const angles=[0,.19,-.19,.38,-.38,.57,-.57,.78,-.78,1.12,-1.12,1.66,-1.66,2.18,-2.18,Math.PI];
  for(const shift of angles){
    const a=yaw+shift;
    const dx=Math.cos(a)*half, dz=-Math.sin(a)*half;
    eye.setFromSphericalCoords(range,Math.PI/2-pitch,a).add(target);
    // Thin utility poles are vertical. Sample across the width first.
    let score=0;
    for(let i=0;i<=divisions;i++){
      const x=(i%2?-1:1)*Math.ceil(i/2)*2/divisions;
      ray.copy(target).sub(eye);
      ray.x+=dx*x;ray.z+=dz*x;
      const length=ray.length();
      if(world.raycast(eye,ray.multiplyScalar(1/length),length+clearance))score+=Math.abs(x)<.46?4:1;
      if(score>=limit)break;
    }
    if(score<limit){
      for(const y of [-span,span]){
        ray.copy(target).sub(eye);ray.y+=y;
        const length=ray.length();
        if(world.raycast(eye,ray.multiplyScalar(1/length),length+clearance))score+=3;
      }
      if(score===0)return a;
      if(score<limit){best=a;limit=score;}
    }
  }
  return best;
}
