#!/usr/bin/env node
/**
 * Importador idempotente da Biblioteca de Banners Prontos do Drop da Avante.
 *
 * Uso:
 *   node tools/import_drop_banners.mjs "C:\Users\comer\Downloads\banners_drop_avante_revendedoras\prontos"
 *
 * Otimiza cada imagem para WebP nítido (qualidade 86) na largura exata do slot
 * sem cortar textos, detecta automaticamente campanha e tamanho pela pasta,
 * e pula banners já cadastrados (mesmo título + slot_type).
 */
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import PocketBase from 'pocketbase';

dotenv.config({ path: '.env' });
dotenv.config({ path: 'apps/api/.env' });
dotenv.config({ path: 'apps/pocketbase/.env' });

const SOURCE_DIR =
  process.argv[2] ||
  'C:\\Users\\comer\\Downloads\\banners_drop_avante_revendedoras\\prontos';

const PB_URL = process.env.DROP_IMPORT_PB_URL || 'http://127.0.0.1:8090';
const PB_EMAIL =
  process.env.PB_SUPERUSER_EMAIL ||
  process.env.POCKETBASE_ADMIN_EMAIL ||
  process.env.PB_ADMIN_EMAIL ||
  'admin@avantelingerie.com.br';
const PB_PASS =
  process.env.PB_SUPERUSER_PASSWORD ||
  process.env.POCKETBASE_ADMIN_PASSWORD ||
  process.env.PB_ADMIN_PASSWORD ||
  'Admin@123456';

const SLOT_MAX_WIDTH = {
  unico: 1440,
  duplo: 720,
  mosaico_principal: 960,
  mosaico_lateral: 480,
};

const VALID_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function detectSlotType(relPath) {
  const n = norm(relPath);
  if (n.includes('mosaico principal') || n.includes('960')) return 'mosaico_principal';
  if (n.includes('mosaico lateral') || n.includes('480')) return 'mosaico_lateral';
  if (n.includes('banner duplo') || n.includes('720')) return 'duplo';
  if (n.includes('banner unico') || n.includes('1440')) return 'unico';
  return 'unico';
}

function detectCampaign(relPath) {
  const n = norm(relPath);
  if (n.includes('janeiro') || n.includes('verao')) return 'janeiro';
  if (n.includes('fevereiro') || n.includes('carnaval')) return 'fevereiro';
  if (n.includes('marco') || n.includes('mulher')) return 'marco';
  if (n.includes('maio') || n.includes('maes')) return 'maio';
  if (n.includes('junho') || n.includes('namorados')) return 'junho';
  if (n.includes('novembro') || n.includes('black')) return 'novembro';
  if (n.includes('dezembro') || n.includes('natal') || n.includes('reveillon')) return 'dezembro';
  return 'ano_todo';
}

function cleanTitleFromFilename(file) {
  const base = path.basename(file, path.extname(file));
  return base
    .replace(/_/g, ' · ')
    .replace(/\s+/g, ' ')
    .replace(/-1$/, '')
    .trim()
    .slice(0, 120);
}

function walkImages(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkImages(full));
    } else if (VALID_EXTS.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  if (!fs.existsSync(SOURCE_DIR)) {
    console.error(`Pasta não encontrada: ${SOURCE_DIR}`);
    process.exit(1);
  }
  const files = walkImages(SOURCE_DIR);
  console.log(`Encontradas ${files.length} imagens em: ${SOURCE_DIR}`);
  if (files.length === 0) return;

  const pb = new PocketBase(PB_URL);
  pb.autoCancellation(false);

  if (!PB_PASS) {
    console.error('Defina POCKETBASE_ADMIN_PASSWORD no .env para autenticar no PocketBase.');
    process.exit(1);
  }

  try {
    await pb.collection('_superusers').authWithPassword(PB_EMAIL, PB_PASS);
  } catch (err) {
    console.error(`Falha ao autenticar no PocketBase (${PB_URL}): ${err.message}`);
    process.exit(1);
  }

  const existing = await pb.collection('drop_banner_presets').getFullList({ $autoCancel: false });
  const existingKeys = new Set(existing.map((r) => `${r.slot_type}::${norm(r.title)}`));

  let imported = 0;
  let skipped = 0;
  let totalKb = 0;

  for (let i = 0; i < files.length; i += 1) {
    const full = files[i];
    const rel = path.relative(SOURCE_DIR, full);
    const slotType = detectSlotType(rel);
    const campaign = detectCampaign(rel);
    const title = cleanTitleFromFilename(full);
    const key = `${slotType}::${norm(title)}`;

    if (existingKeys.has(key)) {
      skipped += 1;
      continue;
    }

    const maxWidth = SLOT_MAX_WIDTH[slotType] || 1440;
    const webpBuf = await sharp(full)
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality: 86, effort: 4 })
      .toBuffer();

    const kb = Math.round(webpBuf.length / 1024);
    totalKb += kb;

    const safeFile = `${slotType}_${campaign}_${i + 1}.webp`;
    const form = new FormData();
    form.append('title', title);
    form.append('slot_type', slotType);
    form.append('campaign', campaign);
    form.append('active', 'true');
    form.append('sort_order', String(i + 1));
    form.append('image', new Blob([webpBuf], { type: 'image/webp' }), safeFile);

    await pb.collection('drop_banner_presets').create(form);
    existingKeys.add(key);
    imported += 1;
    console.log(`  [OK] ${slotType.padEnd(17)} | ${campaign.padEnd(9)} | ${String(kb).padStart(4)} KB | ${title}`);
  }

  console.log(`\nConcluído: ${imported} importados (${totalKb} KB total em WebP), ${skipped} já existentes.`);
}

main().catch((err) => {
  console.error('Erro fatal na importação:', err);
  process.exit(1);
});
