"use client";
import { useEffect, useState } from "react";
import { setState, useStore } from "@/lib/store";
import { detectPosition, reverse, searchPlaces } from "@/lib/geo";
import { supabase } from "@/lib/supabase";
import "./loc-confirm.css";

type Pick = { lat: number; lng: number; label: string; city?: string; pincode?: string };
type Check = { state: "wait" } | { state: "yes"; eta?: number } | { state: "no" };

export default function LocationModal() {
  const { locOpen } = useStore();
  const [text, setText] = useState("");
  const [results, setResults] = useState<Pick[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pick | null>(null); // the place waiting for "Confirm location"
  const [check, setCheck] = useState<Check>({ state: "wait" });

  const close = () => setState({ locOpen: false });
  useEffect(() => {
    if (!locOpen) { setPending(null); return; }
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", k); };
  }, [locOpen]);

  // Show the place the position turned into, and whether we deliver there, before the customer confirms
  function review(p: Pick) {
    setPending(p); setCheck({ state: "wait" });
    Promise.all([
      supabase.rpc("delivery_eta", { p_lat: p.lat, p_lng: p.lng }),
      supabase.rpc("pincode_serviceable", { p_pincode: p.pincode ?? null, p_lat: p.lat, p_lng: p.lng }),
    ]).then(([e, z]) => {
      const outside = !z.error && z.data === false; // outside the delivery areas set in Admin > Pincodes
      const eta = e.error ? undefined : (e.data as number | null);
      setCheck(outside || eta === null ? { state: "no" } : { state: "yes", eta: typeof eta === "number" ? eta : undefined });
    });
  }
  function confirm() {
    if (!pending) return;
    setState({ loc: pending, locOpen: false });
    setPending(null);
  }

  async function find() {
    if (text.trim().length < 3) return;
    setBusy(true); setMsg("");
    try { const r = await searchPlaces(text.trim()); setResults(r); if (!r.length) setMsg("No places found. Try a different area or pincode."); }
    catch { setMsg("Search failed. Please try again."); }
    setBusy(false);
  }
  async function useMine() {
    setBusy(true); setMsg("");
    try {
      const pos = await detectPosition();
      const place = await reverse(pos.lat, pos.lng);
      review({ lat: pos.lat, lng: pos.lng, label: place.label, city: place.city, pincode: place.postcode });
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }

  if (!locOpen) return null;
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Choose your location">
        <button className="mback" aria-label="Close" onClick={close}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
        <div className="mbody">
          {pending ? (<div className="lc">
            <h2>Confirm your location</h2>
            <div className="lc-place">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
              <div>
                <b>{pending.city || pending.label}</b>
                <span>{pending.label}</span>
                <small>{pending.lat.toFixed(5)}, {pending.lng.toFixed(5)}</small>
              </div>
            </div>
            <p className={"lc-status " + check.state} role="status">
              {check.state === "wait" ? "Checking delivery..."
                : check.state === "yes" ? `We deliver here${check.eta ? ` · about ${Math.min(check.eta, 60)}${check.eta > 60 ? "+" : ""} min` : ""}`
                : "We do not deliver to this location yet"}
            </p>
            <div className="lc-actions">
              <button className="mbtn" onClick={confirm}>{check.state === "no" ? "Confirm anyway" : "Confirm location"}</button>
              <button className="alt" onClick={() => setPending(null)}>Change</button>
            </div>
          </div>) : (<>
            <h2>Choose your location</h2>
            <p className="sub">We show products from shops that deliver to you</p>
            <button className="mbtn" disabled={busy} onClick={useMine}>{busy ? "Finding you..." : "Use my current location"}</button>
            <p className="muted" style={{ margin: "14px 0 8px" }}>or search for your area</p>
            <div className="phone">
              <input autoFocus placeholder="Area, street or pincode" value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") find(); }} />
              <button className="alt" disabled={busy} onClick={find} style={{ padding: "8px 14px" }}>Search</button>
            </div>
            {msg && <p className="merr">{msg}</p>}
            <ul className="lres">
              {results.map((r, i) => (<li key={i}><button onClick={() => review(r)}>{r.label}</button></li>))}
            </ul>
          </>)}
        </div>
      </div>
    </div>
  );
}
