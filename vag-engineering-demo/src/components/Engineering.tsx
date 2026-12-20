"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { getGsap } from "@/lib/gsap";

const DISCIPLINES = [
  {
    code: "01",
    title: "ECU Tuning",
    desc: "Bespoke engine calibration mapped to your car's hardware — power, torque and response tuned within safe engineering margins.",
  },
  {
    code: "02",
    title: "TCU Tuning",
    desc: "Transmission control recalibration for sharper shift points, faster response and gearbox durability under load.",
  },
  {
    code: "03",
    title: "Diagnostics",
    desc: "Full VAG-platform diagnostic scans — fault tracing, sensor calibration and system health reporting before any tune is written.",
  },
  {
    code: "04",
    title: "Dyno Calibration",
    desc: "Precision dyno runs to measure, verify and fine-tune real output — the most precisely-calibrated dyno in town.",
  },
];

export default function Engineering() {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const { gsap } = getGsap();
    const root = rootRef.current;
    if (!root) return;

    {
      gsap.fromTo(
        ".eng-heading .reveal-line",
        { yPercent: 110 },
        {
          yPercent: 0,
          duration: 1,
          ease: "power4.out",
          stagger: 0.06,
          scrollTrigger: { trigger: root, start: "top 75%" },
        }
      );

      gsap.utils.toArray<HTMLElement>(".eng-card").forEach((card, i) => {
        gsap.fromTo(
          card,
          { opacity: 0, y: 60 },
          {
            opacity: 1,
            y: 0,
            duration: 0.9,
            ease: "power3.out",
            delay: i * 0.05,
            scrollTrigger: { trigger: card, start: "top 88%" },
          }
        );

        const bar = card.querySelector(".eng-bar") as HTMLElement | null;
        if (bar) {
          gsap.fromTo(
            bar,
            { scaleX: 0 },
            {
              scaleX: 1,
              duration: 1.1,
              ease: "power3.out",
              scrollTrigger: { trigger: card, start: "top 80%" },
            }
          );
        }
      });
    }
  }, { scope: rootRef });

  return (
    <section ref={rootRef} className="relative bg-bg-alt py-28 sm:py-40">
      <div className="mx-auto max-w-7xl px-6 sm:px-10">
        <div className="eng-heading mb-16 flex flex-col justify-between gap-6 sm:mb-24 sm:flex-row sm:items-end">
          <h2 className="font-display text-[10vw] leading-[0.85] text-ink sm:text-[5.5vw]">
            <span className="block overflow-hidden">
              <span className="reveal-line block">Engineering</span>
            </span>
            <span className="block overflow-hidden">
              <span className="reveal-line text-stroke block">&amp; Performance</span>
            </span>
          </h2>
          <p className="max-w-xs font-mono-tech text-[11px] text-ink-dim">
            Every build begins with data. Every tune ends on the dyno.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-line bg-line sm:grid-cols-2">
          {DISCIPLINES.map((d) => (
            <div
              key={d.code}
              className="eng-card group relative flex flex-col justify-between gap-10 bg-bg-alt p-8 opacity-0 transition-colors duration-300 hover:bg-bg sm:p-12"
            >
              <div className="flex items-start justify-between font-mono-tech text-[11px] text-ink-dim">
                <span>{d.code}</span>
                <span className="opacity-0 transition-opacity duration-300 group-hover:opacity-100 text-red">
                  ●
                </span>
              </div>
              <div>
                <h3 className="font-display text-3xl text-ink sm:text-4xl">{d.title}</h3>
                <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-dim">{d.desc}</p>
              </div>
              <div className="relative h-px w-full overflow-hidden bg-line">
                <div className="eng-bar h-full w-full origin-left scale-x-0 bg-red" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
