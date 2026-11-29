// Run from the project root:  node apply-pincode-fix.js
// Header: show the pincode next to the area name, ask the customer to confirm a pincode the map guessed wrong,
// and never overwrite a pincode the customer confirmed. Works whether or not apply-pincodes.js was run before. Safe to run twice.
const fs = require("fs");
const F = "components/Header.tsx";
const fail = (m) => { console.error("STOP: " + m); process.exit(1); };
if (!fs.existsSync(F)) fail(F + " not found. Run this from the project root.");
let s = fs.readFileSync(F, "utf8");
if (s.includes("pinBlocked")) { console.log("Header already updated."); process.exit(0); }

// 1) the location refresh line: original, or the version apply-pincodes.js wrote
const L_OLD = 'if (cur && cur.lat === saved.lat && cur.lng === saved.lng && p.label !== "Current location" && (cur.city !== p.city || cur.label !== p.label)) setState({ loc: { ...cur, label: p.label, city: p.city } });';
const L_V1 = 'if (cur && cur.lat === saved.lat && cur.lng === saved.lng && p.label !== "Current location" && (cur.city !== p.city || cur.label !== p.label || cur.pincode !== p.postcode)) setState({ loc: { ...cur, label: p.label, city: p.city, pincode: p.postcode } });';
const L_NEW = 'if (cur && cur.lat === saved.lat && cur.lng === saved.lng && p.label !== "Current location" && (cur.city !== p.city || cur.label !== p.label || (cur.pinSrc !== "user" && cur.pincode !== p.postcode))) setState({ loc: { ...cur, label: p.label, city: p.city, pincode: cur.pinSrc === "user" ? cur.pincode : p.postcode } });';
// 2) the delivery check
const E_OLD = 'supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }).then(({ data, error }) => setEta(error ? undefined : (data as number | null)));';
const E_V1 = `Promise.all([
      supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }),
      loc.pincode ? supabase.rpc("pincode_serviceable", { p_pincode: loc.pincode }) : Promise.resolve({ data: true, error: null }),
    ]).then(([e, pc]) => {
      const outside = !pc.error && pc.data === false; // this pincode is not switched on in Admin > Pincodes
      setEta(outside ? null : e.error ? undefined : (e.data as number | null));
    });`;
const E_NEW = `Promise.all([
      supabase.rpc("delivery_eta", { p_lat: loc.lat, p_lng: loc.lng }),
      loc.pincode ? supabase.rpc("pincode_serviceable", { p_pincode: loc.pincode }) : Promise.resolve({ data: true, error: null }),
    ]).then(([e, pc]) => {
      const outside = !pc.error && pc.data === false; // this pincode is not switched on in Admin > Pincodes
      setPinBlocked(outside);
      setEta(outside ? null : e.error ? undefined : (e.data as number | null));
    });`;
const D_OLD = "}, [loc?.lat, loc?.lng]);";
const D_NEW = "}, [loc?.lat, loc?.lng, loc?.pincode]);";
const D_V1 = D_NEW;

const pick = (opts, label) => { const f = opts.find((o) => s.includes(o)); if (!f) fail(label + " was not found in " + F + ". Send me this file and I will adjust."); return f; };
const l = pick([L_V1, L_OLD], "the saved-location refresh line");
const e = pick([E_V1, E_OLD], "the delivery_eta line");
const d = pick([D_V1, D_OLD], "the effect's dependency list");
const S1 = "const [eta, setEta] = useState<number | null | undefined>(undefined);";
const S2 = 'const etaText = !loc ? "Select your location"';
const S3 = 'eta === null ? "Not serviceable yet"';
const S4 = 'eta === null ? "Not serviceable" :';
const S5 = '{loc ? (loc.city || loc.label) : "Choose location"}';
for (const [n, w] of [[S1, "the eta state"], [S2, "the etaText line"], [S3, "the long 'Not serviceable yet' text"], [S4, "the short 'Not serviceable' text"], [S5, "the location name in the header"]])
  if (!s.includes(n)) fail(w + " was not found in " + F + ". Send me this file and I will adjust.");

s = s.replace(l, L_NEW).replace(e, E_NEW).replace(d, D_NEW);
s = s.replace(S1, S1 + "\n  const [pinBlocked, setPinBlocked] = useState(false); // the map's pincode is not switched on in Admin > Pincodes");
s = s.replace(S2, 'const pinAsk = pinBlocked && !!loc && loc.pinSrc !== "user"; // the map may have guessed a neighbouring pincode: ask the customer\n  ' + S2);
s = s.replace(S3, 'eta === null ? (pinAsk ? "Confirm your pincode" : "Not serviceable yet")');
s = s.replace(S4, 'eta === null ? (pinAsk ? "Confirm pincode" : "Not serviceable") :');
s = s.replace(S5, '{loc ? (loc.city || loc.label) + (loc.pincode ? " · " + loc.pincode : "") : "Choose location"}');
fs.writeFileSync(F, s);
console.log("Header updated.");
console.log("Done. Now run: npm run build");
