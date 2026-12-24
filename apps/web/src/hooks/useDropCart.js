import { useCallback, useEffect, useMemo, useState } from 'react';

export const DROP_MIMO_COMBO_CENTS = 990;

export const DROP_MIMO_APPS = [
  {
    id: 'espelho-secreto',
    name: 'O Espelho Secreto',
    badge: 'MAIS ESCOLHIDO',
    originalPriceCents: 6700,
    subtitle: 'Quiz VIP de Diagnóstico de Busto & Sutiã ABNT.',
    coverImage: '/assets/mimos/capa-espelho-secreto-3d.png',
    appUrl: '/mimos/espelho-secreto',
  },
  {
    id: 'cintura-esculpida',
    name: 'Método Cintura Esculpida',
    badge: 'RESULTADO REAL',
    originalPriceCents: 9700,
    subtitle: 'Rotina de 21 Dias, Drenagem & Calculadora de Hidratação.',
    coverImage: '/assets/mimos/capa-cintura-esculpida-3d.png',
    appUrl: '/mimos/cintura-esculpida',
  },
  {
    id: 'maquina-de-vendas',
    name: 'Máquina de Vendas Zap',
    badge: 'RENDA EXTRA',
    originalPriceCents: 9700,
    subtitle: 'Calculadora de Preço & Scripts de Vendas no WhatsApp.',
    coverImage: '/assets/mimos/capa-maquina-vendas-3d.png',
    appUrl: '/mimos/maquina-de-vendas',
  },
];

const DEFAULT_MIMO = { type: 'free', appId: 'espelho-secreto' };
const VALID_APP_IDS = new Set(DROP_MIMO_APPS.map((a) => a.id));

const key = (id) => `drop_cart_${id}`;
const mimoKey = (id) => `drop_mimo_${id}`;

const read = (id) => {
  try {
    const v = JSON.parse(localStorage.getItem(key(id)) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const readMimo = (id) => {
  try {
    const v = JSON.parse(localStorage.getItem(mimoKey(id)) || 'null');
    if (v?.type === 'combo') return { type: 'combo' };
    if (v?.type === 'free' && VALID_APP_IDS.has(v.appId)) return { type: 'free', appId: v.appId };
    return DEFAULT_MIMO;
  } catch {
    return DEFAULT_MIMO;
  }
};

export default function useDropCart(showcaseId) {
  const [lines, setLines] = useState(() => (showcaseId ? read(showcaseId) : []));
  const [mimoChoice, setMimoChoice] = useState(() => (showcaseId ? readMimo(showcaseId) : DEFAULT_MIMO));

  useEffect(() => {
    setLines(showcaseId ? read(showcaseId) : []);
    setMimoChoice(showcaseId ? readMimo(showcaseId) : DEFAULT_MIMO);
  }, [showcaseId]);

  const persist = useCallback(
    (next) => {
      setLines(next);
      if (showcaseId) localStorage.setItem(key(showcaseId), JSON.stringify(next));
    },
    [showcaseId],
  );

  const persistMimo = useCallback(
    (next) => {
      setMimoChoice(next);
      if (showcaseId) localStorage.setItem(mimoKey(showcaseId), JSON.stringify(next));
    },
    [showcaseId],
  );

  const setMimoFree = useCallback(
    (appId) => {
      const safeId = VALID_APP_IDS.has(appId) ? appId : DEFAULT_MIMO.appId;
      persistMimo({ type: 'free', appId: safeId });
    },
    [persistMimo],
  );

  const setMimoCombo = useCallback(() => {
    persistMimo({ type: 'combo' });
  }, [persistMimo]);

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

  const clear = useCallback(() => {
    persist([]);
    persistMimo(DEFAULT_MIMO);
  }, [persist, persistMimo]);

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
  const mimoPriceCents = useMemo(
    () => (count > 0 && mimoChoice?.type === 'combo' ? DROP_MIMO_COMBO_CENTS : 0),
    [count, mimoChoice],
  );
  const totalWithMimo = subtotal + mimoPriceCents;
  const selectedMimoApps = useMemo(() => {
    if (count <= 0) return [];
    if (mimoChoice?.type === 'combo') return DROP_MIMO_APPS;
    const found = DROP_MIMO_APPS.find((a) => a.id === mimoChoice?.appId) || DROP_MIMO_APPS[0];
    return [found];
  }, [count, mimoChoice]);

  return {
    lines,
    count,
    subtotal,
    mimoChoice,
    mimoPriceCents,
    totalWithMimo,
    selectedMimoApps,
    setMimoFree,
    setMimoCombo,
    add,
    setQty,
    remove,
    clear,
    refreshPrices,
  };
}
