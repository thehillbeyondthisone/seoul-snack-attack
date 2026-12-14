import { ChaseCamera } from '../vehicle/camera.js';
import { CockpitCamera } from '../vehicle/cockpit-camera.js';
import { MathUtils } from 'three';
import { FIELD } from './sauna-site.js';

// On the tiles the truck roof can hide an entire egg, even at six metres.
// Ease up to a bank-shot view without writing to the chosen street preset
// or consuming the driver's orbit input. A long approach avoids snapping.
class CourtyardChase extends ChaseCamera {
  get angle(){
    const base=super.angle;
    if(!this.focus)return base;
    const {x,z}=this.focus;
    const edge=Math.max(Math.abs(x-FIELD.x)-FIELD.halfX,Math.abs(z-FIELD.z)-FIELD.halfZ);
    if(edge>=17)return base;
    const t=1-MathUtils.smoothstep(edge,-3,17);
    const pitch=.17+base.pitch*.6;
    return {...base,pitch:MathUtils.lerp(base.pitch,pitch,t),distance:base.distance+.19*t};
  }
}

// Keep the rear glance as a separate rig. Orbiting the chase camera by 180°
// would drag it through the cargo, and looking over one's shoulder from
// inside the pocha only shows the back wall.
export function roadCamera({camera,world,input,truck,interior,physics,player,prefs}) {
  const chase=new CourtyardChase(camera,world), seat=new CockpitCamera(camera);
  chase.focus=physics.position;
  const rear=new ChaseCamera(camera,world);
  chase.angleIndex=prefs.angle;
  rear.angleIndex=1;
  rear.orbitYaw=Math.PI;
  rear.orbitPitch=.1;
  let cabin=false, lookingBack=false, pressTime=null, idle=0;

  function body(inside) {
    interior.setVisible(inside);
    if(truck.body)truck.body.visible=!inside;
  }

  function restore() {
    lookingBack=false;
    idle=0;
    body(cabin);
    chase.snapTo(physics);
    seat.snapTo();
    if(cabin)seat.update(0,physics);
  }

  function view(on) {
    pressTime=null;
    cabin=on && player.isDriving;
    restore();
  }

  function cancel() {
    pressTime=null;
    if(lookingBack)restore();
  }

  function controls(dt,toggle) {
    if(!player.isDriving)return;
    const button=input.gamepad?.buttons[11];
    if(input.gamepadEdge.has(11))pressTime=0;
    if(pressTime!==null) {
      if(button?.pressed || button?.value>.5)pressTime+=dt;
      else {
        // Losing the controller or pausing mid-hold is never a short tap.
        if(button && pressTime<.26 && !lookingBack)toggle=true;
        pressTime=null;
      }
    }
    if(toggle)view(!cabin);
    const glance=input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || pressTime>=.26;
    if(glance===lookingBack)return;
    if(!glance)restore();
    else {
      lookingBack=true;
      rear._initialized=false;
      rear.fov=chase.fov;
      body(false);
    }
  }

  function lookAxes(dt) {
    const look=input.consumeLookAxes(dt);
    look.x*=prefs.sensitivity;
    look.y*=prefs.sensitivity*(prefs.invert?-1:1);
    return look;
  }

  function frame(dt,look) {
    if(lookingBack)return rear.update(dt,physics);
    if(cabin)return seat.update(dt,physics,look);
    if(look.x || look.y)idle=0;
    else if(prefs.center && physics.speedKmh>7) {
      idle+=dt;
      if(idle>1.15) {
        // Shortest arc even after multiple full turns. Rate-limit a
        // backwards orbit so the damped camera stays outside the body.
        const yaw=Math.atan2(Math.sin(chase.orbitYaw),Math.cos(chase.orbitYaw));
        const amount=1-Math.exp(-dt*4.6);
        chase.orbitYaw=yaw-Math.max(-dt*4,Math.min(dt*4,yaw*amount));
        chase.orbitPitch*=1-amount;
      }
    }
    chase.update(dt,physics,look);
  }

  return {chase,seat,controls,lookAxes,frame,cancel,view,
    get cockpit(){return cabin && !lookingBack;},
    get rear(){return lookingBack;}};
}
