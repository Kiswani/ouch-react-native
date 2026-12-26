/**
 * What's under a finger. React Native has no public way to ask, so this reads React's own tree for what's on screen,
 * measures it, and takes the words from the same place. If a future version changes that tree, the spot is circled without a name.
 */
export type Rect = { x: number; y: number; width: number; height: number };
export type Picked = { selector: string; text?: string; rect: Rect };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Fiber = any;
const HOST = 5, HOST_TEXT = 6;

export function measure(f: Fiber): Promise<Rect | null> {
  return new Promise((done) => {
    const s = f.stateNode, back = (x: number, y: number, width: number, height: number) => done(typeof x === "number" ? { x, y, width, height } : null);
    const fabric = (globalThis as any).nativeFabricUIManager;
    try {
      if (s?.node && fabric?.measureInWindow) fabric.measureInWindow(s.node, back);
      else if (s?.measureInWindow) s.measureInWindow(back);
      else return done(null);
    } catch { return done(null); }
    setTimeout(() => done(null), 250);
  });
}

/** The words on it, as the person sees them. Labels only: what someone typed into a field stays out. */
export function words(f: Fiber): string | undefined {
  const p = f.memoizedProps ?? {};
  if (f.tag === HOST && typeof p.accessibilityLabel === "string" && p.accessibilityLabel.trim()) return p.accessibilityLabel.trim();
  if (f.tag === HOST && /TextInput/i.test(String(f.type))) return p.placeholder || undefined;
  if (f.tag === HOST_TEXT) return String(f.memoizedProps ?? "").trim() || undefined;
  if (f.tag === HOST && typeof p.children === "string" && /Text/.test(String(f.type))) return p.children.trim() || undefined;
  const all: string[] = [];
  for (let c = f.child; c && all.join(" ").length < 80; c = c.sibling) { const w = words(c); if (w) all.push(w); }
  return all.join(" ").replace(/\s+/g, " ").trim() || undefined;
}

const inside = (r: Rect, x: number, y: number) => r.width > 0 && r.height > 0 && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
const pressable = (f: Fiber) => { const p = f.memoizedProps ?? {}; return p.accessibilityRole === "button" || p.role === "button" || typeof p.onClick === "function" || typeof p.onResponderRelease === "function"; };
const name = (f: Fiber) => { const p = f.memoizedProps ?? {}; const id = p.testID ?? p.nativeID; return `${String(f.type).replace(/^RCT/, "")}${id ? `#${id}` : ""}`; };

/** A component holds one of React's two trees; the one on screen hangs from the root. */
function live(from: Fiber): Fiber {
  let top = from;
  while (top?.return) top = top.return;
  return top?.stateNode?.current === top ? from : from?.alternate ?? from;
}

/** Where the password fields are, so they can be blacked out in the screenshot. */
export async function secrets(from: Fiber, how: (f: Fiber) => Promise<Rect | null> = measure): Promise<Rect[]> {
  const found: Fiber[] = [];
  const walk = (f: Fiber) => { for (let c = f?.child; c; c = c.sibling) { if (c.tag === HOST && c.memoizedProps?.secureTextEntry === true) found.push(c); else walk(c); } };
  walk(live(from));
  return (await Promise.all(found.map(how))).filter((r): r is Rect => !!r && r.width > 0 && r.height > 0);
}

/** `x` and `y` are in the window; `area` is the size of the screen. */
export async function find(from: Fiber, x: number, y: number, area: number, how: (f: Fiber) => Promise<Rect | null> = measure): Promise<Picked | undefined> {
  let best: { path: Array<{ f: Fiber; r: Rect }> } | undefined;
  const walk = async (f: Fiber, path: Array<{ f: Fiber; r: Rect }>): Promise<void> => {
    for (let c = f.child; c; c = c.sibling) {
      if (c.tag !== HOST) { await walk(c, path); continue; }
      const r = await how(c);
      if (!r || !inside(r, x, y)) { if (r && r.width * r.height === 0) await walk(c, path); continue; }
      const next = [...path, { f: c, r }];
      if (!best || next.length >= best.path.length) best = { path: next }; // later siblings are drawn on top
      await walk(c, next);
    }
  };
  await walk(live(from), []);
  if (!best) return undefined;
  const small = best.path.filter((p) => p.r.width * p.r.height < area * 0.3);
  // A button is more useful than the words inside it.
  const hit = [...small].reverse().find((p) => pressable(p.f)) ?? [...small].reverse().find((p) => words(p.f)) ?? small[small.length - 1];
  return hit ? { selector: name(hit.f), text: words(hit.f)?.slice(0, 80), rect: hit.r } : undefined;
}
