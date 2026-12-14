import * as THREE from 'three';

// The pocha GLB has headlamps, but its rear face is a single painted bumper.
// A flat pair of enamel lamps fits either side of the recessed Mokpo plate.
export function createTailLights({truck,physics,player,cutaway}) {
  const cut=cutaway.level,stop={value:0},back={value:0};
  const face=new THREE.Mesh(new THREE.PlaneGeometry(3.16,.86),new THREE.ShaderMaterial({
    uniforms:{cut,stop,back},toneMapped:false,transparent:true,depthWrite:false,
    vertexShader:/* glsl */ `
      varying vec2 at;
      void main(){
        at=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */ `
      varying vec2 at;
      uniform float cut,stop,back;
      float edge(vec2 p,vec2 halfSize,float radius) {
        vec2 d=abs(p)-halfSize+radius;
        return length(max(d,0.))+min(0.,max(d.x,d.y))-radius;
      }
      void main(){
        vec2 p=vec2(abs(at.x)-.825,at.y);
        float aa=clamp(fwidth(p.y)*.55,.001,.015);
        float shell=edge(p,vec2(.296,.112),.039);
        float frame=1.-smoothstep(-aa,aa,shell);
        float lamp=edge(p-vec2(.079,0.),vec2(.19,.081),.024);
        float white=edge(p+vec2(.197,0.),vec2(.066,.081),.017);
        float stripe=1.-smoothstep(.012,.052,abs(p.y));
        float facet=.5+.5*cos(p.x*168.);
        float glass=.13*(1.-smoothstep(.0,.011,abs(p.y-.056)));
        vec3 base=mix(vec3(.12,.068,.12),vec3(.64,.48,.43),smoothstep(.08,.109,p.y));
        vec3 red=mix(vec3(.65,.033,.083),vec3(1.,.22,.085),stripe);
        red+=stop*mix(vec3(.42,.086,.065),vec3(.36,.57,.48),stripe);
        red+=glass+facet*vec3(.095,.048,.024);
        vec3 clear=mix(vec3(.35,.34,.39)+.16*stripe+.079*facet+glass,vec3(.96,1.,1.),back);
        vec3 lens=mix(base,red,1.-smoothstep(-aa,aa,lamp));
        lens=mix(lens,clear,1.-smoothstep(-aa,aa,white));
        float flare=exp(-max(0.,lamp)*12.)*(.41+.51*stop);
        float cold=exp(-max(0.,white)*12.)*.93*back;
        vec3 tint=mix(vec3(1.,.084,.027),vec3(.72,.92,1.),cold/max(.001,cold+flare));
        float alpha=mix(max(cold,flare),1.,frame)*(1.-cut);
        if(alpha<.008)discard;
        gl_FragColor=sRGBTransferEOTF(vec4(mix(tint,lens,frame),alpha));
        #include <colorspace_fragment>
      }`,
  }));
  face.name='후미등 · brake and reverse';
  face.rotation.y=Math.PI;
  face.position.set(-.2512,truck.body.position.y-1.759,-2.504);
  truck.group.add(face);
  // Centre the native light on the wheel plane, offset from the roof sign.
  // Keep the source just inside the shell so it casts onto the road without
  // creating an extra bright spot in the middle of the number plate.
  const spill=truck.group.children.find(o=>o.isPointLight && o!==truck.heroFill);
  const original=spill.clone();
  spill.position.copy(face.position);
  spill.position.z=-2.36;
  spill.distance=4.35;
  function update() {
    const {controls:c,forwardSpeed}=physics;
    // A held brake pedal becomes reverse under the same conditions as the
    // powertrain. The unattended truck's parking lock isn't a brake command.
    back.value=+(player.isDriving && c.brake>.05 && forwardSpeed<.6 && c.throttle===0);
    stop.value=+(player.isDriving && (c.handbrake || (c.brake>.05 && !back.value)));
    face.visible=truck.body.visible && cut.value<1;
    spill.color.setHex(back.value ? 0xbadfff : 0xff1530);
    spill.intensity=(back.value ? 3.8 : stop.value ? 5.3 : .26)*(1-cut.value);
  }
  update();
  return {face,update,dispose() {
    spill.copy(original);
    face.removeFromParent();face.geometry.dispose();face.material.dispose();
  }};
}
