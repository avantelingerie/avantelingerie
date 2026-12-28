import defaultPb from '../../utils/pocketbaseClient.js';
import { writeAuditLog } from './auditService.js';
import { getFinancialSettings } from './financialSettingsService.js';
import { ensureWallet, getWalletSummary } from './ledgerService.js';
import { withLock } from './locks.js';
import { decryptPixKey, encryptPixKey, maskPixKeyLast4 } from './pixCryptoService.js';
import { HttpError } from './showcaseService.js';

const toInt = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);

export async function saveResellerPixKey(pb = defaultPb, reseller, { pixKey }, requestId) {
  const key = String(pixKey ?? '').trim();
  if (!key) throw new HttpError(422, 'Chave Pix é obrigatória');
  if (key.length > 140) throw new HttpError(422, 'Chave Pix muito longa');

  const encrypted = encryptPixKey(key);
  const last4 = maskPixKeyLast4(key);

  await pb.collection('drop_resellers').update(reseller.id, { pix_key_enc: encrypted });

  await writeAuditLog(pb, {
    actor: reseller.user || reseller.id,
    actorType: 'reseller',
    tenant: reseller.id,
    action: 'reseller.pix_key_saved',
    entityType: 'drop_resellers',
    entityId: reseller.id,
    before: { had_pix_key: Boolean(reseller.pix_key_enc) },
    after: { pix_key_last4: last4 },
    requestId,
  }).catch(() => null);

  return { ok: true, pix_key_last4: last4 };
}

export async function requestPayout(pb = defaultPb, reseller, { amountCents, idempotencyKey, nowMs = Date.now() } = {}, requestId) {
  const amount = toInt(amountCents);
  if (amount < 1) throw new HttpError(422, 'Valor do saque inválido');
  const idem = String(idempotencyKey || '').trim().slice(0, 120);

  const freshReseller = await pb.collection('drop_resellers').getOne(reseller.id).catch(() => null);
  if (!freshReseller || freshReseller.status !== 'approved' || !freshReseller.drop_enabled) {
    throw new HttpError(403, 'Conta de revendedora não habilitada para saques');
  }
  if (!freshReseller.pix_key_enc) {
    throw new HttpError(422, 'Cadastre sua chave Pix antes de solicitar um saque');
  }

  const wallet = await ensureWallet(pb, freshReseller.id);
  const settings = await getFinancialSettings(pb);

  return withLock(`wallet:${wallet.id}`, async () => {
    const scopedIdem = idem ? `${wallet.id}:${idem}` : '';
    if (scopedIdem) {
      const existingReq = await pb
        .collection('drop_payout_requests')
        .getFirstListItem(pb.filter('idempotency_key = {:k}', { k: scopedIdem }))
        .catch(() => null);
      if (existingReq) return existingReq;
    }

    const freshWallet = await pb.collection('drop_wallets').getOne(wallet.id);
    if (freshWallet.status !== 'active') throw new HttpError(403, 'Carteira congelada para saques');

    const walletData = await getWalletSummary(pb, freshReseller.id, nowMs);
    if (walletData.summary.negative_balance_cents > 0) {
      throw new HttpError(409, 'Saques bloqueados enquanto houver saldo negativo');
    }
    if (settings.min_payout_cents > 0 && amount < settings.min_payout_cents) {
      throw new HttpError(422, `Valor mínimo para saque é R$ ${(settings.min_payout_cents / 100).toFixed(2)}`);
    }
    if (amount > walletData.summary.available_cents) {
      throw new HttpError(422, 'Saldo disponível insuficiente');
    }

    // D7: teto anual configurável para Pessoa Física (CPF) conforme orientação contábil
    if (freshReseller.person_type === 'PF' && settings.pf_annual_cap_cents > 0) {
      const yearStart = `${new Date(nowMs).getUTCFullYear()}-01-01 00:00:00.000Z`;
      const yearReqs = await pb.collection('drop_payout_requests').getFullList({
        filter: pb.filter(
          "wallet = {:w} && (status = 'requested' || status = 'approved' || status = 'paid') && created >= {:s}",
          { w: freshWallet.id, s: yearStart },
        ),
        fields: 'amount',
        $autoCancel: false,
      }).catch(() => []);
      const usedThisYear = yearReqs.reduce((acc, r) => acc + toInt(r.amount), 0);
      if (usedThisYear + amount > settings.pf_annual_cap_cents) {
        throw new HttpError(
          409,
          'Limite anual de saques para Pessoa Física (CPF) atingido. Regularize como PJ (CNPJ) para continuar sacando.',
        );
      }
    }

    let last4 = '';
    try {
      last4 = maskPixKeyLast4(decryptPixKey(freshReseller.pix_key_enc));
    } catch {
      throw new HttpError(500, 'Falha ao ler chave Pix cadastrada');
    }

    const req = await pb.collection('drop_payout_requests').create({
      wallet: freshWallet.id,
      amount,
      status: 'requested',
      idempotency_key: scopedIdem,
      pix_key_snapshot_last4: last4,
      reason: '',
    });

    let reserve = null;
    try {
      reserve = await pb.collection('drop_ledger_entries').create({
        wallet: freshWallet.id,
        entry_type: 'payout',
        direction: 'debit',
        amount,
        status: 'pending',
        reference_type: 'payout_request',
        reference_id: req.id,
        available_at: new Date(nowMs).toISOString(),
        idempotency_key: `payout_reserve:${req.id}`,
        created_by: freshReseller.user || freshReseller.id,
      });

      const updated = await pb.collection('drop_payout_requests').update(req.id, {
        reserve_ledger_entry: reserve.id,
        ledger_entry: reserve.id,
      });

      await writeAuditLog(pb, {
        actor: freshReseller.user || freshReseller.id,
        actorType: 'reseller',
        tenant: freshReseller.id,
        action: 'payout.requested',
        entityType: 'drop_payout_requests',
        entityId: updated.id,
        before: null,
        after: { amount_cents: amount, status: 'requested', pix_key_last4: last4 },
        requestId,
      }).catch(() => null);

      return updated;
    } catch (err) {
      if (!reserve) {
        await pb.collection('drop_payout_requests').delete(req.id).catch(() => null);
      }
      throw err;
    }
  });
}

export async function decidePayout(pb = defaultPb, adminUser, payoutId, { action, reason } = {}, requestId) {
  if (!['approve', 'reject', 'mark_paid'].includes(action)) {
    throw new HttpError(422, 'action deve ser approve, reject ou mark_paid');
  }
  const cleanReason = String(reason || '').trim().slice(0, 500);
  if (action === 'reject' && !cleanReason) {
    throw new HttpError(422, 'Motivo é obrigatório ao rejeitar um saque');
  }

  const initial = await pb.collection('drop_payout_requests').getOne(payoutId).catch(() => null);
  if (!initial) throw new HttpError(404, 'Solicitação de saque não encontrada');

  return withLock(`wallet:${initial.wallet}`, async () => {
    const req = await pb.collection('drop_payout_requests').getOne(payoutId);
    const before = { status: req.status };
    let updated;

    if (action === 'approve') {
      if (req.status === 'approved') return req;
      if (req.status !== 'requested') {
        throw new HttpError(409, `Não é possível aprovar saque com status '${req.status}'`);
      }
      updated = await pb.collection('drop_payout_requests').update(req.id, {
        status: 'approved',
        reviewed_by: adminUser?.id || '',
        reason: cleanReason || req.reason || '',
      });
    } else if (action === 'reject') {
      if (req.status === 'rejected') return req;
      if (!['requested', 'approved'].includes(req.status)) {
        throw new HttpError(409, `Não é possível rejeitar saque com status '${req.status}'`);
      }
      const releaseKey = `payout_release:${req.id}`;
      let release = await pb
        .collection('drop_ledger_entries')
        .getFirstListItem(pb.filter('idempotency_key = {:k}', { k: releaseKey }))
        .catch(() => null);
      if (!release) {
        release = await pb.collection('drop_ledger_entries').create({
          wallet: req.wallet,
          entry_type: 'payout_release',
          direction: 'credit',
          amount: toInt(req.amount),
          status: 'available',
          reference_type: 'payout_rejected',
          reference_id: req.id,
          available_at: new Date().toISOString(),
          reversal_of: req.reserve_ledger_entry || req.ledger_entry || '',
          idempotency_key: releaseKey,
          created_by: adminUser?.id || 'admin',
        });
      }
      updated = await pb.collection('drop_payout_requests').update(req.id, {
        status: 'rejected',
        release_ledger_entry: release.id,
        reviewed_by: adminUser?.id || '',
        reason: cleanReason,
      });
    } else {
      if (req.status === 'paid') return req;
      if (req.status !== 'approved') {
        throw new HttpError(409, `Saque precisa estar 'approved' antes de marcar como pago (atual: '${req.status}')`);
      }
      updated = await pb.collection('drop_payout_requests').update(req.id, {
        status: 'paid',
        paid_at: new Date().toISOString(),
        reviewed_by: adminUser?.id || '',
        reason: cleanReason || req.reason || '',
      });
    }

    await writeAuditLog(pb, {
      actor: adminUser?.id || 'admin',
      actorType: 'admin',
      tenant: req.wallet,
      action: `payout.${action}`,
      entityType: 'drop_payout_requests',
      entityId: req.id,
      before,
      after: { status: updated.status, reason: cleanReason },
      requestId,
    }).catch(() => null);

    return updated;
  });
}

export async function revealPayoutPixKey(pb = defaultPb, adminUser, payoutId, requestId) {
  const payout = await pb.collection('drop_payout_requests').getOne(payoutId, { expand: 'wallet.reseller' }).catch(() => null);
  if (!payout) throw new HttpError(404, 'Solicitação de saque não encontrada');
  const reseller = payout.expand?.wallet?.expand?.reseller
    || (payout.expand?.wallet?.reseller
      ? await pb.collection('drop_resellers').getOne(payout.expand.wallet.reseller).catch(() => null)
      : null);
  if (!reseller?.pix_key_enc) throw new HttpError(404, 'Chave Pix não cadastrada para esta revendedora');

  const pixKey = decryptPixKey(reseller.pix_key_enc);

  await writeAuditLog(pb, {
    actor: adminUser?.id || 'admin',
    actorType: 'admin',
    tenant: reseller.id,
    action: 'payout.pix_key_revealed',
    entityType: 'drop_payout_requests',
    entityId: payout.id,
    before: null,
    after: { pix_key_last4: maskPixKeyLast4(pixKey) },
    requestId,
  });

  return { payout_id: payout.id, reseller_name: reseller.full_name || reseller.legal_name, pix_key: pixKey };
}

export async function listPayouts(pb = defaultPb, { walletId, resellerId, status, page = 1, perPage = 30 } = {}) {
  let targetWalletId = walletId;
  if (!targetWalletId && resellerId) {
    const w = await pb
      .collection('drop_wallets')
      .getFirstListItem(pb.filter('reseller = {:r}', { r: resellerId }))
      .catch(() => null);
    if (!w) return { page, perPage, totalItems: 0, totalPages: 0, items: [] };
    targetWalletId = w.id;
  }

  const parts = [];
  const params = {};
  if (targetWalletId) {
    parts.push('wallet = {:w}');
    params.w = targetWalletId;
  }
  if (status && ['requested', 'approved', 'paid', 'rejected'].includes(status)) {
    parts.push('status = {:s}');
    params.s = status;
  }

  const result = await pb.collection('drop_payout_requests').getList(page, perPage, {
    sort: '-created',
    ...(parts.length ? { filter: pb.filter(parts.join(' && '), params) } : {}),
    expand: 'wallet.reseller',
  });

  return {
    ...result,
    items: result.items.map((p) => ({
      id: p.id,
      wallet: p.wallet,
      amount_cents: toInt(p.amount),
      status: p.status,
      reason: p.reason || '',
      pix_key_last4: p.pix_key_snapshot_last4 || '',
      reseller_id: p.expand?.wallet?.reseller || null,
      reseller_name: p.expand?.wallet?.expand?.reseller?.full_name || p.expand?.wallet?.expand?.reseller?.legal_name || '',
      paid_at: p.paid_at || null,
      created: p.created,
    })),
  };
}
