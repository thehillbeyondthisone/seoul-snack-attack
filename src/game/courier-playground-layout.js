// Opt-in on-foot toy arrangement on the existing stunt street's clear lane.
// The authored street, buildings, ramp, and ordinary stunt placements stay put.
export const COURIER_PLAYGROUND = Object.freeze({
  spawn: [-12, -3.4],
  truck: [-18, 2],
  heading: Math.PI / 2,
  target: [-7, -3.4],
  targetRadius: 1.8,
  props: [
    { key: 'street:0', point: [-10.5, -3.4] },
    { key: 'street:2', point: [-8, -3.4] },
    { key: 'street:0', point: [-3, -2] },
    { key: 'street:2', point: [-3, -4.8] },
    { key: 'street:13', point: [-1, -1.8] },
    { key: 'bikes:2', point: [0, -5.3] },
  ],
});
