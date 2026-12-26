/**
 * Generate small display copies of topic + series card art (see scripts/lib/image-variants.js).
 * Skips files that already exist. --force rebuilds everything.
 * Run: node scripts/generate-image-variants.js
 * One file: node scripts/generate-image-variants.js --only images/revelations/example.webp
 * A topic install must use --only. The bare command refreshes every plate whose
 * original no longer matches the manifest.
 */
const {
  ensureTopicVariants,
  ensureSeriesVariants,
  collectTopicImages,
  ensureInfographicVariant,
  collectInfographicImages,
  writeInfographicManifest
} = require('./lib/image-variants');

async function main() {
  const force = process.argv.includes('--force');
  const onlyAt = process.argv.indexOf('--only');
  if (onlyAt !== -1) {
    const rel = process.argv[onlyAt + 1];
    if (!rel || rel.startsWith('--')) throw new Error('--only expects a site-relative image path');
    const clean = rel.replace(/\\/g, '/').replace(/^\.?\//, '');
    const infoWritten = await ensureInfographicVariant(clean, { force });
    writeInfographicManifest();
    console.log(`Infographic display copies: 1 path, ${infoWritten} written`);
    return;
  }
  const { images, sourceIds } = collectTopicImages();
  let written = 0;
  for (const rel of images) written += await ensureTopicVariants(rel, { force });
  for (const id of sourceIds) written += await ensureSeriesVariants(id, { force });
  const infographics = collectInfographicImages();
  let infoWritten = 0;
  for (const rel of infographics) infoWritten += await ensureInfographicVariant(rel, { force });
  writeInfographicManifest();
  console.log(`Image variants: ${images.length} topic images checked, ${written} files written`);
  console.log(`Infographic display copies: ${infographics.length} checked, ${infoWritten} written`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
