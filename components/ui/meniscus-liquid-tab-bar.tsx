/**
 * Meniscus — Liquid Bottom Navigation Bar, a free piece by Code and Chill.
 * Full component: https://codeandchill.store/components/meniscus?utm_source=21st&utm_medium=code
 */
import { useCallback, useLayoutEffect, useRef, type ReactNode, type PointerEvent } from 'react';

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
      g.H = rect.height - 16;
      g.slots = tabRefs.current.map(tab => {
        const box = tab.getBoundingClientRect();
        return box.left - rect.left + box.width / 2;
      });
      g.span = Math.min(...tabRefs.current.map(tab => tab.offsetWidth));
      const edge = Math.min(g.slots[0], g.W - g.slots[g.slots.length - 1]);
      g.D = clamp(edge * 1.25, 32, 40);
      g.RB = g.D / 2 + 3;
      g.S = 5;
      g.R = clamp(edge - reach(g.S, g.RB, 0) - 2, 1, 12);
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
      className="mn-tribes pointer-events-auto relative grid px-1"
      style={{ gridTemplateColumns: columns, touchAction: 'pan-y', paddingBottom: 'env(safe-area-inset-bottom)' }}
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
        .mn-tribes .awc-dock-tab { height:64px; min-width:0; padding:0; gap:0; background:transparent; color:var(--awc-burgundy); }
        .mn-tribes .awc-dock-tab > :first-child { position:absolute; top:28px; transform:translateY(calc(-50% - 12px * var(--mn-t,0))); }
        .mn-tribes .awc-dock-tab > :last-child { position:absolute; bottom:6px; font-size:clamp(10px,3.05vw,12px); }
        .mn-tribes .awc-dock-tab svg { color:var(--awc-burgundy); }
        .mn-tribes .awc-dock-tab:is([aria-current],[aria-expanded=true]) svg { color:var(--awc-burgundy); }
        .mn-tribes .awc-dock-tab:is([aria-current],[aria-expanded=true]) { background:transparent; color:var(--awc-burgundy); font-weight:700; }
        .mn-tribes .mn-bead { width:var(--mn-size); height:var(--mn-size); margin:calc(var(--mn-size) / -2) 0 0 calc(var(--mn-size) / -2);
          background:linear-gradient(155deg,#ffe7a0,var(--awc-gold)); box-shadow:0 0 0 2px #fffaf0,0 3px 9px #063b2b30; }
      `}</style>
      <svg aria-hidden className="pointer-events-none absolute left-0 top-4 w-full overflow-visible"
        style={{ height:'calc(100% - 16px)', filter:'drop-shadow(0 -3px 8px #063b2b18)' }}>
        <path ref={pathRef} visibility={active < 0 ? 'hidden' : 'visible'} fill="#fffdf7" stroke="#e7dfcd" />
        {active < 0 && <rect width="100%" height="100%" fill="#fffdf7" />}
      </svg>
      <span ref={beadRef} hidden={active < 0} aria-hidden className="mn-bead pointer-events-none absolute left-0 top-4 rounded-full" />
      {children}
    </nav>
  );
}
