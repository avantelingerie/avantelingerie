import { HttpError } from './showcaseService.js';

/**
 * Catálogo canônico de Apps VIP digitais para a sacola/checkout do Drop da Avante.
 * Preço autoritativo no servidor: NUNCA confiar em preço vindo do cliente.
 * Regra financeira: 100% do valor do Combo (+R$ 9,90 = 990 centavos) pertence à Avante
 * (não entra em drop_order_items nem no ledger/comissão da revendedora).
 */
export const DROP_MIMO_COMBO_CENTS = 990;

export const DROP_MIMO_APPS = Object.freeze([
  Object.freeze({
    id: 'espelho-secreto',
    name: 'O Espelho Secreto',
    badge: 'MAIS ESCOLHIDO',
    originalPriceCents: 6700,
    subtitle: 'Quiz VIP de Diagnóstico de Busto & Sutiã ABNT.',
    coverImage: '/assets/mimos/capa-espelho-secreto-3d.png',
    appUrl: '/mimos/espelho-secreto',
  }),
  Object.freeze({
    id: 'cintura-esculpida',
    name: 'Método Cintura Esculpida',
    badge: 'RESULTADO REAL',
    originalPriceCents: 9700,
    subtitle: 'Rotina de 21 Dias, Drenagem & Calculadora de Hidratação.',
    coverImage: '/assets/mimos/capa-cintura-esculpida-3d.png',
    appUrl: '/mimos/cintura-esculpida',
  }),
  Object.freeze({
    id: 'maquina-de-vendas',
    name: 'Máquina de Vendas Zap',
    badge: 'RENDA EXTRA',
    originalPriceCents: 9700,
    subtitle: 'Calculadora de Preço & Scripts de Vendas no WhatsApp.',
    coverImage: '/assets/mimos/capa-maquina-vendas-3d.png',
    appUrl: '/mimos/maquina-de-vendas',
  }),
]);

const APPS_BY_ID = new Map(DROP_MIMO_APPS.map((a) => [a.id, a]));

/**
 * Valida e resolve a escolha de App VIP no checkout do Drop.
 * Entradas aceitas:
 *   - undefined / null -> { type: 'none', priceCents: 0, apps: [] } (retrocompatível)
 *   - { type: 'none' } -> { type: 'none', priceCents: 0, apps: [] }
 *   - { type: 'free', appId } -> 1 App VIP grátis (priceCents: 0)
 *   - { type: 'combo' } -> Combo 3 Apps VIP (priceCents: 990, 100% Avante)
 * Rejeita campos extras (ex.: price, priceCents) com 422 para evitar manipulação.
 */
export function resolveDropMimoChoice(choice) {
  if (choice === undefined || choice === null) {
    return { type: 'none', priceCents: 0, apps: [] };
  }
  if (typeof choice !== 'object' || Array.isArray(choice)) {
    throw new HttpError(422, 'Escolha de aplicativo VIP inválida.');
  }

  const type = String(choice.type || '').trim();
  const allowedKeys = type === 'free' ? ['type', 'appId'] : ['type'];
  if (Object.keys(choice).some((k) => !allowedKeys.includes(k))) {
    throw new HttpError(422, 'Payload de aplicativo VIP contém campos não permitidos.');
  }

  if (type === 'none') {
    return { type: 'none', priceCents: 0, apps: [] };
  }

  if (type === 'combo') {
    return {
      type: 'combo',
      priceCents: DROP_MIMO_COMBO_CENTS,
      apps: DROP_MIMO_APPS.map((a) => ({
        id: a.id,
        name: a.name,
        coverImage: a.coverImage,
        appUrl: a.appUrl,
      })),
    };
  }

  if (type === 'free') {
    const app = APPS_BY_ID.get(String(choice.appId || '').trim());
    if (!app) {
      throw new HttpError(422, 'Aplicativo VIP selecionado é inválido.');
    }
    return {
      type: 'free',
      priceCents: 0,
      apps: [
        {
          id: app.id,
          name: app.name,
          coverImage: app.coverImage,
          appUrl: app.appUrl,
        },
      ],
    };
  }

  throw new HttpError(422, 'Tipo de aplicativo VIP inválido.');
}
