import * as THREE from 'three';
import { Choir } from '../core/audio';
import { clamp, disposeTree } from '../core/dispose';
import type { Experience, Mount } from '../core/types';
import { ghostButton } from '../core/ui';

const vertex = `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const fragment = `
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uLook;
uniform float uDist;
uniform float uFold;
uniform float uSteps;

float trap;

float mapScene(vec3 p) {
  float s = 1.0;
  vec3 q = p;
  trap = 8.0;
  for (int i = 0; i < 5; i++) {
    q = abs(q);
    if (q.x < q.y) q.xy = q.yx;
    if (q.x < q.z) q.xz = q.zx;
    if (q.y < q.z) q.yz = q.zy;
    q = q * uFold - vec3(0.62, 0.5, 0.56);
    s *= uFold;
    q.xy = mat2(0.86, -0.51, 0.51, 0.86) * q.xy;
    q.yz = mat2(0.9, -0.44, 0.44, 0.9) * q.yz;
    trap = min(trap, length(q) / s);
  }
  return (length(q) - 0.72) / s;
}

vec3 normalAt(vec3 p) {
  float e = 0.0025;
  return normalize(vec3(
    mapScene(p + vec3(e, 0.0, 0.0)) - mapScene(p - vec3(e, 0.0, 0.0)),
    mapScene(p + vec3(0.0, e, 0.0)) - mapScene(p - vec3(0.0, e, 0.0)),
    mapScene(p + vec3(0.0, 0.0, e)) - mapScene(p - vec3(0.0, 0.0, e))
  ));
}

float hash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 19.19);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float yaw = uLook.x;
  float pitch = uLook.y;
  vec3 ro = vec3(sin(yaw) * cos(pitch), sin(pitch) * 0.85, cos(yaw) * cos(pitch)) * uDist;
  vec3 ww = normalize(-ro);
  vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
  vec3 vv = cross(uu, ww);
  vec3 rd = normalize(uv.x * uu + uv.y * vv + 1.35 * ww);
  float t = 0.04;
  float glow = 0.0;
  bool hit = false;
  float steps = min(uSteps, 36.0);
  for (int i = 0; i < 36; i++) {
    if (float(i) >= steps) break;
    vec3 p = ro + rd * t;
    float d = mapScene(p);
    glow += exp(-18.0 * abs(d));
    if (d < 0.002) { hit = true; break; }
    t += max(d * 0.82, 0.004);
    if (t > 7.5) break;
  }
  vec3 col = vec3(0.015, 0.01, 0.03);
  float star = step(0.996, hash(floor(rd * 90.0)));
  col += vec3(0.75, 0.8, 1.0) * star;
  if (hit) {
    vec3 p = ro + rd * t;
    float kept = trap;
    vec3 n = normalAt(p);
    float fres = pow(1.0 - max(dot(n, -rd), 0.0), 2.2);
    float shade = 0.35 + 0.65 * max(dot(n, normalize(vec3(0.4, 0.8, 0.3))), 0.0);
    vec3 base = mix(vec3(0.28, 0.05, 0.18), vec3(1.0, 0.72, 0.4), clamp(kept * 0.55, 0.0, 1.0));
    base = mix(base, vec3(0.4, 0.95, 0.9), fres);
    base *= shade;
    float fog = exp(-t * 0.22);
    col = mix(vec3(0.02, 0.012, 0.035), base, fog);
  }
  col += vec3(0.85, 0.35, 0.7) * glow * 0.035;
  float vig = smoothstep(1.2, 0.2, length(uv));
  col *= vig;
  gl_FragColor = vec4(col, 1.0);
}
`;

export function create(mount: Mount): Experience {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const ac = new AbortController();
  const choir = new Choir();
  const mat = new THREE.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uRes: { value: new THREE.Vector2(mount.width, mount.height) },
      uTime: { value: 0 },
      uLook: { value: new THREE.Vector2(0.6, 0.25) },
      uDist: { value: 2.35 },
      uFold: { value: 1.34 },
      uSteps: { value: mount.quality === 'low' ? 16 : 32 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const look = mat.uniforms.uLook.value as THREE.Vector2;

  const sound = ghostButton(choir.alive ? 'Silence' : 'Awaken the choir', () => {
    if (choir.alive) {
      choir.stop();
      sound.textContent = 'Awaken the choir';
    } else {
      choir.start();
      sound.textContent = choir.alive ? 'Silence' : 'Sound unavailable';
    }
  }, ac.signal);
  mount.chrome.extra.append(sound);

  const resize = (w: number, h: number) => {
    const ratio = mount.renderer.getPixelRatio();
    (mat.uniforms.uRes.value as THREE.Vector2).set(Math.max(1, w * ratio), Math.max(1, h * ratio));
  };
  resize(mount.width, mount.height);

  return {
    scene,
    camera,
    resize,
    dispose() {
      ac.abort();
      choir.stop();
      disposeTree(scene);
      mat.dispose();
    },
    update(dt) {
      const input = mount.input;
      mat.uniforms.uTime.value = (mat.uniforms.uTime.value as number) + dt;
      if (input.dx || input.dy) {
        look.x -= input.dx * 0.004;
        look.y = clamp(look.y + input.dy * 0.003, -0.7, 0.85);
        mount.note();
      }
      if (input.left) { look.x += dt * 0.7; mount.note(); }
      if (input.rightKey) { look.x -= dt * 0.7; mount.note(); }
      if (input.forward) {
        mat.uniforms.uDist.value = clamp((mat.uniforms.uDist.value as number) - dt * 0.8, 1.35, 4.2);
        mount.note();
      }
      if (input.back) {
        mat.uniforms.uDist.value = clamp((mat.uniforms.uDist.value as number) + dt * 0.8, 1.35, 4.2);
        mount.note();
      }
      if (input.just.has('KeyQ')) mat.uniforms.uFold.value = clamp((mat.uniforms.uFold.value as number) - 0.04, 1.15, 1.55);
      if (input.just.has('KeyE')) mat.uniforms.uFold.value = clamp((mat.uniforms.uFold.value as number) + 0.04, 1.15, 1.55);
      const dist = mat.uniforms.uDist.value as number;
      const fold = mat.uniforms.uFold.value as number;
      if (choir.alive) choir.mood((fold - 1.15) / 0.4, 1 - (dist - 1.35) / 2.85);
      mount.chrome.setScore(`Fold ${fold.toFixed(2)}`);
      mount.chrome.setStatus(choir.alive ? 'The room is singing.' : 'The chapel is quiet until you wake it.');
    },
  };
}
