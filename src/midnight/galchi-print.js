import {CanvasTexture,SRGBColorSpace} from 'three';

// One print run for the fascia boards, double-faced box signs and menus.
// Pixel rectangles are shared by the artist and the street mesh.
export const board=i=>[(i%2)*1024,Math.floor(i/2)*192,1024,192];
export const blade=i=>[144*i,1344,144,384];
export const ticket=i=>[144*i,1728,144,208];
export const marquee=[0,1936,1024,112];
export function printMarket(site){
  const paper=document.createElement('canvas');
  paper.width=paper.height=2048;
  const c=paper.getContext('2d'),ink='#1a1436',milk='#fff3cb',yellow='#ffdf58',cyan='#5cfff7';
  function rect(x,y,w,h,color){
    c.fillStyle=color;c.fillRect(x,y,w,h);
  }
  function dot(x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,6.284);c.fill();
  }
  function type(s,x,y,h,max,color,outline=0){
    c.font='1000 '+h+'px "Malgun Gothic", sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    if(outline){c.strokeStyle=ink;c.lineWidth=outline;c.strokeText(s,x,y,max);}
    c.fillStyle=color;c.fillText(s,x,y,max);
  }
  function fish(x,y,fill){
    c.save();c.translate(x,y);
    c.fillStyle=fill;
    c.fill(new Path2D('M-74 0 Q-20 -75 42 -9 L73 -31 L67 0 L74 32 L42 10 Q-17 68 -74 0'));
    c.fillStyle=ink;
    c.fill(new Path2D('M-16 -24 Q-3 0 -19 25 Q5 3 -16 -24 M0 0 L19 -9 L13 9'));
    dot(-38,-5,10,ink);dot(-41,-8,4,milk);c.restore();
  }
  function panel(r,fn){
    c.save();c.translate(r[0],r[1]);c.beginPath();c.rect(0,0,r[2],r[3]);c.clip();fn();c.restore();
  }
  for(const {i,color,name,blade:word} of site){
    const paper=i%3===1,night=i%3===0,fg=paper?ink:milk;
    panel(board(i),()=>{
      rect(0,0,1024,192,night?ink:paper?milk:color);
      for(const y of [9,175])rect(10,y,1004,7,night?color:paper?color:yellow);
      if(night){
        c.shadowColor=color;c.shadowBlur=22;
        for(let j=0;j<2;j++)type(name,584,105,121,696,color);
      }
      if(paper)c.transform(1,0,-.1,1,6,0);
      type(name,580,104,120,690,fg,night?0:5);
      dot(125,96,72,paper?color:ink);
      fish(123,96,night?cyan:yellow);
      type('목포',966,73,27,61,fg);
      type(String(i+1).padStart(2,'0'),966,119,44,61,fg);
      for(let j=0;j<3;j++)rect(18,57+j*30,30,9,fg);
    });
    panel(blade(i),()=>{
      rect(0,0,144,384,ink);rect(6,6,132,372,i%2?color:cyan);rect(11,11,122,362,i%2?milk:ink);
      const tint=i%2?ink:i%4?yellow:'#ffafd9';
      for(let j=0;j<word.length;j++){
        const y=27+292*(j+.5)/word.length;
        if(i%2===0){c.shadowColor=color;c.shadowBlur=15;}
        type(word[j],72,y,word.length===2?104:84,109,tint);
      }
      for(const x of [45,72,99])dot(x,343,8,color);
    });
    panel(ticket(i),()=>{
      rect(0,0,144,208,i%2?milk:yellow);
      type(word,72,53,50,130,ink);
      rect(9,89,126,6,color);
      type(['영업중','포장','특가','24시'][i%4],72,148,53,130,'#cc1434');
    });
  }
  panel(marquee,()=>{
    rect(0,0,1024,112,ink);
    for(let x=9;x<1024;x+=24)for(const y of [7,105])dot(x,y,4,yellow);
    fish(96,56,cyan);fish(929,56,'#ff99b8');
    type('목 포   은 갈 치   야 시 장',512,61,71,634,milk);
  });
  const tex=new CanvasTexture(paper);
  tex.colorSpace=SRGBColorSpace;tex.anisotropy=4;
  return tex;
}
