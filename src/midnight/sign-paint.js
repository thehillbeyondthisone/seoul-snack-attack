import * as THREE from 'three';
import {sticker} from './characters.js';

// An enamel sign, its serving-window strip and the three paint islands in
// the existing pocha atlas. Stock lettering always stays available unedited.
export const SIGNS=[
  // stamp      lettering        call sign            cab        skirt       roof         ink        foil
  ['house',  '서울 야식',      'Night Shift',       '#bf7626','#85b518','#b72b77','#123a32','#e3a000'],
  ['milk',   '새벽 우유',      'First Light Dairy', '#ffe59b','#13c3ab','#ff8595','#174951','#ffc441'],
  ['fish',   '붕어빵 라디오',  'Red Bean Radio',    '#2283ca','#ff8842','#ffc54f','#112c59','#ff9849'],
  ['mandu',  '구름 만두',      'Cloud Kitchen',     '#91ebd7','#fdf1d6','#2886cf','#1f5670','#9ef5d6'],
  ['kimchi', '김치 연구소',    'Fermentation Lab',  '#e83a30','#2e6945','#86ca64','#422034','#ffce54'],
  ['cake',   '불꽃 떡볶이',    'Hotline 24',        '#fc5b91','#7b2863','#ff743b','#802044','#ffcc50'],
  ['roll',   '김밥 특급',      'Gimbap Express',    '#152347','#51dfe5','#ec4471','#14132f','#70fcea'],
  ['star',   '보름달 방송국',  'Full Moon FM',      '#8040bd','#ffbd3c','#5efad8','#391854','#ffdc67'],
].map(([id,name,call,body,skirt,roof,ink,foil],i)=>({id,name,call,body,skirt,roof,ink,foil,
  icon:id==='house'?'cake':id==='star'?'moon':id,number:i===7?'00':String(i).padStart(2,'0')}));
const paper='#fff1cf';

function canvas(w,h) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  return c.getContext('2d');
}
function copyMap(original,c) {
  const texture=new THREE.CanvasTexture(c.canvas);
  for(const key of ['flipY','colorSpace','anisotropy','minFilter','magFilter','wrapS','wrapT'])texture[key]=original[key];
  return texture;
}

// Cache pixel indices once. Atlas chips have flat, exact sRGB triplets.
// Replacing only these three leaves cab glass, chrome, tyres and the white
// rice on the sign untouched. Never change the shared GLB texture in place.
function enamel(material) {
  const original=material.map,{width,height}=original.image;
  const c=canvas(width,height);
  c.drawImage(original.image,0,0);
  const image=c.getImageData(0,0,width,height),p=image.data,texture=copyMap(original,c);
  const chips=new Map([[0xbf7626,[]],[0x85b518,[]],[0xb72b77,[]]]);
  for(let i=0;i<p.length;i+=4)chips.get((p[i]<<16)|(p[i+1]<<8)|p[i+2])?.push(i);
  return sign=>{
    if(sign.id==='house'){material.map=original;return;}
    let index=0;
    const colors=[sign.body,sign.skirt,sign.roof];
    for(const indices of chips.values()) {
      const rgb=parseInt(colors[index++].slice(1),16);
      for(const i of indices){p[i]=rgb>>16;p[i+1]=(rgb>>8)&255;p[i+2]=rgb&255;}
    }
    c.putImageData(image,0,0);
    texture.needsUpdate=true;
    material.map=texture;
  };
}

function border(c,sign) {
  const {ink,foil,id}=sign;
  c.fillStyle=ink;c.fillRect(0,0,2048,512);
  c.strokeStyle=paper;c.lineWidth=6;c.strokeRect(26,26,1996,460);
  c.fillStyle=foil;
  // Three hand-painted pinstripes, scallops, a racing flag or steam curls.
  c.save();c.beginPath();c.rect(32,395,1984,84);c.clip();
  if(id==='roll') {
    for(let x=31;x<2030;x+=84) {c.fillRect(x,395,42,42);c.fillRect(x+42,437,42,42);}
  }else if(id==='fish'||id==='mandu') {
    c.strokeStyle=foil;c.lineWidth=14;
    for(let y=474;y<562;y+=41)for(let x=0;x<2160;x+=160){
      c.beginPath();c.arc(x,y,80,Math.PI,2*Math.PI);c.stroke();
    }
  }else if(id==='star'||id==='milk'){
    for(let x=48;x<2030;x+=112){
      c.beginPath();c.moveTo(x+42,395);c.lineTo(x+50,425);c.lineTo(x+84,436);c.lineTo(x+50,447);
      c.lineTo(x+42,479);c.lineTo(x+34,447);c.lineTo(x,436);c.lineTo(x+34,425);c.fill();
    }
  }else{
    c.transform(1,0,-.8,1,0,0);
    for(let x=240;x<2530;x+=150)c.fillRect(x,395,87,84);
  }
  c.restore();
}
function lettering(c,sign,strip,image) {
  const {name,call,foil,ink,number}=sign;
  c.fillStyle=ink;c.fillRect(0,0,2048,512);
  c.textAlign='center';c.textBaseline='middle';
  if(strip) {
    c.strokeStyle=foil;c.lineWidth=22;c.strokeRect(14,14,2020,484);
    c.fillStyle=paper;c.font='900 213px "Arial Black", sans-serif';
    c.fillText(call.toUpperCase(),1024,273,1890);return;
  }
  border(c,sign);
  c.fillStyle=foil;
  c.beginPath();c.arc(233,211,162,0,Math.PI*2);c.fill();
  if(image)c.drawImage(image,40,18,386,386);
  c.fillStyle=paper;c.font='900 216px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  c.fillText(name,1018,155,1155);
  c.fillStyle=foil;c.font='900 76px "Arial Black", sans-serif';
  c.fillText(call.toUpperCase(),1018,325,1120);
  c.strokeStyle=foil;c.lineWidth=9;c.beginPath();c.moveTo(1635,70);c.lineTo(1635,350);c.stroke();
  c.font='900 211px "Arial Black",sans-serif';c.fillText(number,1822,172,308);
  c.fillStyle=paper;c.font='900 48px "Malgun Gothic",sans-serif';c.fillText('목 포 야 식',1822,318);
}

export function createSignPaint(truck) {
  const graphics=truck.makeover.graphics;
  let atlas;
  truck.body.traverse(o=>{if(o.material?.name==='Atlas_night_shift')atlas=o.material;});
  const plates=new Map(),icons=new Map();
  graphics.traverse(o=>{
    // The festival adds a separate, unlit registration plate under the
    // sign. Its number and the lamp lenses must stay readable in all wraps.
    if(o.material?.isMeshStandardMaterial && o.material.map && !plates.has(o.material))plates.set(o.material,
      {original:o.material.map,strip:o.geometry.type==='BoxGeometry'});
  });
  let repaint,current;
  const draw=sign=>{
    const stock=sign.id==='house';
    if(!stock && !repaint)repaint=enamel(atlas);
    repaint?.(sign);
    for(const [material,p] of plates) {
      if(stock){material.map=material.emissiveMap=p.original;continue;}
      if(!p.c) {
        p.c=canvas(2048,512);
        p.texture=copyMap(p.original,p.c);
      }
      const image=icons.get(sign.icon);
      lettering(p.c,sign,p.strip,image?.naturalWidth?image:null);
      material.map=material.emissiveMap=p.texture;p.texture.needsUpdate=true;
    }
  };
  return id=>{
    if(id===current)return;
    current=id;
    const sign=SIGNS.find(s=>s.id===id)||SIGNS[0];
    if(id!=='house' && !icons.has(sign.icon)){
      const image=new Image();icons.set(sign.icon,image);
      // Fast browsing can change selection before a sticker finishes decoding.
      image.onload=()=>{if(current===id)draw(sign);};
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(sticker(sign.icon,true));
    }
    draw(sign);
  };
}
