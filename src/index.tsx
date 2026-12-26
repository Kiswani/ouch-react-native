import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Dimensions, Platform, StyleSheet, View } from "react-native";
import { find, secrets, type Picked, type Rect } from "./pick";
import { Banner, PickLayer, ReportButton, ReportWindow, Ring } from "./window";
import { log as addLog, logs, network, patchConsole, patchXhr, setOwnHost } from "./capture";

export type OuchOptions = {
  /** Your app's version, such as "1.4.0". */
  appVersion?: string;
  /** Your build number. */
  build?: string;
  /** Show the floating Report button. Defaults to true for pk_test_ keys, false for pk_live_. */
  showButton?: boolean;
  /** Record fetch / XMLHttpRequest calls (method, URL without query, status, timing). */
  captureNetwork?: boolean;
  /** Attach console output and uncaught errors to reports. */
  captureLogs?: boolean;
  /** Where reports are sent. */
  host?: string;
};

export type SentReport = { ref: string; url?: string; title?: string };

const s: { key?: string; options: OuchOptions; reporter: Record<string, string>; testCase?: string; screen?: string; open?: () => void; capture?: () => Promise<string | undefined>;
  /** False when the project's plan hides the Ouch name in the report window (Studio). */
  branded: boolean; lastSent: number } = { options: {}, reporter: {}, branded: true, lastSent: 0 };
const QUIET_MS = 5 * 60_000;

// react-native-view-shot is optional: with it, reports carry a screenshot.
let captureRef: ((ref: unknown, opts: object) => Promise<string>) | undefined;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  captureRef = require("react-native-view-shot").captureRef;
} catch {
  captureRef = undefined;
}

export const Ouch = {
  /** This SDK's version (set by sdks/publish.sh). */
  version: "0.4.0",
  /** Starts Ouch. Call once, before your app renders. Then wrap your app in <OuchProvider>. */
  start(key: string, options: OuchOptions = {}) {
    if (s.key) return;
    if (!/^pk_(test|live)_[0-9a-f]{24}$/.test(key)) { console.warn("[Ouch] That isn't a project key. Copy it from SDK setup in Ouch."); return; }
    s.key = key; s.options = options;
    try { setOwnHost(new URL(options.host ?? "https://ouch.dev").host); } catch { /* keep default */ }
    if (options.captureLogs !== false) patchConsole();
    if (options.captureNetwork !== false) patchXhr();
    fetch(`${options.host ?? "https://ouch.dev"}/v1/config?key=${key}`).then((r) => r.json()).then((j: { badge?: boolean }) => { if (typeof j.badge === "boolean") s.branded = j.badge; }).catch(() => undefined);
    if (options.appVersion) post("/v1/builds", { key, platform: Platform.OS, version: options.appVersion, build: options.build ?? "", sdk: "react-native", sdkVersion: Ouch.version }).catch(() => undefined);
  },
  /** Says who is testing, so reports show their name and they can be asked if a fix works. */
  identify(user: { id?: string; email?: string; name?: string }) {
    s.reporter = Object.fromEntries(Object.entries(user).filter(([, v]) => !!v)) as Record<string, string>;
  },
  /** The test case being run, such as "UOU-02". */
  setTestCase(ref?: string) { s.testCase = ref; },
  /** The screen the user is on, such as "Checkout". Call it from your navigation's state listener. */
  setScreen(name?: string) { s.screen = name; },
  /** Adds a line to the log attached to reports. */
  log(message: string, level = "log") { addLog(level, message); },
  /** Opens the report sheet. */
  showReport() { s.open?.(); },
  /** Sends a report without the sheet, for example from your own feedback form. */
  async send(description: string): Promise<SentReport> { return send(description, await s.capture?.()); },
};

const osName = () => `${Platform.OS === "ios" ? "iOS" : Platform.OS === "android" ? "Android" : Platform.OS} ${Platform.OS === "android" ? (Platform.constants as { Release?: string })?.Release ?? Platform.Version : Platform.Version}`;
const after = () => (s.reporter.email ? "You’ll hear when it’s fixed." : "It’s on the list.");

function payload(description: string, screenshot?: string, picked?: Picked) {
  const { width, height } = Dimensions.get("window");
  const screen = s.screen ?? "App";
  let locale = "en";
  try { locale = Intl.DateTimeFormat().resolvedOptions().locale; } catch { /* Intl missing */ }
  return {
    key: s.key,
    description,
    page: { url: `app://react-native/${screen}`, title: screen, selector: picked?.selector, selectorText: picked?.text },
    device: {
      platform: Platform.OS,
      os: `${Platform.OS === "ios" ? "iOS" : Platform.OS === "android" ? "Android" : Platform.OS} ${Platform.Version}`,
      browser: `React Native${(Platform.constants as { reactNativeVersion?: { major: number; minor: number } })?.reactNativeVersion ? ` ${(Platform.constants as { reactNativeVersion: { major: number; minor: number } }).reactNativeVersion.major}.${(Platform.constants as { reactNativeVersion: { major: number; minor: number } }).reactNativeVersion.minor}` : ""}`,
      viewport: `${Math.round(width)} × ${Math.round(height)}`,
      locale,
      appVersion: s.options.appVersion,
      build: s.options.build,
    },
    console: logs.all().slice(-60),
    network: network.all().slice(-60),
    reporter: Object.keys(s.reporter).length ? s.reporter : undefined,
    testCaseRef: s.testCase,
    screenshot,
  };
}

async function post(path: string, body: object) {
  const res = await fetch(`${s.options.host ?? "https://ouch.dev"}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as { ref?: string; url?: string; title?: string; error?: string };
  if (!res.ok) throw new Error(j.error ?? `Couldn't send the report (${res.status})`);
  return j;
}

async function send(description: string, screenshot?: string, picked?: Picked): Promise<SentReport> {
  if (!s.key) throw new Error("Ouch isn't started");
  const j = await post("/v1/reports", payload(description, screenshot, picked));
  if (!j.ref) throw new Error(j.error ?? "Couldn't send the report");
  return { ref: j.ref, url: j.url, title: j.title };
}

const Masking = createContext(false);

/** Covers its children in report screenshots. Wrap password fields and anything private in it. */
export function OuchPrivate({ children }: { children: React.ReactNode }) {
  const masking = useContext(Masking);
  return <View>{children}{masking && <View style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }]} />}</View>;
}

/** Holds the app. A class, because only a class can say where it sits in React's tree, which is how a tap finds what's under it. */
class Holder extends React.Component<{ children: React.ReactNode }> {
  /** Everything the app has on screen hangs from here. */
  get tree(): unknown { return (this as unknown as { _reactInternals?: unknown })._reactInternals; }
  render() { return this.props.children; }
}

/** Wrap your whole app in this, inside your providers. Adds the Report button and the report sheet. */
export function OuchProvider({ children }: { children: React.ReactNode }) {
  const root = useRef<View>(null), holder = useRef<Holder>(null), busy = useRef(false);
  const [mode, setMode] = useState<"idle" | "sheet" | "picking">("idle");
  const [page, setPage] = useState<"write" | "contents" | "sent">("write");
  const [masking, setMasking] = useState(false);
  const [ring, setRing] = useState<Rect>();
  const [covers, setCovers] = useState<Rect[]>([]);
  const [hole, setHole] = useState<Rect>();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [shot, setShot] = useState<string>();
  const [marked, setMarked] = useState<string>();
  const [picked, setPicked] = useState<Picked>();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<string>();
  const [banner, setBanner] = useState<string>();
  const open = useRef(false);

  const capture = useCallback(async (around?: Rect) => {
    if (!captureRef || !root.current) return undefined;
    try {
      const hide = await secrets(holder.current?.tree);
      if (hide.length) await new Promise<void>((r) => root.current?.measureInWindow((ox, oy) => { setCovers(hide.map((b) => ({ ...b, x: b.x - ox, y: b.y - oy }))); r(); }));
    } catch { /* the fields still show dots */ }
    setMasking(true); setRing(around);
    await new Promise((r) => setTimeout(r, 60));
    try {
      const b64 = await captureRef(root.current, { format: "jpg", quality: 0.7, result: "base64" });
      return `data:image/jpeg;base64,${b64}`;
    } catch {
      return undefined;
    } finally {
      setMasking(false); setRing(undefined); setCovers([]);
    }
  }, []);

  const show = useCallback(async () => {
    if (!s.key || mode !== "idle" || busy.current) return;
    busy.current = true;
    setBanner(undefined);
    try {
      const pic = await capture();
      root.current?.measureInWindow((_x, _y, width, height) => setSize({ width, height }));
      setShot(pic); setMarked(pic); setPicked(undefined); setText(""); setError(undefined); setSent(undefined); setPage("write"); setMode("sheet"); open.current = true;
    } finally { busy.current = false; }
  }, [capture, mode]);

  useEffect(() => { s.open = show; s.capture = () => capture(); return () => { s.open = undefined; s.capture = undefined; }; }, [show, capture]);

  const close = useCallback(() => { open.current = false; setMode("idle"); }, []);
  const gone = useCallback(() => setBanner(undefined), []);

  const tapped = async (x: number, y: number) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const at = await new Promise<{ x: number; y: number; width: number; height: number }>((r) => root.current?.measureInWindow((ox, oy, width, height) => r({ x: ox, y: oy, width, height })));
      let hit: Picked | undefined;
      try { hit = await find(holder.current?.tree, x, y, at.width * at.height); } catch { hit = undefined; }
      const p = hit ?? { selector: "Screen", rect: { x: x - 66, y: y - 24, width: 132, height: 48 } };
      const mine = { ...p, rect: { ...p.rect, x: p.rect.x - at.x, y: p.rect.y - at.y } };
      setHole(mine.rect); setPicked(mine);
      const [pic] = await Promise.all([capture(mine.rect), new Promise((r) => setTimeout(r, 480))]);
      setMarked(pic ?? shot);
    } finally { busy.current = false; setHole(undefined); setMode("sheet"); }
  };

  const submit = async () => {
    const t = text.trim();
    if (t.length < 3 || sending) return;
    setSending(true); setError(undefined);
    try {
      const r = await send(t, marked, picked);
      const now = Date.now(), again = now - s.lastSent < QUIET_MS;
      s.lastSent = now;
      if (!open.current) return; // closed while it was on its way: it still arrived
      if (again) { close(); setBanner(r.ref); } else { setSent(r.ref); setPage("sent"); }
    } catch (e) {
      const m = (e as Error).message;
      setError(/network request failed/i.test(m) ? "That didn’t go through. Check your connection." : m);
    } finally { setSending(false); }
  };

  const showButton = !!s.key && (s.options.showButton ?? s.key.startsWith("pk_test_"));

  return (
    <Masking.Provider value={masking}>
      <View ref={root} collapsable={false} style={{ flex: 1 }}>
        <Holder ref={holder}>{children}</Holder>
        {covers.map((b, i) => <View key={i} pointerEvents="none" style={{ position: "absolute", left: b.x, top: b.y, width: b.width, height: b.height, backgroundColor: "#000" }} />)}
        {ring && <Ring rect={ring} />}
      </View>
      {showButton && mode === "idle" && <ReportButton onPress={show} />}
      {mode === "picking" && <PickLayer hole={hole} branded={s.branded} onTap={tapped} onWhole={() => { setPicked(undefined); setMarked(shot); setMode("sheet"); }} onClose={() => setMode("sheet")} />}
      {mode === "picking" && hole && <Ring rect={hole} />}
      <ReportWindow
        visible={mode === "sheet"} branded={s.branded} page={page} setPage={setPage} text={text} setText={setText} picked={picked} shot={shot} marked={marked} size={size}
        place={s.screen ? `On ${s.screen}` : "In this app"} after={after()} sending={sending} error={error} sentRef={sent}
        device={[osName(), s.options.appVersion && `version ${s.options.appVersion}${s.options.build ? ` (${s.options.build})` : ""}`].filter(Boolean).join(", ")}
        contents={() => ({
          calls: network.all().slice(-60).reverse().map((n) => `${n.method} ${n.url}  ${n.status || "failed"}`),
          logs: logs.all().slice(-60).reverse().map((l) => l.message),
        })}
        onPoint={() => setMode("picking")} onSend={submit} onClose={close} onAnother={() => { close(); setTimeout(() => s.open?.(), 450); }}
      />
      {banner && <Banner refId={banner} after={after()} branded={s.branded} onGone={gone} />}
    </Masking.Provider>
  );
}

export default Ouch;
