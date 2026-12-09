#!/usr/bin/env node
/**
 * Optional deploy helper: copies ../<Novel>/web_export/ and ../kho_tu_dien_han_viet/
 * into web_truyen_next/data/ so the Next.js app can be deployed standalone (e.g. Vercel).
 * Never modifies files in ../DaoQuyDiTien/ or ../kho_tu_dien_han_viet/.
 */
import fs from 'fs';
import path from 'path';

const webRoot = process.cwd();
const repoRoot = path.resolve(webRoot, '..');
const targetNovels = path.join(webRoot, 'data', 'novels');
const targetDict = path.join(webRoot, 'data', 'dict');

function toSlug(input) {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

let syncedNovels = 0;
for (const entry of fs.readdirSync(repoRoot, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
  const exportDir = path.join(repoRoot, entry.name, 'web_export');
  const manifestPath = path.join(exportDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) continue;

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const slug = manifest.slug ? toSlug(manifest.slug) : toSlug(manifest.novel || entry.name);
  const destDir = path.join(targetNovels, slug);
  fs.mkdirSync(destDir, { recursive: true });

  for (const file of fs.readdirSync(exportDir)) {
    if (!file.endsWith('.json')) continue;
    fs.copyFileSync(path.join(exportDir, file), path.join(destDir, file));
  }
  console.log(`Synced novel "${manifest.novel}" (${manifest.chapters?.length ?? 0} chapters) -> data/novels/${slug}`);
  syncedNovels++;
}

const dictSource = path.join(repoRoot, 'kho_tu_dien_han_viet');
if (fs.existsSync(dictSource)) {
  fs.mkdirSync(targetDict, { recursive: true });
  for (const file of ['hanviet.json', 'unihan_hanviet.json', 'full_char_dict.json']) {
    const src = path.join(dictSource, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(targetDict, file));
      console.log(`Synced dictionary -> data/dict/${file}`);
    }
  }
}

console.log(`Done. Synced ${syncedNovels} novel(s).`);
