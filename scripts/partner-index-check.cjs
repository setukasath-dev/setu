/**
 * READ-ONLY MongoDB Partner Index Inspector
 * Safety: NEVER creates, drops, or modifies any index or document.
 * Usage: node scripts/partner-index-check.cjs
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.log(JSON.stringify({ status: 'SKIPPED', reason: 'MONGODB_URI not set' }, null, 2));
    return;
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 6000, bufferCommands: false });
    const db = mongoose.connection.db;
    const collections = ['users', 'contractors', 'suppliers', 'materials', 'kycapplications'];
    const report = {};
    for (const col of collections) {
      try {
        const indexes = await db.collection(col).indexes();
        report[col] = indexes.map((idx) => ({
          name: idx.name,
          key: idx.key,
          unique: Boolean(idx.unique),
          sparse: Boolean(idx.sparse),
          partialFilterExpression: idx.partialFilterExpression || null,
        }));
      } catch (e) {
        report[col] = { error: e.message };
      }
    }
    const phoneIdx = Array.isArray(report.users) ? report.users.find((i) => i.key && i.key.phone === 1) : null;
    const blankPhoneRisk = Boolean(phoneIdx && phoneIdx.unique && !phoneIdx.sparse && !phoneIdx.partialFilterExpression);
    console.log(JSON.stringify({
      status: 'OK',
      readOnly: true,
      blankPhoneUniqueRisk: blankPhoneRisk,
      recommendation: blankPhoneRisk
        ? 'HOLD email-only blank-phone User writes on prod until staged migration switches users.phone unique index to partialFilterExpression { phone: { $type: "string", $gt: "" } }.'
        : 'users.phone index allows email-only users without empty-string collisions.',
      collections: report,
    }, null, 2));
  } catch (err) {
    console.log(JSON.stringify({ status: 'ERROR', errorCode: err.code || err.name || 'CONNECT_FAILED' }, null, 2));
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
}

main();
