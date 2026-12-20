import * as THREE from "three";
import { SMOKE } from "./heroConfig";

/**
 * Tyre-smoke particle system.
 *
 * Particles are emitted and simulated in WORLD space (not parented to the car)
 * so the plume stays where it was made and the car drives out of its own
 * smoke, leaving a genuine trail through the drift.
 *
 * One draw call: a Points cloud with a custom shader that rotates each sprite
 * by a per-particle angle, so puffs don't read as repeated identical circles.
 */

function makePuffTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);
  // build an irregular puff from several offset lobes instead of one circle
  const lobes = 7;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + Math.random() * 0.7;
    const r = size * (0.16 + Math.random() * 0.13);
    const cx = size / 2 + Math.cos(a) * size * (0.06 + Math.random() * 0.11);
    const cy = size / 2 + Math.sin(a) * size * (0.06 + Math.random() * 0.11);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, "rgba(255,255,255,0.5)");
    g.addColorStop(0.45, "rgba(255,255,255,0.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // fade the rim so sprites never show a hard edge
  const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.22, size / 2, size / 2, size * 0.5);
  mask.addColorStop(0, "rgba(0,0,0,0)");
  mask.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAngle;
  attribute float aAlpha;
  varying float vAngle;
  varying float vAlpha;
  void main() {
    vAngle = aAngle;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (300.0 / max(0.001, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uColor;
  varying float vAngle;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float s = sin(vAngle), c = cos(vAngle);
    uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
    vec4 tex = texture2D(uMap, uv);
    float a = tex.a * vAlpha;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

export type SmokeSystem = {
  points: THREE.Points;
  emit: (origin: THREE.Vector3, drift: THREE.Vector3, power: number) => void;
  update: (dt: number) => void;
  reset: () => void;
  dispose: () => void;
};

export function createSmoke(count: number): SmokeSystem {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const angles = new Float32Array(count);
  const alphas = new Float32Array(count);

  const vel = new Float32Array(count * 3);
  const age = new Float32Array(count);
  const life = new Float32Array(count);
  const spin = new Float32Array(count);
  const growth = new Float32Array(count);

  for (let i = 0; i < count; i++) life[i] = -1; // all dead

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aAngle", new THREE.BufferAttribute(angles, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);

  const map = makePuffTexture();
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uColor: { value: new THREE.Color(0xd6d6db) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;

  let cursor = 0;

  function emit(origin: THREE.Vector3, drift: THREE.Vector3, power: number) {
    // find a free slot (round-robin; overwrites oldest if saturated)
    let idx = -1;
    for (let n = 0; n < count; n++) {
      const i = (cursor + n) % count;
      if (life[i] <= 0) {
        idx = i;
        cursor = (i + 1) % count;
        break;
      }
    }
    if (idx < 0) {
      idx = cursor;
      cursor = (cursor + 1) % count;
    }

    const spreadXZ = SMOKE.spread * (0.35 + power * 0.65);
    positions[idx * 3 + 0] = origin.x + (Math.random() - 0.5) * 0.5;
    positions[idx * 3 + 1] = origin.y + Math.random() * 0.18;
    positions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.5;

    vel[idx * 3 + 0] = drift.x * (0.6 + Math.random() * 0.8) + (Math.random() - 0.5) * spreadXZ;
    vel[idx * 3 + 1] = SMOKE.rise * (0.25 + Math.random() * 0.5);
    vel[idx * 3 + 2] = drift.z * (0.6 + Math.random() * 0.8) + (Math.random() - 0.5) * spreadXZ;

    age[idx] = 0;
    life[idx] = SMOKE.life * (0.65 + Math.random() * 0.7);
    spin[idx] = (Math.random() - 0.5) * 1.1;
    angles[idx] = Math.random() * Math.PI * 2;
    sizes[idx] = SMOKE.sizeMin + Math.random() * SMOKE.sizeVar;
    growth[idx] = SMOKE.growthMin + Math.random() * SMOKE.growthVar;
    alphas[idx] = 0;
  }

  function update(dt: number) {
    const posAttr = geo.getAttribute("position") as THREE.BufferAttribute;
    const sizeAttr = geo.getAttribute("aSize") as THREE.BufferAttribute;
    const angAttr = geo.getAttribute("aAngle") as THREE.BufferAttribute;
    const alphaAttr = geo.getAttribute("aAlpha") as THREE.BufferAttribute;

    for (let i = 0; i < count; i++) {
      if (life[i] <= 0) {
        if (alphas[i] !== 0) alphas[i] = 0;
        continue;
      }
      age[i] += dt;
      const t = age[i] / life[i];
      if (t >= 1) {
        life[i] = -1;
        alphas[i] = 0;
        sizes[i] = 0;
        continue;
      }

      // air drag + buoyancy: smoke slows fast and lifts as it cools
      const drag = Math.pow(0.12, dt);
      vel[i * 3 + 0] *= drag;
      vel[i * 3 + 2] *= drag;
      vel[i * 3 + 1] = vel[i * 3 + 1] * Math.pow(0.55, dt) + 0.35 * dt;

      positions[i * 3 + 0] += vel[i * 3 + 0] * dt;
      positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
      positions[i * 3 + 2] += vel[i * 3 + 2] * dt;

      angles[i] += spin[i] * dt;
      sizes[i] += growth[i] * dt;
      // quick fade-in, long fade-out
      alphas[i] = Math.min(1, t * 6) * Math.pow(1 - t, 1.7) * SMOKE.maxOpacity;
    }

    posAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    angAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  }

  function reset() {
    for (let i = 0; i < count; i++) {
      life[i] = -1;
      alphas[i] = 0;
      sizes[i] = 0;
    }
    (geo.getAttribute("aAlpha") as THREE.BufferAttribute).needsUpdate = true;
    (geo.getAttribute("aSize") as THREE.BufferAttribute).needsUpdate = true;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
    map.dispose();
  }

  return { points, emit, update, reset, dispose };
}
