import assert from 'assert';

const BASE_URL = 'http://localhost:3000';

async function runTests() {
  console.log('=== VOCNIX: EVENT-SPECIFIC TRANSLATOR PASSWORD TEST SUITE ===\n');

  // TEST 1: Creating event without explicit password auto-generates default password
  console.log('[TEST 1] Creating event without password (expecting auto-generated default)...');
  const createRes = await fetch(`${BASE_URL}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Protected Booth Summit',
      description: 'Verifying event-specific default translator password',
      scheduled_start: new Date().toISOString(),
      languages: [{ code: 'ta', name: 'Tamil' }],
    }),
  });
  const createData = await createRes.json();
  assert.strictEqual(createRes.status, 200);
  assert.strictEqual(createData.success, true);
  const eventId = createData.event.id;
  const publicToken = createData.event.public_access_token;
  const roomToken = createData.rooms[0].secure_room_token;
  const defaultPassword = createData.event.translator_password;
  assert.ok(defaultPassword && defaultPassword.length >= 4, 'Auto-generated translator_password must be present');
  assert.strictEqual(createData.event.translatorPassword, defaultPassword, 'translatorPassword alias must match');
  console.log('  ✔ Auto-generated password:', defaultPassword);
  console.log('  Passed!\n');

  // TEST 2: Anonymous translator-token request WITHOUT password returns 401 requiresPassword
  console.log('[TEST 2] Anonymous request without password should be rejected (401)...');
  const noPassRes = await fetch(`${BASE_URL}/api/livekit/translator-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secureRoomToken: roomToken,
      translatorName: 'Anon Translator',
    }),
  });
  const noPassData = await noPassRes.json();
  assert.strictEqual(noPassRes.status, 401);
  assert.strictEqual(noPassData.requiresPassword, true);
  assert.strictEqual(noPassData.token, undefined, 'No LiveKit token may be leaked');
  assert.strictEqual(noPassData.translator_password, undefined, 'Password must never leak');
  assert.ok(noPassData.roomPreview?.eventTitle === 'Protected Booth Summit', 'Expected roomPreview metadata');
  console.log('  ✔ Rejected with 401 requiresPassword: true');
  console.log('  Passed!\n');

  // TEST 3: Anonymous request with WRONG password returns 401 invalidPassword
  console.log('[TEST 3] Anonymous request with wrong password should be rejected (401)...');
  const wrongRes = await fetch(`${BASE_URL}/api/livekit/translator-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secureRoomToken: roomToken,
      translatorPassword: 'WRONG-PASSWORD',
    }),
  });
  const wrongData = await wrongRes.json();
  assert.strictEqual(wrongRes.status, 401);
  assert.strictEqual(wrongData.requiresPassword, true);
  assert.strictEqual(wrongData.invalidPassword, true);
  assert.strictEqual(wrongData.token, undefined);
  console.log('  ✔ Rejected wrong password cleanly');
  console.log('  Passed!\n');

  // TEST 4: Anonymous request with VALID default password succeeds
  console.log('[TEST 4] Anonymous request with valid default password...');
  const okRes = await fetch(`${BASE_URL}/api/livekit/translator-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secureRoomToken: roomToken,
      translatorName: 'Verified Translator',
      translatorPassword: defaultPassword,
    }),
  });
  const okData = await okRes.json();
  assert.notStrictEqual(okRes.status, 401, 'Valid password must pass auth check (got 401)');
  assert.strictEqual(okData.requiresPassword, undefined, 'Must not require password once verified');
  console.log('  ✔ Password verified! HTTP status:', okRes.status, okData.success ? '(token issued)' : `(${okData.error})`);
  console.log('  Passed!\n');

  // TEST 5: Audience API must NEVER leak translator password
  console.log('[TEST 5] Verifying audience API does not expose translator password...');
  const audRes = await fetch(`${BASE_URL}/api/audience/event/${publicToken}`);
  const audText = await audRes.text();
  assert.strictEqual(audRes.status, 200);
  assert.ok(!audText.includes(defaultPassword), 'Audience API MUST NEVER contain translator password!');
  assert.ok(!audText.includes('translator_password'), 'Audience API MUST NOT expose translator_password field!');
  console.log('  ✔ Zero password leakage in audience response');
  console.log('  Passed!\n');

  // TEST 6: Updating event password to custom value and clearing back to default
  console.log('[TEST 6] Updating password to custom value and verifying blank reverts to default...');
  const customRes = await fetch(`${BASE_URL}/api/events/${eventId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ translator_password: 'BOOTH-2026' }),
  });
  const customData = await customRes.json();
  assert.strictEqual(customRes.status, 200);
  assert.strictEqual(customData.event.translator_password, 'BOOTH-2026');

  const clearRes = await fetch(`${BASE_URL}/api/events/${eventId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ translator_password: '' }),
  });
  const clearData = await clearRes.json();
  assert.strictEqual(clearRes.status, 200);
  assert.ok(clearData.event.translator_password && clearData.event.translator_password.length >= 4, 'Clearing password must revert to non-empty default');
  console.log('  ✔ Custom password saved & blank safely reverted to default:', clearData.event.translator_password);
  console.log('  Passed!\n');

  console.log('====================================================');
  console.log('🎉 ALL 6 EVENT TRANSLATOR PASSWORD TESTS PASSED!');
  console.log('====================================================');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
