import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createCarRig, type CarRigReport } from "./carRig";
import { createSmoke } from "./smoke";
import { sampleTrajectory, phase, smoothstep, lerp, sampleKeys } from "./trajectory";
import { BACKFIRE, CAMERA, CAR, DRIFT, FOG, LIGHTS, MOBILE, PHASES, SMOKE } from "./heroConfig";

export type HeroSceneOptions = {
  quality: "high" | "low";
  reducedMotion: boolean;
  onReady?: (report: CarRigReport) => void;
};

export type HeroSceneHandle = {
  /** The single input: normalized hero progress 0..1. */
  setProgress: (p: number) => void;
  resize: () => void;
  dispose: () => void;
};

export function createHeroScene(
  container: HTMLElement,
  opts: HeroSceneOptions
): HeroSceneHandle {
  const low = opts.quality === "low";

  // ---------------------------------------------------------------- renderer
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !low,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? MOBILE.pixelRatioCap : 1.75));
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x05050a, FOG.dark);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(low ? CAMERA.fovMobile : CAMERA.fov, 1, 0.1, 300);

  // Environment only for reflections on the paint; intensity is animated so
  // the car isn't lit by it during the blackout phase.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0;

  // ---------------------------------------------------------------- lighting
  const ambient = new THREE.AmbientLight(0x8892a6, LIGHTS.ambientDark);
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0x5d6a80, 0x04040a, LIGHTS.hemiDark);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xf3ecdd, 0);
  key.position.set(9, 13, 7);
  if (!low) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    const c = key.shadow.camera;
    c.left = -14;
    c.right = 14;
    c.top = 14;
    c.bottom = -14;
    c.near = 1;
    c.far = 48;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
  }
  scene.add(key);
  scene.add(key.target);

  const rim = new THREE.SpotLight(0xff2a2a, 0, 70, 0.75, 0.85, 1.6);
  scene.add(rim);
  const rimTarget = new THREE.Object3D();
  scene.add(rimTarget);
  rim.target = rimTarget;

  const edge = new THREE.SpotLight(0xdfe9ff, 0, 80, 0.6, 0.7, 1.6);
  scene.add(edge);
  const edgeTarget = new THREE.Object3D();
  scene.add(edgeTarget);
  edge.target = edgeTarget;

  // ------------------------------------------------------------------- road
  const road = new THREE.Group();
  scene.add(road);

  let reflector: Reflector | null = null;
  if (low) {
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.92, metalness: 0.1 })
    );
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    road.add(plane);
  } else {
    reflector = new Reflector(new THREE.PlaneGeometry(400, 400), {
      textureWidth: 1024,
      textureHeight: 1024,
      color: 0x0d0d12,
    });
    reflector.rotation.x = -Math.PI / 2;
    road.add(reflector);

    const tint = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({
        color: 0x06060a,
        roughness: 0.86,
        metalness: 0.2,
        transparent: true,
        opacity: 0.8,
      })
    );
    tint.rotation.x = -Math.PI / 2;
    tint.position.y = 0.004;
    tint.receiveShadow = true;
    road.add(tint);
  }

  const laneMat = new THREE.MeshBasicMaterial({
    color: 0xdfe2ea,
    transparent: true,
    opacity: 0,
  });
  for (let i = -22; i <= 34; i++) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.14), laneMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(i * 7, 0.012, 6.6);
    road.add(dash);
  }

  // ------------------------------------------------------------------- car
  const rig = createCarRig();
  scene.add(rig.group);

  let carReady = false;
  rig
    .load("/assets/car.glb")
    .then(() => {
      carReady = true;
      buildLightCones();
      buildBackfire();
      opts.onReady?.(rig.report);
    })
    .catch(() => {
      // Model missing or unreadable: the scene still runs (lighting, road,
      // smoke) so the page degrades instead of breaking.
      opts.onReady?.(rig.report);
    });

  // volumetric-ish beam cones so the headlights read in the haze
  const coneMats: THREE.Material[] = [];
  const cones: THREE.Mesh[] = [];
  function buildLightCones() {
    if (low) return;
    for (const anchor of rig.headlightAnchors) {
      const len = 17;
      const geo = new THREE.ConeGeometry(1.5, len, 24, 1, true);
      geo.translate(0, -len / 2, 0);
      geo.rotateX(Math.PI / 2);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uOpacity: { value: 0 } },
        vertexShader: `
          varying vec2 vUv;
          void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
        `,
        fragmentShader: `
          uniform float uOpacity; varying vec2 vUv;
          void main(){
            float along = smoothstep(1.0, 0.0, vUv.y);
            float edge  = smoothstep(0.0, 0.45, vUv.y);
            gl_FragColor = vec4(vec3(1.0, 0.95, 0.85), along * edge * 0.13 * uOpacity);
          }
        `,
      });
      const cone = new THREE.Mesh(geo, mat);
      cone.position.copy(anchor).add(new THREE.Vector3(0, 0, 0.3));
      cone.rotation.x = -0.045;
      cone.renderOrder = 2;
      rig.model.add(cone);
      cones.push(cone);
      coneMats.push(mat);
    }
  }

  // ----------------------------------------------------------------- smoke
  const smoke = createSmoke(low ? SMOKE.countLow : SMOKE.countHigh);
  scene.add(smoke.points);

  // -------------------------------------------------------------- backfire
  // Exhaust pops: a flash sprite plus a real point light, so the flame also
  // throws light onto the road and rear bodywork rather than floating on top.
  const backfireLights: THREE.PointLight[] = [];
  const backfireFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.SphereGeometry(BACKFIRE.flameSize, 10, 8);
  const flameMat = new THREE.MeshBasicMaterial({
    color: BACKFIRE.color,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  function buildBackfire() {
    if (!BACKFIRE.enabled) return;
    for (const anchor of rig.exhaustAnchors) {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.copy(anchor);
      flame.visible = false;
      rig.model.add(flame);
      backfireFlames.push(flame);

      if (!low) {
        const light = new THREE.PointLight(BACKFIRE.color, 0, 9, 2);
        light.position.copy(anchor);
        rig.model.add(light);
        backfireLights.push(light);
      }
    }
  }

  // ------------------------------------------------------------------ loop
  const clock = new THREE.Clock();
  let progress = 0;
  let raf = 0;

  let wheelAngle = 0;
  let rearAngle = 0;
  let lastDistance = 0;
  let emitAccum = 0;

  const camPos = new THREE.Vector3();
  const camAim = new THREE.Vector3();
  const smoothAim = new THREE.Vector3(0, 0.6, 0);
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const tmpWorld = new THREE.Vector3();
  const driftVec = new THREE.Vector3();
  const spinQuat = new THREE.Quaternion();
  const steerQuat = new THREE.Quaternion();
  const hubQuat = new THREE.Quaternion();
  const steeredAxle = new THREE.Vector3();

  let popTimer = 0;
  let popNext = 0.2;
  let popValue = 0;

  let camInit = false;

  function setProgress(p: number) {
    progress = Math.max(0, Math.min(1, p));
  }

  function frame(dt: number) {
    const p = progress;
    const pose = sampleTrajectory(p);

    // ---- car transform
    rig.group.position.set(pose.x, 0, pose.z);
    rig.group.rotation.set(pose.pitch, pose.yaw, pose.roll, "YXZ");

    // ---- wheels: rolling from real distance, plus burnout overspeed
    const dDist = pose.distance - lastDistance;
    lastDistance = pose.distance;
    const rolling = dDist / CAR.wheelRadius;
    wheelAngle += rolling;
    // wheels spinning faster than the road = the tyres are lit up
    const slipSpin = pose.speed * (pose.rearSlipFactor - 1) * 26 * dt;
    rearAngle += rolling + slipSpin;

    // counter-steer: the driver winds opposite lock into the slide, clamped to
    // what the (static, non-articulated) wheel arches can actually clear
    const steer = THREE.MathUtils.clamp(
      -pose.slip * DRIFT.steerFactor,
      -DRIFT.maxSteer,
      DRIFT.maxSteer
    );
    for (const w of rig.wheels) {
      // spinAxis/steerAxis are expressed in the wheel's PARENT space, so they
      // must be applied by pre-multiplying the rest pose. Post-multiplying
      // (base * steer) would reinterpret them through the base rotation — and
      // these wheels carry a baked -90deg X from the FBX conversion, which
      // turned "steer about vertical" into "roll about the car's long axis".
      if (w.isRear) {
        spinQuat.setFromAxisAngle(w.spinAxis, rearAngle);
        w.object.quaternion.copy(spinQuat).multiply(w.baseQuat);
      } else {
        steerQuat.setFromAxisAngle(w.steerAxis, steer);
        // the axle turns with the steering, so spin about the steered axle
        steeredAxle.copy(w.spinAxis).applyQuaternion(steerQuat);
        spinQuat.setFromAxisAngle(steeredAxle, wheelAngle);
        w.object.quaternion.copy(spinQuat).multiply(steerQuat).multiply(w.baseQuat);

        // Brake hardware turns with the hub carrier but never spins, exactly
        // as on the real car. Without this the discs and calipers stay
        // pointing straight ahead and tear out through the steered wheel.
        for (const hub of w.hubs) {
          hubQuat.setFromAxisAngle(hub.steerAxis, steer);
          hub.object.quaternion.copy(hubQuat).multiply(hub.baseQuat);
        }
      }
    }

    // ---- phase-driven lighting
    const headOn = smoothstep(phase(p, PHASES.darkness, PHASES.headlights));
    const revealed = smoothstep(phase(p, PHASES.headlights * 0.92, PHASES.reveal));
    const exiting = smoothstep(phase(p, PHASES.drift, 1));

    if (carReady) {
      rig.setHeadlights(headOn);
      // brake lights glow while the car sits on the brakes for the burnout,
      // then release the moment traction breaks and it launches
      const braking =
        smoothstep(phase(p, PHASES.reveal, PHASES.buildup)) *
        (1 - smoothstep(phase(p, PHASES.burnout, PHASES.breakTraction)));
      rig.setTaillights(headOn * 0.75, braking);
    }
    for (const m of coneMats) {
      (m as THREE.ShaderMaterial).uniforms.uOpacity.value = headOn * (1 - exiting * 0.7);
    }

    ambient.intensity = lerp(LIGHTS.ambientDark, LIGHTS.ambientLit, revealed);
    hemi.intensity = lerp(LIGHTS.hemiDark, LIGHTS.hemiLit, revealed);
    key.intensity = lerp(LIGHTS.keyDark, LIGHTS.keyLit, revealed);
    rim.intensity = lerp(LIGHTS.rimDark, LIGHTS.rimLit, revealed) * (0.55 + 0.45 * (1 - exiting));
    edge.intensity = lerp(LIGHTS.edgeDark, LIGHTS.edgeLit, revealed);
    scene.environmentIntensity = revealed * 0.5;
    laneMat.opacity = revealed * 0.13;

    fog.density =
      p < PHASES.reveal
        ? lerp(FOG.dark, FOG.reveal, smoothstep(phase(p, PHASES.headlights, PHASES.reveal)))
        : p < PHASES.drift
          ? lerp(FOG.reveal, FOG.drift, phase(p, PHASES.reveal, PHASES.drift))
          : lerp(FOG.drift, FOG.exit, phase(p, PHASES.drift, 1));

    // keep shaping lights travelling with the car
    const cx = pose.x;
    const cz = pose.z;
    key.position.set(cx + 8, 13, cz + 7);
    key.target.position.set(cx, 0.5, cz);
    key.target.updateMatrixWorld();
    rim.position.set(cx - 8, 6, cz - 8);
    rimTarget.position.set(cx, 0.7, cz);
    edge.position.set(cx + 9, 6.5, cz + 6);
    edgeTarget.position.set(cx, 0.7, cz);

    // ---- camera: an operator tracking the car, framed off its direction of
    // travel (not its yaw) so the drift reads as the car rotating in frame
    const k = sampleKeys(CAMERA.keys, p, (a, b, t) => ({
      dist: lerp(a.dist, b.dist, t),
      height: lerp(a.height, b.height, t),
      side: lerp(a.side, b.side, t),
      lookAhead: lerp(a.lookAhead, b.lookAhead, t),
    }));
    const distScale = low ? MOBILE.cameraDistScale : 1;

    fwd.set(Math.sin(pose.heading), 0, Math.cos(pose.heading));
    right.set(Math.cos(pose.heading), 0, -Math.sin(pose.heading));

    camPos
      .set(pose.x, 0, pose.z)
      .addScaledVector(fwd, -k.dist * distScale)
      .addScaledVector(right, k.side * distScale);
    camPos.y = k.height + 0.55;

    camAim
      .set(pose.x, 0.62, pose.z)
      .addScaledVector(fwd, k.lookAhead);

    if (!camInit) {
      camera.position.copy(camPos);
      smoothAim.copy(camAim);
      camInit = true;
    } else {
      const lag = 1 - Math.pow(CAMERA.followLag, dt);
      camera.position.lerp(camPos, lag);
      smoothAim.lerp(camAim, lag);
    }
    camera.lookAt(smoothAim);

    // ---- smoke: emitted at the rear contact patches, left behind in world space
    const burnout =
      smoothstep(phase(p, PHASES.buildup - 0.04, PHASES.burnout)) *
      (1 - smoothstep(phase(p, PHASES.drift, 1)));
    if (burnout > 0.02 && carReady && rig.rearTireAnchors.length) {
      const rate = burnout * (low ? SMOKE.emitRateLow : SMOKE.emitRateHigh);
      emitAccum += rate * dt;
      const n = Math.floor(emitAccum);
      emitAccum -= n;
      for (let i = 0; i < n; i++) {
        const anchor = rig.rearTireAnchors[i % rig.rearTireAnchors.length];
        tmpWorld.copy(anchor);
        rig.model.localToWorld(tmpWorld);
        tmpWorld.y = 0.08;
        // smoke is thrown backwards along travel and outwards from the slide
        driftVec
          .copy(fwd)
          .multiplyScalar(-1.6 - pose.speed * 1.4)
          .addScaledVector(right, Math.sin(pose.slip) * 3.2);
        smoke.emit(tmpWorld, driftVec, burnout);
      }
    }
    smoke.update(dt);

    // ---- backfire: irregular pops while the engine is loaded up
    if (BACKFIRE.enabled && backfireFlames.length) {
      // strongest through the burnout, tapering off as the drift is gathered
      const window =
        smoothstep(phase(p, PHASES.buildup - 0.03, PHASES.buildup + 0.03)) *
        (1 - smoothstep(phase(p, PHASES.drift, 1)));

      popValue = Math.max(0, popValue - dt * BACKFIRE.decay);
      if (window > 0.05) {
        popTimer += dt;
        if (popTimer >= popNext) {
          popTimer = 0;
          // irregular spacing so it never reads as a metronome
          popNext =
            BACKFIRE.minInterval +
            Math.random() * (BACKFIRE.maxInterval - BACKFIRE.minInterval);
          popValue = 0.55 + Math.random() * 0.45;
        }
      } else {
        popTimer = 0;
      }

      const flash = popValue * window;
      flameMat.opacity = flash * 0.9;
      for (let i = 0; i < backfireFlames.length; i++) {
        const f = backfireFlames[i];
        f.visible = flash > 0.01;
        // each tip pops slightly differently
        const jitter = 0.75 + ((i * 0.37 + popValue) % 1) * 0.5;
        f.scale.setScalar((0.35 + flash * 1.35) * jitter);
      }
      for (const l of backfireLights) {
        l.intensity = flash * BACKFIRE.lightIntensity;
      }
    }

    renderer.render(scene, camera);
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    frame(Math.min(clock.getDelta(), 1 / 30));
  }

  const resize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();

  const ro = new ResizeObserver(resize);
  ro.observe(container);

  tick();

  if (process.env.NODE_ENV !== "production") {
    (window as unknown as { __vagHero?: unknown }).__vagHero = {
      get progress() {
        return progress;
      },
      setProgress,
      camera,
      rig,
      report: () => rig.report,
      renderOnce: (dt = 1 / 60) => frame(dt),
      pose: () => sampleTrajectory(progress),
    };
  }

  return {
    setProgress,
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      smoke.dispose();
      rig.dispose();
      reflector?.dispose?.();
      for (const c of cones) c.geometry.dispose();
      for (const m of coneMats) m.dispose();
      flameGeo.dispose();
      flameMat.dispose();
      road.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose();
      });
      envRT.texture.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (canvas.parentElement === container) container.removeChild(canvas);
    },
  };
}
