// Renderizador WebGL2 en dos pasadas:
//  1) fondo (cielo + relieve real) a una textura HDR,
//  2) se copia y encima se dibuja la ciudad; la niebla de la ciudad muestrea esa textura.
// En calidad Alta/Ultra se agrega resplandor (bloom) con posproceso: escena HDR → bloom → tone mapping.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RESOLUTIONS } from '../core/settings.js';
import { backdropUniform } from './sky.js';

// Pasada que dibuja fondo + ciudad dentro del buffer del compositor
class SceneWithBackdropPass extends Pass {
  constructor(owner) { super(); this.owner = owner; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) { this.owner.drawScene(this.renderToScreen ? null : readBuffer); }
}

export class Renderer {
  constructor(container, settings) {
    this.container = container; this.settings = settings;
    this.bgScene = new THREE.Scene();
    this.bgCamera = new THREE.PerspectiveCamera(60, 1, 60, 260000);
    this.bgTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false });
    this.bgTarget.texture.minFilter = THREE.LinearFilter; this.bgTarget.texture.magFilter = THREE.LinearFilter; this.bgTarget.texture.generateMipmaps = false;
    backdropUniform.value = this.bgTarget.texture;
    // copia del fondo (con tone mapping sólo si va directo a pantalla)
    this.blitScene = new THREE.Scene(); this.blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.bgTarget.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tMap; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tMap, vUv).rgb, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    q.frustumCulled = false; this.blitScene.add(q);
    this.bloomStrength = 0.6;
    this.create();
    window.addEventListener('resize', () => this.resize());
  }
  create() {
    if (this.renderer) { this.renderer.dispose(); this.renderer.domElement.remove(); }
    const r = new THREE.WebGLRenderer({ antialias: !!this.settings.antialias, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.settings.shadows > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.autoClear = false;
    r.domElement.id = 'game-canvas';
    this.container.prepend(r.domElement);
    this.renderer = r;
    this.setupComposer();
    this.resize();
  }
  setupComposer() {
    if (this.composer) { this.composer.dispose?.(); this.composer = null; }
    if (!this.settings.bloom) return;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.settings.antialias ? 4 : 0 });
    const c = new EffectComposer(this.renderer, rt);
    c.addPass(new SceneWithBackdropPass(this));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(256, 256), this.bloomStrength, 0.55, 0.92);
    c.addPass(this.bloomPass);
    c.addPass(new OutputPass());
    this.composer = c;
  }
  setBloom(on) { this.settings.bloom = on; this.setupComposer(); this.resize(); }
  setBloomLevel(night) {
    if (!this.bloomPass) return;
    this.bloomPass.strength = 0.18 + 0.32 * night; this.bloomPass.threshold = night > 0.5 ? 0.85 : 0.96;
  }
  pixelRatio() {
    const s = this.settings; const res = RESOLUTIONS.find(r => r.id === s.resolution);
    if (res && res.h) return res.h / Math.max(2, window.innerHeight);
    const dpr = s.hiDPI ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    return dpr * s.renderScale;
  }
  resize() {
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    const pr = this.pixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    const v = new THREE.Vector2(); this.renderer.getDrawingBufferSize(v);
    this.bgTarget.setSize(Math.max(1, v.x), Math.max(1, v.y));
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    if (this.camera) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.bgCamera.aspect = w / h; this.bgCamera.updateProjectionMatrix();
  }
  get internalSize() { const v = new THREE.Vector2(); this.renderer.getDrawingBufferSize(v); return v; }
  drawScene(target) {
    const r = this.renderer, camera = this.camera;
    r.setRenderTarget(this.bgTarget); r.clear(true, true, false); r.render(this.bgScene, this.bgCamera);
    r.setRenderTarget(target); r.clear(true, true, false);
    r.render(this.blitScene, this.blitCam);
    r.clearDepth();
    r.render(this.scene, camera);
  }
  render(scene, camera) {
    this.camera = camera; this.scene = scene;
    if (window.innerWidth < 2 || window.innerHeight < 2) return; // ventana minimizada/oculta
    if (this.bgTarget.width < 2) this.resize();
    const bc = this.bgCamera; bc.position.copy(camera.position); bc.quaternion.copy(camera.quaternion);
    if (bc.fov !== camera.fov || bc.aspect !== camera.aspect) { bc.fov = camera.fov; bc.aspect = camera.aspect; bc.updateProjectionMatrix(); }
    if (this.composer) this.composer.render();
    else this.drawScene(null);
  }
}
