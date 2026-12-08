"use client";
import { useEffect } from "react";
import { changeQty, useStore } from "@/lib/store";
import { CATS, categorize } from "@/lib/categories";
import { Icon } from "@/lib/icons";

export type P = { id: string; name: string; unit: string | null; image_url: string | null; category: string | null; price: number };

export default function ProductCard({ p }: { p: P }) {
  const { cart } = useStore();
  const qty = cart[p.id]?.qty || 0;
  const info = { name: p.name, unit: p.unit || "", price: Number(p.price), image: p.image_url };
  const icon = CATS.find((c) => c.name === categorize(p.category))?.icon ?? "bag";
  // a cart filled before pictures were saved: add the picture as soon as this product is on screen
  const saved = cart[p.id]?.image;
  useEffect(() => { if (qty > 0 && p.image_url && !saved) changeQty(p.id, 0, info); }, [qty, p.image_url, saved]);
  return (
    <div className="pcard">
      {p.image_url
        ? <img className="pimg" src={p.image_url} alt="" loading="lazy" width={160} height={160} />
        : <div className="pph" aria-hidden="true"><Icon name={icon} size={52} sw={1.3} /></div>}
      <div className="pname">{p.name}</div>
      <div className="muted">{p.unit}</div>
      <div className="prow">
        <span className="price">₹{p.price}</span>
        {qty
          ? <span className="stepper"><button aria-label="Decrease quantity" onClick={() => changeQty(p.id, -1)}><Icon name="minus" size={14} sw={2.2} /></button><span>{qty}</span><button aria-label="Increase quantity" onClick={() => changeQty(p.id, 1, info)}><Icon name="plus" size={14} sw={2.2} /></button></span>
          : <button className="add" onClick={() => changeQty(p.id, 1, info)}>
              <span className="lg"><Icon name="cart" size={14} /> ADD</span>
              <span className="sm">Add <Icon name="plus" size={14} sw={2.2} /></span>
            </button>}
      </div>
    </div>
  );
}
