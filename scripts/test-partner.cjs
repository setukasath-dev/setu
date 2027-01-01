const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');
const {
  parseStructuredQuoteInputs,
  calculateDeterministicQuote,
} = require(path.join(ROOT, 'shared', 'quoteEngine.js'));

const {
  normalizeIndianMobile,
  buildPartnerAdminIndex,
  resolvePartnerOwnership,
  getVerifiedSmsPhone,
} = require(path.join(ROOT, 'shared', 'partnerOwnership.js'));

test('1. Quote engine: exact brief 2-day carpentry + helper + 2 plywood sheets (must NOT return 455900)', () => {
  const prompt1 = 'Mera budget ₹12,000 hai. Carpenter ₹900 aur helper ₹500 per day, dono 2 din. 2 plywood sheet ₹2450 each. Sirf total aur bachat batao, design mat banana.';
  const draft1 = parseStructuredQuoteInputs(prompt1, null);
  const q1 = calculateDeterministicQuote(draft1);

  assert.equal(q1.budget, 12000, `expected budget 12000, got ${q1.budget}`);
  assert.equal(q1.days, 2, `expected days 2, got ${q1.days}`);
  assert.equal(q1.dailyRate, 900, `expected carpenter dailyRate 900, got ${q1.dailyRate}`);
  assert.equal(q1.helperRate, 500, `expected helperRate 500, got ${q1.helperRate}`);
  assert.equal(q1.carpenterTotal, 1800, `expected carpenterTotal 1800, got ${q1.carpenterTotal}`);
  assert.equal(q1.helperTotal, 1000, `expected helperTotal 1000, got ${q1.helperTotal}`);
  assert.equal(q1.materialTotal, 4900, `expected materialTotal 4900, got ${q1.materialTotal}; got materials=${JSON.stringify(q1.materials)}`);
  assert.equal(q1.grandTotal, 7700, `expected grandTotal 7700, got ${q1.grandTotal}`);
  assert.equal(q1.remainingBudget, 4300, `expected remainingBudget 4300, got ${q1.remainingBudget}`);
  assert.ok(!q1.materials.some((m) => /aur\s*helper/i.test(m.name)), 'fabricated "aur helper" material must not exist');
  assert.equal(draft1.arithmeticOnly, true, 'must flag arithmeticOnly intent');
});

test('2. Quote engine: follow-up "Ab 3 din ka?" keeps 2 sheets unchanged (must NOT return 456400)', () => {
  const draft1 = parseStructuredQuoteInputs(
    'Mera budget ₹12,000 hai. Carpenter ₹900 aur helper ₹500 per day, dono 2 din. 2 plywood sheet ₹2450 each. Sirf total aur bachat batao, design mat banana.',
    null
  );
  const draft2 = parseStructuredQuoteInputs(
    'Ab 3 din ka? wahi rates aur wahi 2 sheets. Sirf hisaab batao.',
    draft1
  );
  const q2 = calculateDeterministicQuote(draft2);

  assert.equal(q2.budget, 12000);
  assert.equal(q2.days, 3);
  assert.equal(q2.carpenterTotal, 2700);
  assert.equal(q2.helperTotal, 1500);
  assert.equal(q2.materialTotal, 4900);
  assert.equal(q2.grandTotal, 9100);
  assert.equal(q2.remainingBudget, 2900);
});

test('3. Quote engine: Hindi numerals, delivery, tax, duplicate line & new-job isolation', () => {
  const hindiNum = parseStructuredQuoteInputs('मेरा बजट ₹१२,००० है। बढ़ई ₹९०० और हेल्पर ₹५०० प्रति दिन, दोनों २ दिन। २ प्लाई शीट ₹२४५० प्रत्येक। डिलीवरी ₹३००। GST 18%।', null);
  const qh = calculateDeterministicQuote(hindiNum);
  assert.equal(qh.carpenterTotal, 1800);
  assert.equal(qh.helperTotal, 1000);
  assert.equal(qh.materialTotal, 4900);
  assert.equal(qh.deliveryCharge, 300);
  assert.equal(qh.subtotal, 7700);
  assert.equal(qh.taxAmount, 1386);
  assert.equal(qh.grandTotal, 9386);

  // Separate unrelated job must NOT inherit prior budget or materials
  const fresh = parseStructuredQuoteInputs('1 painter ₹800/day for 1 day', null);
  const qf = calculateDeterministicQuote(fresh);
  assert.equal(qf.budget, null);
  assert.equal(qf.materials.length, 0);
  assert.equal(qf.grandTotal, 800);
});

test('4. Partner ownership isolation: 3 email-only users with blank login phones never collide', () => {
  const users = [
    { id: 'u_assessor', setuId: 'SETU-PRO-1', role: 'CONTRACTOR', phone: '', phoneVerified: false, contactMobile: '9876543211', contactMobileVerified: false, email: 'a@test.local', kycVerified: false, contractorId: 'c_assessor' },
    { id: 'u_hiring', setuId: 'SETU-ATZ-2', role: 'CONTRACTOR', phone: '', phoneVerified: false, contactMobile: '9876543212', contactMobileVerified: false, email: 'b@test.local', kycVerified: false, contractorId: 'c_hiring' },
    { id: 'u_both', setuId: 'SETU-ATZ-3', role: 'CONTRACTOR', phone: '', phoneVerified: false, contactMobile: '9876543212', contactMobileVerified: false, email: 'c@test.local', kycVerified: false, contractorId: 'c_both' },
    { id: 'u_sup1', setuId: 'SETU-VEN-4', role: 'VENDOR', phone: '', phoneVerified: false, contactMobile: '9876543213', contactMobileVerified: false, email: 's1@test.local', kycVerified: false, supplierId: 'sup_1', vendorId: 'SETU-VEN-4' },
    { id: 'u_sup2', setuId: 'SETU-VEN-5', role: 'VENDOR', phone: '', phoneVerified: false, contactMobile: '9876543213', contactMobileVerified: false, email: 's2@test.local', kycVerified: false, supplierId: 'sup_2', vendorId: 'SETU-VEN-5' },
    { id: 'u_legacy_sms', setuId: 'SETU-PRO-6', role: 'CONTRACTOR', phone: '9876500001', phoneVerified: true, kycVerified: false, contractorId: 'c_legacy' },
  ];
  const contractors = [
    { id: 'c_assessor', customId: 'c_assessor', userId: 'u_assessor', phone: '', verified: false, moderationStatus: 'PENDING' },
    { id: 'c_hiring', customId: 'c_hiring', userId: 'u_hiring', phone: '', verified: false, moderationStatus: 'PENDING' },
    { id: 'c_both', customId: 'c_both', userId: 'u_both', phone: '', verified: false, moderationStatus: 'PENDING' },
    { id: 'c_legacy', customId: 'c_legacy', userId: 'u_legacy_sms', phone: '9876500001', verified: false, moderationStatus: 'PENDING' },
  ];
  const suppliers = [
    { id: 'sup_1', customId: 'sup_1', userId: 'u_sup1', phone: '', verified: false, moderationStatus: 'PENDING' },
    { id: 'sup_2', customId: 'sup_2', userId: 'u_sup2', phone: '', verified: false, moderationStatus: 'PENDING' },
  ];
  const materials = [
    { id: 'm_1', supplierId: 'sup_1', ownerUserId: 'u_sup1', vendorId: 'SETU-VEN-4', moderationStatus: 'PENDING' },
    { id: 'm_2', supplierId: 'sup_2', ownerUserId: 'u_sup2', vendorId: 'SETU-VEN-5', moderationStatus: 'PENDING' },
  ];

  const index = buildPartnerAdminIndex({ users, contractors, suppliers });
  const rMid = resolvePartnerOwnership({ kyc: { id: 'kyc_2', userId: 'u_hiring', role: 'CONTRACTOR', phone: '' }, index, materials });
  assert.equal(rMid.status, 'OK');
  assert.equal(rMid.user.id, 'u_hiring');
  assert.equal(rMid.contractor.id, 'c_hiring');
  assert.equal(getVerifiedSmsPhone(rMid.user), '', 'must NOT send SMS to contactMobile');

  const rSup1 = resolvePartnerOwnership({ kyc: { id: 'kyc_4', userId: 'u_sup1', role: 'VENDOR', phone: '' }, index, materials });
  assert.equal(rSup1.status, 'OK');
  assert.equal(rSup1.supplier.id, 'sup_1');
  assert.deepEqual(rSup1.materials.map((m) => m.id), ['m_1']);

  const rOrphan = resolvePartnerOwnership({ kyc: { id: 'kyc_orphan', userId: '', role: 'CONTRACTOR', phone: '9876500001' }, index, materials });
  assert.equal(rOrphan.status, 'ORPHAN', 'blank userId must be flagged ORPHAN even if phone matches');

  const rLegacy = resolvePartnerOwnership({ kyc: { id: 'kyc_6', userId: 'u_legacy_sms', role: 'CONTRACTOR', phone: '9876500001' }, index, materials });
  assert.equal(rLegacy.status, 'OK');
  assert.equal(getVerifiedSmsPhone(rLegacy.user), '9876500001');
});

test('5. Contact mobile normalizer handles +91, leading 0, hyphens, and rejects invalid inputs', () => {
  assert.equal(normalizeIndianMobile('+91 98765-43210').mobile, '9876543210');
  assert.equal(normalizeIndianMobile('09876543210').mobile, '9876543210');
  assert.equal(normalizeIndianMobile('5876543210').ok, false);
  assert.equal(normalizeIndianMobile('').ok, false);
});

test('6. MP Nagar translation regression: EN must never turn नगर into pc', () => {
  const tsSrc = fs.readFileSync(path.join(ROOT, 'src', 'i18n', 'translations.ts'), 'utf8');
  const mpIdx = tsSrc.indexOf('एमपी नगर');
  const pcIdx = tsSrc.indexOf('प्रति नग|नग');
  assert.ok(mpIdx !== -1 && pcIdx !== -1, 'expected both MP Nagar and nag rules in translations.ts');
  assert.ok(mpIdx < pcIdx, 'MP Nagar rule must run BEFORE nag/pc unit rule');
  assert.ok(/dWord\('प्रति नग\|नग'\)/.test(tsSrc), 'nag/pc rule must use Devanagari word boundary dWord()');
});

test('7. Public /api/health hides DB hostname and REQUIRE_OTP_FOR_PARTNER_REGISTER gates unauth calls', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'setu-test-'));
  const tmpDb = path.join(tmpDir, 'db.json');
  fs.writeFileSync(tmpDb, JSON.stringify({ users: [], contractors: [], suppliers: [], materials: [], kycApplications: [], notifications: [], bookings: [], disputes: [], jobs: [], bids: [], supplyOrders: [], reviews: [], messages: [], supportTickets: [], adminAudits: [] }));

  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    MONGODB_URI: process.env.MONGODB_URI,
    ALLOW_LOCAL_FALLBACK: process.env.ALLOW_LOCAL_FALLBACK,
    REQUIRE_OTP_FOR_PARTNER_REGISTER: process.env.REQUIRE_OTP_FOR_PARTNER_REGISTER,
    JWT_SECRET: process.env.JWT_SECRET,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
    SETU_SELF_AI_ONLY: process.env.SETU_SELF_AI_ONLY,
    SETU_LOCAL_DEMO_ACCOUNTS: process.env.SETU_LOCAL_DEMO_ACCOUNTS,
    SETU_LOCAL_DEMO_DB_FILE: process.env.SETU_LOCAL_DEMO_DB_FILE,
  };

  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = '';
  process.env.ALLOW_LOCAL_FALLBACK = 'true';
  process.env.REQUIRE_OTP_FOR_PARTNER_REGISTER = 'true';
  process.env.JWT_SECRET = 'isolated_test_jwt_secret_1234567890_abcdef';
  process.env.ADMIN_PASSWORD = 'IsolatedTestAdminPass!99';
  process.env.SETU_SELF_AI_ONLY = 'true';
  process.env.SETU_LOCAL_DEMO_ACCOUNTS = 'true';
  process.env.SETU_LOCAL_DEMO_DB_FILE = tmpDb;

  // Clear server cache so env applies cleanly
  for (const key of Object.keys(require.cache)) {
    if (key.includes(path.join('SETU1', 'backend'))) delete require.cache[key];
  }
  const app = require(path.join(ROOT, 'backend', 'server.js'));
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // /api/health must not expose host or modelsLoaded
    const hRes = await fetch(`${base}/api/health`);
    assert.equal(hRes.status, 200);
    const hJson = await hRes.json();
    const hStr = JSON.stringify(hJson);
    assert.ok(!/mongodb\.net/i.test(hStr), 'health must not leak mongodb.net');
    assert.equal(hJson.database?.host, undefined, 'health must not expose database.host');
    assert.equal(hJson.database?.modelsLoaded, undefined, 'health must not expose modelsLoaded');

    // /api/rates must return 200
    const rRes = await fetch(`${base}/api/rates`);
    assert.equal(rRes.status, 200);

    // REQUIRE_OTP_FOR_PARTNER_REGISTER=true must block unauth registration with 401
    const regRes = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', phone: '9876543210', role: 'CONTRACTOR' }),
    });
    assert.equal(regRes.status, 401, `expected 401 when REQUIRE_OTP_FOR_PARTNER_REGISTER=true, got ${regRes.status}`);

    // Live /api/ai/setu-chat arithmetic-only check
    const aiRes = await fetch(`${base}/api/ai/setu-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', text: 'Mera budget ₹12,000 hai. Carpenter ₹900 aur helper ₹500 per day, dono 2 din. 2 plywood sheet ₹2450 each. Sirf total aur bachat batao, design mat banana.' }],
      }),
    });
    assert.equal(aiRes.status, 200);
    const aiJson = await aiRes.json();
    assert.ok(aiJson.data?.replyText?.includes('7,700'), `expected 7,700 in replyText, got: ${aiJson.data?.replyText}`);
    assert.ok(aiJson.data?.replyText?.includes('4,300'), `expected 4,300 in replyText, got: ${aiJson.data?.replyText}`);
    assert.equal(aiJson.data?.threeWayQuotations, undefined, 'arithmetic-only must NOT return threeWayQuotations');
    assert.equal(aiJson.data?.visualPreviewReady, false);

    // End-to-end Admin KYC isolation across 3 email-only applicants with blank login phones
    const adminLogin = await fetch(`${base}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'setu', password: process.env.ADMIN_PASSWORD }),
    });
    assert.equal(adminLogin.status, 200);
    const adminTok = (await adminLogin.json()).token;

    // Seed 3 distinct email-only users directly into isolated temp db (blank login phone, shared/distinct contactMobile)
    const db = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    db.users.push(
      { id: 'u_e1', setuId: 'SETU-PRO-E1', name: 'Assessor One', role: 'CONTRACTOR', phone: '', contactMobile: '9876543211', contactMobileVerified: false, email: 'e1@test.local', kycVerified: false, contractorId: 'c_e1' },
      { id: 'u_e2', setuId: 'SETU-ATZ-E2', name: 'Hiring Co', role: 'CONTRACTOR', phone: '', contactMobile: '9876543212', contactMobileVerified: false, email: 'e2@test.local', kycVerified: false, contractorId: 'c_e2' },
      { id: 'u_e3', setuId: 'SETU-ATZ-E3', name: 'Both Co', role: 'CONTRACTOR', phone: '', contactMobile: '9876543212', contactMobileVerified: false, email: 'e3@test.local', kycVerified: false, contractorId: 'c_e3' },
    );
    db.contractors.push(
      { id: 'c_e1', customId: 'c_e1', userId: 'u_e1', name: 'Assessor One', category: 'audit_assessment', phone: '', verified: false, moderationStatus: 'PENDING' },
      { id: 'c_e2', customId: 'c_e2', userId: 'u_e2', name: 'Hiring Co', category: 'turnkey_builder', roleMode: 'GIVER', phone: '', verified: false, moderationStatus: 'PENDING' },
      { id: 'c_e3', customId: 'c_e3', userId: 'u_e3', name: 'Both Co', category: 'turnkey_builder', roleMode: 'BOTH', phone: '', verified: false, moderationStatus: 'PENDING' },
    );
    db.kycApplications.push(
      { id: 'kyc_e1', customId: 'kyc_e1', userId: 'u_e1', name: 'Assessor One', role: 'CONTRACTOR', tradeOrShop: 'Audit', phone: '', docNumber: 'PAN: XXXXXX111A', status: 'PENDING' },
      { id: 'kyc_e2', customId: 'kyc_e2', userId: 'u_e2', name: 'Hiring Co', role: 'CONTRACTOR', tradeOrShop: 'Hiring', phone: '', docNumber: 'PAN: XXXXXX222B', status: 'PENDING' },
      { id: 'kyc_e3', customId: 'kyc_e3', userId: 'u_e3', name: 'Both Co', role: 'CONTRACTOR', tradeOrShop: 'Both', phone: '', docNumber: 'PAN: XXXXXX333C', status: 'PENDING' },
    );
    fs.writeFileSync(tmpDb, JSON.stringify(db));

    // Metrics must return exactly 3 rows (not 6!) and match exact owning emails
    const mRes = await fetch(`${base}/api/admin/metrics`, {
      headers: { Authorization: `Bearer ${adminTok}` },
    });
    assert.equal(mRes.status, 200);
    const mJson = await mRes.json();
    assert.equal(mJson.kycApplications.length, 3, `expected 3 kyc rows, got ${mJson.kycApplications.length}`);
    const rowE2 = mJson.kycApplications.find((k) => k.customId === 'kyc_e2');
    assert.equal(rowE2.fullProfileData.email, 'e2@test.local', 'kyc_e2 must join strictly to e2@test.local');

    // Approve MIDDLE record (kyc_e2) ONLY — e1 and e3 MUST stay PENDING / unverified!
    const approveRes = await fetch(`${base}/api/admin/kyc/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ id: 'kyc_e2', action: 'APPROVED' }),
    });
    assert.equal(approveRes.status, 200);

    // Verify repeat approval is idempotent
    const repeatRes = await fetch(`${base}/api/admin/kyc/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ id: 'kyc_e2', action: 'APPROVED' }),
    });
    assert.equal(repeatRes.status, 200);
    assert.equal((await repeatRes.json()).alreadyProcessed, true);

    const dbAfter = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    assert.equal(dbAfter.users.find((u) => u.id === 'u_e1').kycVerified, false);
    assert.equal(dbAfter.users.find((u) => u.id === 'u_e2').kycVerified, true);
    assert.equal(dbAfter.users.find((u) => u.id === 'u_e3').kycVerified, false);
    assert.equal(dbAfter.contractors.find((c) => c.id === 'c_e1').verified, false);
    assert.equal(dbAfter.contractors.find((c) => c.id === 'c_e2').verified, true);
    assert.equal(dbAfter.contractors.find((c) => c.id === 'c_e3').verified, false);

    // Reject kyc_e3 ONLY — kyc_e2 must remain APPROVED, kyc_e1 must remain PENDING
    const rejRes = await fetch(`${base}/api/admin/kyc/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ id: 'kyc_e3', action: 'REJECTED', reviewerNotes: 'Need clearer doc' }),
    });
    assert.equal(rejRes.status, 200);
    const dbAfterRej = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    assert.equal(dbAfterRej.contractors.find((c) => c.id === 'c_e1').moderationStatus, 'PENDING');
    assert.equal(dbAfterRej.contractors.find((c) => c.id === 'c_e2').moderationStatus, 'APPROVED');
    assert.equal(dbAfterRej.contractors.find((c) => c.id === 'c_e3').moderationStatus, 'SUSPENDED');

    // Orphan KYC (missing userId) must be REJECTED with 409 before any write (even if phone matches a legacy user!)
    dbAfterRej.users.push({ id: 'u_leg', setuId: 'SETU-PRO-L', name: 'Legacy', role: 'CONTRACTOR', phone: '9876599999', phoneVerified: true, kycVerified: false, contractorId: 'c_leg' });
    dbAfterRej.contractors.push({ id: 'c_leg', customId: 'c_leg', userId: 'u_leg', name: 'Legacy', category: 'plumber', phone: '9876599999', verified: false, moderationStatus: 'PENDING' });
    dbAfterRej.kycApplications.push({ id: 'kyc_orphan', customId: 'kyc_orphan', userId: '', name: 'Orphan', role: 'CONTRACTOR', tradeOrShop: 'Test', phone: '9876599999', docNumber: 'PAN: XXXXXX999Z', status: 'PENDING' });
    fs.writeFileSync(tmpDb, JSON.stringify(dbAfterRej));

    const orphanRes = await fetch(`${base}/api/admin/kyc/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ id: 'kyc_orphan', action: 'APPROVED' }),
    });
    assert.equal(orphanRes.status, 409, 'orphan KYC must be blocked with 409');
    const dbAfterOrphan = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    assert.equal(dbAfterOrphan.contractors.find((c) => c.id === 'c_leg').verified, false, 'legacy user must NOT be touched by orphan approval');

    // Reverse: test Supplier 0 km pickup, Turnkey BOTH scope + blank budget, idempotent retry (with REQUIRE_OTP_FOR_PARTNER_REGISTER temporarily off)
    process.env.REQUIRE_OTP_FOR_PARTNER_REGISTER = 'false';
    const supIdemKey = 'idem_sup_zero_km_1';
    const supReg = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': supIdemKey },
      body: JSON.stringify({
        name: 'Zero KM Store',
        role: 'VENDOR',
        partnerTier: 'SUPPLIER',
        phone: '9876511111',
        deliveryRadiusKm: 0,
        storeName: 'Zero KM Traders',
        city: 'Bhopal',
      }),
    });
    assert.equal(supReg.status, 200);
    const supJson = await supReg.json();
    assert.equal(supJson.supplier?.coverageRadiusKm, 0, 'deliveryRadiusKm=0 must stay 0 (not 10 or 25)');
    assert.equal(supJson.material?.bulkOffer, 'पिकअप केवल (0 km)');

    // Idempotent retry must replay SAME applicationRefId without creating duplicates
    const supRegRetry = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': supIdemKey },
      body: JSON.stringify({ name: 'Zero KM Store', role: 'VENDOR', partnerTier: 'SUPPLIER', phone: '9876511111', deliveryRadiusKm: 0 }),
    });
    assert.equal(supRegRetry.status, 200);
    const supRetryJson = await supRegRetry.json();
    assert.equal(supRetryJson.idempotentReplay, true);
    assert.equal(supRetryJson.applicationRefId, supJson.applicationRefId);

    const bothReg = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem_both_1' },
      body: JSON.stringify({
        name: 'Both Co Ltd',
        role: 'CONTRACTOR',
        partnerTier: 'TURNKEY_CONTRACTOR',
        roleMode: 'BOTH',
        neededWorkersScope: 'Need 5 auditors in Bhopal',
        projectBrief: 'Provide civil quality audits',
        phone: '9876522222',
        minProjectBudget: '',
        city: 'Bhopal',
      }),
    });
    assert.equal(bothReg.status, 200);
    const bothJson = await bothReg.json();
    assert.equal(bothJson.contractor?.minProjectBudget, 0, 'blank minProjectBudget must stay 0 (not 50000)');

    // Check CUSTOMER Open Job post + matching vs unrelated partner visibility
    const custToken = require(path.join(ROOT, 'backend', 'auth.js')).createToken({
      userId: 'u_cust_1',
      phone: '9876533333',
      name: 'Test Customer',
      role: 'CUSTOMER',
      setuId: 'SETU-CUST-1',
    });
    const jobRes = await fetch(`${base}/api/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({
        postKind: 'CLIENT_WORK',
        title: 'AC Not Cooling / Gas Leak',
        category: 'ac_repair',
        description: 'No cooling in split AC',
        city: 'Bhopal',
        locality: 'MP Nagar',
      }),
    });
    assert.equal(jobRes.status, 200);
    const jobJson = await jobRes.json();
    const createdJobId = jobJson.job?.id || jobJson.data?.id;
    assert.ok(createdJobId, 'customer open job must return persisted id');

    const matchJobs = await (await fetch(`${base}/api/jobs?category=ac_repair`)).json();
    const unrelatedJobs = await (await fetch(`${base}/api/jobs?category=plumber`)).json();
    assert.ok(matchJobs.data.some((j) => j.id === createdJobId), 'matching category must see open job');
    assert.ok(!unrelatedJobs.data.some((j) => j.id === createdJobId), 'unrelated category must NOT see open job');

    // Official SETU Company direct job posting + strict SERVER-SIDE category isolation across Plumber, Electrician & Supplier
    const authMod = require(path.join(ROOT, 'backend', 'auth.js'));
    const plumberTok = authMod.createToken({ userId: 'u_plum_iso', phone: '9876544001', name: 'Plumber Iso', role: 'CONTRACTOR', setuId: 'SETU-PRO-P1', contractorId: 'c_plum_iso' });
    const elecTok = authMod.createToken({ userId: 'u_elec_iso', phone: '9876544002', name: 'Elec Iso', role: 'CONTRACTOR', setuId: 'SETU-PRO-E9', contractorId: 'c_elec_iso' });
    const supTok = authMod.createToken({ userId: 'u_sup_iso', phone: '9876544003', name: 'Cement Sup', role: 'VENDOR', setuId: 'SETU-VEN-C1', supplierId: 'sup_iso' });

    const dbIso = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    dbIso.contractors.push(
      { id: 'c_plum_iso', customId: 'c_plum_iso', userId: 'u_plum_iso', name: 'Plumber Iso', category: 'plumber', services: ['plumber'], verified: true, moderationStatus: 'APPROVED' },
      { id: 'c_elec_iso', customId: 'c_elec_iso', userId: 'u_elec_iso', name: 'Elec Iso', category: 'electrician', services: ['electrician'], verified: true, moderationStatus: 'APPROVED' },
    );
    dbIso.suppliers.push(
      { id: 'sup_iso', customId: 'sup_iso', userId: 'u_sup_iso', shopName: 'Cement Depot', category: 'cement', supplyCategoryId: 'cement', services: ['cement'], verified: true, moderationStatus: 'APPROVED' },
    );
    fs.writeFileSync(tmpDb, JSON.stringify(dbIso));

    const offPlumRes = await fetch(`${base}/api/admin/jobs/official`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        title: 'SETU Site Needs 3 Plumbers',
        category: 'plumber',
        targetAudience: 'CONTRACTOR',
        city: 'Bhopal',
        workersNeeded: 3,
        budget: 18000,
        description: 'Bathroom pipe fitting project',
      }),
    });
    assert.equal(offPlumRes.status, 200);
    const offPlum = (await offPlumRes.json()).job;
    assert.equal(offPlum.isOfficialSetu, true);
    assert.equal(offPlum.customerId, 'SETU-COMPANY-OFFICIAL');
    assert.equal(offPlum.moderationStatus, 'APPROVED');

    const offSupRes = await fetch(`${base}/api/admin/jobs/official`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        title: 'SETU Needs 100 Cement Bags',
        category: 'cement',
        targetAudience: 'VENDOR',
        city: 'Bhopal',
        budget: 36500,
        description: 'OPC 53 grade cement required',
      }),
    });
    assert.equal(offSupRes.status, 200);
    const offSup = (await offSupRes.json()).job;

    // Non-admin must NOT be allowed to post as Official SETU Company
    const unauthOff = await fetch(`${base}/api/admin/jobs/official`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${plumberTok}` },
      body: JSON.stringify({ title: 'Fake Job', category: 'plumber' }),
    });
    assert.equal(unauthOff.status, 403, 'non-admin cannot post Official SETU jobs');

    // Strict server-side partner feed checks
    const plumFeed = await (await fetch(`${base}/api/jobs?category=all`, { headers: { Authorization: `Bearer ${plumberTok}` } })).json();
    const elecFeed = await (await fetch(`${base}/api/jobs?category=all`, { headers: { Authorization: `Bearer ${elecTok}` } })).json();
    const supFeed = await (await fetch(`${base}/api/jobs?category=all`, { headers: { Authorization: `Bearer ${supTok}` } })).json();

    assert.ok(plumFeed.data.some((j) => j.id === offPlum.id), 'Plumber MUST see Official plumber job');
    assert.ok(!plumFeed.data.some((j) => j.id === offSup.id), 'Plumber must NOT see Supplier cement job');
    assert.ok(!elecFeed.data.some((j) => j.id === offPlum.id), 'Electrician must NOT see Plumber job');
    assert.ok(!elecFeed.data.some((j) => j.id === offSup.id), 'Electrician must NOT see Cement Supplier job');
    assert.ok(supFeed.data.some((j) => j.id === offSup.id), 'Cement Supplier MUST see Official cement job');
    assert.ok(!supFeed.data.some((j) => j.id === offPlum.id), 'Cement Supplier must NOT see Plumber job');

    // Assessor-only registration (NO rate card, strictValidation=true, saves dob/qualification/projects/resume/pan/degree)
    const assessorReg = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem_assessor_only_1' },
      body: JSON.stringify({
        name: 'Test Assessor',
        role: 'CONTRACTOR',
        partnerTier: 'SKILLED_WORKER',
        category: 'audit_assessment',
        subCategory: 'Freelance Assessor',
        phone: '9876588888',
        email: 'assessor@test.local',
        dob: '15/08/1996',
        qualification: 'B.Tech Civil',
        experienceYears: 4,
        projects: 'PMKVY Center Audit 2025, QCI Assessment',
        resumeUrl: 'setu_resume_demo.pdf',
        panDocUrl: 'setu_pan_demo.pdf',
        aadhaarDocRef: 'setu_aadhaar_demo.jpg',
        degreeMarksheetUrl: 'setu_degree_demo.pdf',
        preferredWorkScope: 'INDIA',
        state: 'Madhya Pradesh',
        panNumber: 'ABCDE1234F',
        aadhaarNumber: '234567890124',
        city: 'Bhopal',
        locality: 'MP Nagar',
        strictValidation: true,
        dailyWageRate: null,
        contractUnitRate: null,
      }),
    });
    const assessorJson = await assessorReg.json();
    assert.equal(assessorReg.status, 200, `Assessor registration must succeed without any rate card (got ${assessorReg.status}: ${JSON.stringify(assessorJson)})`);
    assert.equal(assessorJson.contractor?.dob, '15/08/1996');
    assert.equal(assessorJson.contractor?.qualification, 'B.Tech Civil');
    assert.equal(assessorJson.contractor?.resumeUrl, 'setu_resume_demo.pdf');
    assert.equal(assessorJson.contractor?.panDocUrl, 'setu_pan_demo.pdf');
    assert.equal(assessorJson.contractor?.degreeMarksheetUrl, 'setu_degree_demo.pdf');
    assert.equal(assessorJson.contractor?.preferredWorkScope, 'INDIA');
    assert.equal(assessorJson.contractor?.state, 'Madhya Pradesh');
    assert.equal(assessorJson.contractor?.quickServiceEnabled, false);

    // Non-assessor trade with strictValidation=true and no rate MUST still be rejected on missing rate
    const nonAssessorNoRate = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem_plumber_norate_1' },
      body: JSON.stringify({
        name: 'No Rate Plumber',
        role: 'CONTRACTOR',
        partnerTier: 'SKILLED_WORKER',
        category: 'plumber',
        phone: '9876577777',
        aadhaarNumber: '234567890124',
        city: 'Bhopal',
        strictValidation: true,
        dailyWageRate: null,
        contractUnitRate: null,
      }),
    });
    const nonAssessorJson = await nonAssessorNoRate.json();
    assert.equal(nonAssessorNoRate.status, 400, 'Non-assessor trades MUST still require rate card');
    assert.match(String(nonAssessorJson.error || ''), /दर|rate/i, `expected rate error, got: ${JSON.stringify(nonAssessorJson)}`);

    // Assessor payload with stale default category ('mason') + primaryRateMode='assessor_profile' MUST normalize to audit_assessment and succeed!
    const staleAssessorRes = await fetch(`${base}/api/partners/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'idem_assessor_stale_cat_1' },
      body: JSON.stringify({
        name: 'Stale Cat Assessor',
        role: 'CONTRACTOR',
        partnerTier: 'SKILLED_WORKER',
        category: 'mason',
        primaryRateMode: 'assessor_profile',
        primaryRateType: 'Assessor Profile',
        mainCategory: 'Audit & Assessment (ऑडिट व असेसर)',
        phone: '9876566666',
        email: 'stale_assessor@test.local',
        aadhaarNumber: '234567890124',
        panNumber: 'ABCDE1234F',
        qualification: 'B.Sc',
        city: 'Bhopal',
        strictValidation: true,
        dailyWageRate: null,
        contractUnitRate: null,
      }),
    });
    const staleAssessorJson = await staleAssessorRes.json();
    assert.equal(staleAssessorRes.status, 200, `Assessor with stale default category must still succeed: ${JSON.stringify(staleAssessorJson)}`);
    assert.equal(staleAssessorJson.contractor?.category, 'audit_assessment');

    // === ASSESSOR HUB END-TO-END SECURITY, LIFECYCLE, OVERLAP & PAYMENT VERIFICATION ===
    const assessorTok = assessorJson.token;
    const assessorId = assessorJson.contractor?.customId || assessorJson.contractor?.id;

    // 1. Approve assessor so public endpoint check tests an APPROVED profile
    const dbPub = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    const cPub = dbPub.contractors.find((x) => (x.customId || x.id) === assessorId);
    cPub.verified = true;
    cPub.moderationStatus = 'APPROVED';
    fs.writeFileSync(tmpDb, JSON.stringify(dbPub));

    // Public /api/contractors MUST NOT leak dob, pan, aadhaar, resume, degree, panDoc, or documents
    const pubList = await (await fetch(`${base}/api/contractors`)).json();
    const pubAssessor = (pubList.data || pubList.contractors || []).find((x) => (x.customId || x.id) === assessorId);
    assert.ok(pubAssessor, 'approved assessor should appear in public list');
    assert.equal(pubAssessor.dob, undefined, 'DOB must NEVER be exposed publicly');
    assert.equal(pubAssessor.panNumber, undefined, 'PAN must NEVER be exposed publicly');
    assert.equal(pubAssessor.aadhaarNumber, undefined, 'Aadhaar must NEVER be exposed publicly');
    assert.equal(pubAssessor.resumeUrl, undefined, 'resumeUrl must NEVER be exposed publicly');
    assert.equal(pubAssessor.panDocUrl, undefined, 'panDocUrl must NEVER be exposed publicly');
    assert.equal(pubAssessor.degreeMarksheetUrl, undefined, 'degreeMarksheetUrl must NEVER be exposed publicly');

    // 2. Owner profile update + document upload (MUST default to PENDING, never self-verified!)
    const profUp = await (await fetch(`${base}/api/assessor/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({
        sectors: ['Skill Development', 'Civil & Infrastructure'],
        skills: ['TPI Audit', 'CAPI Survey'],
        workModes: ['PAN_INDIA', 'REMOTE'],
        qualifications: [{ degree: 'B.Tech Civil', institution: 'RGPV', year: '2019', specialization: 'Quality' }],
        certifications: [{ name: 'ToA Certified Assessor', issuer: 'NSDC', certNumber: 'TOA-101', expiryDate: '2028-06-30' }],
        workExperience: [{ projectTitle: 'PMKVY Center Audit', organization: 'NSDC Partner', sector: 'Skill Development', duration: '6 months', summary: 'Audited 18 centers' }],
        newDocument: { docType: 'CERTIFICATION', title: 'ToA Certificate', fileRef: 'setu_toa_1.pdf', fileName: 'toa.pdf', expiryDate: '2028-06-30' },
      }),
    })).json();
    assert.equal(profUp.success, true);
    assert.equal(profUp.profile.qualifications.length, 1);
    assert.equal(profUp.profile.assessorDocuments[0].status, 'PENDING', 'assessor cannot self-verify document');
    assert.equal(profUp.profile.panMasked, 'XXXXXX234F', 'owner sees masked PAN only');

    // 3. Admin posts two overlapping Assessor assignments with full commercial disclosures
    const job1 = (await (await fetch(`${base}/api/admin/jobs/official`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        title: 'Skill Center Audit Bhopal',
        category: 'audit_assessment',
        sector: 'Skill Development',
        assignmentType: 'SKILL_ASSESSMENT',
        workMode: 'DISTRICT',
        city: 'Bhopal',
        state: 'Madhya Pradesh',
        startDate: '2027-02-10',
        endDate: '2027-02-12',
        assessmentFee: 3500,
        taDaPolicy: 'Actual travel + ₹600/day DA',
        travelRequired: true,
        accommodationProvided: true,
        paymentTerms: 'Within 7 working days post verification',
        qualificationRequired: 'B.Tech',
        minExperienceYears: 2,
      }),
    })).json()).job;

    const job2 = (await (await fetch(`${base}/api/admin/jobs/official`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        title: 'Overlapping Audit Indore',
        category: 'audit_assessment',
        sector: 'Skill Development',
        workMode: 'STATE',
        city: 'Indore',
        state: 'Madhya Pradesh',
        startDate: '2027-02-11',
        endDate: '2027-02-13',
        assessmentFee: 4000,
      }),
    })).json()).job;

    // 4. Full lifecycle: APPLIED -> SHORTLISTED -> ASSIGNED -> ACCEPTED
    const appRes = await (await fetch(`${base}/api/assessor/assignments/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ jobId: job1.id, applicationNote: 'Available with ToA cert' }),
    })).json();
    assert.equal(appRes.success, true);
    const asgId = appRes.assignment.id;

    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ status: 'SHORTLISTED' }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ status: 'ASSIGNED' }),
    });
    const accRes = await (await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ status: 'ACCEPTED' }),
    })).json();
    assert.equal(accRes.assignment.status, 'ACCEPTED');

    // 5. Overlapping assignment application MUST return 409!
    const overlapRes = await fetch(`${base}/api/assessor/assignments/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ jobId: job2.id }),
    });
    assert.equal(overlapRes.status, 409, 'overlapping assignment must be blocked with 409');

    // 6. Check-in requires valid GPS -> IN_PROGRESS -> evidence -> TA/DA -> SUBMITTED -> UNDER_REVIEW -> REVISION_REQUESTED -> SUBMITTED -> COMPLETED
    const noGpsRes = await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ status: 'IN_PROGRESS' }),
    });
    assert.equal(noGpsRes.status, 400, 'IN_PROGRESS must require GPS check-in');

    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ status: 'IN_PROGRESS', checkIn: { lat: 23.2599, lng: 77.4126, address: 'Bhopal Center' } }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/evidence`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ fileRef: 'setu_ev_1.jpg', kind: 'PHOTO', lat: 23.2599, lng: 77.4126 }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/tada-claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ amount: 800, note: 'Travel receipt' }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ status: 'SUBMITTED', reportSummary: 'Verified all lab equipment, attendance, and practical exams.' }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ status: 'UNDER_REVIEW' }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ status: 'REVISION_REQUESTED', note: 'Attach attendance sheet photo' }),
    });
    await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ status: 'SUBMITTED', reportSummary: 'Updated report with signed attendance sheet attached.' }),
    });
    const compRes = await (await fetch(`${base}/api/assessor/assignments/${asgId}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ status: 'COMPLETED' }),
    })).json();
    assert.equal(compRes.assignment.status, 'COMPLETED');
    assert.equal(compRes.assignment.paymentStatus, 'PENDING_APPROVAL', 'COMPLETED must NOT auto-release payment');

    // 7. OTP-only payment release MUST be rejected!
    const otpPayRes = await fetch(`${base}/api/assessor/assignments/${asgId}/payment-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ paymentStatus: 'VERIFIED_DISBURSED', otp: '1234' }),
    });
    assert.equal(otpPayRes.status, 400, 'OTP-only payment release must be blocked');

    // 8. Admin verifies payment with UTR + TA/DA + deductions -> exact netPayable = 3500 + 700 - 200 = 4000
    const payOk = await (await fetch(`${base}/api/assessor/assignments/${asgId}/payment-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        paymentStatus: 'VERIFIED_DISBURSED',
        paymentVerificationRef: 'UTR123456789',
        taDaApproved: 700,
        deductions: [{ label: 'TDS', amount: 200 }],
      }),
    })).json();
    assert.equal(payOk.success, true);
    const ledger = await (await fetch(`${base}/api/assessor/payments`, {
      headers: { Authorization: `Bearer ${assessorTok}` },
    })).json();
    assert.equal(ledger.gatewayIntegrated, false);
    assert.equal(ledger.summary.totalEarned, 4000);
    assert.equal(ledger.summary.reimbursementsApproved, 700);
    assert.equal(ledger.summary.totalDeductions, 200);

    // === EMAIL-ONLY AUTH, REFRESH, ZERO DUPLICATE KYC, CLEAN SKILLS & DOC DEDUPE ===
    // 9. Clean Assessor bio + clean skill chips + masked Aadhaar without Hindi prefix
    assert.ok(!/कारीगर|स्वयं के उपकरण/.test(assessorJson.contractor?.bio || ''), `Assessor bio must be clean, got: ${assessorJson.contractor?.bio}`);
    const beforeKycCount = (JSON.parse(fs.readFileSync(tmpDb, 'utf8')).kycApplications || []).length;
    const emailRegRes = await fetch(`${base}/api/auth/register-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'newpartner@test.local',
        password: 'StrongPassword!1',
        fullName: 'New Email Partner',
        role: 'CONTRACTOR',
      }),
    });
    const emailRegJson = await emailRegRes.json();
    assert.equal(emailRegRes.status, 200, `Email-only signup must succeed without phone: ${JSON.stringify(emailRegJson)}`);
    assert.equal(emailRegJson.success, true);
    assert.ok(emailRegJson.token && emailRegJson.refreshToken);
    const afterKycCount = (JSON.parse(fs.readFileSync(tmpDb, 'utf8')).kycApplications || []).length;
    assert.equal(afterKycCount, beforeKycCount, 'Email-only signup must NOT create blank placeholder KYC row');

    // Duplicate email signup -> 409 ACCOUNT_EXISTS
    const dupRegRes = await fetch(`${base}/api/auth/register-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'newpartner@test.local',
        password: 'StrongPassword!1',
        fullName: 'Dup Partner',
        role: 'CONTRACTOR',
      }),
    });
    const dupRegJson = await dupRegRes.json();
    assert.equal(dupRegRes.status, 409);
    assert.equal(dupRegJson.code, 'ACCOUNT_EXISTS');

    // Password login: right password -> 200, wrong password -> 401 INVALID_PASSWORD
    const wrongPwRes = await fetch(`${base}/api/auth/login-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'newpartner@test.local', password: 'WrongPassword!' }),
    });
    const wrongPwJson = await wrongPwRes.json();
    assert.equal(wrongPwRes.status, 401);
    assert.equal(wrongPwJson.code, 'INVALID_PASSWORD');

    const okPwRes = await fetch(`${base}/api/auth/login-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'newpartner@test.local', password: 'StrongPassword!1' }),
    });
    const okPwJson = await okPwRes.json();
    assert.equal(okPwRes.status, 200);
    assert.equal(okPwJson.success, true);

    // Refresh token MUST work for email-only user (blank phone)
    const refRes = await fetch(`${base}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: okPwJson.refreshToken }),
    });
    const refJson = await refRes.json();
    assert.equal(refRes.status, 200, `Email-only token refresh must return 200: ${JSON.stringify(refJson)}`);
    assert.ok(refJson.token);

    // Skill chip cleaning + Aadhaar mask prefix removal + duplicate doc update + delete unverified doc
    const dirtyUp = await (await fetch(`${base}/api/assessor/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({
        skills: [
          'assessor_skill_nsdc',
          'audit_infra_tpi',
          'मान्यता एवं गुणवत्ता प्रमाणन थर्ड-पार्टी क्वालिटी व संस्था ऑडिटर (मान्यता)',
          'मान्यता एवं गुणवत्ता प्रमाणन थर्ड-पार्टी क्वालिटी व संस्था ऑडिटर',
          'SETU पंजीकृत',
          'tpi audit',
        ],
        newDocument: { docType: 'CERTIFICATION', fileRef: 'setu_toa_2.pdf', fileName: 'toa.pdf', expiryDate: '2029-01-01' },
      }),
    })).json();
    assert.equal(dirtyUp.success, true);
    assert.ok(!dirtyUp.profile.skills.includes('assessor_skill_nsdc'), 'raw ID must be mapped');
    assert.ok(!dirtyUp.profile.skills.includes('SETU पंजीकृत'), 'placeholder chip must be stripped');
    assert.ok(dirtyUp.profile.skills.includes('Skill Assessment'));
    assert.ok(dirtyUp.profile.skills.includes('Civil / TPI Audit'));
    assert.equal(dirtyUp.profile.skills.filter((s) => s === 'Quality Audit').length, 1, 'duplicate legacy Hindi skills must dedupe to 1 Quality Audit');
    assert.ok(!String(dirtyUp.profile.aadhaarMasked || '').startsWith('आधार:'), `Aadhaar mask must drop Hindi prefix: ${dirtyUp.profile.aadhaarMasked}`);
    assert.equal(dirtyUp.profile.assessorDocuments.length, 1, 're-uploading same docType+fileName must update instead of duplicating');
    assert.equal(dirtyUp.profile.assessorDocuments[0].title, 'Certificate', 'missing title must default to clean Certificate');

    // Delete unverified doc succeeds; verified doc delete blocked with 400
    const docIdToDel = dirtyUp.profile.assessorDocuments[0].id;
    const delOkRes = await fetch(`${base}/api/assessor/profile/documents/${docIdToDel}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${assessorTok}` },
    });
    const delOkJson = await delOkRes.json();
    assert.equal(delOkRes.status, 200);
    assert.equal(delOkJson.profile.assessorDocuments.length, 0);

    // Seed verified doc and verify deletion is blocked with 400
    const dbVer = JSON.parse(fs.readFileSync(tmpDb, 'utf8'));
    const cVer = dbVer.contractors.find((x) => (x.customId || x.id) === assessorId);
    cVer.assessorDocuments = [{ id: 'doc_verified_lock', docType: 'PAN', title: 'PAN Card', fileRef: 'setu_pan_lock.pdf', fileName: 'pan.pdf', status: 'VERIFIED' }];
    fs.writeFileSync(tmpDb, JSON.stringify(dbVer));
    const delBlockedRes = await fetch(`${base}/api/assessor/profile/documents/doc_verified_lock`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${assessorTok}` },
    });
    assert.equal(delBlockedRes.status, 400, 'VERIFIED document must not be deletable by owner');

    // === ENTERPRISE SECURITY, SIGNED PREVIEW, CROSS-ACCOUNT, SAVED JOBS, DISPUTE & PAYOUT IDEMPOTENCY ===
    // 10. Malicious PDF active-script upload MUST be rejected with 400
    const badPdfB64 = Buffer.from('%PDF-1.4\n1 0 obj << /OpenAction << /JS (alert(1)) >> >>\n%%EOF').toString('base64');
    const badPdfRes = await fetch(`${base}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ imageBase64: `data:application/pdf;base64,${badPdfB64}`, filename: 'evil.pdf', type: 'kyc', isPrivate: true }),
    });
    assert.equal(badPdfRes.status, 400, 'PDF with /OpenAction /JS must be rejected');

    // 11. Safe PDF private upload -> save with past expiry (auto-EXPIRED + warning!) -> signed preview -> cross-account 403 -> replace
    const goodPdfB64 = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%%EOF').toString('base64');
    const goodPdfUp = await (await fetch(`${base}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ imageBase64: `data:application/pdf;base64,${goodPdfB64}`, filename: 'cert_old.pdf', type: 'kyc', isPrivate: true }),
    })).json();
    assert.equal(goodPdfUp.success, true);

    const expDocRes = await (await fetch(`${base}/api/assessor/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({
        aadhaarConsent: { accepted: true, altIdType: 'PAN' },
        newDocument: { docType: 'CERTIFICATION', title: 'Expired Cert', fileRef: goodPdfUp.privateRef, fileName: 'cert_old.pdf', expiryDate: '2020-01-01' },
      }),
    })).json();
    assert.equal(expDocRes.success, true);
    assert.equal(expDocRes.profile.aadhaarConsent.accepted, true);
    assert.equal(expDocRes.profile.aadhaarConsent.altIdType, 'PAN');
    const expDoc = expDocRes.profile.assessorDocuments.find((d) => d.title === 'Expired Cert');
    assert.equal(expDoc.status, 'EXPIRED', 'past expiryDate must auto-report EXPIRED');
    assert.ok(expDocRes.warnings.length > 0, 'past expiryDate must produce actionable warning');

    // Cross-account preview & fileRef hijack MUST return 403!
    const otherTok = okPwJson.token;
    const crossAttach = await fetch(`${base}/api/assessor/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherTok}` },
      body: JSON.stringify({
        newDocument: { docType: 'PAN', fileRef: goodPdfUp.privateRef, fileName: 'steal.pdf' },
      }),
    });
    assert.ok([403, 404].includes(crossAttach.status), `cross-account attach must be blocked, got ${crossAttach.status}`);

    const crossFile = await fetch(`${base}/api/files/private/${encodeURIComponent(goodPdfUp.privateRef)}`, {
      headers: { Authorization: `Bearer ${otherTok}` },
    });
    assert.equal(crossFile.status, 403, 'cross-account direct private file read must return 403');

    // Owner temporary signed preview URL works WITHOUT Authorization header!
    const prevMeta = await (await fetch(`${base}/api/assessor/profile/documents/${expDoc.id}/preview`, {
      headers: { Authorization: `Bearer ${assessorTok}` },
    })).json();
    assert.equal(prevMeta.success, true);
    assert.ok(prevMeta.previewUrl.includes('sig=') && prevMeta.previewUrl.includes('exp='));
    const signedGet = await fetch(`${base}${prevMeta.previewUrl}`);
    assert.equal(signedGet.status, 200, 'signed 5-min preview URL must serve owner document');
    assert.equal(signedGet.headers.get('x-content-type-options'), 'nosniff');

    // Replace/Resubmit expired doc -> status resets to PENDING
    const repRes = await (await fetch(`${base}/api/assessor/profile/documents/${expDoc.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ fileRef: goodPdfUp.privateRef, fileName: 'cert_renewed.pdf', expiryDate: '2029-12-31' }),
    })).json();
    assert.equal(repRes.success, true);
    assert.equal(repRes.profile.assessorDocuments.find((d) => d.id === expDoc.id).status, 'PENDING');

    // 12. Saved jobs toggle persistence
    const save1 = await (await fetch(`${base}/api/assessor/saved-jobs/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ jobId: job1.id }),
    })).json();
    assert.equal(save1.saved, true);
    assert.ok(save1.savedJobIds.includes(job1.id));

    // 13. Raise dispute + duplicate payout guard + feePolicy exposure
    const dispRes = await (await fetch(`${base}/api/assessor/assignments/${asgId}/dispute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${assessorTok}` },
      body: JSON.stringify({ reason: 'Approved TA/DA amount mismatch with uploaded receipt.' }),
    })).json();
    assert.equal(dispRes.success, true);
    assert.equal(dispRes.assignment.dispute.status, 'OPEN');

    const dupPay = await fetch(`${base}/api/assessor/assignments/${asgId}/payment-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({ paymentStatus: 'VERIFIED_DISBURSED', paymentVerificationRef: 'UTR999DIFFERENT' }),
    });
    assert.equal(dupPay.status, 409, 'conflicting UTR on already disbursed assignment must return 409 DUPLICATE_PAYOUT');

    const ledgerWithPolicy = await (await fetch(`${base}/api/assessor/payments`, {
      headers: { Authorization: `Bearer ${assessorTok}` },
    })).json();
    assert.equal(ledgerWithPolicy.feePolicy?.introFreeDays, 30);
    assert.equal(ledgerWithPolicy.feePolicy?.proposedPostTrialPercent, 1);
    assert.equal(ledgerWithPolicy.feePolicy?.proposedPostTrialCapInr, 35);
    assert.equal(ledgerWithPolicy.feePolicy?.policyConfirmed, false);
    assert.equal(ledgerWithPolicy.feePolicy?.chargedDuringPreview, 0);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
