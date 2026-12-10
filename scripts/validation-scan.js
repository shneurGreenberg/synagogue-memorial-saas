#!/usr/bin/env node
/**
 * Read-only scan: hydrate each Synagogue and validateSync.
 * Prints counts and field-path patterns only. Never prints values or the Mongo URI.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Synagogue = require('../models/Synagogue');

function pathPattern(fieldPath) {
  return String(fieldPath).replace(/\.\d+(?=\.|$)/g, '.[]');
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set');
    process.exit(1);
  }

  await mongoose.connect(uri);
  const cursor = Synagogue.find({}).lean().cursor();
  let communities = 0;
  let errorTotal = 0;
  const globalCounts = new Map();

  for await (const raw of cursor) {
    communities += 1;
    const doc = Synagogue.hydrate(raw);
    // schemas use validateModifiedOnly, so force a full validation or the scan sees nothing\n    const err = doc.validateSync(undefined, { validateModifiedOnly: false });
    const counts = new Map();
    if (err && err.errors) {
      Object.keys(err.errors).forEach((fieldPath) => {
        const pattern = pathPattern(fieldPath);
        counts.set(pattern, (counts.get(pattern) || 0) + 1);
        globalCounts.set(pattern, (globalCounts.get(pattern) || 0) + 1);
        errorTotal += 1;
      });
    }
    const slug = String(raw.slug || raw._id || '');
    const detail = [...counts.entries()].map(([pattern, count]) => `${pattern}=${count}`).join(' ');
    const localTotal = [...counts.values()].reduce((sum, count) => sum + count, 0);
    console.log(`${slug}: errors=${localTotal}${detail ? ` ${detail}` : ''}`);
  }

  const totals = [...globalCounts.entries()].map(([pattern, count]) => `${pattern}=${count}`).join(' ');
  console.log(`totals: communities=${communities} errors=${errorTotal}${totals ? ` ${totals}` : ''}`);
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err && err.name, err && err.code, err && err.message);
  process.exit(1);
});

