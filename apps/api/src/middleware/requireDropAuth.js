import Pocketbase from 'pocketbase';
import pocketbaseClient from '../utils/pocketbaseClient.js';
import { hasAcceptedCurrentTerms, TERMS_VERSION } from '../services/drop/termsService.js';

const pbHost = () =>
  process.env.POCKETBASE_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'http://localhost:8090'
    : 'https://avantelingerie.com.br/hcgi/platform');

function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

// Valida token direto no PocketBase (assinatura + expiração) via instância temporária.
async function verifyToken(token, collection) {
  const tmp = new Pocketbase(pbHost());
  tmp.autoCancellation(false);
  tmp.authStore.save(token, null);
  const { record } = await tmp.collection(collection).authRefresh();
  return record;
}

function makeAuth(collection, prop) {
  return async function (req, res, next) {
    const token = bearer(req);
    if (!token) return res.status(401).json({ error: 'Authentication required' });
    try {
      req[prop] = await verifyToken(token, collection);
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
  };
}

export const requireDropAdmin = makeAuth('usuarios', 'adminUser');
export const requireDropUser = makeAuth('users', 'authUser');

export async function requireApprovedReseller(req, res, next) {
  try {
    const pb = req.pb || pocketbaseClient;
    const reseller = await pb
      .collection('drop_resellers')
      .getFirstListItem(pb.filter('user = {:u}', { u: req.authUser.id }))
      .catch(() => null);
    if (!reseller) return res.status(403).json({ error: 'Reseller application not found' });
    if (reseller.status !== 'approved' || reseller.drop_enabled !== true) {
      return res.status(403).json({ error: 'Reseller not approved or Drop not enabled' });
    }
    req.dropReseller = reseller;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireTermsAccepted(req, res, next) {
  if (!hasAcceptedCurrentTerms(req.dropReseller)) {
    return res.status(403).json({
      error: 'Leia até o final e aceite os Termos de Parceria vigentes para liberar sua Central.',
      code: 'TERMS_NOT_ACCEPTED',
      required_version: TERMS_VERSION,
    });
  }
  return next();
}
