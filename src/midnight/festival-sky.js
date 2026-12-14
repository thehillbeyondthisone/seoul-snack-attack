import * as THREE from 'three';

// The customer of the night shift. A direction-space sky keeps the moon at
// infinity, including in cockpit view. All animation uses the festival clock.
export function addSupperMoon(group, uniforms) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 direction;
      uniform sampler2D port;
      uniform vec3 moon;
      uniform float clockTime, song, bass, feast, motion, moonSize;
      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(.1031, .11369, .13787));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3. - 2.*f);
        return mix(mix(hash(i),hash(i + vec2(1.,0.)), f.x),
                   mix(hash(i + vec2(0.,1.)),hash(i + 1.),f.x),f.y);
      }
      float oval(vec2 p, vec2 r) {
        return 1.-smoothstep(.93,1.,length(p/r));
      }
      float box(vec2 p, vec2 b, float radius) {
        vec2 d=abs(p)-b+radius;
        return min(max(d.x,d.y),0.)+length(max(d,0.))-radius;
      }
      float shape(float d) {return 1.-smoothstep(-.012,.012,d);}
      vec3 headphones(vec3 sky,vec2 p) {
        vec3 ink=vec3(.161,.098,.20), jade=vec3(.26,.92,.80);
        vec2 q=vec2(abs(p.x),p.y);
        float arch=abs(length(q-vec2(0.,.0))-1.034);
        sky=mix(sky,ink,shape(max(arch-.075,-q.y-.015)));
        sky=mix(sky,mix(ink,jade,.64),shape(max(arch-.013,-q.y+.05)));
        vec2 pad=q-vec2(.953,-.03);
        float ear=box(pad,vec2(.15,.295),.13);
        sky=mix(sky,ink,shape(ear-.054));
        sky=mix(sky,mix(jade,vec3(.12,.58,.58),smoothstep(-.07,.11,pad.x)),shape(ear));
        sky+=vec3(.45,.14,.15)*oval(pad-vec2(-.068,.13),vec2(.029,.084));
        for (int i=-1;i<=1;i++) {
          float level=.011+.049*song + .035*bass*float(i+1);
          vec2 bar=pad-vec2(.05*float(i),-.08);
          sky=mix(sky,ink,shape(box(bar,vec2(.014,level),.01)));
        }
        vec2 arm=p-vec2(.47,-.25);
        float wire=abs(length(arm/vec2(.5,.31))-1.)-.09;
        sky=mix(sky,ink,shape(max(wire,max(-arm.x,arm.y))));
        float mic=box(p-vec2(.396,-.56),vec2(.18,.074),.069);
        sky=mix(sky,ink,shape(mic-.038));
        return mix(sky,vec3(1.,.395,.54),shape(mic));
      }
      vec3 hotteok(vec2 p) {
        float grain = .54 * noise(p*5.) + .28 * noise(p*20.) + .18 * noise(p*62.);
        float rim = length(p) + (grain-.5)*.13;
        vec3 crust = mix(vec3(1.,.68,.16),vec3(1.,.969,.56),smoothstep(.22,.65,grain));
        crust = mix(crust, vec3(1.,.51,.12), .88*smoothstep(.76,.94,rim));
        crust = mix(crust, vec3(1.,.99,.77), smoothstep(.9,1.,rim));
        crust += vec3(.0,.08,.18)*oval(p-vec2(-.29,.45),vec2(.5,.32));
        vec2 q = vec2(abs(p.x),p.y);
        vec3 ink = vec3(.27,.11,.16);
        float blink = 1.-.96*motion*pow(max(0.,cos(clockTime*1.41)),260.);
        vec2 eye = (q-vec2(.32,.077))/vec2(1.,blink);
        crust = mix(crust,ink,oval(eye,vec2(.062,.119)));
        crust = mix(crust,vec3(1.),oval(eye-vec2(.01,.047),vec2(.026)));
        crust = mix(crust,vec3(1.,.36,.25),.75*oval(q-vec2(.46,-.103),vec2(.162,.082)));
        crust += vec3(.02,.26,.18)*oval(q-vec2(.495,-.084),vec2(.047,.02));
        float open = .042 + .052 * song + feast * (.055 + .091*bass + .06*song);
        vec2 mouth = vec2(p.x,p.y+.099+.71*open-p.x*p.x*1.76);
        float smile = oval(mouth,vec2(.185+feast*.045,open));
        crust = mix(crust,ink,smile);
        vec2 tongue = mouth + vec2(.0, .99*open);
        crust = mix(crust,vec3(1.,.4,.32),smile*oval(tongue,vec2(.14,.67*open)));
        return crust;
      }
      void main() {
        vec3 d = normalize(direction);
        float y = max(0.,d.y);
        float az = atan(d.x, d.z);
        vec3 u = normalize(cross(moon,vec3(0.,1.,0.)));
        vec3 v = cross(u,moon);
        float r = length(d - moon);
        vec2 p = vec2(dot(d,u),dot(d,v)) / moonSize;
        float halo = exp(-r*3.2);
        // Hand-picked display colours. Match the low layer to the distance fog.
        vec3 sky = mix(vec3(.97,.48,.50),vec3(.45,.275,.59),smoothstep(0.,.26,y));
        sky = mix(sky,vec3(.073,.068,.255),smoothstep(.04,.66,y));
        sky = mix(sky,vec3(.054,.063,.168),smoothstep(.52,1.,y));
        float mist = noise(vec2(d.x*6.+d.z*5.+clockTime*.009*motion, d.y*42.));
        sky += vec3(.15,.085,.047)*smoothstep(.46,.84,mist)*(1.-smoothstep(.04,.44,y));
        sky += halo * vec3(.24,.14,.036);
        sky = mix(vec3(.29,.218,.391),sky,smoothstep(-.02,.021,d.y));
        // Small pinpricks of starlight, fixed to the sky.
        vec2 cell = vec2(az*66.,y*66.);
        float h = hash(floor(cell));
        float star = (1.-smoothstep(.013,.11,length(fract(cell)-.5)))*step(.945,h);
        sky += (star * smoothstep(.04,.44,y)) * (.71+.16*sin(24.*h+clockTime*motion));
        float disc = r / moonSize;
        sky += vec3(.26,.29,.087)*exp(-max(0.,disc-1.)*2.2);
        if (feast>.5 && disc<3.6) {
          float fan=.5+.5*cos(24.*atan(p.y,p.x)+1.04*clockTime*motion);
          float beam=pow(fan,4.)*(1.-smoothstep(1.,2.93+song*.6,disc));
          sky+=vec3(.37,.21,.031)*beam*(.36+.54*bass);
        }
        if (disc < 1.35) {
          float tilt=motion*(.057+.067*feast)*sin(clockTime*1.79);
          p=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p;
          float edge = disc + .012*sin(p.y*17.)*cos(p.x*15.);
          sky = mix(sky,hotteok(p),1.-smoothstep(.983,1.016,edge));
          sky=headphones(sky,p);
        }
        if(d.y<.18) {
          vec4 coast=texture2D(port,vec2(.5-az*.15915494,.03125+d.y*3.3953));
          sky=mix(sky,coast.rgb,coast.a);
        }
        gl_FragColor = sRGBTransferEOTF(vec4(sky,1.));
        #include <colorspace_fragment>
      }`,
  }));
  sky.name = '호떡 달 · supper moon';
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  group.add(sky);
}
