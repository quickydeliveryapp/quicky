"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { friendly } from "@/lib/messages";
import "../admin.css";
import "./pincodes.css";
import { PageHead, Search, DataTable, Stop, SidePanel, type Col } from "../ui";

type Row = { pincode: string; label: string | null; enabled: boolean; created_at: string; lat: number | null; lng: number | null; radius_km: number | null };

// "25.9123, 85.3012" (as copied from Google Maps) -> [lat, lng]
function parseCentre(t: string): [number, number] | null {
  const m = t.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? [lat, lng] : null;
}

export default function AdminPincodes() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [codes, setCodes] = useState("");
  const [label, setLabel] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [editPin, setEditPin] = useState<string | null>(null);
  const [centre, setCentre] = useState("");
  const [radius, setRadius] = useState("3");
  const [helpMsg, setHelpMsg] = useState("");
  const say = (text: string, ok = true) => setToast({ text, ok });
  const closePanel = useCallback(() => setEditPin(null), []);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("service_pincodes").select("pincode,label,enabled,created_at,lat,lng,radius_km").order("pincode");
    if (error) { setRows([]); say(friendly(error.message) + " (Have 020_pincodes.sql and 021_delivery_areas.sql been run in Supabase?)", false); return; }
    setRows((data as Row[]) || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

  async function call(fn: string, args: Record<string, unknown>, ok: (data: any) => string, after?: () => void) {
    setBusy(true);
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) say(friendly(error.message), false); else { say(ok(data)); after?.(); load(); }
  }

  function add() {
    const tokens = Array.from(new Set(codes.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean)));
    if (tokens.length === 0) { say("Enter at least one pincode.", false); return; }
    const bad = tokens.filter((t) => !/^[1-9]\d{5}$/.test(t));
    if (bad.length) { say(`${bad.slice(0, 3).join(", ")}${bad.length > 3 ? " and more" : ""} ${bad.length === 1 ? "is not a valid" : "are not valid"} 6-digit pincode${bad.length === 1 ? "" : "s"}.`, false); return; }
    call("admin_add_pincodes", { p_pincodes: tokens, p_label: label.trim() || null },
      (n) => (Number(n) === tokens.length ? `Added ${n} pincode${Number(n) === 1 ? "" : "s"}. Now set the map location of each one so the check is exact.` : `Added ${n}. ${tokens.length - Number(n)} already in the list.`),
      () => { setCodes(""); setLabel(""); });
  }
  const remove = (r: Row) => { if (window.confirm(`Remove ${r.pincode}${r.label ? " (" + r.label + ")" : ""}? Customers there will no longer be able to order.`)) call("admin_remove_pincode", { p_pincode: r.pincode }, () => "Pincode removed."); };
  const toggle = (r: Row) => call("admin_set_pincode", { p_pincode: r.pincode, p_enabled: !r.enabled }, () => (r.enabled ? "Paused. No orders from this pincode." : "Delivering to this pincode again."));

  function openEditor(r: Row) {
    setEditPin(r.pincode); setHelpMsg("");
    setCentre(r.lat != null && r.lng != null ? `${r.lat}, ${r.lng}` : "");
    setRadius(String(r.radius_km ?? 3));
  }
  function useMyLocation() {
    if (!navigator.geolocation) { setHelpMsg("This device cannot share its location. Paste the numbers from Google Maps instead."); return; }
    setHelpMsg("Finding your position...");
    navigator.geolocation.getCurrentPosition(
      (p) => { setCentre(`${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`); setHelpMsg(""); },
      () => setHelpMsg("Could not get your position. Allow location access, or paste the numbers from Google Maps."),
      { enableHighAccuracy: true, timeout: 15000 });
  }
  async function findFromPincode() {
    if (!editPin) return;
    setHelpMsg("Looking it up...");
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&postalcode=${editPin}&country=India&limit=1`);
      const j = await r.json();
      if (Array.isArray(j) && j[0]) { setCentre(`${Number(j[0].lat).toFixed(6)}, ${Number(j[0].lon).toFixed(6)}`); setHelpMsg("Found a point for this pincode. Check it on Google Maps before saving: it can be a little off."); }
      else setHelpMsg("The map does not know this pincode. Stand in the area and tap Use my current location, or paste the numbers from Google Maps (press and hold the spot, then copy the two numbers).");
    } catch { setHelpMsg("The look-up failed. Paste the numbers from Google Maps instead."); }
  }
  const parsed = parseCentre(centre);
  const rad = Number(radius);
  const radOk = rad > 0 && rad <= 50;
  function saveArea() {
    if (!editPin || !parsed || !radOk) return;
    call("admin_set_pincode_area", { p_pincode: editPin, p_lat: parsed[0], p_lng: parsed[1], p_radius: rad }, () => "Delivery area saved.", () => setEditPin(null));
  }
  function clearArea() {
    if (!editPin) return;
    call("admin_set_pincode_area", { p_pincode: editPin, p_lat: null, p_lng: null, p_radius: 3 }, () => "Map location removed. This pincode now matches by pincode text only.", () => setEditPin(null));
  }

  const list = rows ?? [];
  const on = list.filter((r) => r.enabled).length;
  const noLoc = list.filter((r) => r.lat == null).length;
  const needle = q.trim().toLowerCase();
  const shown = useMemo(() => list.filter((r) => !needle || r.pincode.includes(needle) || (r.label ?? "").toLowerCase().includes(needle)), [list, needle]);
  const editing = editPin ? list.find((r) => r.pincode === editPin) : undefined;

  const cols: Col<Row>[] = [
    { key: "pin", label: "Pincode", sort: (a, b) => a.pincode.localeCompare(b.pincode), render: (r) => <span className="pin-code">{r.pincode}</span> },
    { key: "area", label: "Area", hideSm: true, sort: (a, b) => (a.label ?? "").localeCompare(b.label ?? ""), render: (r) => r.label || <span className="ui-meta">—</span> },
    { key: "loc", label: "Map location", sort: (a, b) => Number(a.lat != null) - Number(b.lat != null), render: (r) => (r.lat != null && r.lng != null
      ? <span className="pin-loc"><span className="adm-badge ok">{r.radius_km ?? 3} km around</span><small>{Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}</small></span>
      : <span className="adm-badge">Not set</span>) },
    { key: "status", label: "Status", sort: (a, b) => Number(b.enabled) - Number(a.enabled), render: (r) => (
      <span className={"adm-badge " + (r.enabled ? "ok" : "off")}>{r.enabled ? "Delivering" : "Paused"}</span>) },
    { key: "act", label: "", render: (r) => (<Stop><div className="ui-act">
      <button className="sm" disabled={busy} onClick={() => openEditor(r)}>{r.lat != null ? "Edit location" : "Set location"}</button>
      <button className="sm alt" disabled={busy} onClick={() => toggle(r)}>{r.enabled ? "Pause" : "Resume"}</button>
      <button className="sm danger" disabled={busy} onClick={() => remove(r)}>Remove</button>
    </div></Stop>) },
  ];

  if (rows === null) return <p className="adm-empty">Loading...</p>;
  return (<div className="adm">
    <PageHead title="Pincodes" sub={list.length ? `${list.length} pincode${list.length === 1 ? "" : "s"} · ${on} delivering` : "No pincodes added yet"} />
    {toast && <p className={"adm-toast" + (toast.ok ? "" : " bad")} role="status">{toast.text}</p>}

    {list.length === 0
      ? <p className="pin-note">The list is empty, so <b>every location is allowed</b>. Once you add a pincode, only the delivery areas listed here (and switched on) can order.</p>
      : on === 0
        ? <p className="pin-note warn"><b>Every pincode is paused</b>, so customers cannot order from anywhere right now. Tap Resume on a pincode to start delivering again.</p>
        : noLoc > 0
          ? <p className="pin-note warn"><b>{noLoc} pincode{noLoc === 1 ? " has" : "s have"} no map location.</b> The map often reports a neighbouring pincode, so those can block customers who live inside the area. Tap <b>Set location</b> on each one to make the check exact.</p>
          : <p className="pin-note">A customer can order when their real GPS position is inside the circle of a pincode marked <b>Delivering</b>. The pincode the map guesses is not used.</p>}

    <div className="adm-card">
      <span className="adm-name">Add pincodes</span>
      <div className="pin-add">
        <label className="pin-codes"><span>Pincode (add many with commas or spaces)</span>
          <input inputMode="numeric" placeholder="e.g. 843111, 843112" value={codes} onChange={(e) => setCodes(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} /></label>
        <label className="pin-label"><span>Area name (optional)</span>
          <input placeholder="e.g. Kanti" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} /></label>
        <button disabled={busy || !codes.trim()} onClick={add}>Add</button>
      </div>
    </div>

    {list.length > 0 && <div className="ui-bar"><Search value={q} onChange={setQ} placeholder="Search by pincode or area" /></div>}
    <DataTable cols={cols} rows={shown} rowKey={(r) => r.pincode} empty={list.length ? <p className="adm-empty">No pincode matches.</p> : <></>} />

    {editing && (
      <SidePanel title={`Delivery area · ${editing.pincode}`} sub={editing.label || "Set where this pincode is on the map"} onClose={closePanel}
        footer={<>
          <button className="sm" disabled={busy || !parsed || !radOk} onClick={saveArea}>Save area</button>
          {editing.lat != null && <button className="sm danger" disabled={busy} onClick={clearArea}>Remove location</button>}
        </>}>
        <div className="pin-panel" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <p className="adm-hint">Customers whose GPS position is within the radius of this centre can order, whatever pincode the map reports for them.</p>
          <label className="pin-field"><span>Centre (latitude, longitude)</span>
            <input value={centre} placeholder="e.g. 25.9123, 85.3012" onChange={(e) => setCentre(e.target.value)} inputMode="decimal" autoCapitalize="none" autoCorrect="off" /></label>
          <div className="pin-help">
            <button className="alt" onClick={useMyLocation}>Use my current location</button>
            <button className="alt" onClick={findFromPincode}>Find from pincode</button>
          </div>
          {helpMsg && <p className="pin-msg" role="status">{helpMsg}</p>}
          {centre.trim() && !parsed && <p className="pin-msg">Type the two numbers like 25.9123, 85.3012.</p>}
          {parsed && <a href={`https://www.google.com/maps?q=${parsed[0]},${parsed[1]}`} target="_blank" rel="noreferrer">Check this point on Google Maps</a>}
          <label className="pin-field"><span>Radius (km)</span>
            <input value={radius} onChange={(e) => setRadius(e.target.value)} inputMode="decimal" /></label>
          {!radOk && <p className="pin-msg">The radius must be more than 0 and at most 50 km.</p>}
        </div>
      </SidePanel>)}
  </div>);
}
