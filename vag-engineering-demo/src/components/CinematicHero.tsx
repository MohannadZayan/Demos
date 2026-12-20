"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useGSAP } from "@gsap/react";
import { getGsap } from "@/lib/gsap";
import MagneticButton from "./MagneticButton";
import { buildHeroUiTimeline, phaseLabel, UI_DURATION, type HeroUiRefs } from "./heroUi";
import { HERO_SCROLL_LENGTH, MOBILE } from "@/three/heroConfig";
import type { HeroSceneHandle } from "@/three/heroScene";

const TITLE = "VAG ENGINEERING";

const META = [
  "ECU // TCU CALIBRATION",
  "DYNO VERIFIED",
  "NASR CITY · CAIRO",
];

function subscribeMedia(query: string) {
  return (onChange: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  };
}

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    subscribeMedia(query),
    () => window.matchMedia(query).matches,
    () => false
  );
}

export default function CinematicHero() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HeroSceneHandle | null>(null);

  const eyebrowRef = useRef<HTMLParagraphElement>(null);
  const titleCharRefs = useRef<HTMLElement[]>([]);
  const ruleRef = useRef<HTMLSpanElement>(null);
  const taglineRef = useRef<HTMLParagraphElement>(null);
  const metaRefs = useRef<HTMLElement[]>([]);
  const ctaRef = useRef<HTMLDivElement>(null);
  const scrollHintRef = useRef<HTMLDivElement>(null);
  const stageLabelRef = useRef<HTMLSpanElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const isMobile = useMediaQuery(`(max-width: ${MOBILE.maxWidth}px)`);
  const [sceneReady, setSceneReady] = useState(false);

  // ---- three.js scene: imperative, owns its own RAF, no React re-renders ----
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let cancelled = false;
    let handle: HeroSceneHandle | undefined;

    import("@/three/heroScene").then(({ createHeroScene }) => {
      if (cancelled || !canvasHostRef.current) return;
      handle = createHeroScene(canvasHostRef.current, {
        quality: isMobile ? "low" : "high",
        reducedMotion,
        onReady: () => setSceneReady(true),
      });
      sceneRef.current = handle;
      // reduced motion: park the sequence at a lit, composed framing
      if (reducedMotion) handle.setProgress(0.36);
    });

    return () => {
      cancelled = true;
      handle?.dispose();
      sceneRef.current = null;
      setSceneReady(false);
    };
  }, [isMobile, reducedMotion]);

  // ---- scroll: ScrollTrigger is the single source of hero progress ----
  useGSAP(
    () => {
      const section = sectionRef.current;
      if (!section) return;

      const uiRefs: HeroUiRefs = {
        eyebrow: eyebrowRef.current,
        titleChars: titleCharRefs.current.filter(Boolean),
        rule: ruleRef.current,
        tagline: taglineRef.current,
        metaItems: metaRefs.current.filter(Boolean),
        cta: ctaRef.current,
        scrollHint: scrollHintRef.current,
        stageLabel: stageLabelRef.current,
      };

      if (reducedMotion) {
        // Show the hero UI in its resolved state, no scroll-driven motion.
        const tl = buildHeroUiTimeline(uiRefs);
        tl.seek(UI_DURATION * 0.5);
        return () => tl.revert?.();
      }

      const { gsap, ScrollTrigger } = getGsap();
      const ui = buildHeroUiTimeline(uiRefs);
      let lastLabel = "";

      const st = ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: `+=${HERO_SCROLL_LENGTH}`,
        pin: true,
        // Lenis already smooths the wheel input. A long scrub would still be
        // catching up when the pin releases, which reads as a snap.
        scrub: 0.14,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;

          // 1. drive the 3D scene
          sceneRef.current?.setProgress(p);

          // 2. drive the UI timeline (seek = perfectly reversible)
          ui.seek(p * UI_DURATION);

          // 3. cheap DOM readouts
          if (progressFillRef.current) {
            progressFillRef.current.style.width = `${p * 100}%`;
          }
          if (stageLabelRef.current) {
            const label = phaseLabel(p);
            if (label !== lastLabel) {
              lastLabel = label;
              stageLabelRef.current.textContent = label;
            }
          }
          // vignette breathes closed during the blackout, opens as it lights
          if (vignetteRef.current) {
            const open = Math.min(1, p / 0.22);
            vignetteRef.current.style.opacity = String(1 - open * 0.65);
          }
        },
      });

      // Pinned triggers measure at creation; fonts and the canvas can settle
      // afterwards, so re-measure once things have landed.
      const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
      document.fonts?.ready.then(() => ScrollTrigger.refresh()).catch(() => {});

      return () => {
        cancelAnimationFrame(raf);
        st.kill();
        gsap.set([], {});
      };
    },
    // revertOnUpdate matters: without it a dependency change re-runs the hook
    // without killing the old pinned trigger, stacking a second pin on the
    // first (duplicated section + snapping).
    { scope: sectionRef, dependencies: [reducedMotion], revertOnUpdate: true }
  );

  let charIndex = 0;

  return (
    <section
      ref={sectionRef}
      id="hero"
      className="relative h-screen w-full overflow-hidden bg-[#050506]"
    >
      {/* the studio the car sits in */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_80%_at_50%_66%,_#101015_0%,_#08080b_48%,_#050506_100%)]" />

      {/* WebGL scene, edge-masked so it dissolves into the page */}
      <div
        ref={canvasHostRef}
        className="absolute inset-0 transition-opacity duration-1000"
        style={{
          opacity: sceneReady ? 1 : 0,
          maskImage:
            "radial-gradient(ellipse 96% 94% at 50% 60%, black 66%, transparent 99%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 96% 94% at 50% 60%, black 66%, transparent 99%)",
        }}
      />

      {/* blackout vignette — closed at the start, opens as the lights come up */}
      <div
        ref={vignetteRef}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 62% 58% at 50% 58%, transparent 0%, rgba(3,3,5,0.72) 62%, #030305 100%)",
        }}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#050506] via-[#050506]/70 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-[#050506] via-[#050506]/85 to-transparent" />

      {/* ---------------- UI ---------------- */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-6 sm:p-10">
        {/* top rail */}
        <div className="flex items-start justify-between font-mono-tech text-[10px] text-ink-dim">
          <span>VAG // 001</span>
          <span ref={stageLabelRef} className="text-red">
            STANDBY
          </span>
          <span>{reducedMotion ? "STATIC VIEW" : "SCROLL TO DRIVE"}</span>
        </div>

        {/* centre block */}
        <div className="flex flex-col items-center text-center">
          <p
            ref={eyebrowRef}
            className="mb-5 font-mono-tech text-[11px] text-red opacity-0 sm:text-xs"
          >
            Engineering Solutions · Unlimited Performance
          </p>

          <h1 className="font-display text-ink" aria-label={TITLE}>
            <span className="block text-[13vw] leading-[0.86] sm:text-[8.2vw]">
              {TITLE.split(" ").map((word, w) => (
                <span key={w} className="mr-[0.22em] inline-block last:mr-0">
                  {word.split("").map((ch) => {
                    const i = charIndex++;
                    return (
                      <span
                        key={i}
                        aria-hidden="true"
                        ref={(el) => {
                          if (el) titleCharRefs.current[i] = el;
                        }}
                        className="inline-block opacity-0 will-change-transform"
                      >
                        {ch}
                      </span>
                    );
                  })}
                </span>
              ))}
            </span>
          </h1>

          <span
            ref={ruleRef}
            className="mt-6 block h-px w-[42vw] max-w-[420px] origin-center scale-x-0 bg-gradient-to-r from-transparent via-red to-transparent opacity-0"
          />

          <p
            ref={taglineRef}
            className="mt-6 max-w-md text-balance text-sm text-ink-dim opacity-0 sm:text-base"
          >
            Home of the most precisely-calibrated dyno in town.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            {META.map((m, i) => (
              <span
                key={m}
                ref={(el) => {
                  if (el) metaRefs.current[i] = el;
                }}
                className="font-mono-tech text-[10px] text-ink-dim opacity-0"
              >
                {m}
              </span>
            ))}
          </div>

          <div ref={ctaRef} className="pointer-events-auto mt-9 opacity-0">
            <MagneticButton
              href="#book"
              className="group relative overflow-hidden rounded-full border border-ink/25 px-8 py-4 font-mono-tech text-xs text-ink transition-colors hover:border-red"
            >
              <span className="relative z-10">Book Your Session</span>
            </MagneticButton>
          </div>
        </div>

        {/* bottom rail */}
        <div className="flex items-end justify-between font-mono-tech text-[10px] text-ink-dim">
          <span>★ 18K FOLLOWERS</span>

          {!reducedMotion && (
            <div className="flex flex-col items-center gap-3">
              <div ref={scrollHintRef} className="flex flex-col items-center gap-2 opacity-0">
                <span>SCROLL</span>
                <span className="h-8 w-px animate-pulse bg-ink-dim" />
              </div>
              <div className="relative h-px w-[46vw] max-w-[420px] overflow-hidden bg-line">
                <div ref={progressFillRef} className="absolute inset-y-0 left-0 w-0 bg-red" />
              </div>
            </div>
          )}

          <span>VEHICLE SERVICE</span>
        </div>
      </div>
    </section>
  );
}
