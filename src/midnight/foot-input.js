// Edge events originate in a render frame. A 144/240 Hz display can render
// a frame without a 120 Hz physics step. Retain one edge until the controller
// actually ticks, then discard anything it couldn't use in the current pose.
export function footInput(input,press,queued) {
  const next=new Set();
  const controls=Object.create(input);
  controls.pressed=key=>next.delete(key);
  return {
    controls,
    sample() {
      if(press('jump'))next.add('jump');
      if(press('grab'))next.add('grab');
      const touch=queued.delete('trick');
      if(press('shove') || touch)next.add('dive');
      if(press('KeyZ') || input.gamepadEdge?.has(14))next.add('shove');
    },
    clear(){next.clear();},
  };
}
