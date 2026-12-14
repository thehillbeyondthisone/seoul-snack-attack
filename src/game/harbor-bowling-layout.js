// Relative to the existing quay court; no road or delivery-door placements.
export function harborBowlingLayout(court) {
  const x=court.x,z=court.z-2;
  return {
    courtId:court.id,groundY:court.y+.275,center:[x,z],
    foulX:x-1.3,halfWidth:2.6,launchMinX:x-6,launchMaxX:x-.6,
    resetPoint:[x-4.5,court.z+3.5],signSize:[1.4,1.49,.68],
    camera:{position:[x-7,court.y+5,court.z-8],target:[x+1,court.y+.6,z]},
    pins:[[2,0],[2.72,-.46],[2.72,.46],[3.44,-.92],[3.44,0],[3.44,.92]]
      .map(([dx,dz],i)=>({id:`pin-${i+1}`,key:'harbor-bowling:pin',point:[x+dx,z+dz]})),
    crates:[[-3.1,-1.05],[-3.1,1.05]].map(([dx,dz],i)=>({id:`crate-${i+1}`,key:'harbor-bowling:crate',point:[x+dx,z+dz]})),
    looseProps:[{key:'street:0',point:[x-8,court.z+5]},{key:'street:2',point:[x-3,court.z+5]},{key:'street:13',point:[x+7,court.z+5]}],
  };
}

export function isBowlingLaunch(layout,point) {
  return point && point.x>=layout.launchMinX && point.x<=layout.launchMaxX
    && Math.abs(point.z-layout.center[1])<=layout.halfWidth
    && Math.abs(point.y-layout.groundY)<1;
}
