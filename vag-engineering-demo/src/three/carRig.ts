import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CAR, LIGHTS } from "./heroConfig";

/**
 * Naming in exported car models is wildly inconsistent, so nothing here
 * assumes a convention — the rig discovers wheels and lamps by inspecting the
 * loaded hierarchy and geometry, then reports what it actually found.
 */

const WHEEL_TOKENS = new Set([
  "wheel", "wheels", "tire", "tires", "tyre", "tyres", "rim", "rims",
]);

/** Hardware that sits inside the wheel arch but must never rotate. */
const STATIC_HARDWARE = /caliper|brake|disc|disk|rotor|pedal|hub|knuckle/i;

/**
 * Split a node name into lowercase word tokens.
 *
 * Token-based, not substring-based: "trim" tokenizes to ["trim"], which is not
 * "rim", so interior/fender trim is never mistaken for a wheel. (A naive /rim/
 * substring test matches 27 trim nodes on the M4.)
 *
 * Letter/digit boundaries are split too, because three.js sanitizes duplicate
 * node suffixes — "ARm4_vt_wheel.001" arrives as "ARm4_vt_wheel001", and
 * "wheel001" must still tokenize to ["wheel", "001"] to be recognised.
 */
function tokenize(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(\d)/g, "$1 $2")
    .replace(/(\d)([A-Za-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((t) => t.toLowerCase());
}

function chainNames(node: THREE.Object3D, stopAt: THREE.Object3D): string[] {
  const names: string[] = [];
  let cur: THREE.Object3D | null = node;
  while (cur && cur !== stopAt.parent) {
    if (cur.name) names.push(cur.name);
    cur = cur.parent;
  }
  return names;
}

/** Brake/caliper assembly that turns with the hub carrier but never spins. */
export type Hub = {
  object: THREE.Object3D;
  baseQuat: THREE.Quaternion;
  steerAxis: THREE.Vector3;
};

export type Wheel = {
  object: THREE.Object3D;
  isRear: boolean;
  baseQuat: THREE.Quaternion;
  /** Axle direction, in the wheel's own parent space. */
  spinAxis: THREE.Vector3;
  /** Vertical (steering) axis, in the wheel's own parent space. */
  steerAxis: THREE.Vector3;
  /** Brake hardware co-located with this wheel; steers with it, never spins. */
  hubs: Hub[];
};

export type CarRig = {
  /** Outer group the scene animates: position / yaw / roll / pitch. */
  group: THREE.Group;
  /** Inner node holding the model, carrying the base orientation fix. */
  model: THREE.Object3D;
  wheels: Wheel[];
  headlightSpots: THREE.SpotLight[];
  /** Local-space positions of the headlamps, for smoke/volumetric placement. */
  headlightAnchors: THREE.Vector3[];
  /** Local-space positions of the rear contact patches (burnout smoke origin). */
  rearTireAnchors: THREE.Vector3[];
  /** Local-space positions of the exhaust tips (backfire origin). */
  exhaustAnchors: THREE.Vector3[];
  setHeadlights: (v: number) => void;
  setTaillights: (v: number, braking: number) => void;
  dispose: () => void;
  report: CarRigReport;
};

export type CarRigReport = {
  source: "glb" | "none";
  wheelCount: number;
  rearWheels: number;
  frontWheels: number;
  headlightMaterials: string[];
  taillightMaterials: string[];
  spotlights: number;
  hubAssemblies: number;
  size: [number, number, number];
};

type EmissiveGroup = { mat: THREE.MeshStandardMaterial; base: THREE.Color; strength: number };

export function createCarRig(): CarRig & { load: (url: string) => Promise<void> } {
  const group = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = CAR.baseYaw;
  group.add(model);

  const wheels: Wheel[] = [];
  const headlightSpots: THREE.SpotLight[] = [];
  const headlightAnchors: THREE.Vector3[] = [];
  const rearTireAnchors: THREE.Vector3[] = [];
  const exhaustAnchors: THREE.Vector3[] = [];
  const headEmissive: EmissiveGroup[] = [];
  const tailEmissive: EmissiveGroup[] = [];
  const brakeEmissive: EmissiveGroup[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const report: CarRigReport = {
    source: "none",
    wheelCount: 0,
    rearWheels: 0,
    frontWheels: 0,
    headlightMaterials: [],
    taillightMaterials: [],
    spotlights: 0,
    hubAssemblies: 0,
    size: [0, 0, 0],
  };

  function load(url: string) {
    return new Promise<void>((resolve, reject) => {
      new GLTFLoader().load(
        url,
        (gltf) => {
          try {
            build(gltf.scene);
            resolve();
          } catch (err) {
            reject(err);
          }
        },
        undefined,
        (err) => reject(err)
      );
    });
  }

  function build(scene: THREE.Object3D) {
    scene.updateWorldMatrix(true, true);

    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    box.getSize(size);
    report.size = [+size.x.toFixed(2), +size.y.toFixed(2), +size.z.toFixed(2)];

    // Model is authored in metres; only rescale if it clearly isn't.
    const longest = Math.max(size.x, size.z);
    const scale = longest > 0.5 && longest < 20 ? CAR.scale : 4.6 / (longest || 1);
    scene.scale.setScalar(scale);
    scene.updateWorldMatrix(true, true);

    // sit it exactly on the road
    const grounded = new THREE.Box3().setFromObject(scene);
    scene.position.y -= grounded.min.y;
    scene.updateWorldMatrix(true, true);

    model.add(scene);

    const centre = new THREE.Box3().setFromObject(scene).getCenter(new THREE.Vector3());

    // ---- wheels -------------------------------------------------------
    const wheelRoots = new Set<THREE.Object3D>();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      const chain = chainNames(o, scene);
      if (chain.some((n) => STATIC_HARDWARE.test(n))) return;
      const isWheel = chain.some((n) => tokenize(n).some((t) => WHEEL_TOKENS.has(t)));
      if (!isWheel) return;

      // Rotate the highest ancestor that still describes this wheel, so all of
      // a wheel's parts (rim, tyre, logo) turn together as one unit.
      let root: THREE.Object3D = o;
      let cur: THREE.Object3D | null = o.parent;
      while (cur && cur !== scene) {
        if (tokenize(cur.name).some((t) => WHEEL_TOKENS.has(t))) root = cur;
        cur = cur.parent;
      }
      wheelRoots.add(root);
    });

    const modelQuat = new THREE.Quaternion();
    scene.getWorldQuaternion(modelQuat);
    // the axle runs across the car's width (model-space X); steering is about
    // the vertical (model-space Y). Both are resolved per-wheel into that
    // wheel's own parent space so baked export rotations can't flip them.
    const axleWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(modelQuat).normalize();
    const upWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(modelQuat).normalize();
    const centreLocalZ = scene.worldToLocal(centre.clone()).z;

    for (const root of wheelRoots) {
      const pos = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
      const local = scene.worldToLocal(pos.clone());

      const parentQuat = new THREE.Quaternion();
      (root.parent ?? scene).getWorldQuaternion(parentQuat);
      const inv = parentQuat.clone().invert();

      wheels.push({
        object: root,
        // model faces +Z, so rear wheels are the ones behind the centre
        isRear: local.z < centreLocalZ,
        baseQuat: root.quaternion.clone(),
        spinAxis: axleWorld.clone().applyQuaternion(inv).normalize(),
        steerAxis: upWorld.clone().applyQuaternion(inv).normalize(),
        hubs: [],
      });
    }

    // ---- brake hardware ------------------------------------------------
    // Discs and calipers are modelled as separate groups sitting at the wheel
    // centres rather than as wheel children. They're excluded from spinning
    // (a rotating caliper is obviously wrong), but they must still *steer*
    // with the hub carrier — otherwise the fronts stay pointing straight and
    // visibly tear out of the wheel as soon as any lock is applied.
    const hubGroups: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) return;
      if (!STATIC_HARDWARE.test(o.name)) return;
      // only the outermost matching group, so nested parts aren't double-added
      let ancestorMatches = false;
      let cur: THREE.Object3D | null = o.parent;
      while (cur && cur !== scene) {
        if (STATIC_HARDWARE.test(cur.name)) ancestorMatches = true;
        cur = cur.parent;
      }
      if (ancestorMatches) return;
      let hasMesh = false;
      o.traverse((m) => {
        if ((m as THREE.Mesh).isMesh) hasMesh = true;
      });
      if (hasMesh) hubGroups.push(o);
    });

    const wheelCentres = wheels.map((w) =>
      new THREE.Box3().setFromObject(w.object).getCenter(new THREE.Vector3())
    );

    for (const hub of hubGroups) {
      const c = new THREE.Box3().setFromObject(hub).getCenter(new THREE.Vector3());
      let best = -1;
      let bestDist = Infinity;
      for (let i = 0; i < wheelCentres.length; i++) {
        const d = c.distanceTo(wheelCentres[i]);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      // must be genuinely co-located with a wheel, not just similarly named
      if (best < 0 || bestDist > 0.4) continue;

      const parentQuat = new THREE.Quaternion();
      (hub.parent ?? scene).getWorldQuaternion(parentQuat);
      wheels[best].hubs.push({
        object: hub,
        baseQuat: hub.quaternion.clone(),
        steerAxis: upWorld
          .clone()
          .applyQuaternion(parentQuat.clone().invert())
          .normalize(),
      });
    }
    report.hubAssemblies = wheels.reduce((n, w) => n + w.hubs.length, 0);

    // ---- exhaust anchors (backfire origin) -----------------------------
    // Derived from the body's rear face rather than hunting for tip meshes,
    // which aren't reliably named in this export.
    const localBox = new THREE.Box3().setFromObject(scene);
    const minLocal = model.worldToLocal(localBox.min.clone());
    const maxLocal = model.worldToLocal(localBox.max.clone());
    const rearZ = Math.min(minLocal.z, maxLocal.z);
    exhaustAnchors.push(
      new THREE.Vector3(0.42, 0.3, rearZ + 0.12),
      new THREE.Vector3(-0.42, 0.3, rearZ + 0.12)
    );

    report.wheelCount = wheels.length;
    report.rearWheels = wheels.filter((w) => w.isRear).length;
    report.frontWheels = wheels.length - report.rearWheels;

    for (const w of wheels) {
      if (!w.isRear) continue;
      const p = new THREE.Box3().setFromObject(w.object).getCenter(new THREE.Vector3());
      const local = model.worldToLocal(p.clone());
      local.y = 0.05;
      rearTireAnchors.push(local);
    }

    // ---- lamps --------------------------------------------------------
    const seen = new Set<string>();
    const headMatch = /lowbeam|highbeam|hedlight|headlight|runninglight|drl/i;
    const tailMatch = /taillight|tail_light|rearlight/i;
    const brakeMatch = /chmsl|stoplight|brakelight/i;

    const headMeshes: THREE.Mesh[] = [];

    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      for (const raw of mats) {
        const mat = raw as THREE.MeshStandardMaterial;
        if (!mat || !("emissive" in mat)) continue;
        const name = mat.name || "";

        const isHead = headMatch.test(name);
        const isTail = tailMatch.test(name);
        const isBrake = brakeMatch.test(name);
        if (!isHead && !isTail && !isBrake) continue;

        if (isHead) headMeshes.push(mesh);

        const key = name + "|" + mat.uuid;
        if (seen.has(key)) continue;
        seen.add(key);

        // Lamps that ship with no emissive colour still need to glow, so give
        // them an appropriate one; ones that already have it keep their hue.
        const hasEmissive =
          mat.emissive && (mat.emissive.r > 0 || mat.emissive.g > 0 || mat.emissive.b > 0);
        if (!hasEmissive) {
          mat.emissive = new THREE.Color(isHead ? 0xfff2dc : 0xff1a10);
        }
        mat.emissiveIntensity = 0;
        mat.toneMapped = false;

        const entry: EmissiveGroup = {
          mat,
          base: mat.emissive.clone(),
          strength: isHead
            ? /runninglight|drl/i.test(name)
              ? LIGHTS.drlMax
              : /highbeam/i.test(name)
                ? LIGHTS.highbeamMax
                : LIGHTS.lowbeamMax
            : isBrake
              ? LIGHTS.brakeMax
              : LIGHTS.taillightMax,
        };

        if (isHead) {
          headEmissive.push(entry);
          report.headlightMaterials.push(name);
        } else if (isBrake) {
          brakeEmissive.push(entry);
          report.taillightMaterials.push(name);
        } else {
          tailEmissive.push(entry);
          report.taillightMaterials.push(name);
        }
      }
    });

    // Derive headlamp anchors from the actual lamp geometry, split L/R by the
    // sign of their x offset, so spotlights sit exactly on the real lamps.
    if (headMeshes.length) {
      const left: THREE.Vector3[] = [];
      const right: THREE.Vector3[] = [];
      for (const mesh of headMeshes) {
        const c = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3());
        const local = model.worldToLocal(c.clone());
        (local.x >= 0 ? left : right).push(local);
      }
      const avg = (list: THREE.Vector3[]) =>
        list
          .reduce((a, v) => a.add(v), new THREE.Vector3())
          .multiplyScalar(1 / Math.max(1, list.length));
      if (left.length) headlightAnchors.push(avg(left));
      if (right.length) headlightAnchors.push(avg(right));
    }

    // Fall back to sensible positions if the model had no identifiable lamps.
    if (!headlightAnchors.length) {
      const half = size.z / 2;
      headlightAnchors.push(
        new THREE.Vector3(0.62, 0.68, half - 0.1),
        new THREE.Vector3(-0.62, 0.68, half - 0.1)
      );
    }

    for (const anchor of headlightAnchors) {
      const spot = new THREE.SpotLight(0xfff0d6, 0, 55, 0.52, 0.42, 1.4);
      spot.position.copy(anchor);
      const target = new THREE.Object3D();
      // aim down the car's nose (+Z local) and very slightly down
      target.position.set(anchor.x * 0.55, anchor.y - 2.2, anchor.z + 24);
      model.add(target);
      spot.target = target;
      model.add(spot);
      headlightSpots.push(spot);
    }
    report.spotlights = headlightSpots.length;
    report.source = "glb";
  }

  function setHeadlights(v: number) {
    const k = Math.max(0, Math.min(1, v));
    for (const spot of headlightSpots) spot.intensity = k * LIGHTS.headlightMax;
    for (const e of headEmissive) e.mat.emissiveIntensity = k * e.strength;
  }

  function setTaillights(v: number, braking: number) {
    const k = Math.max(0, Math.min(1, v));
    for (const e of tailEmissive) e.mat.emissiveIntensity = k * e.strength;
    for (const e of brakeEmissive) {
      e.mat.emissiveIntensity = Math.max(0, Math.min(1, braking)) * e.strength;
    }
  }

  function dispose() {
    for (const d of disposables) d.dispose();
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
  }

  return {
    group,
    model,
    wheels,
    headlightSpots,
    headlightAnchors,
    rearTireAnchors,
    exhaustAnchors,
    setHeadlights,
    setTaillights,
    dispose,
    report,
    load,
  };
}
