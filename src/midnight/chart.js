import { Vector3 } from 'three';
import { districtPoint } from '../world/rural-valley.js';

// The pause map uses the same graded 8 m terrain lattice and Overture
// footprints as the playable neighborhood. No network request or BVH scan.
const charts=new WeakMap();
const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const land=[
  [39,53,71], [49,50,75], [58,49,79], [66,51,82],
  [74,53,85], [82,55,87], [89,56,89], [94,57,91],
  [99,60,93], [105,62,95], [110,65,97], [114,69,97],
  [117,73,98], [122,77,99], [127,81,99],
];

// Sample smooth contours with two separable cubic B-spline passes. The
// western and eastern map margins sometimes extend just past the source.
function relief(pos,project,width) {
  let cols=1;
  while(cols<pos.count && pos.getZ(cols)===pos.getZ(0))cols++;
  const rows=pos.count/cols, v=new Vector3();
  const [x0,y0]=project(v.fromBufferAttribute(pos,0));
  const [x1,y1]=project(v.fromBufferAttribute(pos,pos.count-1));
  const raw=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i++)raw[i]=pos.getY(i);
  function stretch(values,size,lines,start,end) {
    const out=new Float32Array(width*lines);
    for(let pixel=0;pixel<width;pixel++){
      const s=clamp((pixel+.5-start)/(end-start))*(size-1);
      const i=Math.floor(s), f=s-i, f2=f*f, f3=f2*f;
      const a=Math.max(0,i-1), b=i, c=Math.min(size-1,i+1), d=Math.min(size-1,i+2);
      const w0=(1-f)**3/6, w1=(4-6*f2+3*f3)/6, w2=(1+3*f+3*f2-3*f3)/6, w3=f3/6;
      // Transpose on write so the next pass reads the other axis.
      for(let line=0,k=0;line<lines;line++,k+=size){
        out[pixel*lines+line]=values[k+a]*w0+values[k+b]*w1+values[k+c]*w2+values[k+d]*w3;
      }
    }
    return out;
  }
  return stretch(stretch(raw,cols,rows,x0,x1),rows,width,y0,y1);
}

// Plum ink in eight-metre bands, with a north-west light and a small
// halftone screen in the lee of each ridge. Coastlines fade into blue ink.
function print(c,h,w) {
  const img=c.createImageData(w,w), rgba=img.data;
  let grain=18473;
  for(let y=0,i=0;y<w;y++)for(let x=0;x<w;x++,i++){
    const dx=.5*(h[x<w-1 ? i+1 : i]-h[x ? i-1 : i]);
    const dy=.5*(h[y<w-1 ? i+w : i]-h[y ? i-w : i]);
    const slope=Math.sqrt(dx*dx+dy*dy);
    const light=(dx+dy)/(slope+.45);
    const band=Math.max(0,Math.floor(h[i]/8));
    const step=h[i]-8*band;
    const contour=Math.min(step,8-step)/(slope+.001);
    const distance=(h[i]-.68)/(slope+.018);
    const dry=clamp(distance+.5);
    const surf=clamp(1.65-Math.abs(distance));
    const tideline=clamp(1.4-Math.abs(distance+5.8))*.53;
    const edge=clamp(1.68-contour)*clamp(slope*6);
    const dot=((x+y)%8-4)**2+((x-y+w*8)%8-4)**2;
    grain=(Math.imul(grain,1664525)+1013904223)>>>0;
    const paper=(grain>>>28)*.36-2.7;
    const shade=light*11+edge*14-(dot<3 ? 8 : 0)*clamp(.55-light);
    const color=land[Math.min(land.length-1,band)];
    const sea=clamp(1+distance/30);
    const foam=surf+tideline;
    rgba[i*4]=paper+dry*(color[0]+shade)+(1-dry)*(21+5*sea)+foam*39;
    rgba[i*4+1]=paper+dry*(color[1]+shade*.86)+(1-dry)*(51+23*sea)+foam*53;
    rgba[i*4+2]=paper+dry*(color[2]+shade*.94)+(1-dry)*(78+22*sea)+foam*48;
    rgba[i*4+3]=255;
  }
  c.putImageData(img,0,0);
}

function roofs(c,world,project) {
  const source=world.group.getObjectByName('Detected source footprints · assumed low-rise heights');
  if(!source)return;
  const {position,normal}=source.geometry.attributes;
  const v=new Vector3(), path=new Path2D();
  const vertex=i=>project(v.fromBufferAttribute(position,i));
  // Only the upward cap of each extruded polygon. The nonzero fill joins
  // adjacent triangles while preserving the openings in the original roofs.
  for(let i=0;i<position.count;i+=3) {
    if(normal.getY(i)<.9)continue;
    path.moveTo(...vertex(i)); path.lineTo(...vertex(i+1)); path.lineTo(...vertex(i+2)); path.closePath();
  }
  for(const shop of world.placements) {
    const [width,depth]=shop.footprint, cos=Math.cos(shop.angle), sin=Math.sin(shop.angle);
    for(const [i,[sx,sz]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()) {
      const x=sx*width/2, z=sz*depth/2;
      const point=project(v.set(shop.x+x*cos+z*sin,shop.y,shop.z+z*cos-x*sin));
      if(i)path.lineTo(...point);else path.moveTo(...point);
    }
    path.closePath();
  }
  c.save();
  c.translate(1.6,2.2);
  c.fillStyle='#251935'; c.fill(path);
  c.translate(-2.3,-3.1);
  c.fillStyle='#d69b91'; c.fill(path);
  c.translate(.7,.9);
  c.fillStyle='#996a78'; c.fill(path);
  c.restore();
}

function waves(c,h,w) {
  c.lineCap='round';
  const crest=w>=360 && [0,1,2].every(i=>
    h[Math.round(w*.907)*w+Math.round(w*(.84+i*.068))]<.18);
  for(let j=0;j<12;j++) {
    const y=w-5-j*11;
    if(y<0)break;
    for(let x=11+((j*17)%54);x<w-33;x+=54) {
      if(h[y*w+x]>.35 || h[y*w+x+32]>.35 || (crest && x>w*.795 && y>w*.9))continue;
      c.beginPath();c.moveTo(x,y);
      const count=(x+j)%4===0 ? 2 : 3;
      for(let k=0;k<count;k++) c.quadraticCurveTo(x+5+k*10,y+5,x+10+k*10,y);
      c.strokeStyle=j%3 ? '#6acbcc52' : '#9ce4dc7a'; c.lineWidth=1.6;c.stroke();
    }
  }
  if(!crest)return;
  c.save();c.scale(w/660,w/660);c.translate(544,595);
  c.lineJoin='round';
  // A curling crest in the open water of the eastern cove.
  const sea=new Path2D('M-1 51 C31 47 31 12 62 11 Q83 10 85 28 Q74 16 62 29 Q56 36 69 38 Q86 39 100 28 Q97 43 82 49 Q69 56 47 51 Q32 49 19 53 Z');
  c.fillStyle='#267287';c.fill(sea);
  c.strokeStyle='#72c8ca';c.lineWidth=2.2;
  c.stroke(new Path2D('M-1 51 C31 47 31 12 62 11 Q83 10 85 28 Q74 16 62 29 Q56 36 69 38 Q86 39 100 28'));
  c.lineWidth=1.7;c.strokeStyle='#173658';
  c.stroke(new Path2D('M16 50 C36 45 44 11 70 16 M29 49 C36 45 48 29 52 27 Q41 45 75 46 M43 47 Q64 56 88 45'));
  c.strokeStyle='#77c8c8';c.lineWidth=1.9;
  c.stroke(new Path2D('M11 39 Q24 36 32 23 M24 59 Q38 55 51 59 T87 56 M66 43 Q89 44 97 37'));
  c.fillStyle='#92d7ce';
  for(const [x,y,r] of [[42,10,2.5],[55,4,1.6],[92,19,2.2],[99,12,1.6]]) {
    c.beginPath();c.arc(x,y,r,0,tau);c.fill();
  }
  c.restore();
}

// A little compass on the north-west ridge. No lettering or location dots
// to compete with the real singer, shop and delivery markers.
function compass(c,w) {
  c.save();c.scale(w/660,w/660);c.translate(68,69);
  const circle=r=>{c.beginPath();c.arc(0,0,r,0,tau);};
  circle(44);c.fillStyle='#251c3e88';c.fill();
  c.strokeStyle='#f2bb9e98';c.lineWidth=1.8; c.stroke();
  c.strokeStyle='#f5ccacf0';c.lineWidth=1.6;
  c.beginPath();
  for(let i=0;i<32;i++) {
    const a=i*tau/32, r=i%4 ? 38 : 34;
    c.moveTo(Math.sin(a)*r,Math.cos(a)*r);c.lineTo(Math.sin(a)*40,Math.cos(a)*40);
  }
  c.stroke();
  for(let i=0;i<4;i++) {
    const length=i===0 ? 36 : i===2 ? 27 : 22;
    c.beginPath(); c.moveTo(0,-length); c.lineTo(7,-6); c.lineTo(0,0); c.lineTo(-7,-6);c.closePath();
    c.fillStyle=!i ? '#ffb573' : '#cfacaf';c.fill();
    c.beginPath();c.moveTo(0,-length);c.lineTo(7,-6);c.lineTo(0,0);c.closePath();
    c.fillStyle=!i ? '#fff1c1' : '#906182';c.fill();
    c.rotate(tau/4);
  }
  c.restore();
}

function makeChart(world,width,project,local=false) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=width;
  const c=canvas.getContext('2d');
  const terrain=world.group.getObjectByName('Copernicus crop with explicit road/forecourt bench edits');
  if(terrain) {
    const elevations=relief(terrain.geometry.attributes.position,project,width);
    print(c,elevations,width);
    if(!local)waves(c,elevations,width);
  } else {
    c.fillStyle='#322544';c.fillRect(0,0,width,width);
  }
  if(local) {
    // Distinguish both paved aprons from the steep ground beside the road.
    for(const d of world.districts) {
      c.beginPath();
      for(let i=-20;i<=20;i++) {
        const t=i/20;
        const point=project(districtPoint(d,t*d.halfLength,5+(d.depth-5)*(1-t*t)**2));
        if(i===-20)c.moveTo(...point);else c.lineTo(...point);
      }
      c.closePath();
      c.fillStyle='#a57881';c.fill();
    }
  }
  roofs(c,world,project);
  if(local)return canvas;
  c.beginPath();
  world.index.points.forEach((point,i)=>{
    if(i)c.lineTo(...project(point));else c.moveTo(...project(point));
  });
  c.lineCap='round';c.lineJoin='round';
  c.lineWidth=22;c.strokeStyle='#1c122e92';c.stroke();
  compass(c,width);
  return canvas;
}

// One ink print under the rotating radar. The crisp road, active route and
// player arrow remain in screen space, just like on the larger paper map.
export function createRadarBase(world,center,span) {
  const width=816;
  const unit=width/(span+96);
  const point=v=>[width/2+(v.x-center.x)*unit,width/2+(v.z-center.z)*unit];
  const sheet=makeChart(world,width,point,true);
  return (c,origin,heading,scale)=>{
    const w=c.canvas.width, [x,y]=point(origin);
    c.fillStyle='#241c36';c.fillRect(0,0,w,w);
    c.save();
    c.translate(w/2,w/2);c.rotate(-heading);c.scale(scale/unit,scale/unit);
    c.globalAlpha=.78;
    c.drawImage(sheet,-x,-y);
    c.restore();
  };
}

// Reopening the map or switching languages reuses the same print. Markers,
// shop labels, road and the courier are painted afresh by guide.js.
export function drawChart(c,{width,world,project,full}) {
  if(!full)return;
  const [x,y]=project(world.index.points[0]);
  let sheet=charts.get(world);
  if(!sheet || sheet.width!==width || sheet.x!==x || sheet.y!==y) {
    sheet={width,x,y,canvas:makeChart(world,width,project)};
    charts.set(world,sheet);
  }
  c.drawImage(sheet.canvas,0,0);
}
