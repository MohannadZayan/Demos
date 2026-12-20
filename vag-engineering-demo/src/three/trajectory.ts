import * as THREE from "three";
import { DRIFT, PHASES, SPEED } from "./heroConfig";

/** Local 0..1 progress within a phase window, clamped. */
export function phase(p: number, from: number, to: number) {
  if (to <= from) return p >= to ? 1 : 0;
  return Math.min(1, Math.max(0, (p - from) / (to - from)));
}

export const smoothstep = (t: number) => t * t * (3 - 2 * t);
export const easeInCubic = (t: number) => t * t * t;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Piecewise-linear interpolation across keyframes sorted by `at`. */
export function sampleKeys<T extends { at: number }>(
  keys: readonly T[],
  p: number,
  blend: (a: T, b: T, t: number) => Omit<T, "at">
) {
  if (p <= keys[0].at) return blend(keys[0], keys[0], 0);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p <= b.at) {
      const t = smoothstep(phase(p, a.at, b.at));
      return blend(a, b, t);
    }
  }
  const last = keys[keys.length - 1];
  return blend(last, last, 1);
}

const curve = new THREE.CatmullRomCurve3(
  DRIFT.path.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  "catmullrom",
  0.5
);

const _pos = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _tanAhead = new THREE.Vector3();

export type CarPose = {
  x: number;
  z: number;
  /** Direction of travel (radians, world). */
  heading: number;
  /** Where the nose actually points = heading + slip. */
  yaw: number;
  slip: number;
  roll: number;
  pitch: number;
  /** 0..~1.5 scalar velocity, drives wheel spin + smoke. */
  speed: number;
  /** Extra rear-wheel spin multiplier while traction is broken. */
  rearSlipFactor: number;
  /** Distance along the path in metres (for wheel rotation). */
  distance: number;
};

/**
 * Maps hero progress to how far along the path the car has travelled.
 *
 * Deliberately non-linear and keyed to the phases so each beat gets the screen
 * time it deserves: the car is parked through the reveal, barely creeps during
 * the burnout (wheels spinning, body still — that's what a burnout *is*), then
 * covers the curved middle of the path *during* the drift phase rather than
 * rocketing through it in the last few percent of scroll.
 */
const U_KEYS: Array<{ at: number; u: number; ease: (t: number) => number }> = [
  { at: PHASES.reveal, u: 0, ease: easeInCubic },
  { at: PHASES.buildup, u: 0.012, ease: easeInCubic },
  { at: PHASES.burnout, u: 0.038, ease: easeInCubic },
  // traction breaks: the car hooks up and launches — accelerating, so ease IN
  { at: PHASES.breakTraction, u: 0.14, ease: easeInCubic },
  // the drift itself sweeps the curved section of the path
  { at: PHASES.drift, u: 0.64, ease: (t) => t },
  // exit: powers away out of frame
  { at: 1, u: 1, ease: easeInCubic },
];

function pathU(p: number) {
  if (p <= U_KEYS[0].at) return 0;
  for (let i = 0; i < U_KEYS.length - 1; i++) {
    const a = U_KEYS[i];
    const b = U_KEYS[i + 1];
    if (p <= b.at) {
      return lerp(a.u, b.u, b.ease(phase(p, a.at, b.at)));
    }
  }
  return 1;
}

/** Slip angle: nose rotated away from travel direction. Peaks mid-drift. */
function slipAngle(p: number) {
  if (p <= PHASES.burnout) {
    // a hint of squirm as the rear starts to let go
    const t = phase(p, PHASES.breakTraction - 0.06, PHASES.burnout);
    return t * 0.05 * DRIFT.maxSlipAngle;
  }
  if (p <= PHASES.breakTraction) {
    const t = easeOutCubic(phase(p, PHASES.burnout, PHASES.breakTraction));
    return t * DRIFT.maxSlipAngle;
  }
  if (p <= PHASES.drift) {
    // held through the drift with a slight natural oscillation (counter-steer)
    const t = phase(p, PHASES.breakTraction, PHASES.drift);
    return DRIFT.maxSlipAngle * (1 - 0.18 * smoothstep(t) + 0.06 * Math.sin(t * Math.PI * 2));
  }
  // gathered up on exit
  const t = smoothstep(phase(p, PHASES.drift, 1));
  return DRIFT.maxSlipAngle * 0.82 * (1 - t);
}

function speedAt(p: number) {
  if (p <= PHASES.reveal) return SPEED.idle;
  if (p <= PHASES.buildup) {
    return lerp(SPEED.idle, SPEED.buildup, easeInCubic(phase(p, PHASES.reveal, PHASES.buildup)));
  }
  if (p <= PHASES.burnout) {
    return lerp(SPEED.buildup, SPEED.burnout, phase(p, PHASES.buildup, PHASES.burnout));
  }
  if (p <= PHASES.breakTraction) {
    return lerp(SPEED.burnout, SPEED.drift, easeOutCubic(phase(p, PHASES.burnout, PHASES.breakTraction)));
  }
  if (p <= PHASES.drift) return SPEED.drift;
  return lerp(SPEED.drift, SPEED.exit, phase(p, PHASES.drift, 1));
}

/**
 * Rear wheels overspeed relative to road speed whenever the tyres are lit up —
 * heavily during the burnout, tapering as the drift is gathered up.
 */
function rearSlip(p: number) {
  if (p <= PHASES.buildup) {
    return 1 + phase(p, PHASES.reveal, PHASES.buildup) * (SPEED.rearSlipMultiplier - 1) * 0.5;
  }
  if (p <= PHASES.burnout) return SPEED.rearSlipMultiplier;
  if (p <= PHASES.drift) {
    return lerp(SPEED.rearSlipMultiplier, 1.35, phase(p, PHASES.burnout, PHASES.drift));
  }
  return lerp(1.35, 1, phase(p, PHASES.drift, 1));
}

const totalLength = curve.getLength();

/** Shortest signed angular difference, wrapped to (-PI, PI]. */
function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function headingAt(u: number) {
  curve.getTangentAt(Math.min(1, Math.max(0, u)), _tanAhead);
  return Math.atan2(_tanAhead.x, _tanAhead.z);
}

/**
 * Half-width of the curvature stencil, in curve parameter units.
 *
 * Catmull-Rom tangents are only C1 and three.js reparameterises arc length
 * through a lookup table, so differencing over a tiny step returns noise
 * rather than curvature — narrow stencils made the body snap between the roll
 * clamps several degrees per frame. Averaging over a wide window gives a
 * signal smooth enough to drive body lean directly.
 */
const CURVATURE_STENCIL = 0.1;

export function sampleTrajectory(p: number): CarPose {
  const u = Math.min(1, Math.max(0, pathU(p)));
  curve.getPointAt(u, _pos);
  curve.getTangentAt(u, _tan);

  const heading = Math.atan2(_tan.x, _tan.z);

  // Central difference over a wide stencil -> d(heading)/du, then convert to
  // curvature (rad per metre) using the arc-length-parameterised curve.
  const h = CURVATURE_STENCIL;
  const dHeadingDu =
    wrapAngle(headingAt(u + h) - headingAt(u - h)) / (2 * h);
  const curvature = dHeadingDu / totalLength;

  const speed = speedAt(p);
  const slip = slipAngle(p);

  // Lateral load ~ curvature * v^2. The body leans *out* of the corner, so the
  // roll opposes the turn direction.
  //
  // Saturated with tanh rather than a hard clamp: a clamp parks the value flat
  // against the limit and then jumps off it, which reads as the body snapping
  // between two rails. tanh is linear for small loads and eases smoothly into
  // the limit, so the chassis loads up and unloads continuously.
  const latAccel = curvature * speed * speed;
  const roll =
    -DRIFT.maxRoll * Math.tanh((latAccel * DRIFT.rollPerLatAccel) / DRIFT.maxRoll);

  // squat under power during the burnout, dive as it gathers up
  const powerPhase = phase(p, PHASES.buildup, PHASES.breakTraction);
  const pitch =
    -DRIFT.maxPitch * Math.sin(powerPhase * Math.PI) -
    DRIFT.maxPitch * 0.4 * phase(p, PHASES.drift, 1);

  return {
    x: _pos.x,
    z: _pos.z,
    heading,
    yaw: heading + slip,
    slip,
    roll,
    pitch,
    speed,
    rearSlipFactor: rearSlip(p),
    distance: u * totalLength,
  };
}
