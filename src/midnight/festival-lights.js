import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import {rainFilm} from './shower.js';

// Arc length on the closed road provides one phase for lamp positions, the
// light pools below them and the chase of brighter bulbs that follows the music.
export function festivalCircuit(points) {
  const arc = [0];
  for (let i = 1; i < points.length; i++) arc.push(arc[i-1] + points[i].distanceTo(points[i-1]));
  const spans = Math.round(arc.at(-1) / 20);
  const phase = arc.map(s => s * spans / arc.at(-1));
  function sample(i, offset) {
    const t = i % spans;
    const k = phase.findIndex((s, j) => j > 0 && s >= t);
    const a = points[k-1], b = points[k];
    const side = new THREE.Vector3(a.z-b.z, 0, b.x-a.x).normalize();
    return a.clone().lerp(b, (t - phase[k-1]) / (phase[k] - phase[k-1])).addScaledVector(side, offset);
  }
  return { spans, phase, sample };
}

// Each paper lantern and its halo are a single, camera-facing billboard.
// The artwork has no textures, per-lamp materials or frame allocations.
function lanternSheet(uniforms, pins, styles) {
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  g.setAttribute('pin', new THREE.InstancedBufferAttribute(new Float32Array(pins), 3));
  g.setAttribute('style', new THREE.InstancedBufferAttribute(new Float32Array(styles), 3));
  g.instanceCount = pins.length / 3;
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float clockTime, bass, motion, song, feast, wishes, tiger;
      attribute vec3 pin, style;
      varying vec2 p;
      varying float power, kind, fade;
      void main() {
        float swing = motion*(.051+.054*song)*sin(1.83*clockTime+style.x*1.5);
        p = position.xy * 4.5;
        vec2 q = p - vec2(0.,.74);
        vec2 local = mat2(cos(swing),-sin(swing),sin(swing),cos(swing))*q;
        vec3 center=pin;
        float show=1.;
        if(style.y<0.) {
          // Each stamp releases a few more paper wishes from the roadside.
          // They fade at both ends of the ascent, never popping into view.
          float t=fract(style.x+clockTime*motion*(.028+.004*style.z));
          float phase=style.x*80.+clockTime*.62*motion;
          center+=vec3(sin(phase),t*18.+.6,cos(phase)*1.42);
          show=clamp(wishes+style.y+1.,0.,1.) *
            smoothstep(.0,.17,t)*(1.-smoothstep(.68,1.,t));
        }
        vec4 eye = viewMatrix * vec4(center,1.);
        eye.xy += local * style.z;
        float safe = style.z>.526 ? smoothstep(3.9,7.45,-eye.z) : smoothstep(1.6,4.25,-eye.z);
        if(style.y<0.) safe=smoothstep(7.,16.,-eye.z);
        fade = show*safe*(1.-smoothstep(76.,165.,-eye.z));
        fade *= 1.-.96*tiger*(1.-smoothstep(32.,44.,-eye.z));
        float ripple = .5+.5*cos(3.14159*style.x-clockTime*2.4);
        power = .76 + motion*(.18+.24*bass)*ripple + .08*song + feast*.12;
        kind = style.y;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 p;
      varying float power, kind, fade;
      void main() {
        float d = length(p);
        if (fade <= .001 || d > 2.25) discard;
        if(kind<0.) {
          float body=1.-smoothstep(.32,.5,max(abs(p.x),abs(p.y)*.76));
          float glow=pow(max(0.,1.-d/2.25),3.);
          vec3 fire=mix(vec3(1.,.44,.12),vec3(1.,.95,.61),body);
          gl_FragColor=sRGBTransferEOTF(vec4(fire,fade*max(glow*power,body)));
          #include <colorspace_fragment>
          return;
        }
        vec3 red = vec3(1.,.216,.12), gold = vec3(1.,.681,.149);
        vec3 light = kind < .5 ? gold : kind < 1.5 ? red : vec3(.20,.927,.86);
        // Cheongsachorong have warm red tops and a deep blue lower panel.
        if (kind > 2.5) light = mix(vec3(.14,.455,1.), red, smoothstep(-.08,-.05,p.y));
        float edge = .485-.17*pow(abs(p.y)*2.,4.);
        float body = (1.-smoothstep(edge-.03,edge,abs(p.x))) * (1.-smoothstep(.49,.52,abs(p.y)));
        float ring = step(abs(p.x),.295) * step(abs(abs(p.y)-.54),.055);
        float string = step(abs(p.x),.022) * step(abs(p.y-.654),.095);
        float tassel = step(abs(p.x),.048)*step(abs(p.y+.749),.16);
        float halo = .56 * pow(max(0.,1.-d/2.25),3.);
        vec3 c = light + vec3(.43,.45,.205)*(1.-smoothstep(.0,.62,d));
        c *= .97 + .03*cos(p.y*68.);
        c = mix(c,vec3(.24,.108,.151),max(string,ring));
        c = mix(c,gold,tassel);
        float alpha = max(max(body,ring),max(string,tassel));
        c = mix(light,c,alpha)*power;
        gl_FragColor = sRGBTransferEOTF(vec4(c,fade*max(halo*power,alpha)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = '청사초롱 · lantern canopy';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

export function addLanterns(group, circuit, shops, uniforms) {
  const segments = [], pins = [], styles = [], anchors = [];
  const rng = mulberry32(0x775e53);
  function cable(a,b) { segments.push(...a.toArray(),...b.toArray()); }
  function string(a,b,count,depth,scale,start) {
    function pin(t) {
      const p = a.clone().lerp(b,t);
      p.y -= 4*depth*t*(1-t);
      return p;
    }
    let prev = a;
    for (let i = 0; i < count; i++) {
      const t = (i+.5)/count, p = pin(t);
      pins.push(...p.toArray());
      styles.push(start+t, [0,1,0,3,0,1,2,1][(i+start)%8], scale*(.94+.12*rng()));
      cable(prev,p);
      prev = p;
    }
    cable(prev,b);
  }
  const sidePin = (i,s) => {
    const p = circuit.sample(i,5.9*s);
    p.y += 8.49;
    return p;
  };
  for (let i=0; i<circuit.spans; i++) {
    string(sidePin(i,-1),sidePin(i,1),9,1.18,.58,i);
    for (const side of [-1,1]) {
      const a=sidePin(i,side), b=sidePin(i+1,side);
      let prev=a;
      for (let j=1; j<=10; j++) {
        const current=a.clone().lerp(b,j/10);
        current.y-=.72*Math.sin(j/10*Math.PI);
        cable(prev,current);
        prev=current;
      }
    }
    const p = circuit.sample(i,0);
    p.y += 5.1;
    anchors.push({p, color: new THREE.Color(i%3 ? '#ffa76b' : '#74dbff')});
  }
  for (const {at, width} of shops) {
    const e = width/2 - .25;
    string(at(-e,5.5,6.75),at(e,5.5,6.75),Math.round(width*1.2),.53,.45,3);
    // Tie the corner lights back to the road harness.
    for (const s of [-1,1]) {
      const a = at(e*s,6.4,5.9);
      let b, distance = Infinity;
      for (let i=0;i<circuit.spans;i++) for (const side of [-1,1]) {
        const p = sidePin(i,side);
        const cost = p.distanceToSquared(at(10*s,7,13));
        if (cost < distance) { distance=cost; b=p; }
      }
      string(a,b,Math.ceil(a.distanceTo(b)/1.37),.64,.49,4);
    }
    anchors.push({p:at(0,4.5,7.1), color:new THREE.Color('#ff9656')});
  }
  // Reuse the one canopy draw for all the free-floating wishes.
  for (let i=0;i<circuit.spans;i++) {
    for (let j=0;j<6;j++) {
      const p=circuit.sample(i+rng(),(j%2 ? -1 : 1)*(9+20*rng()));
      pins.push(...p.toArray());
      styles.push(rng(),-1-Math.floor(rng()*7),.31+.26*rng());
    }
  }
  const wire = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(segments,3)),
    new THREE.LineBasicMaterial({color:'#190e2e',transparent:true,opacity:.7,depthWrite:false}),
  );
  wire.name = '야시장 · festoon wires';
  group.add(wire, lanternSheet(uniforms,pins,styles));

  // One fixed light per side, never one per lamp. Fade a pool out by the time
  // the adjacent string takes its place to avoid shader rebuilds or flicker.
  const pool = [0,1].map(() => {
    const light = new THREE.PointLight('white',0,17,1.8);
    group.add(light);
    return light;
  });
  return position => {
    wire.material.opacity=.7*(1-uniforms.tiger.value*.92);
    for (let slot=0;slot<pool.length;slot++) {
      const light=pool[slot];
      let strongest=0, weight=0;
      light.position.set(0,0,0);
      light.color.setRGB(0,0,0);
      for (let i=slot;i<anchors.length;i+=pool.length) {
        const anchor=anchors[i], d=anchor.p.distanceToSquared(position);
        if(d>=215) continue;
        const brightness=1-THREE.MathUtils.smoothstep(d,35,215), w=brightness**3;
        strongest=Math.max(strongest,brightness);
        weight+=w;
        light.position.addScaledVector(anchor.p,w);
        light.color.r+=anchor.color.r*w;
        light.color.g+=anchor.color.g*w;
        light.color.b+=anchor.color.b*w;
      }
      if(weight>0) {
        light.position.divideScalar(weight);
        light.color.multiplyScalar(1/weight);
      }
      light.intensity=strongest*(52+8*uniforms.song.value);
    }
  };
}

// Shade directly on the receiving asphalt, including grades and apron joins.
// No extra shadow pass, and parked wheels stay grounded on the low preset too.
function contactShade(material,uniforms,grass=false,road=false) {
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+(grass ? '-festival-turf' : '-festival-contact');
  material.onBeforeCompile=shader=>{
    compile(shader);
    Object.assign(shader.uniforms,uniforms);
    shader.uniforms.rainTime=uniforms.clockTime;
    shader.uniforms.rainMotion=uniforms.motion;
    shader.vertexShader='varying vec3 courtPosition;\n'+shader.vertexShader
      .replace('#include <project_vertex>','#include <project_vertex>\ncourtPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
    const turf=grass ? 'uniform sampler2D turf; uniform vec4 turfBounds;\n' : '';
    const paint=grass ? /* glsl */ `
      vec3 pigment=texture2D(turf,(courtPosition.xz-turfBounds.xy)/turfBounds.zw).rgb;
      #ifdef USE_MAP
        float detail=clamp(.93+4.5*(texture2D(map,vMapUv).r-.73),.41,1.56);
        pigment*=detail;
      #endif
      outgoingLight=outgoingLight*(.24+6.*pigment)+pigment*.4;` : '';
    shader.fragmentShader=turf+'varying vec3 courtPosition; uniform vec3 pocha; uniform vec2 heading; uniform float glow, cut;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',paint+(grass?'':rainFilm(road))+/* glsl */ `
        vec3 delta = courtPosition-pocha;
        vec2 offset = abs(vec2(dot(delta.xz,vec2(heading.y,-heading.x)),dot(delta.xz,heading)));
        vec2 tire = abs(offset-vec2(1.04,1.48));
        float shadow=1.-smoothstep(.01,1.08,length(max(vec2(0.),offset-vec2(.87,1.98))));
        float heightFade=(1.-smoothstep(.49,3.32,abs(delta.y)))*(1.-.93*cut);
        float contact=(1.-smoothstep(.12,.48,length(tire)))*heightFade;
        float skirt=1.-smoothstep(0.,1.14,length(max(vec2(0.),offset-vec2(.78,1.76))));
        outgoingLight *= (1.-.86*shadow*heightFade)*(1.-.88*contact);
        outgoingLight += vec3(.001,.073,.091)*skirt*(1.-contact)*heightFade*glow;
        #include <opaque_fragment>
      `);
    if(!grass)shader.fragmentShader='uniform float downpour,rainTime,rainMotion;\n'+shader.fragmentShader;
  };
}

// Work on borrowed world meshes through private replacements. Neither the
// resulting shader attributes nor a reset/dispose can touch the native BVH.
export function lightStreet(world, circuit, uniforms) {
  const undo = [], rng = mulberry32(0xfadd);
  function replace(mesh, copyGeometry=false) {
    const m=mesh.material, g=mesh.geometry;
    mesh.material=m.clone();
    if (copyGeometry) mesh.geometry=g.clone();
    undo.push(()=>{
      mesh.material.dispose();
      if (copyGeometry) mesh.geometry.dispose();
      mesh.material=m;
      mesh.geometry=g;
    });
    return mesh.material;
  }
  function emissiveAttribute(mesh, name, values, code) {
    const mat = replace(mesh,true);
    mesh.geometry.setAttribute(name, new THREE.Float32BufferAttribute(values,3));
    mat.customProgramCacheKey=()=>name;
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader = 'attribute vec3 '+name+'; varying vec3 lightData;\n' +
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlightData='+name+';');
      shader.fragmentShader = 'varying vec3 lightData; uniform float clockTime, motion, bass, feast, song;\n' +
        shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+code);
    };
    return mat;
  }
  world.group.traverse(mesh=>{
    if (!mesh.isMesh) return;
    if (mesh.name==='mokpo-art/glass') {
      // A window consists of two quads, the top pane a little darker.
      const positions=mesh.geometry.getAttribute('position'), values=[];
      const colors = ['#ffb15b','#ffce88','#ff934f','#ffbd84','#9cd3eb'];
      let glow;
      for(let i=0;i<positions.count;i+=6) {
        const paneHeight=Math.abs(positions.getY(i+2)-positions.getY(i));
        if (!glow || Math.abs(paneHeight-.55)>.02) {
          glow=new THREE.Color(colors[Math.floor(rng()*colors.length)])
            .multiplyScalar(rng()<.56 ? .41+.52*rng() : .007);
        }
        for(let j=0;j<6;j++) {
          const f=j===2 || j===4 || j===5 ? .57 : 1;
          values.push(glow.r*f,glow.g*f,glow.b*f);
        }
      }
      emissiveAttribute(mesh,'midnightWindows',values,'totalEmissiveRadiance += lightData;');
    } else if (mesh.geometry===world.road) {
      const values=[];
      for(const phase of circuit.phase) values.push(phase,-1,0,phase,1,0);
      const material=emissiveAttribute(mesh,'midnightRoad',values,/* glsl */ `
        float s = lightData.x, w = lightData.y;
        float falloff = max(0., cos(s*6.2831853)*.53+.47);
        float reflectance = clamp(diffuseColor.g*6.,.2,1.);
        vec3 amber = vec3(.119,.038,.007), blue = vec3(.022,.069,.112);
        vec3 pool = mix(amber,blue,smoothstep(.3,.92,cos(s*2.094395)));
        float notes = pow(.5+.5*cos(s*3.14159-clockTime*2.4),4.) * motion;
        float stripe = smoothstep(.43,.93,abs(w));
        totalEmissiveRadiance += reflectance * pool * falloff *
          (.36 + stripe*.8 + notes*(.42*bass+.5*feast));
      `);
      material.roughness=.58;
      material.color.multiply(new THREE.Color('#ada6e1'));
      contactShade(material,uniforms,false,true);
    } else if(mesh.name.includes('authored access apron') || mesh.name==='Flush shoulder') {
      const m=replace(mesh);
      m.color.multiply(new THREE.Color('#8580ad'));
      contactShade(m,uniforms);
    } else if(mesh.name.startsWith('Copernicus crop')) {
      const m=replace(mesh);
      m.color.multiply(new THREE.Color('#536393'));
      contactShade(m,uniforms,true);
    } else if (mesh.name==='mokpo-art/signs') {
      const m=replace(mesh);
      m.emissiveMap=m.map;
      m.emissive.set('#fff1cb');
      m.emissiveIntensity=.72;
    } else if (mesh.name.startsWith('mokpo-') && mesh.name.includes('/')) {
      if (mesh.material.name==='glass') {
        const m=replace(mesh);
        m.emissive.set('#ff963e');
        m.emissiveIntensity=.26;
      } else if (mesh.name.includes('Sign_lettering')) {
        const m=replace(mesh);
        m.emissive.copy(m.color);
        m.emissiveIntensity=1.4;
      }
    }
  });
  return ()=>undo.forEach(fn=>fn());
}
