import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.E2E_BASE_URL || 'http://127.0.0.1:3100';

async function startServerAndWait(): Promise<ChildProcess> {
  const proc = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', '3100', '-H', '127.0.0.1'],
    { stdio: ['ignore', 'pipe', 'pipe'], env: process.env }
  );
  proc.stdout.on('data', (chunk) => process.stdout.write(`[next] ${chunk}`));
  proc.stderr.on('data', (chunk) => process.stderr.write(`[next:err] ${chunk}`));

  let lastErr = '';
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`, {
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) return proc;
      lastErr = `HTTP ${res.status}: ${await res.text()}`;
    } catch (err) {
      lastErr = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  proc.kill('SIGKILL');
  throw new Error(`Next.js server failed to respond on /api/health (${lastErr})`);
}

function findBrowserExecutable(): string {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not find Edge or Chrome executable for Playwright E2E verification');
}

async function verifyPublicAssetsAndSecurityHeaders() {
  console.log('[E2E 1/6] Verifying /public/ medical assets & HTTP security headers...');
  const assetPaths = [
    '/logo.png',
    '/hospital-banner.jpg',
    '/doctors/dr-verma.jpg',
    '/doctors/dr-sharma.jpg',
    '/doctors/dr-khan.jpg',
    '/doctors/dr-mishra.jpg',
  ];

  for (const asset of assetPaths) {
    const res = await fetch(`${BASE_URL}${asset}`);
    assert.equal(res.status, 200, `Asset ${asset} must return HTTP 200`);
    const buf = await res.arrayBuffer();
    assert.ok(buf.byteLength > 5_000, `Asset ${asset} must not be empty (${buf.byteLength} bytes)`);
  }

  const homeRes = await fetch(`${BASE_URL}/`);
  assert.equal(homeRes.status, 200);
  assert.equal(homeRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(homeRes.headers.get('content-security-policy'), 'CSP header must be present');

  const unauthApi = await fetch(`${BASE_URL}/api/portal/doctor`);
  assert.equal(unauthApi.status, 401, 'Unauthenticated /api/portal/doctor must return 401');
  console.log('  ✓ All 6 assets returned HTTP 200 and security headers + 401 gate passed.');
}

async function main() {
  const serverProc =
    process.env.E2E_USE_EXTERNAL === '1' ? null : await startServerAndWait();

  try {
    await verifyPublicAssetsAndSecurityHeaders();

    const browser = await chromium.launch({
      executablePath: findBrowserExecutable(),
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    try {
    // -------------------------------------------------------------------------
    // 2. Patient Mobile Viewport (375x812) Online Booking + Image Ratios + Bilingual
    // -------------------------------------------------------------------------
    console.log('[E2E 2/6] Testing 375px mobile patient portal, bilingual toggle & online booking...');
    const patientCtx = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const patientPage = await patientCtx.newPage();

    await patientPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });

    // Check horizontal overflow on 375px mobile
    const mobileOverflow = await patientPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    assert.equal(mobileOverflow, false, '375px mobile landing page must not overflow horizontally');

    // Scroll through landing page so lazy-loaded Next/Image portraits load and verify WebP optimization
    const imgCount = await patientPage.locator('img').count();
    assert.ok(imgCount >= 6, 'Landing page must render hospital logo, banner, and 4 doctor portraits');
    for (let i = 0; i < imgCount; i++) {
      const imgLoc = patientPage.locator('img').nth(i);
      await imgLoc.scrollIntoViewIfNeeded();
      await patientPage.waitForFunction(
        (idx) => {
          const el = document.querySelectorAll('img')[idx];
          return Boolean(el && el.complete && el.naturalWidth > 0);
        },
        i,
        { timeout: 10000 }
      );
    }

    const imageChecks = await patientPage.evaluate(() =>
      Array.from(document.querySelectorAll('img')).map((img) => ({
        src: img.currentSrc || img.getAttribute('src') || '',
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      }))
    );
    for (const ic of imageChecks) {
      assert.ok(ic.complete && ic.naturalWidth > 0, `Image ${ic.src} failed to decode`);
    }

    const webpRes = await fetch(`${BASE_URL}/_next/image?url=%2Fdoctors%2Fdr-verma.jpg&w=640&q=75`, {
      headers: { Accept: 'image/webp,image/*,*/*' },
    });
    assert.equal(webpRes.status, 200, 'Next/Image WebP endpoint must return HTTP 200');
    assert.ok(
      (webpRes.headers.get('content-type') || '').includes('webp'),
      `Expected image/webp optimization, got ${webpRes.headers.get('content-type')}`
    );

    // Scroll back to top and verify bilingual Hindi/English toggle on visible hero elements
    await patientPage.evaluate(() => window.scrollTo(0, 0));
    await patientPage.getByTestId('language-toggle').click();
    await patientPage.locator('h1:has-text("सुबह 6 बजे की लाइन से बचें")').waitFor({
      state: 'visible',
      timeout: 5000,
    });
    await patientPage.getByTestId('language-toggle').click();
    await patientPage.locator('h1:has-text("Skip the 6 AM OPD Line")').waitFor({
      state: 'visible',
      timeout: 5000,
    });

    // Complete 3-step Online OPD Booking
    await patientPage.getByTestId('booking-phone-input').fill('9811223344');
    await patientPage.getByTestId('verify-phone-btn').click();
    await patientPage.getByTestId('booking-patient-name').fill('Aarti Kumari');
    await patientPage.getByTestId('booking-patient-age').fill('31');
    await patientPage.getByTestId('booking-patient-gender').selectOption('FEMALE');
    await patientPage.getByTestId('booking-patient-abha').fill('91223344556677');
    await patientPage.getByTestId('step1-next-btn').click();

    await patientPage.getByTestId('booking-complaint-input').fill('Seene me Dard and Allergy');
    await patientPage.getByTestId('dpdpa-consent-checkbox').click();
    await patientPage.getByTestId('pay-and-book-btn').click();

    await patientPage.getByTestId('razorpay-confirm-btn').waitFor({ state: 'visible', timeout: 10000 });
    await patientPage.getByTestId('razorpay-confirm-btn').click();

    await patientPage.getByTestId('digital-purja-card').waitFor({ state: 'visible', timeout: 10000 });
    const onlineTokenText = await patientPage.getByTestId('purja-token-number').innerText();
    const onlineRef = (await patientPage.getByTestId('purja-reference-no').innerText()).trim();
    const onlineToken = Number(onlineTokenText.replace('#', '').trim());
    assert.ok(onlineToken > 0, `Expected positive online token, got ${onlineTokenText}`);
    assert.ok(onlineRef.startsWith('DBH-'), `Expected DBH reference, got ${onlineRef}`);
    console.log(`  ✓ Online booking succeeded: ${onlineRef} -> Token #${onlineToken}`);

    // Open Live Tracker on mobile 375px
    await patientPage.goto(`${BASE_URL}/track/${encodeURIComponent(onlineRef)}`, {
      waitUntil: 'networkidle',
    });
    const trackerTokenText = await patientPage.getByTestId('tracker-your-token').innerText();
    assert.equal(trackerTokenText.trim(), `#${onlineToken}`);
    const initialServingText = await patientPage.getByTestId('tracker-current-serving').innerText();
    const initialServingNum = Number(initialServingText.replace('#', '').trim());

    // -------------------------------------------------------------------------
    // 3. Reception Walk-In Desk -> Consecutive Token & Thermal Print Layout
    // -------------------------------------------------------------------------
    console.log('[E2E 3/6] Testing Reception Walk-In Desk consecutive token & 80mm thermal layout...');
    const deskCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const deskPage = await deskCtx.newPage();

    await deskPage.goto(`${BASE_URL}/portal/login`, { waitUntil: 'networkidle' });
    await deskPage.getByTestId('login-email-input').fill('desk@darbhangahospital.in');
    await deskPage.getByTestId('login-password-input').fill('DeskOpd@2026');
    await deskPage.getByTestId('login-submit-btn').click();
    await deskPage.waitForURL('**/portal/desk', { timeout: 10000 });

    await deskPage.getByTestId('desk-phone-input').fill('9822334455');
    await deskPage.getByTestId('desk-lookup-btn').click();
    await deskPage.getByTestId('desk-name-input').fill('Birendra Prasad');
    await deskPage.getByTestId('desk-age-input').fill('52');
    await deskPage.getByTestId('desk-complaint-input').fill('BP Check & Chest discomfort');
    await deskPage.getByTestId('desk-submit-btn').click();

    await deskPage.getByTestId('digital-purja-card').waitFor({ state: 'visible', timeout: 10000 });
    const walkInTokenText = await deskPage.getByTestId('purja-token-number').innerText();
    const walkInToken = Number(walkInTokenText.replace('#', '').trim());
    assert.equal(walkInToken, onlineToken + 1, 'Walk-in token must be strictly consecutive to online token');

    const hasThermalClass = await deskPage.locator('.thermal-receipt-sheet').isVisible();
    assert.ok(hasThermalClass, '80mm thermal receipt sheet must be rendered');
    console.log(`  ✓ Walk-in desk issued consecutive Token #${walkInToken} with 80mm thermal sheet.`);
    await deskCtx.close();

    // -------------------------------------------------------------------------
    // 4. Nurse Triage QR/Ref Scan & Vitals Capture -> VITALS_DONE + RBAC check
    // -------------------------------------------------------------------------
    console.log('[E2E 4/6] Testing Nurse Triage QR lookup, VITALS_DONE transition & RBAC isolation...');
    const nurseCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const nursePage = await nurseCtx.newPage();

    await nursePage.goto(`${BASE_URL}/portal/login`, { waitUntil: 'networkidle' });
    await nursePage.getByTestId('login-email-input').fill('nurse.anita@darbhangahospital.in');
    await nursePage.getByTestId('login-password-input').fill('NurseTriage@2026');
    await nursePage.getByTestId('login-submit-btn').click();
    await nursePage.waitForURL('**/portal/triage', { timeout: 10000 });

    // Verify Nurse cannot access /portal/doctor (redirected back to /portal/triage)
    await nursePage.goto(`${BASE_URL}/portal/doctor`, { waitUntil: 'networkidle' });
    assert.ok(nursePage.url().includes('/portal/triage'), 'Nurse must be blocked from /portal/doctor');

    await nursePage.getByTestId('triage-ref-input').fill(onlineRef);
    await nursePage.getByTestId('triage-fetch-btn').click();
    await nursePage.getByTestId('vitals-sys-input').waitFor({ state: 'visible', timeout: 10000 });
    await nursePage.getByTestId('vitals-sys-input').fill('130');
    await nursePage.getByTestId('vitals-dia-input').fill('84');
    await nursePage.getByTestId('vitals-pulse-input').fill('80');
    await nursePage.getByTestId('vitals-temp-input').fill('99.1');
    await nursePage.getByTestId('vitals-spo2-input').fill('98');
    await nursePage.getByTestId('vitals-weight-input').fill('62');
    await nursePage.getByTestId('vitals-submit-btn').click();

    await nursePage.getByTestId('triage-success-banner').waitFor({ state: 'visible', timeout: 10000 });
    const statusText = await nursePage.getByTestId('triage-appointment-status').innerText();
    assert.equal(statusText.trim(), 'VITALS_DONE');
    console.log(`  ✓ Nurse recorded vitals for ${onlineRef}; status updated to VITALS_DONE.`);
    await nurseCtx.close();

    // -------------------------------------------------------------------------
    // 5. Doctor Tablet Landscape (1024x768) + Realtime Push on TV & Tracker + FTS
    // -------------------------------------------------------------------------
    console.log('[E2E 5/6] Testing Doctor 1024px tablet console, Realtime TV/Tracker push & FTS search...');
    const tvCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const tvPage = await tvCtx.newPage();
    await tvPage.goto(`${BASE_URL}/tv/101`, { waitUntil: 'networkidle' });
    await tvPage.locator('[data-testid="tv-realtime-badge"]:has-text("CONNECTED")').waitFor({
      state: 'visible',
      timeout: 8000,
    });
    await patientPage.locator('[data-testid="realtime-status-badge"]:has-text("Live Queue Connected")').waitFor({
      state: 'visible',
      timeout: 8000,
    });
    const tvBefore = Number((await tvPage.getByTestId('tv-serving-token').innerText()).replace('#', '').trim());

    const docCtx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
    const docPage = await docCtx.newPage();

    await docPage.goto(`${BASE_URL}/portal/login`, { waitUntil: 'networkidle' });
    await docPage.getByTestId('login-email-input').fill('dr.verma@darbhangahospital.in');
    await docPage.getByTestId('login-password-input').fill('DoctorOpd@2026');
    await docPage.getByTestId('login-submit-btn').click();
    await docPage.waitForURL('**/portal/doctor', { timeout: 10000 });

    const tabletOverflow = await docPage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2
    );
    assert.equal(tabletOverflow, false, '1024px tablet landscape Doctor console must not overflow');

    // Click Call Next Patient and verify TV + Tracker update WITHOUT reload!
    await docPage.getByTestId('doctor-call-next-btn').click();
    await docPage.getByTestId('doctor-toast-banner').waitFor({ state: 'visible', timeout: 10000 });

    await tvPage.waitForFunction(
      (prev) => {
        const el = document.querySelector('[data-testid="tv-serving-token"]');
        if (!el) return false;
        const val = Number((el.textContent || '').replace('#', '').trim());
        return val > 0 && val !== prev;
      },
      tvBefore,
      { timeout: 6000 }
    );

    await patientPage.waitForFunction(
      (prev) => {
        const el = document.querySelector('[data-testid="tracker-current-serving"]');
        if (!el) return false;
        const val = Number((el.textContent || '').replace('#', '').trim());
        return val > 0 && val !== prev;
      },
      initialServingNum,
      { timeout: 6000 }
    );
    console.log('  ✓ Realtime Call Next pushed live updates to /tv/101 and /track without page reload.');

    // Save consultation prescription & test full-text search ("Allergy" & "Pet dard")
    await docPage.getByTestId('rx-diagnosis-input').fill('Allergy & Pet dard gastritis episode');
    await docPage.getByTestId('rx-tags-input').fill('Allergy, Pet dard');
    await docPage.getByTestId('rx-save-btn').click();
    await docPage.getByTestId('doctor-toast-banner').waitFor({ state: 'visible', timeout: 10000 });

    await docPage.getByTestId('tab-emr-history').click();
    await docPage.getByTestId('doctor-history-search-input').fill('Allergy');
    await docPage.getByTestId('history-record-card').first().waitFor({ state: 'visible', timeout: 10000 });
    const allergyCardText = await docPage.getByTestId('history-record-card').first().innerText();
    assert.ok(allergyCardText.toLowerCase().includes('allergy'), 'FTS search must match Allergy');

    await docPage.getByTestId('doctor-history-search-input').fill('Pet dard');
    await docPage.waitForTimeout(400);
    await docPage.getByTestId('history-record-card').first().waitFor({ state: 'visible', timeout: 10000 });
    const petDardText = await docPage.getByTestId('history-record-card').first().innerText();
    assert.ok(petDardText.toLowerCase().includes('pet dard'), 'FTS search must match Pet dard');
    console.log('  ✓ Saved Digital Rx and verified instant GIN FTS search for "Allergy" & "Pet dard".');

    await docCtx.close();
    await tvCtx.close();
    await patientCtx.close();

    // -------------------------------------------------------------------------
    // 6. Admin Analytics Portal
    // -------------------------------------------------------------------------
    console.log('[E2E 6/6] Testing Admin Operations & Revenue Audit Portal...');
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminCtx.newPage();
    await adminPage.goto(`${BASE_URL}/portal/login`, { waitUntil: 'networkidle' });
    await adminPage.getByTestId('login-email-input').fill('admin@darbhangahospital.in');
    await adminPage.getByTestId('login-password-input').fill('HospitalAdmin@2026');
    await adminPage.getByTestId('login-submit-btn').click();
    await adminPage.waitForURL('**/portal/admin', { timeout: 10000 });
    const adminBody = await adminPage.locator('body').innerText();
    assert.ok(adminBody.includes('Hospital Operations & Financial Audit'));
    assert.ok(adminBody.includes('Revenue Audit by Payment Mode'));
    await adminCtx.close();

      console.log('\nALL E2E BROWSER VERIFICATION CHECKS PASSED!');
    } finally {
      await browser.close();
    }
  } finally {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
  }
}

main().catch((err) => {
  console.error('\n[E2E FAILED]', err);
  process.exit(1);
});
