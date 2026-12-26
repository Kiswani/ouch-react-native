// What's under a finger, on a made-up React tree.
import assert from "node:assert/strict";
import { find, secrets, words } from "../lib/pick.js";
const text = (t) => ({ tag: 6, memoizedProps: t });
const el = (type, r, props = {}, ...kids) => { const f = { tag: 5, type, memoizedProps: props, r }; kids.forEach((k, i) => { k.return = f; k.sibling = kids[i + 1]; }); f.child = kids[0]; return f; };
const box = (x, y, width, height) => ({ x, y, width, height });
const tree = el("RCTView", box(0, 0, 400, 800), {},
  el("RCTText", box(20, 40, 200, 30), {}, text("Checkout")),
  el("RCTSinglelineTextInputView", box(20, 90, 360, 44), { placeholder: "Card number", value: "4242", text: "4242" }),
  el("RCTView", box(20, 200, 360, 50), { onClick() {}, testID: "pay" }, el("RCTText", box(150, 215, 100, 20), {}, text("Pay AED 304.80"))));
const root = { tag: 3, child: tree }; tree.return = root; root.stateNode = { current: root };
const at = (x, y) => find(root, x, y, 400 * 800, async (f) => f.r);
assert.deepEqual(await at(200, 225), { selector: "View#pay", text: "Pay AED 304.80", rect: box(20, 200, 360, 50) }, "the button, not the words inside it");
assert.equal((await at(60, 50)).text, "Checkout");
assert.equal((await at(60, 100)).text, "Card number", "a field's label, never what was typed");
assert.equal(await at(200, 700), undefined, "an empty part of the screen has no name");
assert.equal(words(tree).includes("4242"), false);
const form = el("RCTView", box(0, 0, 400, 800), {}, el("RCTSinglelineTextInputView", box(20, 90, 360, 44), { secureTextEntry: true }), el("RCTSinglelineTextInputView", box(20, 150, 360, 44), {}));
const r2 = { tag: 3, child: form }; form.return = r2; r2.stateNode = { current: r2 };
assert.deepEqual(await secrets(r2, async (f) => f.r), [box(20, 90, 360, 44)], "only the password field is covered");
console.log("ok: pointing and passwords");
