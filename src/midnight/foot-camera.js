import * as THREE from 'three';

// The parked truck isn't part of the static camera BVH. Dissolve its shell
// only when it is between the camera and the courier. Include livery, tyres
// and decals without removing the headlamp rig or changing physical contact.
export function truckCutaway(truck) {
  const level={value:0};
  const seen=new Set();
  truck.group.traverse(o=>{
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (seen.has(m)) continue;
      seen.add(m);
      const build=m.onBeforeCompile, key=m.customProgramCacheKey();
      m.customProgramCacheKey=()=>key+'-parked';
      m.onBeforeCompile=function(shader,renderer) {
        build.call(this,shader,renderer);
        shader.uniforms.courierCut=level;
        shader.fragmentShader='uniform float courierCut;\n'+shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `#include <clipping_planes_fragment>
          if (courierCut > 0.0) {
            vec2 at = gl_FragCoord.xy;
            float dots = fract(52.982 * fract(dot(at, vec2(0.06711,0.005837))));
            if (dots < courierCut) discard;
          }`);
      };
    }
  });
  const ray=new THREE.Ray(),end=new THREE.Vector3(),inverse=new THREE.Matrix4(),hit=new THREE.Vector3();
  const bounds=new THREE.Box3(new THREE.Vector3(-1.84,-2.49,-2.73),new THREE.Vector3(2.45,2.26,2.78));
  function update(player,camera,dt) {
    if (player.isDriving) {level.value=0;return;}
    truck.group.updateWorldMatrix(true,false);
    inverse.copy(truck.group.matrixWorld).invert();
    end.copy(player.position);end.y+=1.25;end.applyMatrix4(inverse);
    ray.origin.copy(camera.position).applyMatrix4(inverse);
    ray.direction.subVectors(end,ray.origin).normalize();
    const between=bounds.containsPoint(ray.origin) || (ray.intersectBox(bounds,hit) &&
      ray.origin.distanceToSquared(hit)<ray.origin.distanceToSquared(end));
    if (between) level.value=1;
    else level.value=Math.max(0,level.value-dt*6);
  }
  update.level=level;
  return update;
}

// Preserve the courier silhouette when a giant snack rolls between the
// camera and the player. Dither the near surface instead of sorting dozens
// of moving transparent meshes.
export function avoidSnacks(group) {
  group.traverse(mesh=>{
    if(!mesh.isInstancedMesh || !mesh.material.isMeshStandardMaterial) return;
    const m=mesh.material;
    m.onBeforeCompile=shader=>{
      // Dither the entire instance as the lens passes it. Clipping each
      // individual fragment leaves isolated scraps on the side of the shot.
      shader.vertexShader='varying float dishDepth;\n'+shader.vertexShader.replace('#include <project_vertex>',
        `#include <project_vertex>
        dishDepth=-(modelViewMatrix*instanceMatrix*vec4(0.,1.,0.,1.)).z;`);
      shader.fragmentShader='varying float dishDepth;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        if(dishDepth < 4.5) {
          float show=smoothstep(2.35,4.5,dishDepth);
          float threshold = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          if (show <= threshold || vViewPosition.z < .92) discard;
        }`);
    };
  });
}
