"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { getGsap } from "@/lib/gsap";

const SERVICES = [
  {
    code: "S1",
    title: "Stage Tuning",
    desc: "Progressive ECU stages built around your setup, hardware and goals.",
  },
  {
    code: "S2",
    title: "Health Check & Diagnostics",
    desc: "Full system scan across engine, transmission and electronics before any work begins.",
  },
  {
    code: "S3",
    title: "Dyno Session",
    desc: "Book time on Cairo's most precisely-calibrated dyno for verified results.",
  },
  {
    code: "S4",
    title: "Custom Calibration",
    desc: "One-to-one mapping sessions for builds that fall outside the standard curve.",
  },
  {
    code: "S5",
    title: "Track Preparation",
    desc: "Setup, inspection and tuning ahead of track days and dyno days.",
  },
];

export default function Services() {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const { gsap } = getGsap();
    const root = rootRef.current;
    if (!root) return;

    {
      gsap.fromTo(
        ".svc-heading .reveal-line",
        { yPercent: 110 },
        {
          yPercent: 0,
          duration: 1,
          ease: "power4.out",
          stagger: 0.06,
          scrollTrigger: { trigger: root, start: "top 75%" },
        }
      );

      gsap.utils.toArray<HTMLElement>(".svc-row").forEach((row) => {
        gsap.fromTo(
          row,
          { opacity: 0, x: -30 },
          {
            opacity: 1,
            x: 0,
            duration: 0.8,
            ease: "power3.out",
            scrollTrigger: { trigger: row, start: "top 92%" },
          }
        );
      });
    }
  }, { scope: rootRef });

  return (
    <section ref={rootRef} className="relative bg-bg py-28 sm:py-40">
      <div className="mx-auto max-w-7xl px-6 sm:px-10">
        <div className="svc-heading mb-16 sm:mb-24">
          <h2 className="font-display text-[10vw] leading-[0.85] text-ink sm:text-[5.5vw]">
            <span className="block overflow-hidden">
              <span className="reveal-line block">Services</span>
            </span>
          </h2>
        </div>

        <div className="flex flex-col">
          {SERVICES.map((s) => (
            <div
              key={s.code}
              data-cursor-hover
              className="svc-row group relative grid cursor-pointer grid-cols-[3rem_1fr] items-center gap-6 border-t border-line py-8 opacity-0 transition-colors duration-300 last:border-b sm:grid-cols-[4rem_1fr_2fr]"
            >
              <span className="font-mono-tech text-xs text-ink-dim">{s.code}</span>
              <h3 className="font-display text-2xl text-ink transition-transform duration-500 ease-out group-hover:translate-x-3 sm:text-4xl">
                {s.title}
              </h3>
              <p className="hidden max-w-md text-sm text-ink-dim opacity-0 transition-opacity duration-500 group-hover:opacity-100 sm:block">
                {s.desc}
              </p>
              <p className="col-span-2 mt-2 block text-sm text-ink-dim sm:hidden">{s.desc}</p>

              <span className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-red transition-transform duration-500 ease-out group-hover:scale-x-100" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
