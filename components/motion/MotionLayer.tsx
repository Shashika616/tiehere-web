"use client";

import { useEffect } from "react";
import { animate, scroll } from "motion";

/**
 * Scroll-linked depth and pointer springs, with Motion (motion.dev).
 *
 * Opt-in by attribute, so nothing here can fight the pinned chapters, the
 * film or the brand flight, which own their own motion:
 *
 *   data-depth="1"   drifts against the scroll as it passes through the
 *                    viewport (60 px per unit each way): headings in the
 *                    sections that scroll freely.
 *   data-hero-copy   the hero's text yields as you leave the first screen.
 *   data-magnetic    leans toward a mouse pointer on a spring, settles back
 *                    with a small overshoot. Mouse only.
 *
 * All of it is transform and opacity on the compositor, linked to scroll
 * position rather than run on a timer, and none of it exists under reduced
 * motion.
 */
export default function MotionLayer() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stops: VoidFunction[] = [];

    document.querySelectorAll<HTMLElement>("[data-depth]").forEach((el) => {
      const d = Number(el.dataset.depth) || 1;
      stops.push(
        scroll(animate(el, { y: [60 * d, -60 * d] }, { ease: "linear" }), {
          target: el,
          offset: ["start end", "end start"],
        }),
      );
    });

    const home = document.getElementById("home");
    const copy = document.querySelector<HTMLElement>("[data-hero-copy]");
    if (home && copy) {
      stops.push(
        scroll(animate(copy, { y: [0, -110], opacity: [1, 0.1] }, { ease: "linear" }), {
          target: home,
          offset: ["start start", "end start"],
        }),
      );
    }

    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      document.querySelectorAll<HTMLElement>("[data-magnetic]").forEach((el) => {
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 2);
          animate(el, { x: dx * 0.28, y: dy * 0.38 }, { type: "spring", stiffness: 320, damping: 22, mass: 0.6 });
        };
        const leave = () => {
          animate(el, { x: 0, y: 0 }, { type: "spring", stiffness: 260, damping: 14, mass: 0.6 });
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        stops.push(() => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerleave", leave);
        });
      });
    }

    return () => stops.forEach((stop) => stop());
  }, []);

  return null;
}
