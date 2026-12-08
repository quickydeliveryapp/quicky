"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { CartItem } from "@/lib/store";

const cache: Record<string, string | null> = {};
const asked = new Set<string>();
const subs = new Set<() => void>();

// Pictures for the items in the cart. Items added now carry their own picture; a cart that was filled before
// pictures were saved gets them from the products table (one request, shared by every place that shows the cart).
// Missing or unreadable pictures stay null, and an icon is shown instead.
export function useCartImages(cart: Record<string, CartItem>): Record<string, string | null> {
  const [, bump] = useState(0);
  const missing = Object.keys(cart).filter((id) => !cart[id].image && !(id in cache) && !asked.has(id));
  const key = missing.join(",");
  useEffect(() => {
    const again = () => bump((n) => n + 1);
    subs.add(again);
    return () => { subs.delete(again); };
  }, []);
  useEffect(() => {
    const need = missing.filter((id) => !asked.has(id) && !(id in cache)); // another place on the page may have asked already
    if (!need.length) return;
    need.forEach((id) => asked.add(id));
    supabase.from("products").select("id,image_url").in("id", need).then(({ data }: { data: any[] | null }) => {
      (data ?? []).forEach((r) => { cache[r.id] = r.image_url ?? null; });
      need.forEach((id) => { if (!(id in cache)) cache[id] = null; asked.delete(id); });
      subs.forEach((f) => f());
    });
  }, [key]);
  const out: Record<string, string | null> = {};
  Object.keys(cart).forEach((id) => { out[id] = cart[id].image ?? cache[id] ?? null; });
  return out;
}
