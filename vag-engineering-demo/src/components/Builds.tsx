"use client";

import { useRef } from "react";
import Image from "next/image";
import { useGSAP } from "@gsap/react";
import { getGsap } from "@/lib/gsap";

const PANELS = [
  {
    code: "B1",
    title: "Stage Remaps",
    tag: "ECU // Calibrated",
    image: "/assets/builds/engine-bay.jpg",
  },
  {
    code: "B2",
    title: "Drivetrain Response",
    tag: "TCU // Recalibrated",
    image: "/assets/builds/wheel-caliper.jpg",
  },
  {
    code: "B3",
    title: "Verified Output",
    tag: "DYNO // Logged",
    image: "/assets/builds/gauge-cluster.jpg",
  },
  {
    code: "B4",
    title: "Track-Ready Builds",
    tag: "SETUP // Inspected",
    image: "/assets/builds/exhaust-flame.jpg",
  },
];

export default function Builds() {
  const rootRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    const { gsap } = getGsap();
    const root = rootRef.current;
    const track = trackRef.current;
    if (!root || !track) return;

    {
      const distance = () => track.scrollWidth - root.clientWidth;

      const horizontal = gsap.to(track, {
        x: () => -distance(),
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.2,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });

      gsap.utils.toArray<HTMLElement>(".build-panel").forEach((panel) => {
        gsap.fromTo(
          panel.querySelector(".panel-title"),
          { opacity: 0, y: 30 },
          {
            opacity: 1,
            y: 0,
            duration: 0.8,
            ease: "power3.out",
            scrollTrigger: {
              trigger: panel,
              containerAnimation: horizontal,
              start: "left 75%",
            },
          }
        );

        gsap.fromTo(
          panel.querySelector(".panel-image"),
          { scale: 1.2 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: panel,
              containerAnimation: horizontal,
              start: "left right",
              end: "right left",
              scrub: true,
            },
          }
        );
      });
    }
  }, { scope: rootRef });

  return (
    <section ref={rootRef} className="relative h-screen w-full overflow-hidden bg-bg-alt">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between p-6 sm:p-10">
        <h2 className="font-display text-2xl text-ink sm:text-3xl">Builds</h2>
        <span className="font-mono-tech text-[11px] text-ink-dim">SCROLL // HORIZONTAL FEED</span>
      </div>

      <div ref={trackRef} className="flex h-full w-max will-change-transform">
        {PANELS.map((p, i) => (
          <div
            key={p.code}
            className="build-panel relative flex h-full w-[85vw] flex-shrink-0 items-end overflow-hidden border-r border-line sm:w-[46vw]"
          >
            <div className="panel-image absolute inset-0 will-change-transform">
              <Image
                src={p.image}
                alt={p.title}
                fill
                sizes="(max-width: 640px) 85vw, 46vw"
                priority={i === 0}
                className="object-cover"
                style={{ filter: "grayscale(0.35) contrast(1.15) brightness(0.75)" }}
              />
            </div>

            <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/35 to-bg/10" />
            <div className="absolute inset-0 bg-gradient-to-b from-bg/70 via-transparent to-transparent" />
            <div
              className="absolute inset-0 opacity-40 mix-blend-multiply"
              style={{ background: i % 2 === 0 ? "var(--color-red-dim)" : "#0a0a0d" }}
            />

            <div className="relative z-10 flex w-full items-end justify-between p-8 sm:p-12">
              <div>
                <p className="mb-2 font-mono-tech text-[11px] text-red">{p.tag}</p>
                <h3 className="panel-title font-display text-4xl text-ink opacity-0 sm:text-6xl">
                  {p.title}
                </h3>
              </div>
              <span className="font-mono-tech text-6xl text-ink/20 sm:text-8xl">{p.code}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
