import { HARBOR_PLACEMENTS } from './harbor-layout.js';

export function harborCourtyardLayout() {
  const shop=HARBOR_PLACEMENTS.find(p=>p.key==='harbor-dumpling');
  const origin=[shop.x-10,shop.y+.285,shop.z-1.6];
  const at=([x,y,z])=>[origin[0]+x,origin[1]+y,origin[2]+z];
  const rampStart=[-2.5,-1.64,-14];
  const route=[rampStart,[-2.5,0,-6.8],[-2.5,0,-5.4],[0,0,-4.5],[.8,0,-1.2],[2,0,1.5],[3,0,4.7],[3,0,7.7],[5.8,0,7.7],[7.5,.04,7.1]].map(at);
  return {id:'harbor-courtyard',name:"Cat’s Cut",shopId:shop.key,origin,route,
    gates:[at([-2.5,0,-6.5]),at([3,0,7])],gateWidth:1.35,gateHeight:2.2,
    checkpoints:[at([-2.5,0,-6.5]),at([.8,0,-1.2]),at([3,0,7])],
    cat:at([-.45,1.12,1]),petPoint:at([.35,0,1]),toastWindow:at([-3.2,0,-1.9]),
    bounds:{min:at([-5.2,-1.8,-14.8]),max:at([6.5,3.6,8.6])},
    discoveryBounds:{min:at([-5.8,-2,-15]),max:at([8,2,9])},
    parking:[shop.x,shop.y+.85,70],
  };
}

export function courtyardGroundHeight(x,z,height,layout) {
  const [ox,oy,oz]=layout.origin,lx=x-ox,lz=z-oz;
  const d=Math.max(-5.5-lx,lx-5.5,-6.8-lz,lz-7.4,0);
  let ceiling=oy-.16,w=Math.max(0,1-d/1.5);
  if(lz< -6.5&&lz>=-13.5&&Math.abs(lx+2.5)<2) {
    const rampY=oy-1.45+Math.max(0,Math.min(1,(lz+12.5)/6))*1.45;
    ceiling=Math.min(ceiling,rampY-.15);w=1;
  }
  return height+(Math.min(height,ceiling)-height)*w;
}
