import assert from 'assert';

const BASE_URL = 'http://localhost:3000';

async function runTests() {
  console.log('=== VOCNIX: ALWAYS FREE SUBSCRIPTION PLAN TEST SUITE ===\n');

  // STEP 1: Verify Always Free plan is exposed by GET /api/billing/plans
  console.log('[TEST 1] Fetching plans from /api/billing/plans...');
  const plansRes = await fetch(`${BASE_URL}/api/billing/plans`);
  const plansData = await plansRes.json();
  assert.strictEqual(plansRes.status, 200);
  assert.strictEqual(plansData.success, true);
  const alwaysFree = plansData.plans.find((p) => p.slug === 'always-free');
  assert.ok(alwaysFree, 'Always Free Plan must be present in /api/billing/plans');
  assert.strictEqual(alwaysFree.id, 'plan-always-free');
  assert.strictEqual(alwaysFree.price_cents, 0);
  assert.strictEqual(alwaysFree.max_events, 0);
  assert.strictEqual(alwaysFree.monthly_minute_quota, 0);
  assert.strictEqual(alwaysFree.max_listeners, 0);
  assert.strictEqual(alwaysFree.isUnlimited, true);
  console.log('  ✔ Found Always Free Plan:', alwaysFree.name, `(${alwaysFree.slug})`);
  console.log('  Passed!\n');

  // STEP 2: Authenticate as Super Admin (via direct route in local dev)
  console.log('[TEST 2] Signing in as Super Admin...');
  const saRes = await fetch(`${BASE_URL}/api/auth/super-admin-direct`, { redirect: 'manual' });
  const saCookie = (saRes.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(saCookie.startsWith('vocnix_session='), 'Expected vocnix_session cookie');
  console.log('  Passed!\n');

  // STEP 3: Create an Organization assigned to Always Free Plan
  console.log('[TEST 3] Creating new organization with Always Free Plan...');
  const suffix = Date.now().toString(36);
  const createOrgRes = await fetch(`${BASE_URL}/api/admin/organizations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: saCookie },
    body: JSON.stringify({
      name: `Always Free Org ${suffix}`,
      admin_name: 'Free Host',
      admin_email: `alwaysfree_${suffix}@example.com`,
      plan_id: 'plan-always-free',
      status: 'active',
    }),
  });
  const createOrgData = await createOrgRes.json();
  assert.strictEqual(createOrgRes.status, 201, createOrgData.error || 'Org creation failed');
  assert.strictEqual(createOrgData.organization.plan_slug, 'always-free');
  const orgId = createOrgData.organization.id;
  console.log('  ✔ Created Always Free org ID:', orgId);
  console.log('  Passed!\n');

  // STEP 4: Verify Admin organizations list reports isUnlimited = true & quotaMinutes = 0
  console.log('[TEST 4] Verifying /api/admin/organizations reports isUnlimited: true...');
  const listRes = await fetch(`${BASE_URL}/api/admin/organizations`, {
    headers: { Cookie: saCookie },
  });
  const listData = await listRes.json();
  const created = listData.organizations.find((o) => o.id === orgId);
  assert.ok(created, 'Created org must appear in admin list');
  assert.strictEqual(created.isUnlimited, true);
  assert.strictEqual(created.quotaMinutes, 0);
  console.log('  ✔ isUnlimited:', created.isUnlimited, '| quotaMinutes:', created.quotaMinutes);
  console.log('  Passed!\n');

  // STEP 5: Verify dashboard stats report isUnlimited: true and isLimitExceeded: false
  console.log('[TEST 5] Verifying dashboard stats while impersonating Always Free org...');
  const statsRes = await fetch(`${BASE_URL}/api/dashboard/stats?orgId=${orgId}`, {
    headers: { Cookie: saCookie },
  });
  const statsData = await statsRes.json();
  assert.strictEqual(statsRes.status, 200);
  assert.strictEqual(statsData.stats.isUnlimited, true);
  assert.strictEqual(statsData.stats.isLimitExceeded, false);
  console.log('  ✔ planName:', statsData.stats.planName, '| isLimitExceeded:', statsData.stats.isLimitExceeded);
  console.log('  Passed!\n');

  // STEP 6: Create an event in the Always Free org without any restriction
  console.log('[TEST 6] Creating event inside Always Free org...');
  const eventRes = await fetch(`${BASE_URL}/api/events`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: saCookie,
      'x-organization-id': orgId,
    },
    body: JSON.stringify({
      title: `Unrestricted Summit ${suffix}`,
      description: 'Testing Always Free unrestricted event creation',
      scheduled_start: new Date().toISOString(),
      languages: [
        { code: 'en', name: 'English' },
        { code: 'ta', name: 'Tamil' },
        { code: 'hi', name: 'Hindi' },
      ],
    }),
  });
  const eventData = await eventRes.json();
  assert.strictEqual(eventRes.status, 200, eventData.error || 'Event creation failed');
  assert.strictEqual(eventData.success, true);
  assert.strictEqual(eventData.rooms.length, 3);
  console.log('  ✔ Created unrestricted event with', eventData.rooms.length, 'language rooms');
  console.log('  Passed!\n');

  console.log('====================================================');
  console.log('🎉 ALL 6 ALWAYS FREE PLAN TESTS PASSED!');
  console.log('====================================================');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
