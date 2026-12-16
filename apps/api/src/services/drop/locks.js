// Lock serializado in-memory (instância única de Express).
// Encadeia promises por chave: cada chamada espera a anterior terminar (sucesso ou falha).

const chains = new Map();

export function withLock(key, fn) {
  const prev = chains.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(fn);
  const tail = run.catch(() => {});
  chains.set(key, tail);
  tail.then(() => {
    if (chains.get(key) === tail) chains.delete(key);
  });
  return run;
}

// Adquire locks por variante em ordem determinística (evita deadlock).
export function withVariantLocks(variantIds, fn) {
  const ids = [...new Set((variantIds || []).filter(Boolean).map(String))].sort();
  const acquire = (index) => {
    if (index >= ids.length) return fn();
    return withLock(`variant:${ids[index]}`, () => acquire(index + 1));
  };
  return acquire(0);
}
