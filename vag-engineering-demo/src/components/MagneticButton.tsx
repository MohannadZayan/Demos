"use client";

import { ReactNode } from "react";
import { useMagnetic } from "@/hooks/useMagnetic";

export default function MagneticButton({
  children,
  className = "",
  href,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  href?: string;
  onClick?: () => void;
}) {
  const ref = useMagnetic<HTMLAnchorElement>(0.35);

  const content = (
    <a
      ref={ref}
      href={href ?? "#"}
      onClick={onClick}
      data-cursor-hover
      className={`inline-flex items-center justify-center will-change-transform ${className}`}
    >
      {children}
    </a>
  );

  return content;
}
