import * as THREE from 'three';

// A traveling pair of race pennants, one road print and one burst of paper.
// All graphics are drawn here. The clear middle belongs to the singer.
const ink='#211832', rice='#fff4d6', yellow='#ffde48', mint='#62f3cd', coral='#ff695e';
const palette=[coral,yellow,mint,'#67b7ff',rice];
const {smoothstep}=THREE.MathUtils;

function print(w,h,draw){
  const page=document.createElement('canvas');
  page.width=w;page.height=h;
  draw(page.getContext('2d'));
  const image=new THREE.CanvasTexture(page);
  image.colorSpace=THREE.SRGBColorSpace;
  return image;
}

function graphics(ko,en,colour){
  const pennant=print(232,640,c=>{
    function shape(fill,outline,path){
      c.fillStyle=fill;c.strokeStyle=ink;c.lineWidth=outline;
      c.fill(path);if(outline)c.stroke(path);
    }
    const disc=(x,y,r,fill,width=0)=>{
      const path=new Path2D();path.arc(x,y,r,0,Math.PI*2);shape(fill,width,path);
    };
    c.lineJoin='round';
    // Five strips of festival cloth, a checkered sash and a lucky end slice.
    for(const [i,fill] of palette.entries()){
      const x=21+i*38,y=583+Math.sin(i*2)*22;
      shape(fill,6,new Path2D('M'+x+' 495v'+(y-495)+'l19 23 19-23V495Z'));
    }
    shape(colour,12,new Path2D('M20 120Q116 80 212 120V528H20Z'));
    c.fillStyle=rice;c.fillRect(27,460,178,60);
    c.fillStyle=ink;
    for(let i=0;i<6;i++)c.fillRect(26+i*30,460+(i%2)*30,30,30);
    c.font='900 136px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.lineWidth=4;c.strokeStyle=ink;
    for(let i=0;i<2;i++){
      c.strokeText(ko[i],116,237+i*135,150);c.fillText(ko[i],116,237+i*135,150);
    }
    c.textBaseline='alphabetic';
    disc(116,97,88,ink);disc(116,97,75,rice);
    c.save();c.translate(116,90);c.rotate(-.2);
    for(const [x,y,fill] of [[-35,-25,yellow],[4,-28,coral],[-14,-1,'#61b669']]){
      c.fillStyle=fill;c.fillRect(x,y,32,28);
    }
    disc(-40,4,7,ink);disc(40,4,7,ink);
    c.restore();
    shape(ink,8,new Path2D('M10 103H222L211 169H21Z'));
    c.fillStyle=rice;c.font='900 63px Impact,"Arial Black",sans-serif';
    c.fillText(en,116,161,179);
  });
  const tape=print(512,96,c=>{
    c.fillStyle=ink;c.fillRect(0,0,512,96);
    for(const y of [4,82]){c.fillStyle=colour;c.fillRect(0,y,512,10);}
    for(let i=0;i<16;i++){
      c.fillStyle=i%4<2?rice:colour;c.fillRect(i*32,16+(i%2)*32,32,32);
    }
  });
  tape.anisotropy=4;
  return {pennant,tape};
}

// Follow the asphalt either side of the gate, including the bank at singer 5.
function roadLine(world,site){
  const {points}=world.index,i=Math.round(site.station*(points.length-1));
  const forward=points[i+1].clone().sub(points[i-1]).setY(0).normalize();
  const side=new THREE.Vector3(forward.z,0,-forward.x);
  const plane=new THREE.PlaneGeometry(8,1.5,8,2).rotateX(-Math.PI/2);
  const p=plane.attributes.position;
  const point=site.point.clone();
  for(let j=0;j<p.count;j++){
    point.copy(site.point).addScaledVector(side,p.getX(j)).addScaledVector(forward,p.getZ(j));
    const hit=world.findGround(point.x,point.z);
    p.setY(j,(hit?hit.point.y-site.point.y:0)+.036);
  }
  return {plane,heading:Math.atan2(forward.x,forward.z)};
}

function paper(group){
  const count=44;
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(.13,.28),
    new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false}),count);
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const bits=Array.from({length:count},(_,i)=>{
    mesh.setColorAt(i,new THREE.Color(palette[i%palette.length]));
    return {side:i%2?1:-1,phase:(i*.618)%1,height:3.8+2.8*Math.sin(i*4.1),speed:3+i%10};
  });
  group.add(mesh);
  const bit=new THREE.Object3D();
  return (age,dir,power)=>{
    mesh.visible=power>0 && age<1.72;
    if(!mesh.visible)return;
    for(const [i,b] of bits.entries()){
      const t=Math.max(0,age-b.phase*.18);
      bit.position.set(b.side*(4.15+t*(1-b.phase*5)),1.25+t*(b.height+3-6.4*t),dir*t*b.speed);
      bit.rotation.set(t*b.speed,i+4*t,i+t*3);
      bit.scale.setScalar(t>0 && bit.position.y>0?power*(1-smoothstep(t,.83,1.5)):0);
      bit.updateMatrix();mesh.setMatrixAt(i,bit.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

export function createSprintSigns({scene,world,home}){
  const art={start:graphics('출발','START',mint),split:graphics('경유','SPLIT',yellow),
    finish:graphics('결승','FINISH',coral)};
  const root=new THREE.Group();
  root.name='김밥 대결 · gates';root.visible=false;scene.add(root);
  const strips=new Map([[home,roadLine(world,home)]]);
  const line=new THREE.Mesh(strips.get(home).plane,new THREE.MeshBasicMaterial({
    map:art.start.tape,transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,
  }));
  root.add(line);
  const view=new THREE.Vector3();
  let fade=1;
  const flags=[-1,1].map(sign=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
      map:art.start.pennant,depthWrite:false,toneMapped:false,
    }));
    sprite.onBeforeRender=(_renderer,_scene,camera)=>{
      const depth=-view.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
      const size=sprite.scale.y*camera.projectionMatrix.elements[5];
      sprite.material.opacity=fade*smoothstep(depth,.85*size,1.25*size);
    };
    root.add(sprite);return {sprite,sign};
  });
  const confetti=paper(root);
  let mark=null,event=null,clock=0;
  function react(id,site,dir){
    event={id,site,dir,age:0};
  }
  function update(dt,p,race,beat,reduced,driving){
    clock+=dt;
    if(event && (event.age+=dt)>2.1)event=null;
    let site=home,id='start';
    if(event)({site,id}=event);
    else if(race){
      site=race.split?race.finish:race.gate;
      id=race.split?'finish':'split';
    }
    const gap=p.distanceTo(site.point);
    root.visible=gap<88 && (driving || !!event);
    if(!root.visible)return;
    if(site!==mark){
      if(!strips.has(site))strips.set(site,roadLine(world,site));
      const strip=strips.get(site);
      root.position.copy(site.point);root.rotation.y=strip.heading;
      line.geometry=strip.plane;line.material.map=art[id].tape;
      for(const {sprite} of flags)sprite.material.map=art[id].pennant;
      mark=site;
    }
    fade=(1-smoothstep(gap,65,88))*(event && id==='finish'?1-smoothstep(event.age,1.5,2.1):1);
    const reaction=event?Math.sin(Math.PI*Math.min(1,event.age/.85)):0;
    const kick=reduced?0:reaction;
    const pulse=reduced?0:beat;
    line.material.opacity=fade*(.84+.16*Math.max(pulse,reaction));
    for(const {sprite,sign} of flags){
      const sway=reduced?0:Math.sin(clock*3+sign)*.045;
      sprite.position.set(sign*(5.36+.54*kick),4.07+sway+.18*pulse+.45*kick,0);
      sprite.scale.set(1.87,5.16,1).multiplyScalar(1+.026*pulse+.07*kick);
      sprite.material.rotation=sign*(.032+.14*kick)+sway*.6;
    }
    confetti(event?.age||0,event?.dir,reduced || !event?0:id==='finish'?1.25:id==='split'?.78:0);
  }
  return {react,update,reset(){event=null;root.visible=false;}};
}
