"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

export function getGsap() {
  if (!registered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
    if (process.env.NODE_ENV !== "production") {
      Object.assign(window, { gsap, ScrollTrigger });
    }
  }
  return { gsap, ScrollTrigger };
}
