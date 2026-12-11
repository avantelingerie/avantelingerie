import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import apiServerClient from '@/lib/apiServerClient.js';
import { fmtBRL } from '@/lib/dropApi.js';
import useDropCart from '@/hooks/useDropCart.js';

const Ctx = createContext(null);
const useShowcase = () => useContext(Ctx);

const RADIUS_MAP = { sm: '6px', md: '12px', lg: '20px' };

const fileUrl = (settings, name) =>
  name && settings?.id ? `/hcgi/platform/api/files/drop_showcase_settings/${settings.id}/${name}` : null;

const readJson = async (res) => {
  try {
    return await res.json();
  } catch {
    return null;
  }
};

const utmFromUrl = () => {
  const p = new URLSearchParams(window.location.search);
  const o = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach((k) => {
    if (p.get(k)) o[k] = p.get(k);
  });
  return o;
};

const Notice = ({ children }) => (
  <div className="max-w-xl mx-auto my-16 p-6 text-center">{children}</div>
);

function ShowcaseLayout({ children }) {
  const { settings, slug, cart } = useShowcase();
  const t = settings?.theme_json || {};
  const legal = settings?.legal_display_json || {};
  const contact = settings?.contact_json || {};
  const logo = fileUrl(settings, settings?.logo);
  const style = {
    '--drop-primary': t.primary || '#3A2E2A',
    '--drop-accent': t.accent || '#c59b5f',
    '--drop-bg': t.background || t.bg || '#FFFBF8',
    '--drop-text': t.text || '#1f1f1f',
    '--drop-radius': RADIUS_MAP[t.radius] || t.radius || '12px',
    background: 'var(--drop-bg)',
    color: 'var(--drop-text)',
  };
  const legalName = legal.legal_name || legal.razao_social || legal.nome || settings?.display_name || '';
  const place = [contact.city || legal.cidade, contact.state || legal.uf].filter(Boolean).join('/');

  return (
    <div className="min-h-screen flex flex-col" style={style}>
      <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to={`/v/${slug}`} className="flex items-center gap-3 font-bold">
            {logo && <img src={logo} alt="" className="h-9 w-9 object-cover rounded-full" />}
            <span style={{ color: 'var(--drop-primary)' }}>{settings?.display_name}</span>
          </Link>
          <Link
            to={`/v/${slug}/sacola`}
            className="px-4 py-2 text-sm font-semibold text-white"
            style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
          >
            Sacola ({cart.count})
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">{children}</main>

      <footer className="border-t bg-white mt-8">
        <div className="max-w-6xl mx-auto px-4 py-6 text-xs text-gray-600 space-y-2">
          <p className="font-semibold text-gray-800">
            {legalName}
            {legal.cnpj ? ` · CNPJ ${legal.cnpj}` : ''}
            {place ? ` · ${place}` : ''}
          </p>
          {contact.whatsapp && (
            <p>
              Dúvidas sobre o atendimento:{' '}
              <a
                className="underline"
                href={`https://wa.me/${String(contact.whatsapp).replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
              >
                WhatsApp da revendedora
              </a>
            </p>
          )}
          <p className="pt-2 border-t">
            Pagamento, expedição, troca e devolução operados pela Avante Lingerie · Nova Friburgo/RJ ·{' '}
            <a className="underline" href="/sobre">Sobre</a> ·{' '}
            <a className="underline" href="/contato">Contato</a>
          </p>
        </div>
      </footer>
    </div>
  );
}

function Home() {
  const { settings, items, slug } = useShowcase();
  const banner = fileUrl(settings, settings?.banner);
  return (
    <>
      {banner && (
        <img
          src={banner}
          alt=""
          className="w-full max-h-72 object-cover mb-6"
          style={{ borderRadius: 'var(--drop-radius)' }}
        />
      )}
      {settings?.description && <p className="mb-6 text-gray-600">{settings.description}</p>}
      {items.length === 0 ? (
        <Notice>Nenhum produto disponível no momento.</Notice>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {items.map((p) => {
            const prices = (p.variants || []).map((v) => Number(v.sale_price) || 0);
            const min = prices.length ? Math.min(...prices) : 0;
            return (
              <Link
                key={p.product_id}
                to={`/v/${slug}/p/${p.product_id}`}
                className="bg-white border overflow-hidden hover:shadow-md transition"
                style={{ borderRadius: 'var(--drop-radius)' }}
              >
                {p.imagem_principal ? (
                  <img src={p.imagem_principal} alt={p.name} className="w-full aspect-square object-cover" />
                ) : (
                  <div className="w-full aspect-square bg-gray-100" />
                )}
                <div className="p-3">
                  <p className="text-sm font-medium line-clamp-2">{p.name}</p>
                  <p className="text-sm font-bold mt-1" style={{ color: 'var(--drop-primary)' }}>
                    a partir de {fmtBRL(min)}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

function ProductView() {
  const { productId } = useParams();
  const { items, cart, slug } = useShowcase();
  const nav = useNavigate();
  const product = items.find((p) => p.product_id === productId);
  const [variantId, setVariantId] = useState('');
  const [msg, setMsg] = useState('');

  if (!product) return <Notice>Produto não encontrado nesta vitrine.</Notice>;
  const variant = product.variants.find((v) => v.id === variantId);

  const addToCart = () => {
    if (!variant) return setMsg('Escolha cor e tamanho.');
    if (Number(variant.estoque) <= 0) return setMsg('Variação sem estoque.');
    cart.add({
      variant_id: variant.id,
      product_id: product.product_id,
      name: product.name,
      variant_label: [variant.cor, variant.tamanho].filter(Boolean).join(' / '),
      image: variant.imagem_url || product.imagem_principal,
      sale_price: variant.sale_price,
      price_token: variant.price_token,
    });
    nav(`/v/${slug}/sacola`);
  };

  return (
    <div className="grid md:grid-cols-2 gap-8">
      <img
        src={variant?.imagem_url || product.imagem_principal}
        alt={product.name}
        className="w-full object-cover bg-gray-100"
        style={{ borderRadius: 'var(--drop-radius)' }}
      />
      <div>
        <h1 className="text-2xl font-bold">{product.name}</h1>
        {product.description && <p className="text-gray-600 mt-2 whitespace-pre-line">{product.description}</p>}
        <p className="text-xl font-bold mt-4" style={{ color: 'var(--drop-primary)' }}>
          {variant ? fmtBRL(variant.sale_price) : 'Escolha uma variação'}
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          {product.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={Number(v.estoque) <= 0}
              onClick={() => setVariantId(v.id)}
              className={`px-3 py-2 text-sm border disabled:opacity-40 disabled:line-through ${
                v.id === variantId ? 'text-white' : 'bg-white'
              }`}
              style={{
                borderRadius: 'var(--drop-radius)',
                ...(v.id === variantId ? { background: 'var(--drop-primary)' } : {}),
              }}
            >
              {[v.cor, v.tamanho].filter(Boolean).join(' / ') || v.sku}
            </button>
          ))}
        </div>
        {msg && <p className="text-sm text-red-600 mt-3">{msg}</p>}
        <button
          type="button"
          onClick={addToCart}
          className="mt-6 w-full py-3 font-bold text-white"
          style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
        >
          Adicionar à sacola
        </button>
      </div>
    </div>
  );
}

function Bag() {
  const { cart, slug } = useShowcase();
  if (cart.lines.length === 0) {
    return (
      <Notice>
        <p className="mb-4">Sua sacola está vazia.</p>
        <Link className="underline" to={`/v/${slug}`}>Ver produtos</Link>
      </Notice>
    );
  }
  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Sua sacola</h1>
      <div className="space-y-3">
        {cart.lines.map((l) => (
          <div key={l.variant_id} className="flex gap-3 bg-white border p-3" style={{ borderRadius: 'var(--drop-radius)' }}>
            {l.image && <img src={l.image} alt="" className="w-20 h-20 object-cover rounded" />}
            <div className="flex-1">
              <p className="font-medium text-sm">{l.name}</p>
              <p className="text-xs text-gray-500">{l.variant_label}</p>
              <p className="text-sm font-bold mt-1">{fmtBRL(l.sale_price)}</p>
              <div className="flex items-center gap-2 mt-2">
                <button type="button" className="w-7 h-7 border rounded" onClick={() => cart.setQty(l.variant_id, l.quantity - 1)}>−</button>
                <span className="text-sm w-6 text-center">{l.quantity}</span>
                <button type="button" className="w-7 h-7 border rounded" onClick={() => cart.setQty(l.variant_id, l.quantity + 1)}>+</button>
                <button type="button" className="ml-auto text-xs text-red-600 underline" onClick={() => cart.remove(l.variant_id)}>Remover</button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="text-right font-bold mt-4">Subtotal: {fmtBRL(cart.subtotal)}</p>
      <Link
        to={`/v/${slug}/checkout`}
        className="block text-center mt-4 py-3 font-bold text-white"
        style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
      >
        Finalizar compra
      </Link>
    </div>
  );
}

const EMPTY = { nome: '', email: '', cpf: '', endereco: '', cidade: '', estado: '', cep: '', paymentMethod: 'pix', shipping: '0' };

function CheckoutView() {
  const { cart, slug, reload } = useShowcase();
  const [f, setF] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [warn, setWarn] = useState('');
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  if (done) {
    const pay = done.payment || {};
    return (
      <Notice>
        <h1 className="text-xl font-bold mb-2">Pedido confirmado!</h1>
        <p className="text-sm text-gray-600 mb-4">
          Pedido {done.order?.numero_pedido || done.order?.id || ''} · Total {fmtBRL(done.totals?.total_cents)}
        </p>
        {(pay.pix_copy_paste || pay.qr_code) && (
          <textarea readOnly className="w-full text-xs border p-2 rounded" rows={4} value={pay.pix_copy_paste || pay.qr_code} />
        )}
        {pay.qr_code_base64 && (
          <img className="mx-auto mt-3 w-48" alt="QR Code PIX" src={`data:image/png;base64,${pay.qr_code_base64}`} />
        )}
        <Link className="underline block mt-4" to={`/v/${slug}`}>Voltar à vitrine</Link>
      </Notice>
    );
  }

  if (cart.lines.length === 0) {
    return <Notice><Link className="underline" to={`/v/${slug}`}>Sua sacola está vazia. Ver produtos</Link></Notice>;
  }

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setWarn('');
    if (!consent) return setError('É necessário aceitar os termos para continuar.');
    setBusy(true);
    try {
      const res = await apiServerClient.fetch('/drop/checkout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity, price_token: l.price_token })),
          customer: { nome: f.nome, email: f.email, cpf: f.cpf },
          address: { endereco: f.endereco, cidade: f.cidade, estado: f.estado, cep: f.cep },
          shippingCents: Math.round(Number(String(f.shipping).replace(',', '.')) * 100) || 0,
          paymentMethod: f.paymentMethod,
          consentAccepted: true,
        }),
      });
      const data = await readJson(res);
      if (res.status === 409) {
        const fresh = await reload();
        cart.refreshPrices(fresh);
        setWarn('O preço ou estoque de um item foi atualizado. Revise os valores da sacola e confirme novamente.');
        return;
      }
      if (!res.ok) throw new Error(data?.message || data?.error || `Erro ${res.status}`);
      cart.clear();
      setDone(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full border p-2 text-sm bg-white';
  return (
    <form onSubmit={submit} className="max-w-xl mx-auto space-y-3">
      <h1 className="text-xl font-bold">Finalizar compra</h1>
      <input required className={input} placeholder="Nome completo" value={f.nome} onChange={set('nome')} />
      <input required type="email" className={input} placeholder="E-mail" value={f.email} onChange={set('email')} />
      <input required className={input} placeholder="CPF" value={f.cpf} onChange={set('cpf')} />
      <input required className={input} placeholder="Endereço" value={f.endereco} onChange={set('endereco')} />
      <div className="grid grid-cols-3 gap-2">
        <input required className={input} placeholder="Cidade" value={f.cidade} onChange={set('cidade')} />
        <input required maxLength={2} className={input} placeholder="UF" value={f.estado} onChange={set('estado')} />
        <input required className={input} placeholder="CEP" value={f.cep} onChange={set('cep')} />
      </div>
      <input className={input} placeholder="Frete (R$)" value={f.shipping} onChange={set('shipping')} />
      <select className={input} value={f.paymentMethod} onChange={set('paymentMethod')}>
        <option value="pix">PIX</option>
        <option value="card">Cartão</option>
      </select>
      <label className="flex gap-2 text-xs text-gray-600">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          Autorizo o tratamento dos meus dados pela Avante Lingerie para processar este pedido, conforme a LGPD, e li as
          condições de troca e devolução.
        </span>
      </label>
      <p className="text-right font-bold">Subtotal: {fmtBRL(cart.subtotal)}</p>
      {warn && <p className="text-sm text-amber-700 bg-amber-50 p-2 rounded">{warn}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        disabled={busy}
        className="w-full py-3 font-bold text-white disabled:opacity-60"
        style={{ background: 'var(--drop-primary)', borderRadius: 'var(--drop-radius)' }}
      >
        {busy ? 'Processando…' : 'Confirmar pedido'}
      </button>
    </form>
  );
}

export default function ShowcaseApp() {
  const { slug } = useParams();
  const [state, setState] = useState({ status: 'loading', showcase: null, settings: null, items: [] });
  const cart = useDropCart(state.showcase?.id);

  const loadCatalog = useCallback(async () => {
    const res = await apiServerClient.fetch(`/drop/catalog?slug=${encodeURIComponent(slug || '')}`, {
      credentials: 'include',
    });
    const data = await readJson(res);
    const items = data?.items || [];
    setState((s) => ({ ...s, items }));
    return items;
  }, [slug]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiServerClient.fetch(`/drop/showcases/resolve?slug=${encodeURIComponent(slug || '')}`, {
          credentials: 'include',
        });
        if (!res.ok) {
          if (alive) setState({ status: 'not_found', showcase: null, settings: null, items: [] });
          return;
        }
        const resolved = await readJson(res);
        await apiServerClient.fetch('/drop/attribution', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, utm: utmFromUrl() }),
        }).catch(() => null);

        const catRes = await apiServerClient.fetch(`/drop/catalog?slug=${encodeURIComponent(slug || '')}`, {
          credentials: 'include',
        });
        const cat = await readJson(catRes);
        if (alive) {
          setState({
            status: 'ready',
            showcase: resolved.showcase,
            settings: resolved.settings || {},
            items: cat?.items || [],
          });
        }
      } catch {
        if (alive) setState({ status: 'not_found', showcase: null, settings: null, items: [] });
      }
    })();
    return () => { alive = false; };
  }, [slug]);

  if (state.status === 'loading') return <Notice>Carregando vitrine…</Notice>;
  if (state.status !== 'ready') {
    return (
      <Notice>
        <h1 className="text-2xl font-bold mb-2">Vitrine não encontrada</h1>
        <p className="text-sm text-gray-600">O endereço acessado não está disponível no momento.</p>
      </Notice>
    );
  }

  return (
    <Ctx.Provider value={{ slug, showcase: state.showcase, settings: state.settings, items: state.items, reload: loadCatalog, cart }}>
      <ShowcaseLayout>
        <Routes>
          <Route index element={<Home />} />
          <Route path="p/:productId" element={<ProductView />} />
          <Route path="sacola" element={<Bag />} />
          <Route path="checkout" element={<CheckoutView />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </ShowcaseLayout>
    </Ctx.Provider>
  );
}
