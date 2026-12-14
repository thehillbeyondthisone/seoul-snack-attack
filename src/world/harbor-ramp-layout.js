import { HARBOR_PLACEMENTS } from './harbor-layout.js';

// Bind the toy to the authored quay workshop, rather than a second world pose.
export function harborRampLayout() {
  const lot = HARBOR_PLACEMENTS.find(p => p.key === 'quay-workshop');
  const x=lot.x,z=lot.z-11,y=lot.y+.055;
  return {id:'harbor-loading-ramp',workshopId:lot.key,origin:[x,y,z],
    approach:[x-23,z],takeoff:[x,z],landing:{minX:x+4,maxX:x+18,z,width:4.8},
    apron:{minX:x-20,maxX:x+20,minZ:z-4.2,maxZ:z+3.2,y},
    bypass:{z:z-10,width:12},targetKmh:[35,45]};
}

export function openHarborRampApron(g,path,ramp) {
  const kept=[],index=g.index.array,{minX,maxX}=ramp.apron;
  // Junction cuts may already have removed quads. Recover each retained
  // quad's path segment from its vertex index, not its current list offset.
  for(let i=0;i<index.length;i+=6) {
    const segment=Math.floor(index[i]/2),next=(segment+1)%path.length;
    const inOpening=p=>Math.abs(p[1]-ramp.bypass.z)<1 && p[0]>=minX-2 && p[0]<=maxX+2;
    if(inOpening(path[segment])||inOpening(path[next]))continue;
    kept.push(...index.slice(i,i+6));
  }
  g.setIndex(kept);g.computeVertexNormals();return g;
}

export function harborRampGroundHeight(x,z,height,ramp) {
  const a=ramp.apron;
  const d=Math.max(a.minX-x,x-a.maxX,a.minZ-z,z-a.maxZ,0);
  const w=Math.max(0,1-d/2);
  // Coarse terrain is benched below the flush loading apron and its edge.
  return height+(Math.min(height,a.y-.10)-height)*w;
}
