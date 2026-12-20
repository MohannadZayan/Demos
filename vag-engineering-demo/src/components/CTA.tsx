"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { getGsap } from "@/lib/gsap";
import MagneticButton from "./MagneticButton";

export default function CTA() {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const { gsap } = getGsap();
    const root = rootRef.current;
    if (!root) return;

    {
      gsap.fromTo(
        ".cta-line",
        { yPercent: 110 },
        {
          yPercent: 0,
          duration: 1,
          ease: "power4.out",
          stagger: 0.06,
          scrollTrigger: { trigger: root, start: "top 70%" },
        }
      );
      gsap.fromTo(
        ".cta-fade",
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.9,
          ease: "power3.out",
          scrollTrigger: { trigger: root, start: "top 60%" },
        }
      );

      gsap.to(".cta-glow", {
        scale: 1.4,
        opacity: 0.5,
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top bottom",
          end: "bottom bottom",
          scrub: true,
        },
      });
    }
  }, { scope: rootRef });

  return (
    <section id="book" ref={rootRef} className="relative overflow-hidden bg-bg py-32 sm:py-48">
      <div className="cta-glow pointer-events-none absolute left-1/2 top-1/2 h-[50vh] w-[50vh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-red/20 opacity-30 blur-[160px]" />

      <div className="relative mx-auto flex max-w-4xl flex-col items-center px-6 text-center">
        <p className="cta-fade mb-6 font-mono-tech text-[11px] text-red opacity-0">
          Nasr City, Cairo, Egypt
        </p>
        <h2 className="font-display text-[13vw] leading-[0.85] text-ink sm:text-[7vw]">
          <span className="block overflow-hidden">
            <span className="cta-line block">Book Your</span>
          </span>
          <span className="block overflow-hidden">
            <span className="cta-line text-stroke block">Session</span>
          </span>
        </h2>
        <p className="cta-fade mt-8 max-w-md text-sm text-ink-dim opacity-0 sm:text-base">
          Reserve dyno time, request a tune, or bring your car in for
          diagnostics. Real cars. Real numbers. No guesswork.
        </p>

        <div className="cta-fade mt-10 flex flex-col items-center gap-4 opacity-0 sm:flex-row">
          <MagneticButton
            href="https://wa.me/201283338381"
            className="group relative overflow-hidden rounded-full bg-red px-10 py-5 font-mono-tech text-xs text-bg"
          >
            <span className="relative z-10">Message on WhatsApp</span>
          </MagneticButton>
          <MagneticButton
            href="mailto:thevagengineering@gmail.com"
            className="group relative rounded-full border border-ink/25 px-10 py-5 font-mono-tech text-xs text-ink transition-colors hover:border-red"
          >
            <span className="relative z-10">thevagengineering@gmail.com</span>
          </MagneticButton>
        </div>

        <div className="cta-fade mt-14 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 font-mono-tech text-[11px] text-ink-dim opacity-0">
          <span>011 28047528</span>
          <span className="hidden sm:inline">·</span>
          <span>Nasr City, Cairo, Egypt</span>
          <span className="hidden sm:inline">·</span>
          <span>Open Now</span>
        </div>
      </div>
    </section>
  );
}
