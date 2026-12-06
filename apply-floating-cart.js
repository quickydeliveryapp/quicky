// Run from the project root:  node apply-floating-cart.js
// Puts the floating cart bar on every page, next to the cart drawer in app/layout.tsx. Safe to run twice.
const fs = require("fs");
const F = "app/layout.tsx";
const fail = (m) => { console.error("STOP: " + m); process.exit(1); };
if (!fs.existsSync(F)) fail(F + " not found. Run this from the project root.");
if (!fs.existsSync("components/FloatingCart.tsx")) fail("components/FloatingCart.tsx is missing. Unzip the fix first.");
let s = fs.readFileSync(F, "utf8");
if (s.includes("FloatingCart")) { console.log("The floating cart is already in app/layout.tsx."); process.exit(0); }

// where the cart drawer (or the location dialog) is drawn: the bar goes right after it
const tags = ["<CartDrawer />", "<CartDrawer/>", "<LocationModal />", "<LocationModal/>"];
const tag = tags.find((t) => s.includes(t));
if (!tag) fail("could not find <CartDrawer /> in " + F + ". Open it, and add  <FloatingCart />  next to where <CartDrawer /> is, plus  import FloatingCart from \"@/components/FloatingCart\";  at the top. Or send me the file.");
const comp = tag.includes("CartDrawer") ? "CartDrawer" : "LocationModal";
const imp = new RegExp("^import[^\\n]*" + comp + "[^\\n]*;?\\s*$", "m");
const m = s.match(imp);
if (!m) fail("could not find the import of " + comp + " in " + F + ". Send me the file.");

s = s.replace(tag, tag + "\n        <FloatingCart />");
s = s.replace(m[0], m[0].replace(/\s*$/, "") + '\nimport FloatingCart from "@/components/FloatingCart";' + (/\s$/.test(m[0]) ? "\n" : ""));
fs.writeFileSync(F, s);
console.log("Floating cart added to " + F + " (after " + tag + ").");
console.log("Done. Now run: npm run build");
