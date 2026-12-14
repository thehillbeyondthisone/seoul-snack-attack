import {BoxGeometry,BufferGeometry,Float32BufferAttribute,CylinderGeometry} from 'three';

// Surveyed west of the bend at q115. The front points towards +X, with
// the foundation buried to keep the tiled walls solid across the slope.
export const BATH = Object.freeze({x:-340.5, y:3.045, z:400, width:16, depth:11});
export const FIELD = Object.freeze({x:-305, z:400, halfX:24, halfZ:22.5});
export const PLUNGE = Object.freeze({x:-324, z:400, radius:5.5});
export const TURN = Object.freeze({q:115, x:-208.16, z:400.08});

export function bathColliders() {
  const {x,y,z,width,depth}=BATH;
  // A pop jump can land here. Match the exported hip roof, chimney,
  // towel medallion and the two short vents, even in low graphics.
  const eaves=6.06, ridge=8.05;
  const a=[-5.37,eaves,-7.95],b=[-5.37,eaves,7.95],
    c=[5.27,eaves,7.95],d=[5.27,eaves,-7.95];
  const lo=[-.05,ridge,-5.56], hi=[-.05,ridge,5.56];
  const roof=new BufferGeometry().setAttribute('position',new Float32BufferAttribute(
    [a,b,hi,a,hi,lo,b,c,hi,c,d,lo,c,lo,hi,d,a,lo].flat(),3));
  return [
    new BoxGeometry(depth,eaves+2,width).translate(x,y+eaves/2-1,z),
    roof.translate(x,y,z),
    new CylinderGeometry(1,1.3,8.2,12).translate(x-1.56,y+10.1,z+5.63),
    new CylinderGeometry(2.35,2.35,1.55,16).rotateZ(Math.PI/2).translate(x+4.475,y+8.43,z),
    ...[-1,1].map(side=>new CylinderGeometry(1.04,1.04,1.3,10).rotateZ(Math.PI/2)
      .translate(x+4.43,y+8.37,z+side*2.91)),
    ...[[-1.67,-4.48],[-2.09,-5.51]].map(([dx,dz])=>
      new CylinderGeometry(.47,.48,1.63,8).translate(x+dx,y+7.815,z+dz)),
  ];
}
