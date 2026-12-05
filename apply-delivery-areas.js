// Run from the project root:  node apply-delivery-areas.js
// Header: the delivery check now uses the customer's real GPS position (inside the areas set in Admin > Pincodes),
// and the header no longer shows the map's guessed pincode. Works from any earlier state of Header.tsx
// (untouched, or patched by apply-pincodes.js / apply-pincode-fix.js). Safe to run twice.
const fs = require("fs");
const F = "components/Header.tsx";
const fail = (m) => { console.error("STOP: " + m); process.exit(1); };
if (!fs.existsSync(F)) fail(F + " not found. Run this from the project root.");
// the pincode box of the previous version is gone, so its stylesheet is not needed any more
try {
  const stillUsed = fs.readdirSync("components").filter((f) => /\.tsx?$/.test(f)).some((f) => fs.readFileSync("components/" + f, "utf8").includes("pincode-chips"));
  if (!stillUsed && fs.existsSync("components/pincode-chips.css")) { fs.unlinkSync("components/pincode-chips.css"); console.log("Removed components/pincode-chips.css (no longer used)."); }
} catch {}

let s = fs.readFileSync(F, "utf8");
if (s.includes("outside the delivery areas")) { console.log("Header already updated."); process.exit(0); }

// --- undo the pincode-confirm bits from apply-pincode-fix.js, if they are there ---
const undo = [
  ["\n  const [pinBlocked, setPinBlocked] = useState(false); // the map's pincode is not switched on in Admin > Pincodes", ""],
  ['const pinAsk = pinBlocked && !!loc && loc.pinSrc !== "user"; // the map may have guessed a neighbouring pincode: ask the customer\n  ', ""],
  ['eta === null ? (pinAsk ? "Confirm your pincode" : "Not serviceable yet")', 'eta === null ? "Not serviceable yet"'],
  ['eta === null ? (pinAsk ? "Confirm pincode" : "Not serviceable") :', 'eta === null ? "Not serviceable" :'],
  ['{loc ? (loc.city || loc.label) + (loc.pincode ? " · " + loc.pincode : "") : "Choose location"}', '{loc ? (loc.city || loc.label) : "Choose location"}'],
];
for (const [a, b] of undo) if (s.includes(a)) s = s.replace(a, b);

// --- the three lines, from whichever earlier version is there ---
const L_ORIG = 'if (cur && cur.lat === saved.lat && cur.lng === saved.lng && p.label !== "Current location" && (cur.city !== p.city || cur.label !== p.label)) setState({ loc: { ...cur, label: p.label, city: p.city } });';
const L_V1 = 'if (cur && cur.lat === saved.lat && cur.lng === saved.lng && p.label !== "Current location" && (cur.city !== p.city || cur.label !== p.label || cur.pincode !== p.postcode)) setState({ loc: { ...cur, label: p.label, city: p.city, pincode: p.postcode } });';
const L_V2 = 'if (cur && cur.lat === saved.lat && cur.lng === saved.lng && p.label !== "Current location" && (cur.city !== p.city || cur.label !== p.label || (cur.pinSrc !== "user" && cur.pincode !== p.postcode))) setState({ loc: { ...cur, label: p.label, city: p.city, pincode: cur.pinSrc === "user" ? cur.pincode : p.postcode } });';
const E_ORIG = 'supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }).then(({ data, error }) => setEta(error ? undefined : (data as number | null)));';
const E_V1 = `Promise.all([
      supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }),
      loc.pincode ? supabase.rpc("pincode_serviceable", { p_pincode: loc.pincode }) : Promise.resolve({ data: true, error: null }),
    ]).then(([e, pc]) => {
      const outside = !pc.error && pc.data === false; // this pincode is not switched on in Admin > Pincodes
      setEta(outside ? null : e.error ? undefined : (e.data as number | null));
    });`;
const E_V2 = `Promise.all([
      supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }),
      loc.pincode ? supabase.rpc("pincode_serviceable", { p_pincode: loc.pincode }) : Promise.resolve({ data: true, error: null }),
    ]).then(([e, pc]) => {
      const outside = !pc.error && pc.data === false; // this pincode is not switched on in Admin > Pincodes
      setPinBlocked(outside);
      setEta(outside ? null : e.error ? undefined : (e.data as number | null));
    });`;
const E_NEW = `Promise.all([
      supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }),
      supabase.rpc("pincode_serviceable", { p_pincode: loc.pincode ?? null, p_lat: loc.lat, p_lng: loc.lng }),
    ]).then(([e, z]) => {
      const outside = !z.error && z.data === false; // outside the delivery areas set in Admin > Pincodes
      setEta(outside ? null : e.error ? undefined : (e.data as number | null));
    });`;
const D_OLD = "}, [loc?.lat, loc?.lng]);";
const D_NEW = "}, [loc?.lat, loc?.lng, loc?.pincode]);";

const pick = (opts, label) => { const f = opts.find((o) => s.includes(o)); if (!f) fail(label + " was not found in " + F + ". Send me this file and I will adjust."); return f; };
const l = pick([L_V2, L_V1, L_ORIG], "the saved-location refresh line");
const e = pick([E_V2, E_V1, E_ORIG], "the delivery_eta line");
const d = pick([D_NEW, D_OLD], "the effect's dependency list");
s = s.replace(l, L_V1).replace(e, E_NEW).replace(d, D_NEW);
if (/pinBlocked|pinAsk/.test(s)) fail("some older pincode code is still in " + F + ". Send me this file and I will adjust.");
fs.writeFileSync(F, s);
console.log("Header updated.");
console.log("Done. Now run: npm run build");
