"use client";
import { useEffect, useState } from "react";
import { setState, useStore } from "@/lib/store";
import { detectAndSet, searchPlaces } from "@/lib/geo";
import { supabase } from "@/lib/supabase";
import "./pincode-chips.css";

type PinRow = { pincode: string; label: string | null; enabled: boolean };

export default function LocationModal() {
  const { locOpen, loc } = useStore();
  const [text, setText] = useState("");
  const [results, setResults] = useState<{ lat: number; lng: number; label: string; city?: string; pincode?: string }[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pins, setPins] = useState<PinRow[]>([]);
  const [pin, setPin] = useState("");
  const [pinMsg, setPinMsg] = useState("");

  const close = () => setState({ locOpen: false });
  useEffect(() => {
    if (!locOpen) return;
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", k); };
  }, [locOpen]);

  // The delivery pincodes set in Admin > Pincodes. Empty list = no restriction, so the pincode box stays hidden.
  useEffect(() => {
    if (!locOpen) return;
    setPin(loc?.pincode ?? ""); setPinMsg("");
    supabase.from("service_pincodes").select("pincode,label,enabled").order("pincode").then(({ data, error }) => { if (!error) setPins((data as PinRow[]) || []); });
  }, [locOpen]);

  const live = pins.filter((p) => p.enabled);
  const restricted = pins.length > 0;
  const guessedWrong = !!loc?.pincode && loc.pinSrc !== "user" && restricted && !live.some((p) => p.pincode === loc.pincode);

  // The map often guesses a neighbouring pincode, so the customer can confirm the right one
  function choosePin(v: string) {
    if (!loc) return;
    const ok = live.some((p) => p.pincode === v);
    setPin(v);
    setState({ loc: { ...loc, pincode: v, pinSrc: "user" }, ...(ok ? { locOpen: false } : {}) });
    setPinMsg(ok ? "" : `Sorry, we do not deliver to ${v} yet.`);
  }
  function submitPin() {
    const v = pin.trim();
    if (!/^[1-9]\d{5}$/.test(v)) { setPinMsg("Enter a valid 6-digit pincode."); return; }
    choosePin(v);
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
    try { await detectAndSet(); } catch (e: any) { setMsg(e.message); }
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
          <h2>Choose your location</h2>
          <p className="sub">We show products from shops that deliver to you</p>

          {loc && restricted && (
            <div className="pinbox">
              <h3>Your pincode</h3>
              {guessedWrong
                ? <p className="pinask">The map says {loc.pincode} for your location, and we do not deliver there. If your pincode is different, enter it below.</p>
                : <p>Check that this is your pincode. The map can be a little off.</p>}
              <div className="phone">
                <input inputMode="numeric" maxLength={6} placeholder="6-digit pincode" aria-label="Your pincode" value={pin}
                  onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setPinMsg(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter") submitPin(); }} />
                <button className="alt" onClick={submitPin} style={{ padding: "8px 14px" }}>Confirm</button>
              </div>
              {pinMsg && <p className="pinerr" role="alert">{pinMsg}</p>}
              {live.length > 0 && <>
                <p style={{ margin: "12px 0 0" }}>We deliver to:</p>
                <div className="pinchips">
                  {live.slice(0, 12).map((p) => (
                    <button key={p.pincode} className={"pinchip" + (loc.pincode === p.pincode && loc.pinSrc === "user" ? " on" : "")} onClick={() => choosePin(p.pincode)}>
                      {p.pincode}{p.label ? ` · ${p.label}` : ""}
                    </button>))}
                </div>
              </>}
            </div>
          )}

          <button className="mbtn" disabled={busy} onClick={useMine}>Use my current location</button>
          <p className="muted" style={{ margin: "14px 0 8px" }}>or search for your area</p>
          <div className="phone">
            <input autoFocus={!loc} placeholder="Area, street or pincode" value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") find(); }} />
            <button className="alt" disabled={busy} onClick={find} style={{ padding: "8px 14px" }}>Search</button>
          </div>
          {msg && <p className="merr">{msg}</p>}
          <ul className="lres">
            {results.map((r, i) => (<li key={i}><button onClick={() => { setState({ loc: r, locOpen: false }); }}>{r.label}</button></li>))}
          </ul>
        </div>
      </div>
    </div>
  );
}
