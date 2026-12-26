import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Image, ImageSourcePropType, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, useColorScheme, useWindowDimensions, View } from "react-native";
import type { Picked, Rect } from "./pick";

declare const require: (path: string) => ImageSourcePropType;
// Ouch's headings are pictures of the words, because a library can't bring its own fonts into your app. Screen readers get the words.
const ART = {
  ouch: require("../assets/ouch.png"), bang: require("../assets/bang.png"), hurt: require("../assets/hurt.png"), wrong: require("../assets/wrong.png"), noted: require("../assets/noted.png"), notedSmall: require("../assets/noted-small.png"),
  tapHurts: require("../assets/tap-hurts.png"), tapWrong: require("../assets/tap-wrong.png"), sent: require("../assets/sent.png"), felt: require("../assets/felt.png"),
  he: require("../assets/philosopher.webp"), silk: require("../assets/silk.webp"), silkDark: require("../assets/silk-dark.webp"), corner: require("../assets/corner.webp"), cornerDark: require("../assets/corner-dark.webp"), fade: require("../assets/fade.png"), fadeDark: require("../assets/fade-dark.png"),
  black: require("../assets/bar-black.png"), white: require("../assets/bar-white.png"), plain: require("../assets/bar-plain.png"), plainDark: require("../assets/bar-plain-dark.png"),
};
const LIGHT = { dark: false, text: "#0E0E12", quiet: "#5F5F6B", sheet: "#FFFFFF", well: "#F1F1F5", field: "#F6F6F9", line: "rgba(30,30,70,0.14)", link: "#3A47E0", ring: "#4857FC", bad: "#B3261E", onMain: "#FFFFFF" };
const DARK: typeof LIGHT = { dark: true, text: "#F5F5F9", quiet: "#A9A9B7", sheet: "#1B1B21", well: "#2B2B34", field: "#121217", line: "rgba(255,255,255,0.14)", link: "#A0A9FF", ring: "#7C88FF", bad: "#FF8F85", onMain: "#0E0E12" };
type Ink = typeof LIGHT;
export const useInk = (): Ink => (useColorScheme() === "dark" ? DARK : LIGHT);

/** The gradient line's colours, side by side (a border can't hold a gradient). */
const HOT = { borderTopColor: "#FF9A50", borderLeftColor: "#FB8A6A", borderRightColor: "#A469D0", borderBottomColor: "#5563FF" } as const;
const pad = (r: Rect, n: number): Rect => ({ x: r.x - n, y: r.y - n, width: r.width + n * 2, height: r.height + n * 2 });

/** The circle around the picked thing: on the screen, and in the screenshot. */
export function Ring({ rect, line = 4 }: { rect: Rect; line?: number }) {
  const r = pad(rect, 6), round = Math.min(16, r.width / 2, r.height / 2);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: r.x - line / 2 - 1, top: r.y - line / 2 - 1, width: r.width + line + 2, height: r.height + line + 2, borderRadius: round + line, borderWidth: line + 2, borderColor: "rgba(255,255,255,0.9)" }}>
      <View style={[{ position: "absolute", left: -line - 1, top: -line - 1, right: -line - 1, bottom: -line - 1, borderRadius: round + line - 1, borderWidth: line }, HOT]} />
    </View>
  );
}

export function Bandage() {
  return (
    <View style={{ width: 18, height: 8, borderRadius: 4, backgroundColor: "#fff", transform: [{ rotate: "-45deg" }], alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: 7, height: 8, backgroundColor: "rgba(14,14,18,0.2)", flexDirection: "row", flexWrap: "wrap", padding: 1.6, gap: 1.6 }}>{[0, 1, 2, 3].map((i) => <View key={i} style={{ width: 1.4, height: 1.4, borderRadius: 1, backgroundColor: "#0E0E12" }} />)}</View>
    </View>
  );
}

const Words = ({ of, say, ink, style, heading = true }: { of: ImageSourcePropType; say: string; ink: Ink; style?: object; heading?: boolean }) => (
  <Image source={of} accessible accessibilityLabel={say} accessibilityRole={heading ? "header" : "text"} style={[{ tintColor: ink.text }, style]} fadeDuration={0} />
);
const Fill = ({ of }: { of: ImageSourcePropType }) => <View pointerEvents="none" style={StyleSheet.absoluteFill}><Image source={of} resizeMode="stretch" fadeDuration={0} style={{ width: "100%", height: "100%" }} /></View>;

function Brand({ ink, branded }: { ink: Ink; branded: boolean }) {
  if (!branded) return <Text style={[st.semi, { fontSize: 16, color: ink.text }]}>Report a problem</Text>;
  return (
    <View accessible accessibilityLabel="Ouch" style={{ flexDirection: "row", height: 32, marginLeft: -1 }}>
      <Image source={ART.ouch} style={{ tintColor: ink.text }} fadeDuration={0} />
      <Image source={ART.bang} style={{ marginTop: 6.7, marginLeft: -3.4 }} fadeDuration={0} />
    </View>
  );
}

function Push({ ink, label, onPress, main, busy, height = 54, size = 17.5, radius = 18, style }: { ink: Ink; label: string; onPress?: () => void; main?: boolean; busy?: boolean; height?: number; size?: number; radius?: number; style?: object }) {
  const off = !onPress && !busy;
  return (
    <View style={[{ borderRadius: radius, opacity: off ? 0.35 : 1 }, !off && !ink.dark && (main ? st.liftDark : st.liftLight), { backgroundColor: main ? (ink.dark ? "#fff" : "#0E0E12") : ink.dark ? "#2B2B36" : "#fff" }, style]}>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: !onPress, busy: !!busy }} disabled={!onPress} onPress={onPress}
        style={({ pressed }) => [{ height, borderRadius: radius, overflow: "hidden", paddingHorizontal: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 }, !main && { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: ink.line }]}>
        <Fill of={main ? (ink.dark ? ART.white : ART.black) : ink.dark ? ART.plainDark : ART.plain} />
        {busy && <ActivityIndicator size="small" color={ink.onMain} style={{ marginRight: 9 }} />}
        <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[st.semi, { fontSize: size, color: main ? ink.onMain : ink.text }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

/** A round button whose icon is drawn from two short lines. */
function Round({ ink, kind, label, onPress }: { ink: Ink; kind: "x" | "<" | "^" | "v"; label: string; onPress: () => void }) {
  const bar = (o: object) => <View style={[{ position: "absolute", width: 12.5, height: 2.2, borderRadius: 2, backgroundColor: ink.text }, o]} />;
  const s = 7.6;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: ink.well, alignItems: "center", justifyContent: "center" }}>
      {kind === "x" && <>{bar({ transform: [{ rotate: "45deg" }] })}{bar({ transform: [{ rotate: "-45deg" }] })}</>}
      {kind === "<" && <>{bar({ width: s, transform: [{ translateY: -2.3 }, { rotate: "-45deg" }] })}{bar({ width: s, transform: [{ translateY: 2.3 }, { rotate: "45deg" }] })}</>}
      {(kind === "^" || kind === "v") && <View style={{ width: 14, height: 14, alignItems: "center", justifyContent: "center", transform: [{ rotate: kind === "v" ? "180deg" : "0deg" }] }}>
        {bar({ width: 2.2, height: 12 })}{bar({ width: s, transform: [{ translateX: -2.2 }, { translateY: -3.2 }, { rotate: "-45deg" }] })}{bar({ width: s, transform: [{ translateX: 2.2 }, { translateY: -3.2 }, { rotate: "45deg" }] })}
      </View>}
    </Pressable>
  );
}

const short = (t?: string) => { const s = (t ?? "").replace(/\s+/g, " ").trim(); return s.length > 40 ? `${s.slice(0, 38).trim()}…` : s; };

/** The screenshot around the picked spot, with the circle drawn at this size so it stays visible. */
function CloseUp({ shot, size, rect, ink }: { shot: string; size: { width: number; height: number }; rect?: Rect; ink: Ink }) {
  const box = 62, r = rect && pad(rect, 6), reach = r ? Math.min(r.width, 420) : 0;
  const side = r ? Math.min(Math.max(reach + 36, 150), size.width, size.height) : Math.min(size.width, size.height), f = box / side;
  const at = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(max, 0));
  const x = r ? at(r.x + reach / 2 - side / 2, size.width - side) : 0, y = r ? at(r.y + r.height / 2 - side / 2, size.height - side) : 0;
  return (
    <View style={{ width: box, height: box, borderRadius: 13, overflow: "hidden", marginRight: 13, backgroundColor: ink.sheet }}>
      <Image source={{ uri: shot }} fadeDuration={0} style={{ position: "absolute", left: -x * f, top: -y * f, width: size.width * f, height: size.height * f }} />
      {r && <View style={[{ position: "absolute", left: (r.x - x) * f - 1, top: (r.y - y) * f - 1, width: r.width * f + 2, height: r.height * f + 2, borderRadius: Math.min(16, r.height / 2) * f + 2, borderWidth: 2.4 }, HOT]} />}
      <View style={[StyleSheet.absoluteFill, { borderRadius: 13, borderWidth: 1, borderColor: ink.line }]} />
    </View>
  );
}

export type WindowProps = {
  visible: boolean; branded: boolean; page: "write" | "contents" | "sent"; setPage: (p: "write" | "contents" | "sent") => void;
  text: string; setText: (t: string) => void; picked?: Picked; shot?: string; marked?: string; size: { width: number; height: number };
  place: string; after: string; sending: boolean; error?: string; sentRef?: string; device: string;
  contents: () => { calls: string[]; logs: string[] };
  onPoint: () => void; onSend: () => void; onClose: () => void; onAnother: () => void; onHidden?: () => void;
};

/** The sheet, sliding up as it appears. It starts its own movement, because a window's contents aren't there until it opens. */
function Rise({ ink, children }: { ink: Ink; children: React.ReactNode }) {
  const up = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(up, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [up]);
  return <Animated.View accessibilityViewIsModal style={[st.sheet, { backgroundColor: ink.sheet, maxHeight: "94%", transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [420, 0] }) }] }]}>{children}</Animated.View>;
}

export function ReportWindow(p: WindowProps) {
  const ink = useInk(), win = useWindowDimensions();
  const [keys, setKeys] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeys(true)), b = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeys(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  const foot = keys ? 14 : Platform.OS === "ios" ? (Math.max(win.width, win.height) >= 800 ? 34 : 18) : 30;
  const silk = p.page === "sent";
  return (
    <Modal visible={p.visible} transparent statusBarTranslucent animationType="fade" onRequestClose={() => (p.page === "contents" ? p.setPage("write") : p.onClose())} onDismiss={p.onHidden} supportedOrientations={["portrait", "landscape"]}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}>
        <Pressable accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.36)" }]} onPress={p.onClose} />
        <Rise ink={ink}>
          <View style={StyleSheet.absoluteFill}>{silk ? <Fill of={ink.dark ? ART.silkDark : ART.silk} /> : <Image source={ink.dark ? ART.cornerDark : ART.corner} resizeMode="stretch" fadeDuration={0} style={{ width: "100%", height: 460 }} />}</View>
          {p.page === "write" && <Write {...p} ink={ink} foot={foot} />}
          {p.page === "contents" && <Contents {...p} ink={ink} foot={foot} height={win.height * 0.8} />}
          {p.page === "sent" && <Ending {...p} ink={ink} foot={foot} />}
        </Rise>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Write(p: WindowProps & { ink: Ink; foot: number }) {
  const { ink } = p, [on, setOn] = useState(false), field = useRef<TextInput>(null);
  const ready = p.text.trim().length >= 3;
  useEffect(() => { const t = setTimeout(() => field.current?.focus(), 350); return () => clearTimeout(t); }, []);
  return (
    <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: p.foot }}>
      <View style={st.row}><Brand ink={ink} branded={p.branded} /><Round ink={ink} kind="x" label="Close" onPress={p.onClose} /></View>
      <Words of={p.branded ? ART.hurt : ART.wrong} say={p.branded ? "Where does it hurt?" : "What went wrong?"} ink={ink} style={{ marginTop: 10, marginLeft: -1 }} />
      <View style={[st.evidence, { backgroundColor: ink.well }]}>
        {p.shot && p.size.width > 0 ? <CloseUp shot={p.shot} size={p.size} rect={p.picked?.rect} ink={ink} /> : <View style={{ width: 7 }} />}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[st.semi, { fontSize: 17, color: ink.text }]}>{p.picked ? short(p.picked.text) || "This spot" : "The whole screen"}</Text>
          <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 14.5, color: ink.quiet, marginTop: 1 }}>{p.place}</Text>
        </View>
        <Push ink={ink} label={p.picked ? "Change" : "Point at it"} onPress={p.onPoint} height={38} size={15} radius={13} style={{ marginLeft: 8 }} />
      </View>
      <View style={{ marginTop: 8, marginHorizontal: -4, borderWidth: 4, borderRadius: 24, borderColor: on ? (ink.dark ? "#2C2E47" : "#E2E4FE") : "transparent" }}>
        <TextInput ref={field} value={p.text} onChangeText={p.setText} onFocus={() => setOn(true)} onBlur={() => setOn(false)} multiline placeholder="Say it in your own words" placeholderTextColor={ink.quiet} accessibilityLabel="What happened?" maxFontSizeMultiplier={1.3} selectionColor={ink.ring} keyboardAppearance={ink.dark ? "dark" : "light"}
          style={{ height: 96, borderRadius: 20, borderWidth: on ? 2 : 1, borderColor: on ? ink.ring : ink.line, backgroundColor: ink.field, color: ink.text, fontSize: 18, paddingHorizontal: 15, paddingTop: 13, paddingBottom: 10, textAlignVertical: "top" }} />
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} style={{ fontSize: 14, color: ink.quiet, marginTop: 10, marginBottom: 13 }}>
        {p.shot ? "With the screenshot and the logs. " : "With the logs. "}
        <Text accessibilityRole="link" onPress={() => { Keyboard.dismiss(); p.setPage("contents"); }} style={[st.semi, { color: ink.link }]}>See what’s sent</Text>
      </Text>
      {!!p.error && <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, color: ink.bad, marginBottom: 11 }}>{p.error}</Text>}
      <Push ink={ink} main label={p.sending ? "Sending" : p.error ? "Try again" : "Send it"} busy={p.sending} onPress={ready && !p.sending ? p.onSend : undefined} />
    </ScrollView>
  );
}

/** Everything the report carries, in words anyone can follow. */
function Contents(p: WindowProps & { ink: Ink; foot: number; height: number }) {
  const { ink } = p, [c] = useState(p.contents), shot = p.marked ?? p.shot;
  const part = (title: string, note: string | undefined, body: React.ReactNode) => (
    <View style={{ marginBottom: 22 }}>
      <Text accessibilityRole="header" style={[st.semi, { fontSize: 17, color: ink.text }]}>{title}</Text>
      {!!note && <Text style={{ fontSize: 14.5, color: ink.quiet, marginTop: 1 }}>{note}</Text>}
      <View style={{ marginTop: 8 }}>{body}</View>
    </View>
  );
  const lines = (l: string[]) => <View style={{ padding: 13, borderRadius: 16, backgroundColor: ink.well, gap: 6 }}>{l.map((t, i) => <Text key={i} numberOfLines={2} style={{ fontSize: 12, color: ink.text, fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace" }}>{t}</Text>)}</View>;
  const h = p.size.width ? Math.min(300, (330 * p.size.height) / p.size.width) : 300;
  return (
    <View style={{ height: p.height }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 }}><Round ink={ink} kind="<" label="Back" onPress={() => p.setPage("write")} /><Words of={ART.sent} say="What’s sent" ink={ink} /></View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: p.foot }}>
        {shot && part("The screenshot", "Passwords and private parts are blacked out.", <Image source={{ uri: shot }} fadeDuration={0} style={{ height: h, width: p.size.height ? (h * p.size.width) / p.size.height : 150, borderRadius: 16, borderWidth: 1, borderColor: ink.line }} />)}
        {part("This device", undefined, <Text style={{ fontSize: 15, color: ink.text }}>{p.device}</Text>)}
        {c.calls.length > 0 && part(c.calls.length === 1 ? "The last request" : `The last ${c.calls.length} requests`, "The address, the result and how long it took. Never what was in it.", lines(c.calls))}
        {c.logs.length > 0 && part(c.logs.length === 1 ? "The last log line" : `The last ${c.logs.length} log lines`, "What the app wrote to its console.", lines(c.logs))}
      </ScrollView>
    </View>
  );
}

/** The ending: he felt that one. */
function Ending(p: WindowProps & { ink: Ink; foot: number }) {
  const { ink } = p, here = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(here, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [here]);
  return (
    <View style={{ height: (p.branded ? 436 : 264) + p.foot }}>
      {p.branded && <Animated.Image source={ART.he} fadeDuration={0} accessible={false} style={{ position: "absolute", right: -78, top: 28, width: 372, height: 465, opacity: here, transform: [{ translateX: here.interpolate({ inputRange: [0, 1], outputRange: [46, 0] }) }] }} />}
      {p.branded && <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 178 + p.foot }}><Fill of={ink.dark ? ART.fadeDark : ART.fade} /></View>}
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: p.foot }}>
        <Brand ink={ink} branded={p.branded} />
        <Words of={ART.noted} say="Noted." ink={ink} style={{ marginTop: 8, marginLeft: -4 }} />
        {p.branded && <Words of={ART.felt} say="He felt that one." ink={ink} heading={false} style={{ marginTop: 2, marginLeft: -1 }} />}
        <View style={{ flex: 1 }} />
        <After ink={ink} refId={p.sentRef ?? ""} after={p.after} size={16.5} />
        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}><Push ink={ink} label="Report another" onPress={p.onAnother} style={{ flex: 1 }} size={16.5} /><Push ink={ink} main label="Done" onPress={p.onClose} style={{ flex: 1 }} size={16.5} /></View>
      </View>
    </View>
  );
}

const After = ({ ink, refId, after, size }: { ink: Ink; refId: string; after: string; size: number }) => <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3} style={{ fontSize: size, color: ink.text }}><Text style={st.semi}>{refId}.</Text> {after}</Text>;

/** The short ending, for a second report a few minutes after the first. Touches pass through it, and it leaves by itself. */
export function Banner({ refId, after, branded, onGone }: { refId: string; after: string; branded: boolean; onGone: () => void }) {
  const ink = useInk(), at = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.sequence([Animated.spring(at, { toValue: 1, friction: 9, tension: 60, useNativeDriver: true }), Animated.delay(3600), Animated.timing(at, { toValue: 0, duration: 260, useNativeDriver: true })]);
    a.start(({ finished }) => finished && onGone());
    return () => a.stop();
  }, [at, onGone]);
  return (
    <Animated.View pointerEvents="none" style={[st.banner, { backgroundColor: ink.sheet, top: topInset() + 6, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-190, 0] }) }] }]}>
      <View style={{ borderRadius: 26, overflow: "hidden", backgroundColor: ink.sheet, paddingVertical: 14, paddingLeft: 19, paddingRight: branded ? 116 : 19 }}>
        <View style={StyleSheet.absoluteFill}><Image source={ink.dark ? ART.silkDark : ART.silk} resizeMode="cover" fadeDuration={0} style={{ width: "100%", height: "100%" }} /></View>
        {branded && <Image source={ART.he} fadeDuration={0} style={{ position: "absolute", right: -40, top: -5, width: 158, height: 197.5 }} />}
        <Words of={ART.notedSmall} say="Noted." ink={ink} style={{ marginLeft: -2 }} />
        <After ink={ink} refId={refId} after={after} size={15} />
      </View>
    </Animated.View>
  );
}
/** The clock and the camera sit up there. React Native only says how much on Android. */
const topInset = () => (Platform.OS === "android" ? StatusBar.currentHeight ?? 24 : 59);

/** While someone points at what's wrong. */
export function PickLayer({ hole, branded, onTap, onWhole, onClose }: { hole?: Rect; branded: boolean; onTap: (x: number, y: number) => void; onWhole: () => void; onClose: () => void }) {
  const ink = useInk(), [top, setTop] = useState(false), win = useWindowDimensions(), h = hole && pad(hole, 6), far = Math.max(win.width, win.height) * 1.1; // a border wide enough to darken everything around the hole
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => !hole} onResponderRelease={(e) => onTap(e.nativeEvent.pageX, e.nativeEvent.pageY)}>
        {h ? (<View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
          <View style={{ position: "absolute", left: h.x - far, top: h.y - far, width: h.width + far * 2, height: h.height + far * 2, borderWidth: far, borderRadius: far + Math.min(16, h.height / 2), borderColor: "rgba(14,14,20,0.42)" }} />
        </View>) : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(14,14,20,0.34)" }]} />}
      </View>
      <View pointerEvents="box-none" style={[{ position: "absolute", left: 16, right: 16, alignItems: "center" }, top ? { top: topInset() + 6 } : { bottom: Platform.OS === "ios" ? 34 : 40 }]}>
        <View style={[st.liftCard, { borderRadius: 26, backgroundColor: ink.sheet, width: "100%", maxWidth: 420 }]}>
          <View style={{ borderRadius: 26, overflow: "hidden", padding: 18 }}>
            <View style={StyleSheet.absoluteFill}><Fill of={ink.dark ? ART.cornerDark : ART.corner} /></View>
            <View style={st.row}><Words of={branded ? ART.tapHurts : ART.tapWrong} say={branded ? "Tap what hurts." : "Tap what’s wrong."} ink={ink} style={{ marginLeft: -1, ...(win.width < 350 ? { transform: [{ scale: 0.85 }] } : {}) }} />
              <View style={{ flexDirection: "row", gap: 8 }}><Round ink={ink} kind={top ? "v" : "^"} label={top ? "Move this to the bottom" : "Move this to the top"} onPress={() => setTop(!top)} /><Round ink={ink} kind="x" label="Close" onPress={onClose} /></View></View>
            <Text style={{ fontSize: 15.5, color: ink.quiet, marginTop: 1, marginBottom: 14 }}>We’ll circle it for whoever fixes it.</Text>
            <Push ink={ink} label="It’s the whole screen" onPress={onWhole} height={48} size={16} radius={16} />
          </View>
        </View>
      </View>
    </View>
  );
}

export function ReportButton({ onPress }: { onPress: () => void }) {
  return (
    <View style={[st.fab, st.liftDark]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Report a problem" onPress={onPress} style={{ height: 46, borderRadius: 23, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 15, paddingRight: 19 }}>
        <Fill of={ART.black} /><Bandage /><Text style={[st.semi, { color: "#fff", fontSize: 15.5 }]}>Report</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  semi: { fontWeight: "600" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sheet: { width: "100%", maxWidth: 480, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: "hidden" },
  evidence: { flexDirection: "row", alignItems: "center", marginTop: 12, padding: 9, minHeight: 80, borderRadius: 20 },
  fab: { position: "absolute", right: 16, bottom: 44, borderRadius: 23, backgroundColor: "#0E0E12" },
  banner: { position: "absolute", left: 12, right: 12, maxWidth: 420, alignSelf: "center", borderRadius: 26, elevation: 12, shadowColor: "#141840", shadowOpacity: 0.28, shadowRadius: 22, shadowOffset: { width: 0, height: 14 } },
  liftDark: { shadowColor: "#0E0E12", shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 6 }, elevation: 5 },
  liftLight: { shadowColor: "#1E1E50", shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  liftCard: { shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 14 },
});
