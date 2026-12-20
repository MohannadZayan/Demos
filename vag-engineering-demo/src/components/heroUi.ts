import { createTimeline, stagger, utils } from "animejs";
import { PHASES } from "@/three/heroConfig";

/**
 * Anime.js owns the hero's DOM/UI choreography (typography, HUD, CTA).
 * Three.js owns the car. They never animate the same thing.
 *
 * The timeline is built with autoplay:false and a fixed virtual duration, then
 * *seeked* from the scroll progress. That keeps the UI perfectly in step with
 * the 3D scene and makes it reversible for free when scrolling back up.
 */

export const UI_DURATION = 1000;

/** Convert a normalized hero phase boundary into timeline milliseconds. */
const at = (p: number) => p * UI_DURATION;

export type HeroUiRefs = {
  eyebrow: HTMLElement | null;
  titleChars: HTMLElement[];
  rule: HTMLElement | null;
  tagline: HTMLElement | null;
  metaItems: HTMLElement[];
  cta: HTMLElement | null;
  scrollHint: HTMLElement | null;
  stageLabel: HTMLElement | null;
};

export function buildHeroUiTimeline(refs: HeroUiRefs) {
  const tl = createTimeline({ autoplay: false, defaults: { ease: "outExpo" } });

  // Nothing is visible during the blackout — the headlights are the first
  // thing the eye is given.
  if (refs.eyebrow) {
    tl.add(
      refs.eyebrow,
      { opacity: [0, 1], filter: ["blur(6px)", "blur(0px)"], y: [8, 0], duration: at(0.07) },
      at(PHASES.darkness)
    ).add(
      refs.eyebrow,
      { opacity: 0, y: -6, duration: at(0.06) },
      at(PHASES.buildup)
    );
  }

  // Headline resolves out of the dark as the car does, letter by letter.
  if (refs.titleChars.length) {
    tl.add(
      refs.titleChars,
      {
        opacity: [0, 1],
        y: ["0.5em", "0em"],
        filter: ["blur(14px)", "blur(0px)"],
        duration: at(0.13),
        delay: stagger(at(0.006)),
      },
      at(PHASES.headlights * 0.96)
    );
  }

  if (refs.rule) {
    tl.add(
      refs.rule,
      { scaleX: [0, 1], opacity: [0, 1], duration: at(0.1) },
      at(PHASES.reveal * 0.82)
    );
  }

  if (refs.tagline) {
    tl.add(
      refs.tagline,
      { opacity: [0, 1], y: [14, 0], duration: at(0.09) },
      at(PHASES.reveal * 0.9)
    );
  }

  if (refs.metaItems.length) {
    tl.add(
      refs.metaItems,
      { opacity: [0, 1], y: [10, 0], duration: at(0.07), delay: stagger(at(0.012)) },
      at(PHASES.reveal)
    );
  }

  if (refs.cta) {
    tl.add(
      refs.cta,
      { opacity: [0, 1], y: [12, 0], scale: [0.96, 1], duration: at(0.08) },
      at(PHASES.reveal + 0.02)
    );
  }

  if (refs.scrollHint) {
    tl.add(
      refs.scrollHint,
      { opacity: [0, 0.85], duration: at(0.05) },
      at(0.012)
    ).add(refs.scrollHint, { opacity: 0, duration: at(0.05) }, at(PHASES.headlights));
  }

  // Everything clears out before the pin releases so the hand-off to the next
  // section is a dissolve rather than a cut.
  const outTargets = [
    refs.eyebrow,
    refs.rule,
    refs.tagline,
    refs.cta,
    ...refs.metaItems,
  ].filter(Boolean) as HTMLElement[];

  if (refs.titleChars.length) {
    tl.add(
      refs.titleChars,
      {
        opacity: 0,
        y: "-0.35em",
        filter: "blur(10px)",
        duration: at(0.08),
        delay: stagger(at(0.003)),
        ease: "inQuad",
      },
      at(PHASES.drift)
    );
  }
  if (outTargets.length) {
    tl.add(
      outTargets,
      { opacity: 0, y: -10, duration: at(0.07), ease: "inQuad" },
      at(PHASES.drift - 0.02)
    );
  }

  tl.pause();
  return tl;
}

/** Discrete phase name for the HUD readout. */
export function phaseLabel(p: number) {
  if (p < PHASES.darkness) return "STANDBY";
  if (p < PHASES.headlights) return "IGNITION";
  if (p < PHASES.reveal) return "REVEAL";
  if (p < PHASES.buildup) return "STAGE 2 // LAUNCH CONTROL";
  if (p < PHASES.burnout) return "BURNOUT";
  if (p < PHASES.breakTraction) return "TRACTION LOST";
  if (p < PHASES.drift) return "DRIFT";
  return "DEPART";
}

export function cleanupHeroUi(targets: (HTMLElement | null)[]) {
  const list = targets.filter(Boolean) as HTMLElement[];
  if (list.length) utils.remove(list);
}
