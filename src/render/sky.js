// Cielo, niebla con color según dirección de vista, sol/luna y presets de hora del día.
import * as THREE from 'three';

// Tucumán (lat −26.8°): al mediodía el sol está al norte; al atardecer se pone por el oeste,
// detrás de la Sierra de San Javier.
export const TIME_PRESETS = {
  dia: {
    sunEl: 54, sunAz: 38, sunColor: 0xfff1dc, sunI: 3.1, hemiSky: 0xcfe2f5, hemiGround: 0x7a7266, hemiI: 1.25,
    zenith: 0x3674c6, horizon: 0xc4d7e6, ground: 0xb8c2c6, fogColor: 0xc0d0dc, fogDensity: 0.00085, sunGlow: 0xfff0d0, glowAmt: 0.25,
    exposure: 1.0, night: 0, clouds: 0.35, cloudColor: 0xffffff, stars: 0, lampsOn: 0,
  },
  atardecer: {
    sunEl: 6.5, sunAz: 276, sunColor: 0xffa060, sunI: 2.6, hemiSky: 0xf2b089, hemiGround: 0x5a4a48, hemiI: 1.0,
    zenith: 0x2f4d8e, horizon: 0xf5a765, ground: 0x7d6a6a, fogColor: 0xd9a383, fogDensity: 0.0011, sunGlow: 0xff8a3d, glowAmt: 0.9,
    exposure: 1.05, night: 0.35, clouds: 0.45, cloudColor: 0xffb48a, stars: 0, lampsOn: 1,
  },
  noche: {
    sunEl: 38, sunAz: 120, sunColor: 0x9fb6ff, sunI: 0.5, hemiSky: 0x3a4a78, hemiGround: 0x2a2420, hemiI: 0.85,
    zenith: 0x040914, horizon: 0x1c2138, ground: 0x0e0f16, fogColor: 0x131827, fogDensity: 0.0012, sunGlow: 0x8093c0, glowAmt: 0.15,
    exposure: 1.15, night: 1, clouds: 0.25, cloudColor: 0x2a3148, stars: 1, lampsOn: 1, moon: true,
  },
};

export function sunDirection(p) {
  const el = THREE.MathUtils.degToRad(p.sunEl), az = THREE.MathUtils.degToRad(p.sunAz);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

// Niebla "hacia el fondo": los fragmentos lejanos de la ciudad se funden con lo que haya detrás
// (cielo o montañas), muestreando la pasada de fondo renderizada en una textura. Así no hay costura
// entre la ciudad (distancia de dibujo limitada) y el relieve real a 10-60 km.
export const backdropUniform = { value: null };
let fogPatched = false;
export function patchFog() {
  if (fogPatched) return;
  THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
 varying float vFogDepth;
 varying vec3 vFogDir;
#endif`;
  THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
 vFogDepth = - mvPosition.z;
 vFogDir = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor;
 uniform sampler2D uBackdrop;
 varying float vFogDepth;
 varying vec3 vFogDir;
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear;
  uniform float fogFar;
 #endif
#endif`;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 #ifdef FOG_EXP2
  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
 #else
  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
 #endif
 vec3 fbg = texture( uBackdrop, gl_FragCoord.xy / vec2( textureSize( uBackdrop, 0 ) ) ).rgb;
 #ifdef TONE_MAPPING
  fbg = toneMapping( fbg );
 #endif
 fbg = linearToOutputTexel( vec4( fbg, 1.0 ) ).rgb;
 gl_FragColor.rgb = mix( gl_FragColor.rgb, fbg, fogFactor );
#endif`;
  // todos los materiales reciben la textura de fondo como uniform compartido
  const proto = THREE.Material.prototype; const orig = proto.onBeforeCompile;
  proto.onBeforeCompile = function (shader, r) { shader.uniforms.uBackdrop = backdropUniform; if (orig) orig.call(this, shader, r); };
  fogPatched = true;
}
export const addBackdropUniform = (shader) => { shader.uniforms.uBackdrop = backdropUniform; };

// Perspectiva aérea para el relieve de fondo (niebla direccional con resplandor del sol)
export const aerialUniforms = {
  uFogSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogZenith: { value: new THREE.Color() },
  uFogGlow: { value: new THREE.Color() }, uFogGlowAmt: { value: 0.3 },
};
export function aerialFogMaterial(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, aerialUniforms); sh.uniforms.uBackdrop = backdropUniform;
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>
      uniform vec3 uFogSunDir, uFogZenith, uFogGlow; uniform float uFogGlowAmt;`)
      .replace('#include <fog_fragment>', `
      #ifdef USE_FOG
        vec3 fdir = normalize(vFogDir);
        float fsun = max(dot(fdir, uFogSunDir), 0.0);
        vec3 fcol = mix(fogColor, uFogZenith, clamp(fdir.y * 1.6, 0.0, 1.0) * 0.5);
        fcol = mix(fcol, uFogGlow, pow(fsun, 6.0) * uFogGlowAmt);
        fcol = linearToOutputTexel(vec4(fcol, 1.0)).rgb;
        float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fcol, fogFactor );
      #endif`);
  };
  mat.customProgramCacheKey = () => 'aerial';
  return mat;
}
export function applyAerial(p) {
  aerialUniforms.uFogSunDir.value.copy(sunDirection(p)); aerialUniforms.uFogZenith.value.set(p.zenith);
  aerialUniforms.uFogGlow.value.set(p.sunGlow); aerialUniforms.uFogGlowAmt.value = p.glowAmt;
}

export function createSkyDome() {
  const geo = new THREE.SphereGeometry(1, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uGround: { value: new THREE.Color() }, uSunColor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uGlowAmt: { value: 0.3 },
      uStars: { value: 0 }, uClouds: { value: 0.3 }, uCloudColor: { value: new THREE.Color() }, uTime: { value: 0 }, uMoon: { value: 0 },
      uSunVisible: { value: 1 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSunDir, uZenith, uHorizon, uGround, uSunColor, uGlow, uCloudColor;
      uniform float uGlowAmt, uStars, uClouds, uTime, uMoon, uSunVisible;
      float hash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*n2(p); p *= 2.03; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55));
        col = mix(col, uGround, smoothstep(0.0, -0.12, h));
        float sd = max(dot(d, uSunDir), 0.0);
        // resplandor y disco
        col += uGlow * pow(sd, 5.0) * uGlowAmt * (1.0 - clamp(h, 0.0, 1.0) * 0.5);
        col += uGlow * pow(sd, 64.0) * uGlowAmt * 1.5;
        float disc = smoothstep(0.99955, 0.99975, sd) * uSunVisible;
        col = mix(col, uSunColor * (uMoon > 0.5 ? 1.2 : 6.0), disc);
        // nubes
        if (h > 0.0 && uClouds > 0.0) {
          vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(uTime * 0.004, uTime * 0.002);
          float c = fbm(uv * 1.2);
          float m = smoothstep(0.55 - uClouds * 0.35, 0.95, c) * smoothstep(0.0, 0.25, h);
          vec3 cc = mix(uCloudColor, uCloudColor * 0.7 + uGlow * 0.3 * uGlowAmt, pow(sd, 3.0));
          col = mix(col, cc, m * 0.8);
        }
        // estrellas
        if (uStars > 0.0 && h > 0.0) {
          vec3 p = d * 420.0; float s = hash(floor(p));
          float st = step(0.9975, s) * smoothstep(0.02, 0.2, h) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 100.0));
          col += vec3(st) * uStars * 0.9;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

export function applySkyPreset(sky, p) {
  const u = sky.material.uniforms;
  u.uSunDir.value.copy(sunDirection(p));
  u.uZenith.value.set(p.zenith); u.uHorizon.value.set(p.horizon); u.uGround.value.set(p.ground);
  u.uSunColor.value.set(p.sunColor); u.uGlow.value.set(p.sunGlow); u.uGlowAmt.value = p.glowAmt;
  u.uStars.value = p.stars; u.uClouds.value = p.clouds; u.uCloudColor.value.set(p.cloudColor); u.uMoon.value = p.moon ? 1 : 0;
}
