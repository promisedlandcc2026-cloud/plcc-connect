/**
 * Meniscus — Liquid Bottom Navigation Bar, a free piece by Code and Chill.
 * Full component: https://codeandchill.store/components/meniscus?utm_source=21st&utm_medium=code
 */
import { useId, useCallback, useLayoutEffect, useRef, type ReactNode, type PointerEvent } from 'react';

type Geo = { W: number; H: number; R: number; D: number; RB: number; S: number; slots: number[]; span: number };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
// Half-width of a socket built from a shoulder of radius s tangent to the top
// edge and a bowl of radius rb centred at (·, by): external tangency.
const reach = (s: number, rb: number, by: number) => Math.sqrt(Math.max((s + rb) ** 2 - (s - by) ** 2, 1));
/* One closed path. Along the top edge the flat run is interrupted by a socket
   of three tangent arcs: a convex shoulder down, a concave bowl that wraps the
   bead, and a shoulder back up. The two shoulder radii are independent; that
   is where the liquid lives. */
function socketPath(g: Geo, bx: number, rb: number, sL: number, sR: number) {
  const { W, H, R } = g;
  const by = 0;
  const wing = (s: number, side: number) => {
    const L = s + rb;
    const sx = bx + side * reach(s, rb, by);
    return { sx, tx: sx + ((bx - sx) / L) * s, ty: s + ((by - s) / L) * s };
  };
  const A = wing(sL, -1);
  const B = wing(sR, 1);
  const a0 = Math.atan2(A.ty - by, A.tx - bx);
  const a1 = Math.atan2(B.ty - by, B.tx - bx);
  let sweep = ((a0 - a1) * 180) / Math.PI;
  while (sweep < 0) sweep += 360;
  const large = sweep > 180 ? 1 : 0;
  const n = (v: number) => v.toFixed(2);
  return (
    `M0 ${n(R)}A${n(R)} ${n(R)} 0 0 1 ${n(R)} 0` +
    `L${n(clamp(A.sx, R, W - R))} 0` +
    `A${n(sL)} ${n(sL)} 0 0 1 ${n(A.tx)} ${n(A.ty)}` +
    `A${n(rb)} ${n(rb)} 0 ${large} 0 ${n(B.tx)} ${n(B.ty)}` +
    `A${n(sR)} ${n(sR)} 0 0 1 ${n(clamp(B.sx, R, W - R))} 0` +
    `L${n(W - R)} 0A${n(R)} ${n(R)} 0 0 1 ${n(W)} ${n(R)}` +
    `L${n(W)} ${n(H - R)}A${n(R)} ${n(R)} 0 0 1 ${n(W - R)} ${n(H)}` +
    `L${n(R)} ${n(H)}A${n(R)} ${n(R)} 0 0 1 0 ${n(H - R)}Z`
  );
}

// Keep native router links, buttons and badges in the caller's DOM.
export function MeniscusTabBar({ active, label, children, columns }: {
  active: number; label: string; children: ReactNode; columns: string;
}) {
  const plate = useId().replace(/:/g, "");
  const selected = useRef(active);
  const dockRef = useRef<HTMLElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const beadRef = useRef<HTMLSpanElement>(null);
  const tabRefs = useRef<HTMLElement[]>([]);
  // Mutable animation state lives in refs: the spring runs outside React.
  const geo = useRef<Geo>({ W: 0, H: 0, R: 17, D: 56, RB: 34, S: 12, slots: [], span: 80 });
  const sim = useRef({ x: 0, v: 0, target: 0, dragging: false, raf: 0, last: 0 });
  const drag = useRef({ pid: -1, startX: 0, suppress: false });
  const reduced = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const paint = useCallback(() => {
    const g = geo.current;
    const s = sim.current;
    const path = pathRef.current;
    const bead = beadRef.current;
    const dock = dockRef.current;
    if (!path || !bead || !dock || !g.slots.length) return;

    // q = signed speed, −1…1. The trailing shoulder draws out long, the
    // leading one tightens, so the socket smears behind the weight in it.
    const q = clamp(s.v / 1100, -1, 1) * (s.dragging ? 0.5 : 1);
    const mag = Math.abs(q);
    const sL = clamp(g.S * (1 + 0.06 * mag + 0.4 * q), g.S * 0.55, g.S * 2.1);
    const sR = clamp(g.S * (1 + 0.06 * mag - 0.4 * q), g.S * 0.55, g.S * 2.1);
    path.setAttribute("d", socketPath(g, s.x, g.RB, sL, sR));

    // Volume-preserving squash along the travel.
    const sx = 1 + 0.06 * Math.min(mag, 1);
    bead.style.transform = `translate3d(${s.x.toFixed(2)}px,0,0) scale(${sx.toFixed(3)},${(1 / sx).toFixed(3)})`;

    // Icons rise into the bead as it passes over them.
    g.slots.forEach((slot, i) => {
      const dx = selected.current < 0 ? Infinity : Math.abs(s.x - slot);
      tabRefs.current[i]?.style.setProperty("--mn-t", smooth(clamp(1 - dx / (g.span * 0.55), 0, 1)).toFixed(3));
    });
  }, []);

  const loop = useCallback(
    (now: number) => {
      const s = sim.current;
      s.raf = 0;
      const dt = Math.min((now - s.last) / 1000, 1 / 30);
      s.last = now;
      // Critically damped (ζ = 1): it arrives without overshoot or wobble.
      const K = s.dragging ? 900 : 180;
      const C = 2 * Math.sqrt(K);
      let step = dt;
      while (step > 0) {
        const h = Math.min(step, 1 / 240);
        s.v += (-K * (s.x - s.target) - C * s.v) * h;
        s.x += s.v * h;
        step -= h;
      }
      if (Math.abs(s.x - s.target) > 0.05 || Math.abs(s.v) > 0.6 || s.dragging) {
        paint();
        s.raf = requestAnimationFrame(loop);
      } else {
        s.x = s.target;
        s.v = 0;
        paint();
      }
    },
    [paint],
  );

  const run = useCallback(() => {
    const s = sim.current;
    if (s.raf) return;
    s.last = performance.now();
    s.raf = requestAnimationFrame(loop);
  }, [loop]);

  const jumpTo = useCallback(
    (to: number, animate: boolean) => {
      const s = sim.current;
      s.target = to;
      if (!animate || (reduced() && !s.dragging)) {
        s.x = to;
        s.v = 0;
        paint();
        return;
      }
      run();
    },
    [paint, run],
  );


  useLayoutEffect(() => {
    const dock = dockRef.current!;
    const g = geo.current;
    const layout = () => {
      const rect = dock.getBoundingClientRect();
      if (!rect.width) return;
      tabRefs.current = Array.from(dock.querySelectorAll<HTMLElement>('.awc-dock-tab'));
      g.W = rect.width;
      g.H = rect.height - 30;
      g.slots = tabRefs.current.map(tab => {
        const box = tab.getBoundingClientRect();
        return box.left - rect.left + box.width / 2;
      });
      g.span = Math.min(...tabRefs.current.map(tab => tab.offsetWidth));
      const edge = Math.min(g.slots[0], g.W - g.slots[g.slots.length - 1]);
      g.D = Math.round(clamp(g.span * 0.88, 36, 53));
      g.RB = g.D / 2 + 6;
      g.S = g.D * 0.22;
      // Allow for the stretched shoulder at the outermost destinations.
      g.R = clamp(edge - reach(g.S * 1.46, g.RB, 0) - 1, 2, 16);
      dock.style.setProperty('--mn-size', g.D + 'px');
      jumpTo(g.slots[selected.current] ?? g.W / 2, false);
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(dock);
    const state = sim.current;
    return () => {
      observer.disconnect();
      cancelAnimationFrame(state.raf);
      state.raf = 0;
    };
  }, [jumpTo, columns]);

  useLayoutEffect(() => {
    const animate = selected.current >= 0 && active >= 0;
    selected.current = active;
    jumpTo(geo.current.slots[active] ?? geo.current.W / 2, animate);
  }, [active, jumpTo]);

  const finish = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (event.pointerId !== d.pid) return;
    d.pid = -1;
    const state = sim.current;
    if (!state.dragging) return;
    state.dragging = false;
    const slots = geo.current.slots;
    const nearest = slots.reduce((best, x, i) =>
      Math.abs(state.target - x) < Math.abs(state.target - slots[best]) ? i : best, 0);
    jumpTo(slots[active] ?? geo.current.W / 2, true);
    if (event.type === 'pointerup') tabRefs.current[nearest]?.click();
  };

  return (
    <nav ref={dockRef} aria-label={label}
      className="mn-tribes pointer-events-auto relative grid"
      style={{ gridTemplateColumns: columns, touchAction: 'pan-y', marginBottom: 'calc(12px + env(safe-area-inset-bottom))' }}
      onPointerDown={e => {
        if (e.button === 0 && e.isPrimary) drag.current = { pid: e.pointerId, startX: e.clientX, suppress: false };
      }}
      onPointerMove={e => {
        const d = drag.current;
        if (active < 0 || d.pid !== e.pointerId || (!sim.current.dragging && Math.abs(e.clientX - d.startX) < 8)) return;
        if (!sim.current.dragging) {
          e.currentTarget.setPointerCapture(e.pointerId);
          sim.current.dragging = d.suppress = true;
        }
        const slots = geo.current.slots;
        jumpTo(clamp(e.clientX - e.currentTarget.getBoundingClientRect().left, slots[0], slots[slots.length - 1]), !reduced());
      }}
      onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={e => { if (e.target === e.currentTarget) finish(e); }}
      onClickCapture={e => {
        if (drag.current.suppress && e.detail) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDragStart={e => e.preventDefault()}
    >
      <style>{`
        .mn-tribes {
          margin-inline:4%; padding-inline:8%; height:108px;
          isolation:isolate;
          border-radius:16px;
        }
        .mn-tribes::before {
          content:""; position:absolute; inset:-12px -4.35% calc(-12px - env(safe-area-inset-bottom));
          background:linear-gradient(transparent,#faf7ee 30%,#faf7ee 100%);
          pointer-events:none; z-index:-1;
        }
        .mn-tribes .awc-dock-tab {
          height:108px; min-width:0; padding:0; gap:0; background:transparent;
          color:#50675f; --mn-t:0;
        }
        .mn-tribes .awc-dock-tab > :first-child {
          position:absolute; top:69px; left:50%;
          transform:translate(-50%,calc(-50% - 39px * var(--mn-t)));
          will-change:transform;
        }
        .mn-tribes .awc-dock-tab > :last-child {
          position:absolute; bottom:13px; left:50%; transform:translateX(-50%);
          width:max-content; max-width:none; font-size:11px; line-height:14px;
          font-weight:700; letter-spacing:.035em; color:var(--awc-burgundy);
          opacity:var(--mn-t); pointer-events:none;
        }
        .mn-tribes .awc-dock-tab:is([aria-current],[aria-expanded=true]) { background:transparent; color:var(--awc-burgundy); }
        .mn-tribes .awc-dock-tab:is([aria-current],[aria-expanded=true]) svg { color:var(--awc-burgundy); }
        .mn-tribes .mn-bead {
          width:var(--mn-size); height:var(--mn-size);
          margin:calc(var(--mn-size) / -2) 0 0 calc(var(--mn-size) / -2);
          background:linear-gradient(168deg,#ffe48b,#ffd044 70%,#edb834);
          box-shadow:0 0 0 1px #efbd48aa,0 0 26px 2px #e9ae3440,0 10px 18px -7px #513b1a99,
            inset 0 0 0 1px #ffffff85,inset 0 -3px 6px -3px #92631840;
        }
      `}</style>
      <svg aria-hidden className="pointer-events-none absolute left-0 top-[30px] w-full overflow-visible"
        style={{ height:'calc(100% - 30px)', filter:'drop-shadow(0 6px 14px #17382830)' }}>
        <defs>
          <linearGradient id={plate} x2="0" y2="1">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor="#f5f2e9" />
          </linearGradient>
        </defs>
        <path ref={pathRef} visibility={active < 0 ? 'hidden' : 'visible'} fill={`url(#${plate})`} stroke="#ffffffcc" />
        {active < 0 && <rect rx="16" width="100%" height="100%" fill="#fffdf7" />}
      </svg>
      <span ref={beadRef} hidden={active < 0} aria-hidden className="mn-bead pointer-events-none absolute left-0 top-[30px] rounded-full" />
      {children}
    </nav>
  );
}
