/**
 * Every tunable value for the cinematic hero lives here.
 *
 * Want a change? Edit one number:
 *   "make the burnout longer"      -> PHASES.burnout / PHASES.breakTraction
 *   "make the drift more aggressive"-> DRIFT.maxSlipAngle / DRIFT.path
 *   "move the camera closer"        -> CAMERA.*.dist
 *   "headlights turn on later"      -> PHASES.headlights
 */

/**
 * Phase boundaries as normalized hero progress (0 = top of hero, 1 = end of
 * the pinned sequence). Each entry is the point at which that phase *ends*.
 * Keep them ascending and within 0..1.
 */
export const PHASES = {
  darkness: 0.07,
  headlights: 0.19,
  reveal: 0.37,
  buildup: 0.52,
  burnout: 0.66,
  breakTraction: 0.79,
  drift: 0.93,
  exit: 1.0,
} as const;

/** Total pinned scroll distance, as a % of viewport height. */
export const HERO_SCROLL_LENGTH = "520%";

export const CAR = {
  /**
   * Extra yaw applied to the model *inside* the car group.
   *
   * The rig drives the group's yaw from `atan2(tangent.x, tangent.z)`, a
   * convention that already assumes the object's nose is its local +Z. This
   * GLB is authored nose-to-+Z (verified: headlamps sit at z ≈ +1.8), so no
   * correction is needed. Only change this if a replacement model faces a
   * different axis — e.g. Math.PI for a nose-to--Z export.
   */
  baseYaw: 0,
  /** Model is authored at real-world scale (4.7m long); no rescale needed. */
  scale: 1,
  /** Measured wheel radius in metres — drives spin from distance travelled. */
  wheelRadius: 0.4,
};

export const DRIFT = {
  /**
   * Control points of the car's path in world space (x, z).
   * The car accelerates along -X..+X while swinging out in Z, so the tangent
   * curves and the vehicle has a genuine arc to follow.
   */
  path: [
    [-26, -2.0],
    [-14, -1.6],
    [-5, -0.9],
    [2, 1.4],
    [9, 4.2],
    [17, 5.2],
    [30, 3.0],
    [46, -1.0],
  ] as [number, number][],
  /**
   * Peak slip angle in radians — how far the car's nose is rotated *away*
   * from its direction of travel at the height of the drift. This is what
   * makes it read as a drift rather than a car following a curve.
   */
  maxSlipAngle: 0.72,
  /**
   * Body roll (radians) per unit of lateral load, where lateral load is
   * `curvature (rad/m) * speed^2`. Raise for a softer, more rolling chassis;
   * lower for a stiffer, flatter one.
   */
  rollPerLatAccel: 1.5,
  maxRoll: 0.05,
  /**
   * Front-wheel counter-steer, as a fraction of the slip angle.
   *
   * Capped low on purpose: the arches are static geometry with no suspension
   * travel, so past ~15deg of lock the tyre penetrates the fender. The body
   * then hides the tyre's outer half while the rim stays visible through the
   * arch, which looks exactly like the tyre came off the wheel. Raise only as
   * far as the arch clearance on the current model allows.
   */
  steerFactor: 0.28,
  /** Hard ceiling on lock (radians), independent of how big slip gets. */
  maxSteer: 0.26,
  /** Nose-dive / squat under power. */
  maxPitch: 0.035,
};

export const SPEED = {
  /** Scalar 'velocity' per phase; drives wheel spin + smoke intensity. */
  idle: 0,
  buildup: 0.35,
  burnout: 0.55,
  drift: 1.0,
  exit: 1.5,
  /** Extra rear-wheel overspeed while traction is broken (multiplier). */
  rearSlipMultiplier: 3.4,
};

export const LIGHTS = {
  /** Ambient/hemisphere floor — deliberately near-zero so phase 1 is black. */
  ambientDark: 0.02,
  ambientLit: 0.30,
  hemiDark: 0.015,
  hemiLit: 0.34,
  keyDark: 0,
  keyLit: 2.1,
  rimDark: 0,
  rimLit: 34,
  edgeDark: 0,
  edgeLit: 46,
  /** Headlight spotlights (watts-ish, physically-ish scaled). */
  headlightMax: 95,
  drlMax: 3.2,
  lowbeamMax: 5.0,
  highbeamMax: 8.5,
  taillightMax: 2.4,
  brakeMax: 6.0,
};

export const FOG = {
  dark: 0.115,
  reveal: 0.055,
  drift: 0.036,
  exit: 0.08,
};

export const SMOKE = {
  countHigh: 1100,
  countLow: 240,
  /** Puffs emitted per second at full burnout. */
  emitRateHigh: 240,
  emitRateLow: 70,
  /** Seconds a puff lives before recycling. */
  life: 4.2,
  /** How far a puff drifts back/up over its life. */
  driftBack: 7.5,
  rise: 2.6,
  spread: 2.6,
  /** Starting sprite size, and how fast it billows outward. */
  sizeMin: 0.9,
  sizeVar: 1.1,
  growthMin: 2.0,
  growthVar: 2.8,
  maxOpacity: 0.62,
};

export const BACKFIRE = {
  enabled: true,
  /** Point-light punch per pop. */
  lightIntensity: 30,
  /** Seconds between pops (randomised per pop). */
  minInterval: 0.08,
  maxInterval: 0.44,
  /** How fast a pop fades; higher = snappier. */
  decay: 8.5,
  flameSize: 0.34,
  color: 0xff8a2e,
};

/**
 * Camera keyframes. `dist`/`height`/`side` are relative to the car, so the
 * camera behaves like an operator tracking the vehicle rather than a rigid
 * parent. `lookAhead` biases the aim point along the car's heading.
 */
export const CAMERA = {
  fov: 34,
  fovMobile: 46,
  keys: [
    { at: 0.0, dist: 7.5, height: 0.9, side: -3.2, lookAhead: 1.0 },
    { at: PHASES.darkness, dist: 6.6, height: 0.85, side: -2.6, lookAhead: 1.2 },
    { at: PHASES.headlights, dist: 5.6, height: 0.78, side: -1.6, lookAhead: 1.4 },
    { at: PHASES.reveal, dist: 6.2, height: 1.35, side: 3.4, lookAhead: 0.6 },
    { at: PHASES.buildup, dist: 5.4, height: 0.72, side: 4.2, lookAhead: 0.2 },
    { at: PHASES.burnout, dist: 6.0, height: 1.5, side: 5.0, lookAhead: -0.4 },
    { at: PHASES.breakTraction, dist: 7.4, height: 2.1, side: 2.0, lookAhead: 1.6 },
    { at: PHASES.drift, dist: 8.2, height: 1.7, side: -4.4, lookAhead: 2.2 },
    { at: 1.0, dist: 10.5, height: 2.4, side: -6.5, lookAhead: 3.0 },
  ],
  /** Higher = laggier, more 'handheld operator'. 0 = rigid. */
  followLag: 0.055,
};

export const MOBILE = {
  maxWidth: 860,
  cameraDistScale: 1.42,
  smokeScale: 0.3,
  pixelRatioCap: 1,
};
