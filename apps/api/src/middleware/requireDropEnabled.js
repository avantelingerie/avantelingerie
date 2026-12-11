/**
 * Feature flag do módulo "Drop da Avante".
 * A leitura é feita a cada requisição (não em constante de módulo)
 * para permitir alternar process.env.DROP_ENABLED em testes.
 */
export function isDropEnabled() {
  return process.env.DROP_ENABLED === 'true';
}

export default function requireDropEnabled(req, res, next) {
  if (!isDropEnabled()) {
    // Mesmo formato do 404 global (main.js) para não revelar a existência da rota.
    return res.status(404).json({ error: 'Route not found' });
  }
  return next();
}
