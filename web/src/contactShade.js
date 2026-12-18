import { Vector3 } from 'three';

// Thin members fall inside the directional shadow map's normal bias.
// Trace only the first 32 cm towards the sun in the existing GTAO pass.
// Its depth-aware denoiser is shared, with no extra scene render or target.
export function contactShade(material) {
  const sun = new Vector3();
  material.uniforms.uContactSun = {value:sun};
  material.fragmentShader = material.fragmentShader
    .replace('uniform mat4 cameraProjectionMatrix;', 'uniform vec3 uContactSun; uniform mat4 cameraProjectionMatrix;')
    .replace('ao = pow(ao, scale);', `
      ao = pow(ao, scale);
      float ndl = dot(viewNormal, uContactSun);
      if(ndl > .08 && -viewPos.z < 19.) {
        float hit = 0.;
        vec3 origin = viewPos + viewNormal * (.012 - .001 * viewPos.z);
        for(int i=1; i<=6; ++i) {
          float f = float(i) / 6.;
          vec3 q = origin + uContactSun * (.32 * f * f);
          vec4 clip = cameraProjectionMatrix * vec4(q, 1.);
          if(clip.w <= cameraNear) break;
          vec2 uv = .5 + .5 * clip.xy/clip.w;
          float edge = max(abs(uv.x-.5),abs(uv.y-.5));
          if(edge >= .5) break;
          float gap = getViewZ(getDepth(uv)) - q.z;
          float block = smoothstep(.009,.03,gap)*(1.-smoothstep(.065,.16,gap));
          hit = max(hit, block * (1.-smoothstep(.46,.5,edge)) * (1.-.55*f));
        }
        ao *= 1.-.32 * hit * smoothstep(.08,.5,ndl) * (1.-smoothstep(9.,19.,-viewPos.z));
      }
    `);
  return (enabled, direction, camera) => {
    if(enabled) sun.copy(direction).transformDirection(camera.matrixWorldInverse);
    else sun.setScalar(0);
  };
}
