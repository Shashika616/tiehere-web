"use client";

import { useEffect, useRef } from "react";
import { createTimeline, animate, stagger, utils, type Timeline } from "animejs";
import type Lenis from "lenis";
import { FIGURE_A, FIGURE_B, splitFigure } from "@/components/ui/Mark";
import { scrollState } from "@/lib/scroll";

/**
 * The opening: the app itself, on one phone.
 *
 * A meetup card nearby; a thumb taps "I'm interested"; "Request sent.";
 * the button waits on "Request pending"; the host accepts and the
 * notification drops in, "Request accepted."; then the app's own splash plays
 * on the phone, exactly as the app draws it (frontend/lib/features/splash/
 * splash_art.dart): the two figures trace their outlines from 150 units
 * apart, meet and fill, and the name sets letter by letter; the view zooms
 * through the phone and the mark flies into the hero's lockup while the page
 * comes up behind it. Every label on the screen is the app's own copy.
 *
 * # COST
 *
 * Flat shapes, a few lines of text and one 31 KB photo, moved only by
 * transform and opacity. No filters, no blur, so it stays smooth on an
 * entry-level phone.
 *
 * # ONE COORDINATE SPACE
 *
 * The stage is the mark's own 1024 x 1024 space. The mark is the real
 * artwork (Mark.tsx), scaled about the stage centre; the flight maps that
 * scaled frame onto the hero lockup's mark, so it lands exactly.
 *
 * # WHEN IT PLAYS
 *
 * On every full load of the home page, a refresh included, but not when
 * someone comes back to the page from elsewhere on the site, and never under
 * reduced motion or with a deep link. The inline script in app/layout.tsx
 * decides before first paint (`data-entrance="playing"` on <html>) and clears
 * everything after 11 seconds whatever happens; the cover also hides itself
 * after 12 (globals.css), so a failure can never leave the page covered.
 *
 * A tap, a click or any key skips it.
 */

const A = splitFigure(FIGURE_A);
const B = splitFigure(FIGURE_B);

/* The phone, centred in the stage. */
const PH = { x: 302, y: 60, w: 420, h: 904, r: 74 };
const SC = { x: 316, y: 74, w: 392, h: 876, r: 60 };
/* The card's button, and the app icon the figures form on. */
const BTN = { x: 352, y: 618, w: 320, h: 70 };
const BTN_MID = { x: BTN.x + BTN.w / 2, y: BTN.y + BTN.h / 2 };
/* The splash, laid out as the app lays it out: a 212 dp mark over the name
   at 208, the tagline under, the column centred on the screen (1 unit is
   about 1 dp here). The mark is scaled about the stage centre, so it is
   lifted by LOGO_Y to sit at the top of the column. */
const COL_TOP = 340;
const LOGO_SPLASH = 212 / 1024;
const LOGO_Y = COL_TOP - (512 - 512 * LOGO_SPLASH);
const NAME = { y: COL_TOP + 208 + 33, size: 36 };
const WORD = "TieHere";
/* The app's splash timing, as fractions of its 1500 ms build. */
const BUILD = 1500;
const LOGO_END = 0.34;

const AMBER = "#e39a14";

/** Has the entrance already run in this page's lifetime? A refresh resets it. */
let played = false;

function Check({ x, y, r, fill, tick = "#ffffff" }: { x: number; y: number; r: number; fill: string; tick?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} />
      <path
        d={`M${x - r * 0.42} ${y + r * 0.02} l${r * 0.3} ${r * 0.3} l${r * 0.56} -${r * 0.6}`}
        fill="none"
        stroke={tick}
        strokeWidth={r * 0.26}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * The dust behind the phone: a light drifting field in the brand colours, so
 * the cover has the site's particle texture from the first frame. It warps
 * outward (`warp` 0 to 1) as the view zooms through the phone.
 *
 * Sized to the device: fewer motes on a small screen or modest hardware, and
 * a capped pixel ratio. One arc or one short line per mote per frame; it
 * stops for good when the entrance ends.
 */
function startDust(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  const field = { warp: 0, alpha: 0 };
  if (!ctx) return { field, stop: () => {} };
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const modest =
    (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 || nav.connection?.saveData === true;
  const dpr = Math.min(window.devicePixelRatio || 1, modest ? 1 : 1.25);
  let w = 0;
  let h = 0;
  type Mote = { x: number; y: number; z: number; r: number; c: string; a: number; v: number; p: number };
  let motes: Mote[] = [];
  const fg = getComputedStyle(document.documentElement).getPropertyValue("--color-fg").trim() || "#ffffff";
  const palette = ["#0075f6", "#0075f6", "#34c24c", "#34c24c", fg];
  const size = () => {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const n = Math.round(Math.min(120, Math.max(36, (w * h) / 12000)) * (modest ? 0.55 : 1));
    motes = Array.from({ length: n }, () => {
      const z = 0.25 + Math.random() * 0.75;
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        z,
        r: 0.6 + z * 1.9,
        c: palette[(Math.random() * palette.length) | 0],
        a: 0.3 + z * 0.55,
        v: 0.006 + z * 0.016,
        p: Math.random() * Math.PI * 2,
      };
    });
  };
  size();
  window.addEventListener("resize", size);

  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(48, now - last);
    last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const warp = field.warp;
    for (const m of motes) {
      // Drift up with a slow sway; under warp, rush out from the centre.
      m.y -= m.v * dt;
      m.x += Math.sin(now * 0.0004 + m.p) * 0.004 * dt * m.z;
      let dx = 0;
      let dy = 0;
      if (warp > 0) {
        const ox = m.x - cx;
        const oy = m.y - cy;
        const k = warp * warp * m.z * 0.0045 * dt;
        dx = ox * k;
        dy = oy * k;
        m.x += dx;
        m.y += dy;
      }
      if (m.y < -4) m.y = h + 4;
      ctx.globalAlpha = m.a * field.alpha;
      if (warp > 0.05) {
        ctx.strokeStyle = m.c;
        ctx.lineWidth = m.r * 1.1;
        ctx.beginPath();
        ctx.moveTo(m.x - dx * 3, m.y - dy * 3);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = m.c;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return {
    field,
    stop: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
    },
  };
}

/**
 * The name in the hero lockup sets letter by letter as the mark lands, as
 * the app's splash sets it: each letter rises and fades in, 67 ms apart.
 * Both visible copies (the hero lockup and the brand flight's flyer, which
 * stands over it at the top of the page) are set; each letter goes back to
 * plain text afterwards, so nothing else ever sees the split. Returns an
 * undo for an interrupted run.
 */
function setName(): () => void {
  const words = Array.from(
    document.querySelectorAll<HTMLElement>(
      "#hero-lockup .brand-tie, #hero-lockup .brand-here, [data-brand-flyer] .brand-tie, [data-brand-flyer] .brand-here",
    ),
  );
  const restore = words.map((word) => {
    const text = word.textContent ?? "";
    const first = word.classList.contains("brand-here") ? 3 : 0;
    word.textContent = "";
    Array.from(text).forEach((ch, i) => {
      const l = document.createElement("span");
      l.textContent = ch;
      l.style.display = "inline-block";
      l.style.opacity = "0";
      l.style.transform = "translateY(0.38em)";
      l.style.transition =
        "opacity 390ms cubic-bezier(0.25,1,0.5,1), transform 390ms cubic-bezier(0.25,1,0.5,1)";
      l.style.transitionDelay = `${(first + i) * 67}ms`;
      word.appendChild(l);
    });
    return () => {
      word.textContent = text;
    };
  });
  const undo = () => restore.forEach((r) => r());
  // One frame at the start state, then let the transitions run.
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      words.forEach((word) =>
        word.querySelectorAll<HTMLElement>("span").forEach((l) => {
          l.style.opacity = "1";
          l.style.transform = "none";
        }),
      ),
    ),
  );
  const timer = window.setTimeout(undo, 6 * 67 + 390 + 120);
  return () => {
    window.clearTimeout(timer);
    undo();
  };
}

export default function Entrance() {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    const st = stage.current;
    if (!el || !st || played || html.dataset.entrance !== "playing") return;
    played = true;
    // The cover stays up by its own class once running, so the page can be
    // released under it before the mark has landed; the hero's lockup stays
    // hidden until it has, so the two marks are never seen at once.
    el.classList.add("is-live");
    html.dataset.entranceLockup = "hold";

    const lenis = () => (window as unknown as { lenis?: Lenis }).lenis;
    const q = (s: string) => Array.from(el.querySelectorAll<SVGElement>(s));
    const one = (s: string) => el.querySelector<SVGElement>(s)!;
    scrollState.covered = true;
    html.style.overflow = "hidden";
    lenis()?.stop();

    let done = false;
    let tl: Timeline | null = null;
    let flying = false;
    let undoName: (() => void) | null = null;
    const dust = startDust(el.querySelector<HTMLCanvasElement>(".entrance-dust")!);
    animate(dust.field, { alpha: 1, duration: 1400, ease: "outQuad" });

    /* The page underneath: the film draws again, the header and the hero's
       text are released (their own transitions run, with their delays), and
       scrolling is given back. */
    const release = () => {
      if (!html.dataset.entrance) return;
      scrollState.covered = false;
      const header = document.querySelector<HTMLElement>("header[data-header]");
      if (header) {
        header.style.opacity = "0";
        animate(header, {
          opacity: 1,
          y: [-10, 0],
          duration: 700,
          delay: 120,
          ease: "outExpo",
          onComplete: () => {
            header.style.opacity = "";
            header.style.transform = "";
          },
        });
      }
      delete html.dataset.entrance;
      html.style.overflow = "";
      lenis()?.start();
    };

    const finish = () => {
      if (done) return;
      done = true;
      release();
      delete html.dataset.entranceLockup;
      dust.stop();
      el.remove();
    };

    /* The mark, at LOGO_END about the stage centre, flies into the hero
       lockup's mark and the cover lifts. Measured, so it lands exactly. */
    const fly = (fast: boolean) => {
      if (flying) return;
      flying = true;
      const target = document.querySelector<SVGElement>("#hero-lockup svg");
      const from = st.getBoundingClientRect();
      const to = target?.getBoundingClientRect();
      const duration = fast ? 560 : 950;
      scrollState.covered = false;
      if (to && to.width > 0 && from.width > 0) {
        animate(st, {
          x: to.left + to.width / 2 - (from.left + from.width / 2),
          y: to.top + to.height / 2 - (from.top + from.height / 2),
          scale: to.width / (from.width * LOGO_END),
          duration,
          ease: "inOutQuart",
        });
      }
      animate(el.querySelector(".entrance-veil")!, { opacity: 0, duration: duration * 0.8, ease: "outQuad" });
      animate(el.querySelector(".entrance-skip")!, { opacity: 0, duration: 200 });
      // The text starts rising as the mark settles.
      setTimeout(release, duration * 0.72);
      setTimeout(() => {
        // Landed: the real lockup shows under the flying mark, its name
        // setting letter by letter, and the flying copy fades off it.
        undoName = setName();
        delete html.dataset.entranceLockup;
        animate(st, { opacity: 0, duration: 140, ease: "linear", onComplete: finish });
      }, duration);
    };

    /* Skip: the phone goes, the mark assembles at once, then flies. */
    const skip = () => {
      if (done || flying) return;
      tl?.pause();
      animate(q("[data-phone], [data-splash-text], [data-trace]"), { opacity: 0, duration: 180, ease: "linear" });
      animate(q("[data-fill]"), { opacity: 1, duration: 180, ease: "linear" });
      animate(one("[data-logo]"), { opacity: 1, scale: LOGO_END, y: 0, duration: 240, ease: "outQuad" });
      animate(q("[data-fig]"), { x: 0, duration: 240, ease: "outQuad" });
      animate(dust.field, { warp: 1, duration: 520, ease: "inQuad" });
      setTimeout(() => fly(true), 230);
    };

    const origin = (sel: string, box: "fill-box" | "view-box", at: string) =>
      q(sel).forEach((n) => {
        n.style.transformBox = box;
        n.style.transformOrigin = at;
      });
    origin("[data-phone], [data-app], [data-logo]", "view-box", "512px 512px");
    origin("[data-btn], [data-touch], [data-ripple], [data-toast], [data-banner]", "fill-box", "50% 50%");

    // The name sets letter by letter, so each letter is its own <text>,
    // placed where it falls in the whole word as the font sets it.
    const word = el.querySelector<SVGTextElement>("[data-word]")!;
    const placeLetters = () => {
      try {
        const total = word.getComputedTextLength();
        const x0 = word.getStartPositionOfChar(0).x;
        q("[data-letter]").forEach((n, i) => {
          n.setAttribute("x", (512 - total / 2 + word.getStartPositionOfChar(i).x - x0).toFixed(2));
        });
      } catch {
        // Not measurable (no layout yet): the letters keep their fallback.
      }
    };
    placeLetters();
    document.fonts?.ready.then(placeLetters);

    // Where everything starts. Set here rather than in the markup so that
    // without JS none of this is ever drawn half-way.
    utils.set(one("[data-phone]"), { opacity: 0, y: 70, scale: 0.94 });
    utils.set(q("[data-in]"), { opacity: 0, y: 26 });
    utils.set(one("[data-logo]"), { opacity: 0, scale: LOGO_SPLASH, y: LOGO_Y });
    utils.set(one('[data-fig="a"]'), { x: -150 });
    utils.set(one('[data-fig="b"]'), { x: 150 });
    utils.set(q("[data-fill]"), { opacity: 0 });
    utils.set(q("[data-trace]"), { strokeDashoffset: 1 });
    utils.set(q("[data-letter]"), { opacity: 0, translateY: 14 }); // not `y`: on <text> that is the position attribute
    utils.set(one("[data-banner]"), { y: -190 });

    const t = createTimeline({ defaults: { ease: "outExpo" }, onComplete: () => fly(false) });
    tl = t;

    // 1. The phone comes up with a meetup nearby.
    t.add(one("[data-phone]"), { opacity: 1, y: 0, scale: 1, duration: 950, ease: "outQuart" }, 0)
      .add(q("[data-in]"), { opacity: 1, y: 0, duration: 720, ease: "outQuart", delay: stagger(110) }, 260);

    // 2. "I'm interested": thumb down, press, ripple, and the request goes.
    t.add(one("[data-touch]"), { opacity: [0, 1], scale: [1.45, 1], duration: 280, ease: "outQuad" }, 1060)
      .add(one("[data-btn]"), { scale: [1, 0.955, 1], duration: 380, ease: "inOutSine" }, 1290)
      .add(one("[data-ripple]"), { opacity: [0.32, 0], scale: [0, 1], duration: 620, ease: "outQuad" }, 1300)
      .add(one("[data-touch]"), { opacity: 0, scale: 0.9, duration: 300, ease: "outQuad" }, 1430)
      .add(q('[data-state="ask"]'), { opacity: 0, duration: 200, ease: "linear" }, 1360)
      .add(q('[data-state="pending"]'), { opacity: [0, 1], duration: 260, ease: "linear" }, 1400)
      .add(one("[data-toast]"), { opacity: [0, 1], y: [26, 0], scale: [0.92, 1], duration: 520, ease: "outBack(1.4)" }, 1470)
      .add(one("[data-toast]"), { opacity: 0, y: 10, duration: 260, ease: "inQuad" }, 2330);

    // 3. The host accepts: the notification drops in, the card updates.
    t.add(one("[data-banner]"), { y: 0, duration: 680, ease: "outBack(1.1)" }, 2150)
      .add(q('[data-state="pending"]'), { opacity: 0, duration: 220, ease: "linear" }, 2480)
      .add(q('[data-state="joined"]'), { opacity: [0, 1], duration: 300, ease: "linear" }, 2500)
      .add(one("[data-btn]"), { scale: [1, 1.03, 1], duration: 420, ease: "outQuad" }, 2500);

    // 4. The app's splash, on the phone, on the app's own clock.
    const S = 3560;
    const at = (f: number) => S + f * BUILD;
    t.add(one("[data-banner]"), { y: -190, duration: 420, ease: "inQuart" }, 3150)
      .add(one("[data-app]"), { opacity: 0, scale: 0.95, duration: 340, ease: "inQuad" }, 3170)
      .add(one("[data-splash]"), { opacity: [0, 1], duration: 320, ease: "linear" }, 3300)
      .add(one("[data-logo]"), { opacity: 1, duration: 1 }, S)
      // meet: settle (1 - (1 - t)^4) over 0 to 0.62
      .add(q("[data-fig]"), { x: 0, duration: 0.62 * BUILD, ease: "outQuart" }, at(0))
      // trace: easeInOutCubic over 0 to 0.5
      .add(q("[data-trace]"), { strokeDashoffset: [1, 0], duration: 0.5 * BUILD, ease: "inOutCubic" }, at(0))
      // fill: linear over 0.38 to 0.66, and the outline goes once it is full
      .add(q("[data-fill]"), { opacity: [0, 1], duration: 0.28 * BUILD, ease: "linear" }, at(0.38))
      .add(q("[data-trace]"), { opacity: 0, duration: 1 }, at(0.66))
      // the name: letter i over 0.5 + i * 0.045, for 0.26, rising 14
      .add(q("[data-letter]"), { opacity: 1, translateY: 0, duration: 0.26 * BUILD, ease: "outQuart", delay: stagger(0.045 * BUILD) }, at(0.5))
      // the tagline and the maker's mark: easeOut over 0.8 to 1
      .add(q("[data-splash-text]"), { opacity: [0, 1], duration: 0.2 * BUILD, ease: "outQuad" }, at(0.8));

    // 5. Zoom through the phone; the mark comes forward to leave it.
    const Z = at(1) + 420;
    t.add(q("[data-letter], [data-splash-text]"), { opacity: 0, duration: 220, ease: "linear" }, Z)
      .add(one("[data-phone]"), { opacity: 0, scale: 1.18, duration: 520, ease: "inQuad" }, Z + 60)
      .add(one("[data-logo]"), { scale: LOGO_END, y: 0, duration: 640, ease: "inOutQuart" }, Z + 40)
      .add(dust.field, { warp: 1, duration: 900, ease: "inQuad" }, Z);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") return;
      skip();
    };
    el.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", onKey);

    return () => {
      el.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", onKey);
      tl?.pause();
      dust.stop();
      undoName?.();
      if (!done) {
        done = true;
        release();
        delete html.dataset.entranceLockup;
      }
    };
  }, []);

  const ink = "var(--scr-ink)";
  const sub = "var(--scr-sub)";
  const card = "var(--scr-card)";

  return (
    <div ref={root} className="entrance" aria-hidden="true" data-entrance-root="">
      <div className="entrance-veil">
        <canvas className="entrance-dust" />
      </div>
      <div ref={stage} className="entrance-stage">
        <svg viewBox="0 0 1024 1024" className="h-full w-full overflow-visible">
          <defs>
            <clipPath id="entrance-screen">
              <rect x={SC.x} y={SC.y} width={SC.w} height={SC.h} rx={SC.r} />
            </clipPath>
            <clipPath id="entrance-photo">
              <rect x={336} y={262} width={352} height={220} rx={30} />
            </clipPath>
            <clipPath id="entrance-btn">
              <rect x={BTN.x} y={BTN.y} width={BTN.w} height={BTN.h} rx={BTN.h / 2} />
            </clipPath>
            <linearGradient id="entrance-splash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--splash-top)" />
              <stop offset="1" stopColor="var(--splash)" />
            </linearGradient>
            <linearGradient id="entrance-edge" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity={0.28} />
              <stop offset="0.5" stopColor="#ffffff" stopOpacity={0.06} />
              <stop offset="1" stopColor="#ffffff" stopOpacity={0.18} />
            </linearGradient>
          </defs>

          <g data-phone="">
            <ellipse cx={512} cy={994} rx={190} ry={14} fill="var(--color-fg)" opacity={0.08} />
            {/* The device: side buttons, body, a lit edge. */}
            <rect x={PH.x - 4} y={210} width={6} height={64} rx={3} fill="#1c222b" />
            <rect x={PH.x - 4} y={300} width={6} height={104} rx={3} fill="#1c222b" />
            <rect x={PH.x + PH.w - 2} y={290} width={6} height={130} rx={3} fill="#1c222b" />
            <rect x={PH.x} y={PH.y} width={PH.w} height={PH.h} rx={PH.r} fill="#0b0f14" />
            <rect
              x={PH.x + 1.5}
              y={PH.y + 1.5}
              width={PH.w - 3}
              height={PH.h - 3}
              rx={PH.r - 1.5}
              fill="none"
              stroke="url(#entrance-edge)"
              strokeWidth={3}
            />

            <g clipPath="url(#entrance-screen)">
              <rect x={SC.x} y={SC.y} width={SC.w} height={SC.h} fill="var(--scr)" />

              <g data-app="">
                {/* Status bar. */}
                <g data-in="">
                  <text x={360} y={114} fontSize={21} fontWeight={650} fill={ink}>
                    9:41
                  </text>
                  {[0, 1, 2, 3].map((i) => (
                    <rect key={i} x={604 + i * 8} y={110 - (i + 1) * 3.5} width={5} height={(i + 1) * 3.5 + 2} rx={1.5} fill={ink} />
                  ))}
                  <rect x={642} y={99} width={34} height={16} rx={5} fill="none" stroke={ink} strokeOpacity={0.45} strokeWidth={2} />
                  <rect x={645} y={102} width={24} height={10} rx={2.5} fill={ink} />
                  <rect x={678} y={104} width={3} height={6} rx={1.5} fill={ink} fillOpacity={0.45} />
                </g>

                {/* Header. */}
                <g data-in="">
                  <text x={344} y={198} fontSize={38} fontWeight={700} fill={ink} letterSpacing={-0.6}>
                    Nearby
                  </text>
                  <text x={344} y={230} fontSize={18} fill={sub}>
                    3 meetups happening around you
                  </text>
                </g>

                {/* The meetup card. */}
                <g data-in="">
                  <rect x={336} y={262} width={352} height={446} rx={30} fill={card} />
                  <image
                    href="/entrance/coffee.webp"
                    x={336}
                    y={262}
                    width={352}
                    height={158}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath="url(#entrance-photo)"
                  />
                  <rect x={352} y={278} width={98} height={30} rx={15} fill="#000000" fillOpacity={0.5} />
                  <text x={401} y={298} fontSize={14} fontWeight={700} fill="#ffffff" textAnchor="middle" letterSpacing={1.6}>
                    COFFEE
                  </text>

                  <text x={356} y={460} fontSize={30} fontWeight={700} fill={ink} letterSpacing={-0.4}>
                    Product chat
                  </text>
                  <text x={356} y={495} fontSize={30} fontWeight={700} fill={ink} letterSpacing={-0.4}>
                    over coffee
                  </text>
                  <text x={356} y={532} fontSize={18} fill={sub}>
                    Today · 6:30 PM · 0.4 km away
                  </text>

                  <circle cx={374} cy={580} r={19} fill="var(--color-brand-green)" fillOpacity={0.18} />
                  <circle cx={374} cy={574} r={6} fill="var(--color-brand-green)" />
                  <path d="M362 592 a12 10 0 0 1 24 0 z" fill="var(--color-brand-green)" />
                  <text x={402} y={587} fontSize={18} fontWeight={600} fill={ink}>
                    Verified host
                  </text>
                  <Check x={524} y={581} r={9} fill="var(--color-brand-blue)" />
                  <text data-state="ask" x={672} y={587} fontSize={17} fill={sub} textAnchor="end">
                    3/6 joined
                  </text>
                  <text data-state="pending" x={672} y={587} fontSize={17} fill={sub} textAnchor="end" opacity={0}>
                    3/6 joined
                  </text>
                  <text data-state="joined" x={672} y={587} fontSize={17} fill={sub} textAnchor="end" opacity={0}>
                    4/6 joined
                  </text>

                  <g data-btn="">
                    <rect data-state="ask" x={BTN.x} y={BTN.y} width={BTN.w} height={BTN.h} rx={BTN.h / 2} fill="var(--color-brand-blue)" />
                    <text data-state="ask" x={BTN_MID.x} y={BTN_MID.y + 8} fontSize={23} fontWeight={650} fill="#ffffff" textAnchor="middle">
                      I’m interested
                    </text>
                    <g data-state="pending" opacity={0}>
                      <rect x={BTN.x} y={BTN.y} width={BTN.w} height={BTN.h} rx={BTN.h / 2} fill={AMBER} fillOpacity={0.16} />
                      <circle cx={BTN_MID.x - 100} cy={BTN_MID.y} r={9} fill="none" stroke={AMBER} strokeWidth={3} />
                      <path d={`M${BTN_MID.x - 100} ${BTN_MID.y - 5} v5 l4 3`} fill="none" stroke={AMBER} strokeWidth={2.6} strokeLinecap="round" />
                      <text x={BTN_MID.x + 12} y={BTN_MID.y + 8} fontSize={23} fontWeight={650} fill={AMBER} textAnchor="middle">
                        Request pending
                      </text>
                    </g>
                    <g data-state="joined" opacity={0}>
                      <rect x={BTN.x} y={BTN.y} width={BTN.w} height={BTN.h} rx={BTN.h / 2} fill="var(--color-brand-green)" />
                      <Check x={BTN_MID.x - 72} y={BTN_MID.y} r={12} fill="#ffffff" tick="var(--color-brand-green)" />
                      <text x={BTN_MID.x + 14} y={BTN_MID.y + 8} fontSize={23} fontWeight={650} fill="#ffffff" textAnchor="middle">
                        You joined
                      </text>
                    </g>
                    <g clipPath="url(#entrance-btn)">
                      <circle data-ripple="" cx={BTN_MID.x} cy={BTN_MID.y} r={170} fill="#ffffff" opacity={0} />
                    </g>
                  </g>
                </g>

                {/* The next card, peeking, and the tab bar. */}
                <g data-in="">
                  <rect x={336} y={728} width={352} height={220} rx={30} fill={card} />
                  <rect x={336} y={728} width={352} height={76} rx={30} fill="var(--color-brand-green)" fillOpacity={0.16} />
                  <rect x={336} y={774} width={352} height={30} fill="var(--color-brand-green)" fillOpacity={0.16} />
                  <rect x={352} y={744} width={84} height={30} rx={15} fill="#000000" fillOpacity={0.35} />
                  <text x={394} y={764} fontSize={14} fontWeight={700} fill="#ffffff" textAnchor="middle" letterSpacing={1.6}>
                    MEAL
                  </text>
                  <text x={356} y={842} fontSize={24} fontWeight={700} fill={ink} letterSpacing={-0.3}>
                    Founders’ breakfast
                  </text>
                  <rect x={SC.x} y={862} width={SC.w} height={88} fill="var(--scr)" />
                  <rect x={SC.x} y={862} width={SC.w} height={1.5} fill={ink} fillOpacity={0.08} />
                  <circle cx={382} cy={892} r={11} fill="var(--color-brand-blue)" />
                  <rect x={452} y={882} width={24} height={20} rx={6} fill={sub} fillOpacity={0.55} />
                  <circle cx={562} cy={892} r={11} fill="none" stroke={sub} strokeOpacity={0.55} strokeWidth={3} />
                  <circle cx={642} cy={888} r={7} fill={sub} fillOpacity={0.55} />
                  <path d="M630 904 a12 9 0 0 1 24 0 z" fill={sub} fillOpacity={0.55} />
                </g>
              </g>

              {/* "Request sent." */}
              <g data-toast="" opacity={0}>
                <rect x={398} y={770} width={228} height={54} rx={27} fill="var(--scr-banner)" stroke={ink} strokeOpacity={0.1} />
                <Check x={426} y={797} r={12} fill="var(--color-brand-green)" />
                <text x={448} y={804} fontSize={19} fontWeight={600} fill={ink}>
                  Request sent.
                </text>
              </g>

              {/* The notification: "Request accepted." */}
              <g data-banner="">
                <rect x={330} y={134} width={364} height={132} rx={30} fill="#000000" fillOpacity={0.16} />
                <rect x={328} y={128} width={368} height={132} rx={30} fill="var(--scr-banner)" stroke={ink} strokeOpacity={0.08} />
                <rect x={346} y={148} width={52} height={52} rx={12} fill="#ffffff" />
                <g transform="translate(349 151) scale(0.0449)" fillRule="evenodd">
                  <path d={FIGURE_A} className="mark-figure-a" />
                  <path d={FIGURE_B} className="mark-figure-b" />
                </g>
                <text x={412} y={164} fontSize={15} fontWeight={600} fill={sub} letterSpacing={0.4}>
                  TieHere
                </text>
                <text x={676} y={164} fontSize={15} fill={sub} textAnchor="end">
                  now
                </text>
                <text x={412} y={194} fontSize={20} fontWeight={650} fill={ink}>
                  Request accepted.
                </text>
                <text x={412} y={220} fontSize={16} fill={sub}>
                  The host accepted your request.
                </text>
                <text x={412} y={242} fontSize={16} fill={sub}>
                  See you there.
                </text>
              </g>

              {/* The app's splash: its ground, name, tagline and maker's mark. */}
              <g data-splash="" opacity={0}>
                <rect x={SC.x} y={SC.y} width={SC.w} height={SC.h} fill="url(#entrance-splash)" />
                <text data-word="" x={512} y={NAME.y} fontSize={NAME.size} fontWeight={800} letterSpacing={-0.6} visibility="hidden">
                  {WORD}
                </text>
                {WORD.split("").map((ch, i) => (
                  <text
                    key={i}
                    data-letter=""
                    x={512 - 66 + i * 20}
                    y={NAME.y}
                    fontSize={NAME.size}
                    fontWeight={800}
                    letterSpacing={-0.6}
                    fill={i < 3 ? "var(--splash-ink)" : "var(--color-brand-green)"}
                  >
                    {ch}
                  </text>
                ))}
                <text data-splash-text="" x={512} y={COL_TOP + 268 + 16} fontSize={13} letterSpacing={0.2} fill="var(--splash-sub)" textAnchor="middle" opacity={0}>
                  Connect with who’s here
                </text>
                <text data-splash-text="" x={512} y={902} textAnchor="middle" opacity={0}>
                  <tspan fontSize={11} letterSpacing={0.3} fill="var(--splash-sub)">From </tspan>
                  <tspan fontSize={11.5} fontWeight={700} letterSpacing={0.4} fill="var(--splash-ink)" fillOpacity={0.85}>
                    AshiruLabs
                  </tspan>
                </text>
              </g>

              {/* The thumb. */}
              <circle
                data-touch=""
                cx={BTN_MID.x + 40}
                cy={BTN_MID.y + 4}
                r={30}
                fill={ink}
                fillOpacity={0.18}
                stroke={ink}
                strokeOpacity={0.35}
                strokeWidth={2}
                opacity={0}
              />
            </g>

            {/* Dynamic island, over everything on the screen. */}
            <rect x={462} y={90} width={100} height={30} rx={15} fill="#000000" />
          </g>

          {/* The mark: the two figures, built as the app's splash builds them,
              then carried out of the phone. Each contour traces on its own. */}
          <g data-logo="" fillRule="evenodd">
            {([
              ["a", A, "var(--color-brand-blue)", "mark-figure-a"],
              ["b", B, "var(--color-brand-green)", "mark-figure-b"],
            ] as const).map(([side, fig, colour, cls]) => (
              <g key={side} data-fig={side}>
                <path data-fill="" d={fig.body} className={cls} />
                <path data-fill="" d={fig.head} className={cls} />
                {[fig.body, fig.head].map((d, i) => (
                  <path
                    key={i}
                    data-trace=""
                    d={d}
                    pathLength={1}
                    strokeDasharray="1 1"
                    fill="none"
                    stroke={colour}
                    strokeWidth={9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>
            ))}
          </g>
        </svg>
      </div>
      <p className="entrance-skip">Tap or press any key to skip</p>
    </div>
  );
}
