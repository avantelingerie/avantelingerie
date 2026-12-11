import { useCallback, useEffect, useMemo, useState } from 'react';

const key = (id) => `drop_cart_${id}`;
const read = (id) => {
  try {
    const v = JSON.parse(localStorage.getItem(key(id)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

export default function useDropCart(showcaseId) {
  const [lines, setLines] = useState(() => (showcaseId ? read(showcaseId) : []));

  useEffect(() => {
    setLines(showcaseId ? read(showcaseId) : []);
  }, [showcaseId]);

  const persist = useCallback(
    (next) => {
      setLines(next);
      if (showcaseId) localStorage.setItem(key(showcaseId), JSON.stringify(next));
    },
    [showcaseId],
  );

  const add = useCallback(
    (line, qty = 1) => {
      const cur = read(showcaseId);
      const i = cur.findIndex((l) => l.variant_id === line.variant_id);
      if (i >= 0) cur[i] = { ...cur[i], ...line, quantity: cur[i].quantity + qty };
      else cur.push({ ...line, quantity: qty });
      persist(cur);
    },
    [showcaseId, persist],
  );

  const setQty = useCallback(
    (variantId, qty) =>
      persist(
        read(showcaseId)
          .map((l) => (l.variant_id === variantId ? { ...l, quantity: qty } : l))
          .filter((l) => l.quantity > 0),
      ),
    [showcaseId, persist],
  );

  const remove = useCallback(
    (variantId) => persist(read(showcaseId).filter((l) => l.variant_id !== variantId)),
    [showcaseId, persist],
  );

  const clear = useCallback(() => persist([]), [persist]);

  const refreshPrices = useCallback(
    (items) => {
      const map = new Map();
      (items || []).forEach((p) => (p.variants || []).forEach((v) => map.set(v.id, v)));
      persist(
        read(showcaseId)
          .filter((l) => map.has(l.variant_id))
          .map((l) => {
            const v = map.get(l.variant_id);
            return {
              ...l,
              sale_price: v.sale_price,
              price_token: v.price_token,
              quantity: Math.min(l.quantity, Math.max(1, Number(v.estoque) || 1)),
            };
          }),
      );
    },
    [showcaseId, persist],
  );

  const count = useMemo(() => lines.reduce((s, l) => s + l.quantity, 0), [lines]);
  const subtotal = useMemo(
    () => lines.reduce((s, l) => s + l.quantity * (Number(l.sale_price) || 0), 0),
    [lines],
  );

  return { lines, count, subtotal, add, setQty, remove, clear, refreshPrices };
}
