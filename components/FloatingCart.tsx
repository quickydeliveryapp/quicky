"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { setState, useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { useCartImages } from "@/lib/useCartImages";
import "./floating-cart.css";

// Pages where a customer cart bar makes no sense
const HIDE = /^\/(login|admin|areamanager|dashboard|shop|rider)(\/|$)/;
const rupee = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

// Green bar at the bottom of the screen as soon as something is in the cart: items, total, one tap to open the cart.
export default function FloatingCart() {
  const path = usePathname() ?? "";
  const { cart, cartOpen } = useStore();
  const items = Object.values(cart);
  const count = items.reduce((a, i) => a + i.qty, 0);
  const total = items.reduce((a, i) => a + i.qty * i.price, 0);
  const imgs = useCartImages(cart);
  const pics = Object.keys(cart).map((id) => imgs[id]).filter((u): u is string => !!u).slice(0, 3);
  const show = count > 0 && !cartOpen && !HIDE.test(path);

  // "Add ₹X more for free delivery" uses the same setting as the rest of the app
  const [freeAbove, setFreeAbove] = useState<number | null>(null);
  useEffect(() => {
    supabase.from("fee_settings").select("free_delivery_above").eq("id", 1).single()
      .then(({ data }) => { const v = Number((data as any)?.free_delivery_above); if (v > 0) setFreeAbove(v); });
  }, []);

  // a small bounce each time the cart changes
  const [bump, setBump] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setBump(true);
    const t = setTimeout(() => setBump(false), 420);
    return () => clearTimeout(t);
  }, [count, total]);

  // sit above the bottom menu on phones, and leave room so the bar never covers the last products
  useEffect(() => {
    const measure = () => {
      let h = 0;
      document.querySelectorAll(".tab").forEach((t) => {
        for (let el = t.parentElement; el && el !== document.body; el = el.parentElement) {
          const cs = getComputedStyle(el);
          if (cs.position === "fixed") { if (cs.display !== "none") h = Math.max(h, el.getBoundingClientRect().height); break; }
        }
      });
      document.documentElement.style.setProperty("--fc-bottom", h + "px");
    };
    measure();
    window.addEventListener("resize", measure);
    const t = setTimeout(measure, 600);
    return () => { window.removeEventListener("resize", measure); clearTimeout(t); };
  }, [show]);
  useEffect(() => {
    document.body.classList.toggle("has-fcart", show);
    return () => document.body.classList.remove("has-fcart");
  }, [show]);

  if (!show) return null;
  const left = freeAbove != null ? Math.max(0, freeAbove - total) : null;
  const pct = freeAbove != null ? Math.min(100, (total / freeAbove) * 100) : 0;
  return (
    <div className={"fc" + (bump ? " bump" : "")} role="region" aria-label="Your cart">
      <button className="fc-main" onClick={() => setState({ cartOpen: true })} aria-label={`View cart, ${count} item${count === 1 ? "" : "s"}, ${rupee(total)}`}>
        <span className={"fc-bag" + (pics.length ? " pics" : "")} aria-hidden="true">
          {pics.length
            // eslint-disable-next-line @next/next/no-img-element
            ? pics.map((u, k) => <img key={k} src={u} alt="" width={38} height={38} />)
            : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8h12l1 12H5L6 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>}
          <i>{count}</i>
        </span>
        <span className="fc-sum"><b>{rupee(total)}</b><small>{count} item{count === 1 ? "" : "s"}</small></span>
        <span className="fc-go">View cart
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></svg>
        </span>
      </button>
      {left != null && (<div className="fc-free" aria-live="polite">
        <span className="fc-track" aria-hidden="true"><span style={{ width: pct + "%" }} /></span>
        <span>{left > 0 ? <>Add <b>{rupee(left)}</b> more for <b>FREE delivery</b></> : <b>You have unlocked FREE delivery</b>}</span>
      </div>)}
    </div>
  );
}
