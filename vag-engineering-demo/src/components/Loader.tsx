"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

export default function Loader({ onDone }: { onDone?: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const lenis = (window as unknown as { __lenis?: { stop: () => void; start: () => void } })
      .__lenis;
    lenis?.stop();

    const counter = { val: 0 };
    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      onComplete: () => {
        document.body.style.overflow = "";
        lenis?.start();
        setHidden(true);
        onDone?.();
      },
    });

    tl.to(counter, {
      val: 100,
      duration: 2.1,
      ease: "power3.inOut",
      onUpdate: () => {
        if (countRef.current) {
          countRef.current.textContent = String(Math.floor(counter.val)).padStart(3, "0");
        }
        if (barRef.current) {
          barRef.current.style.width = `${counter.val}%`;
        }
      },
    }).to(
        rootRef.current,
        {
          yPercent: -100,
          duration: 1,
          ease: "power4.inOut",
        },
        "+=0.15"
      );

    return () => {
      tl.kill();
      document.body.style.overflow = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (hidden) return null;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-bg"
    >
      <div className="pointer-events-none absolute inset-0 opacity-[0.06]">
        <div
          className="h-full w-full"
          style={{
            backgroundImage:
              "linear-gradient(rgba(242,241,238,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(242,241,238,0.6) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      <div className="relative flex flex-col items-center gap-6">
        <p className="font-mono-tech text-[11px] text-ink-dim">Initializing Systems</p>
        <h1 className="font-display text-[13vw] leading-[0.85] text-ink sm:text-[9vw]">
          VAG
        </h1>
        <div className="flex items-baseline gap-3 font-mono-tech text-red">
          <span ref={countRef} className="text-sm">
            000
          </span>
          <span className="text-[10px] text-ink-dim">/ 100</span>
        </div>
        <div className="relative h-px w-[46vw] max-w-[420px] overflow-hidden bg-line">
          <div ref={barRef} className="absolute inset-y-0 left-0 w-0 bg-red" />
        </div>
      </div>
    </div>
  );
}
