import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { dream } from './settings';

const GradeShader = {
  name: 'DreamGrade',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberration: { value: 0.012 },
    uGrain: { value: 0.028 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uGrain;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir);
      float kick = uAberration * dist * dist;
      float r = texture2D(tDiffuse, vUv + dir * kick).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir * kick).b;
      vec3 col = vec3(r, g, b);
      float vig = smoothstep(0.92, 0.28, dist);
      col *= mix(0.62, 1.0, vig);
      float grain = fract(sin(dot(vUv * vec2(190.0, 240.0) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
      col += (grain - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

let composer: EffectComposer | null = null;
let renderPass: RenderPass | null = null;
let bloom: UnrealBloomPass | null = null;
let gradePass: ShaderPass | null = null;
let outputPass: OutputPass | null = null;

export function mountGrade(renderer: THREE.WebGLRenderer) {
  rebuildGrade(renderer);
}

export function rebuildGrade(renderer: THREE.WebGLRenderer) {
  disposeGrade();
  if (dream.tier === 'still') {
    renderer.toneMapping = THREE.NoToneMapping;
    return;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  const size = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  const target = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(size.x * pr)),
    Math.max(1, Math.floor(size.y * pr)),
    { type: THREE.UnsignedByteType },
  );
  composer = new EffectComposer(renderer, target);
  renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  composer.addPass(renderPass);
  if (dream.tier === 'high') {
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.38, 0.42, 0.82);
    composer.addPass(bloom);
  }
  gradePass = new ShaderPass(GradeShader);
  gradePass.uniforms.uAberration.value = dream.tier === 'high' ? 0.02 : 0.01;
  gradePass.uniforms.uGrain.value = dream.tier === 'high' ? 0.032 : 0.02;
  composer.addPass(gradePass);
  outputPass = new OutputPass();
  composer.addPass(outputPass);
}

export function resizeGrade(width: number, height: number) {
  composer?.setSize(width, height);
}

export function renderGraded(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  dt: number,
) {
  if (!composer || !renderPass || !gradePass) {
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    return;
  }
  renderPass.scene = scene;
  renderPass.camera = camera;
  gradePass.uniforms.uTime.value += dt;
  composer.render();
}

function disposeGrade() {
  bloom?.dispose();
  gradePass?.material.dispose();
  outputPass?.dispose();
  composer?.renderTarget1.dispose();
  composer?.renderTarget2.dispose();
  composer = null;
  renderPass = null;
  bloom = null;
  gradePass = null;
  outputPass = null;
}
