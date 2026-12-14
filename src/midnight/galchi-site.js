import {BoxGeometry,Vector3} from 'three';

// The fish auction backs onto the hill. Leave gaps between the smaller
// seaward stalls for the tide, and the two ends free for the beach trails.
const fronts=[
  [15,1,'항구상회','건어물','#ed484f',8.4],
  [20,1,'목포어묵','어묵','#ff932f',5.6],
  [25,1,'야옹수산','활어회','#00b6cc',10.2],
  [30,1,'은갈치 나이트','나이트','#f33772',7.8],
  [35,1,'달빛다방','다방','#8450e6',9.2],
  [40,1,'춤추는 낙지','낙지','#eb3a39',6.2],
  [45,1,'만선횟집','회센터','#008ebf',8.5],
  [50,1,'고양이 이발관','이발','#f05b46',10.4],
  [55,1,'막차분식','분식','#ff9237',5.6],
  [21,-1,'바다포차','포차','#fb444c',5.6],
  [27,-1,'팔팔새우','새우','#048d9d',5.6],
  [39,-1,'왕튀김','튀김','#ff8b26',5.6],
  [45,-1,'형제수산','꽃게','#366ed3',5.6],
  [51,-1,'해풍상회','김','#e4305c',5.6],
];

export function galchiSite(points) {
  return fronts.map(([k,side,name,blade,color,h],i)=>{
    const [x,y,z]=points[k];
    const a=points[k-1],b=points[k+1];
    const yaw=Math.atan2((b[2]-a[2])*side,(a[0]-b[0])*side);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    function at(u,v,w){
      return new Vector3(x+c*u+s*(w-8.85),y-.23+v,z-s*u+c*(w-8.85));
    }
    return {at,k,i,h,yaw,name,blade,color,side};
  });
}

export function galchiColliders(site){
  const parts=[];
  for(const {at,yaw,h,k} of site) {
    function solid(x,y,z,w,b,d,pitch=0){
      const p=at(x,y,z);
      parts.push(new BoxGeometry(w,b,d).rotateX(pitch).rotateY(yaw).translate(p.x,p.y,p.z));
    }
    solid(0,h/2-.75,-3,8.8,h+1.5,6);
    solid(0,-.06,1.16,8.46,2.42,2.32);
    solid(0,3.54,1.44,8.94,.17,3.14,.10);
    solid(0,4.53,.19,8.74,1.59,.38);
    solid(-3.83,5.9,1.36,.37,3.76,1.4);
    if(h>7)solid(2,h+1.34,-2,2.11,2.68,2.11);
    if(k===30)solid(0,h+1.05,-.16,11.2,1.36,.26);
  }
  return parts;
}
