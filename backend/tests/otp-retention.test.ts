/**
 * Integration tests: OTP content split, email notification log, and retention jobs.
 *
 * Runs against a REAL MySQL/MariaDB test database and deletes all of its data.
 * Never sends real email: the SMTP host must point to a closed local port.
 *
 * Setup (once):
 *   1. Create an empty database whose name ends with "_test", e.g. otp_webportal_test
 *   2. DATABASE_URL="mysql://root@localhost:3306/otp_webportal_test" npx prisma db push
 *
 * Run (Git Bash):
 *   DATABASE_URL="mysql://root@localhost:3306/otp_webportal_test" MAIL_HOST=127.0.0.1 MAIL_PORT=9 npm test
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

// ---------------------------------------------------------------------------
// Safety checks BEFORE any app module (and dotenv) is loaded
// ---------------------------------------------------------------------------
const rawDbUrl = process.env.DATABASE_URL ?? '';
if (!/^mysql:\/\/.+\/[^/?]+_test(\?.*)?$/.test(rawDbUrl)) {
  throw new Error('Refusing to run: DATABASE_URL must be set and point to a database whose name ends with "_test" (all its data is deleted).');
}
if (!['127.0.0.1', 'localhost'].includes(process.env.MAIL_HOST ?? '')) {
  throw new Error('Refusing to run: set MAIL_HOST=127.0.0.1 and MAIL_PORT=9 so no real email can be sent.');
}

const { prisma } = await import('../src/config/prisma.js');
const { encrypt, decrypt } = await import('../src/jobs/EncryptionHandler.js');
const { processOtpLogic, revealOTP, getPaginatedOTPs, getOTPHistories, exportUserOTPs, createExportUserOTPs, exportOTPHistories, createExportOTPHistories } = await import('../src/controllers/OTPController.js');
const { getSettings, updateSettings } = await import('../src/controllers/SettingsController.js');
const { handleNotification } = await import('../src/jobs/NotificationHandler.js');
const { isTemporaryEmailError, retryFailedEmails, setEmailRetryScheduler, EMAIL_RETRY_DELAY_MS, EMAIL_RETRY_WINDOW_MS } = await import('../src/jobs/OtpNotifier.js');
type EmailRetryScheduler = import('../src/jobs/OtpNotifier.js').EmailRetryScheduler;

// Coba ulang email tidak dijalankan dengan timer sungguhan selama test; setiap jadwal ditampung di sini
// dan dijalankan manual oleh test yang membutuhkannya.
const scheduledRetries: { run: () => Promise<void>; delayMs: number }[] = [];
const captureRetries: EmailRetryScheduler = (run, delayMs) => { scheduledRetries.push({ run, delayMs }); };
setEmailRetryScheduler(captureRetries);
const cleanup = await import('../src/jobs/OtpCleanup.js');
const { default: cron } = await import('node-cron');
type SendOtpEmailFn = import('../src/jobs/Mailer.js').SendOtpEmailFn;
type SendOtpEmailParams = import('../src/jobs/Mailer.js').SendOtpEmailParams;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const DAY = 24 * 60 * 60 * 1000;

interface MockResponse {
  statusCode: number;
  body: any;
}

/** Calls an Express controller with a fake request/response. */
async function call(
  handler: (req: any, res: any) => Promise<unknown>,
  { params = {}, query = {}, body = {} }: { params?: object; query?: object; body?: object } = {}
): Promise<MockResponse> {
  const res: any = { statusCode: 200, body: undefined };
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (payload: unknown) => { res.body = payload; return res; };
  await handler({ params, query, body }, res);
  return res;
}

/** Email sender stub: records calls, fails for the given addresses. */
function stubMailer(failFor: string[] = [], errorText = 'SMTP rejected') {
  const calls: SendOtpEmailParams[] = [];
  const fn: SendOtpEmailFn = async (params) => {
    calls.push(params);
    if (failFor.includes(params.toEmail)) throw new Error(errorText);
    return `<msg-${calls.length}@test.local>`;
  };
  return { fn, calls };
}

async function resetDb() {
  await prisma.otpNotification.deleteMany();
  await prisma.otpReveal.deleteMany();
  await prisma.otpContent.deleteMany();
  await prisma.otp.deleteMany();
  await prisma.userResponsibility.deleteMany();
  await prisma.user.deleteMany();
  await prisma.store.deleteMany();
  await prisma.sender.deleteMany();
  await prisma.systemSetting.deleteMany();
}

/** Two active users + one inactive user assigned to store S; store T has nobody. */
async function seedBase() {
  const alice = await prisma.user.create({ data: { name: 'Alice', email: 'alice@test.local', phoneNumber: '0811' } });
  const bob = await prisma.user.create({ data: { name: 'Bob', email: 'bob@test.local', phoneNumber: '0812' } });
  const carol = await prisma.user.create({ data: { name: 'Carol', email: 'carol@test.local', phoneNumber: '0813', isActive: false } });
  const storeS = await prisma.store.create({ data: { name: 'Store S', phoneNumber: '081100000001' } });
  const storeT = await prisma.store.create({ data: { name: 'Store T', phoneNumber: '081100000002' } });
  const sender = await prisma.sender.create({ data: { name: 'Shopee', phoneNumber: 'Shopee' } });
  await prisma.userResponsibility.createMany({
    data: [
      { userId: alice.id, storeId: storeS.id },
      { userId: bob.id, storeId: storeS.id },
      { userId: carol.id, storeId: storeS.id },
    ],
  });
  return { alice, bob, carol, storeS, storeT, sender };
}

/** Creates an OTP directly in the database (with content unless purged). */
async function createOtp(opts: {
  storeId: number;
  senderId: number;
  receivedDate: Date;
  code?: string;
  message?: string | null;
  purgedAt?: Date | null;
  isRevealed?: boolean;
}) {
  const code = encrypt(opts.code ?? '123456');
  const message = opts.message === null ? null : encrypt(opts.message ?? `Kode OTP Anda ${opts.code ?? '123456'}`);
  return prisma.otp.create({
    data: {
      storeId: opts.storeId,
      senderId: opts.senderId,
      receivedDate: opts.receivedDate,
      receivedVia: 'WA',
      type: 'code',
      isRevealed: opts.isRevealed ?? false,
      contentPurgedAt: opts.purgedAt ?? null,
      ...(opts.purgedAt
        ? {}
        : {
          content: {
            create: {
              code: code.encrypted,
              codeNonce: code.nonce,
              codeAuthTag: code.authTag,
              message: message?.encrypted ?? null,
              messageNonce: message?.nonce ?? null,
              messageAuthTag: message?.authTag ?? null,
            },
          },
        }),
    },
  });
}

async function setRetention(days: number, months: number) {
  await prisma.systemSetting.upsert({
    where: { id: 'default' },
    update: { otpContentRetentionDays: days, otpHistoryRetentionMonths: months },
    create: { id: 'default', otpContentRetentionDays: days, otpHistoryRetentionMonths: months },
  });
}

// Silence the app's console output so test results stay readable
const originalLog = console.log;
before(() => { console.log = () => {}; });
after(async () => {
  console.log = originalLog;
  await resetDb();
  await prisma.$disconnect();
});

// ===========================================================================
// 1. Retention rules (pure functions)
// ===========================================================================
describe('retention rules', () => {
  test('subtractMonths clamps to the last day of shorter months (like MySQL DATE_SUB)', () => {
    const iso = (d: Date) => d.toISOString();
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-03-31T12:00:00Z'), 1)), '2026-02-28T12:00:00.000Z');
    assert.equal(iso(cleanup.subtractMonths(new Date('2028-03-31T12:00:00Z'), 1)), '2028-02-29T12:00:00.000Z');
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-05-31T08:30:00Z'), 1)), '2026-04-30T08:30:00.000Z');
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-12-14T00:00:00Z'), 6)), '2026-06-14T00:00:00.000Z');
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-01-15T10:00:00Z'), 14)), '2024-11-15T10:00:00.000Z');
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-03-01T00:00:00Z'), 24)), '2024-03-01T00:00:00.000Z');
  });

  test('subtractMonths counts calendar months in WIB, not UTC', () => {
    const iso = (d: Date) => d.toISOString();
    // 31 Maret 03:00 WIB (= 30 Maret 20:00 UTC) - 1 bulan = 28 Februari 03:00 WIB (= 27 Februari 20:00 UTC).
    // Dengan kalender UTC hasilnya keliru: 30 Maret UTC -> 28 Februari 20:00 UTC (= 1 Maret 03:00 WIB).
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-03-30T20:00:00Z'), 1)), '2026-02-27T20:00:00.000Z');
    // 1 Januari 00:30 WIB (= 31 Desember 17:30 UTC) - 6 bulan = 1 Juli 00:30 WIB
    assert.equal(iso(cleanup.subtractMonths(new Date('2026-12-31T17:30:00Z'), 6)), '2026-06-30T17:30:00.000Z');
  });

  test('subtractDays subtracts whole days', () => {
    assert.equal(cleanup.subtractDays(new Date('2026-12-14T00:00:00Z'), 7).toISOString(), '2026-12-07T00:00:00.000Z');
  });

  test('validateRetentionSettings accepts valid combinations, including boundaries', () => {
    for (const [days, months] of [[7, 6], [1, 1], [27, 1], [55, 2], [90, 4], [90, 24]] as const) {
      assert.equal(cleanup.validateRetentionSettings(days, months), null, `${days} days / ${months} months should be valid`);
    }
  });

  test('validateRetentionSettings rejects out-of-range, non-integer, non-number and too-short history', () => {
    const invalid: [unknown, unknown][] = [
      [0, 6], [91, 6], [-1, 6], [7.5, 6], ['7', 6], [Number.NaN, 6], [null, 6], [undefined, 6],
      [7, 0], [7, 25], [7, 1.5], [7, '6'], [7, undefined],
      [28, 1], [56, 2], [90, 3],
    ];
    for (const [days, months] of invalid) {
      assert.notEqual(cleanup.validateRetentionSettings(days, months), null, `${String(days)} days / ${String(months)} months should be rejected`);
    }
  });
});

// ===========================================================================
// 2. Saving a new OTP + email notification log
// ===========================================================================
describe('saving a new OTP', () => {
  beforeEach(resetDb);

  test('stores the header and encrypted content separately, emails each active user once and logs it', async () => {
    const { alice, bob, storeS } = await seedBase();
    const mailer = stubMailer();

    const otp = await processOtpLogic({
      storePhoneNumber: '+6281100000001',
      senderName: 'Shopee',
      senderPhone: 'Shopee',
      receivedVia: 'WA',
      type: 'code',
      code: '482913',
      message: 'Kode verifikasi Shopee: 482913',
      // 14 Des 2026 06:55:31 UTC = 13.55.31 WIB
      receivedDate: '2026-12-14T06:55:31.000Z',
    }, mailer.fn);

    assert.equal(otp.storeId, storeS.id, '+62 number is normalised to the store number');
    assert.ok(mailer.calls.every((c) => /14 Des 2026.*13\.55\.31 WIB$/.test(c.timestamp)), `email time is WIB: ${mailer.calls[0]?.timestamp}`);
    assert.equal(otp.contentPurgedAt, null);
    assert.equal('code' in otp, false, 'header row has no content columns');

    const content = await prisma.otpContent.findUniqueOrThrow({ where: { otpId: otp.id } });
    assert.notEqual(content.code, '482913', 'code is stored encrypted');
    assert.equal(decrypt(content.code, content.codeNonce, content.codeAuthTag), '482913');
    assert.equal(decrypt(content.message!, content.messageNonce!, content.messageAuthTag!), 'Kode verifikasi Shopee: 482913');

    // One email per active recipient; the inactive user (Carol) is skipped
    assert.deepEqual(mailer.calls.map((c) => c.toEmail).sort(), ['alice@test.local', 'bob@test.local']);
    assert.ok(mailer.calls.every((c) => c.otp === '482913' && c.receiverPhone === storeS.phoneNumber));

    const logs = await prisma.otpNotification.findMany({ where: { otpId: otp.id }, orderBy: { userId: 'asc' } });
    assert.equal(logs.length, 2);
    assert.deepEqual(logs.map((l) => [l.userId, l.recipientName, l.recipientEmail, l.status]), [
      [alice.id, 'Alice', 'alice@test.local', 'SENT'],
      [bob.id, 'Bob', 'bob@test.local', 'SENT'],
    ]);
    assert.ok(logs.every((l) => l.smtpMessageId?.startsWith('<msg-') && l.errorMessage === null));

    // Nothing in the log contains the OTP code
    assert.equal(JSON.stringify(logs).includes('482913'), false);
  });

  test('a failing recipient does not stop the others; the error is stored on one line, max 255 chars', async () => {
    await seedBase();
    const longError = `550 5.1.1 Mailbox unavailable\n${'x'.repeat(400)}`;
    const mailer = stubMailer(['bob@test.local'], longError);

    const otp = await processOtpLogic({ storePhoneNumber: '081100000001', code: '111222' }, mailer.fn);

    const logs = await prisma.otpNotification.findMany({ where: { otpId: otp.id }, orderBy: { recipientEmail: 'asc' } });
    assert.deepEqual(logs.map((l) => [l.recipientEmail, l.status]), [
      ['alice@test.local', 'SENT'],
      ['bob@test.local', 'FAILED'],
    ]);
    const failed = logs[1]!;
    assert.equal(failed.smtpMessageId, null);
    assert.equal(failed.errorMessage!.length, 255);
    assert.equal(failed.errorMessage!.includes('\n'), false);
    assert.ok(failed.errorMessage!.startsWith('550 5.1.1 Mailbox unavailable x'));
  });

  test('a store with no active assigned users still saves the OTP, with no emails and no log rows', async () => {
    const { storeT } = await seedBase();
    const mailer = stubMailer();

    const otp = await processOtpLogic({ storePhoneNumber: storeT.phoneNumber, code: '999000' }, mailer.fn);

    assert.equal(mailer.calls.length, 0);
    assert.equal(await prisma.otpNotification.count({ where: { otpId: otp.id } }), 0);
    assert.ok(await prisma.otpContent.findUnique({ where: { otpId: otp.id } }));
  });

  test('ingest path with the real SMTP mailer: unreachable SMTP is logged as FAILED and the OTP is kept', async () => {
    const { storeS } = await seedBase();

    const result = await handleNotification({
      phone: storeS.phoneNumber,
      title: 'Tokopedia',
      text: 'JANGAN BERIKAN kode ini ke siapapun. Kode verifikasi Anda 734512',
      packageName: 'com.whatsapp',
      postedAt: Date.now(),
    });
    assert.equal(result.status, 'sent');

    const otp = await prisma.otp.findFirstOrThrow({ include: { content: true, notifications: true } });
    assert.equal(otp.receivedVia, 'WA');
    assert.ok(otp.content, 'content row created');
    assert.equal(otp.notifications.length, 2);
    assert.ok(otp.notifications.every((n) => n.status === 'FAILED' && (n.errorMessage ?? '').length > 0));
    // Server tidak dapat dihubungi adalah kegagalan sementara: dijadwalkan 1 kali coba ulang
    assert.equal(scheduledRetries.length, 1, 'unreachable SMTP is retried once');
  });
});

// ===========================================================================
// 2b. Retrying failed emails (once, 30 seconds later, temporary failures only)
// ===========================================================================
describe('retrying failed notification emails', () => {
  beforeEach(async () => {
    await resetDb();
    scheduledRetries.length = 0;
  });

  /** Error dengan bentuk yang sama seperti dari Nodemailer */
  const smtpError = (message: string, extra: { responseCode?: number; code?: string }) => Object.assign(new Error(message), extra);
  const temporary = () => smtpError('421 4.4.2 Connection dropped due to timeout', { responseCode: 421, code: 'EENVELOPE' });
  const permanent = () => smtpError('550 5.1.1 Recipient address rejected: User unknown', { responseCode: 550, code: 'EENVELOPE' });

  /** Mailer palsu: `outcome(email)` mengembalikan error untuk menggagalkan, atau null untuk berhasil */
  function scriptedMailer(outcome: (email: string) => Error | null) {
    const calls: SendOtpEmailParams[] = [];
    const fn: SendOtpEmailFn = async (params) => {
      calls.push(params);
      const err = outcome(params.toEmail);
      if (err) throw err;
      return `<retry-${calls.length}@test.local>`;
    };
    return { fn, calls };
  }

  /**
   * Menerima OTP dengan hasil kirim pertama sesuai `first`, dan hasil coba ulang sesuai `retry`
   * (mailer yang sama dipakai untuk keduanya, seperti di aplikasi).
   */
  async function receiveOtp(first: (email: string) => Error | null, retry: (email: string) => Error | null = () => null) {
    const base = await seedBase();
    let isRetry = false;
    const mailer = scriptedMailer((email) => (isRetry ? retry(email) : first(email)));
    const otp = await processOtpLogic({
      storePhoneNumber: base.storeS.phoneNumber,
      senderName: 'Shopee',
      senderPhone: 'Shopee',
      receivedVia: 'WA',
      type: 'code',
      code: '482913',
      message: 'Kode verifikasi Shopee: 482913',
    }, mailer.fn);
    const firstCalls = mailer.calls.length;
    const rows = await prisma.otpNotification.findMany({ orderBy: { id: 'asc' } });
    const row = (email: string) => rows.find((r) => r.recipientEmail === email)!;
    /** Menjalankan coba ulang yang terjadwal (seperti timer 30 detik berjalan) */
    const runRetries = async () => {
      isRetry = true;
      for (const { run } of scheduledRetries.splice(0)) await run();
    };
    return { ...base, otp, mailer, firstCalls, rows, alice: row('alice@test.local'), bob: row('bob@test.local'), runRetries };
  }

  const reload = (id: number) => prisma.otpNotification.findUniqueOrThrow({ where: { id } });

  test('classifies temporary vs permanent failures', () => {
    for (const code of [421, 450, 451, 452, 454]) assert.equal(isTemporaryEmailError(smtpError('x', { responseCode: code })), true, String(code));
    for (const code of [535, 550, 552, 553, 554]) assert.equal(isTemporaryEmailError(smtpError('x', { responseCode: code })), false, String(code));
    // Bentuk error Nodemailer saat server tidak dapat dihubungi
    assert.equal(isTemporaryEmailError(smtpError('connect ECONNREFUSED 10.0.0.1:587', { code: 'ESOCKET' })), true);
    assert.equal(isTemporaryEmailError(smtpError('getaddrinfo ENOTFOUND smtp.example', { code: 'EDNS' })), true);
    assert.equal(isTemporaryEmailError(smtpError('Greeting never received', { code: 'ETIMEDOUT' })), true);
    // Login SMTP ditolak: mencoba lagi tidak membantu dan dapat mengunci akun
    assert.equal(isTemporaryEmailError(smtpError('Invalid login: 535 Authentication failed', { code: 'EAUTH', responseCode: 535 })), false);
    assert.equal(isTemporaryEmailError(new Error('something else')), false);
    assert.equal(isTemporaryEmailError('boom'), false);
  });

  test('a temporary failure is retried once, 30 seconds later; a permanent one is not retried', async () => {
    const { mailer, firstCalls, runRetries } = await receiveOtp((email) => (email.startsWith('alice') ? temporary() : permanent()));

    assert.equal(scheduledRetries.length, 1, 'one retry is scheduled');
    assert.equal(scheduledRetries[0]!.delayMs, EMAIL_RETRY_DELAY_MS);
    assert.equal(EMAIL_RETRY_DELAY_MS, 30_000);

    await runRetries();
    assert.deepEqual(mailer.calls.slice(firstCalls).map((c) => c.toEmail), ['alice@test.local'], 'only the temporary failure is resent');
  });

  test('a successful retry updates the same log row to SENT, with no extra data or rows', async () => {
    const { alice, rows, mailer, firstCalls, runRetries } = await receiveOtp(() => temporary());
    assert.equal(alice.status, 'FAILED');

    await runRetries();
    const resent = mailer.calls.slice(firstCalls);
    assert.deepEqual(resent.map((c) => c.toEmail).sort(), ['alice@test.local', 'bob@test.local']);
    assert.ok(resent.every((c) => c.otp === '482913' && c.messageBody === 'Kode verifikasi Shopee: 482913'), 'same code and message');

    const a = await reload(alice.id);
    assert.equal(a.status, 'SENT');
    assert.equal(a.errorMessage, null);
    assert.ok(a.smtpMessageId);
    assert.ok(a.sentAt >= alice.sentAt, 'sentAt is the time the email was actually sent');
    assert.deepEqual(Object.keys(a).sort(), ['errorMessage', 'id', 'otpId', 'recipientEmail', 'recipientName', 'sentAt', 'smtpMessageId', 'status', 'userId'], 'no attempt-count columns');
    assert.equal(await prisma.otpNotification.count(), rows.length, 'no new rows');
  });

  test('if the retry fails too, it stays FAILED with the new reason and is not retried again', async () => {
    const { bob, mailer, firstCalls, runRetries } = await receiveOtp(
      () => temporary(),
      (email) => (email.startsWith('bob') ? smtpError('connect ECONNREFUSED 10.0.0.1:587', { code: 'ESOCKET' }) : null)
    );

    await runRetries();
    const b = await reload(bob.id);
    assert.equal(b.status, 'FAILED');
    assert.match(b.errorMessage ?? '', /ECONNREFUSED/, 'reason of the second failure');
    assert.equal(scheduledRetries.length, 0, 'no second retry');
    assert.equal(mailer.calls.length - firstCalls, 2, 'exactly one retry per recipient');
  });

  test('a retry that would run more than 2 minutes after the failure is cancelled', async () => {
    const { otp, alice } = await receiveOtp(() => temporary());
    const mailer = scriptedMailer(() => null);
    const input = {
      otpId: otp.id, storeId: otp.storeId, storePhoneNumber: '081100000001', receivedVia: 'WA', type: 'code',
      receivedDate: otp.receivedDate, senderName: 'Shopee', senderPhone: 'Shopee', code: '482913', message: null,
    };
    const recipient = [{ id: alice.userId!, name: 'Alice', email: 'alice@test.local' }];
    const failedAt = alice.sentAt.getTime();

    assert.deepEqual(await retryFailedEmails(input, recipient, failedAt, mailer.fn, failedAt + EMAIL_RETRY_WINDOW_MS + 1_000), { sent: 0, failed: 0 });
    assert.equal(mailer.calls.length, 0);
    assert.equal((await reload(alice.id)).status, 'FAILED');

    // Masih dalam 2 menit: tetap dikirim
    assert.deepEqual(await retryFailedEmails(input, recipient, failedAt, mailer.fn, failedAt + 110_000), { sent: 1, failed: 0 });
    assert.equal((await reload(alice.id)).status, 'SENT');
  });

  test('a fully successful send schedules no retry', async () => {
    await receiveOtp(() => null);
    assert.equal(scheduledRetries.length, 0);
  });
});

// ===========================================================================
// 3. Revealing an OTP
// ===========================================================================
describe('revealing an OTP', () => {
  beforeEach(resetDb);

  test('returns the decrypted code and message, marks it revealed and records who revealed it', async () => {
    const { alice, storeS, sender } = await seedBase();
    const otp = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(), code: '246810', message: 'Pesan 246810' });

    const res = await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } });

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.code, '246810');
    assert.equal(res.body.data.message, 'Pesan 246810');
    assert.equal(res.body.data.reveal.user.name, alice.name, 'response says who revealed it');
    assert.ok(res.body.data.reveal.revealedAt instanceof Date, 'response says when it was revealed');
    assert.equal((await prisma.otp.findUniqueOrThrow({ where: { id: otp.id } })).isRevealed, true);
    assert.equal((await prisma.otpReveal.findUniqueOrThrow({ where: { otpId: otp.id } })).userId, alice.id);
  });

  test('an OTP without a message reveals with message null', async () => {
    const { alice, storeS, sender } = await seedBase();
    const otp = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(), message: null });
    const res = await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.message, null);
  });

  test('revealing twice is rejected', async () => {
    const { alice, bob, storeS, sender } = await seedBase();
    const otp = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date() });
    await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } });
    const second = await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: bob.id } });
    assert.equal(second.statusCode, 400);
    assert.equal((await prisma.otpReveal.findUniqueOrThrow({ where: { otpId: otp.id } })).userId, alice.id);
  });

  test('a purged OTP returns 410 and is NOT marked as revealed', async () => {
    const { alice, storeS, sender } = await seedBase();
    const otp = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(Date.now() - 10 * DAY), purgedAt: new Date() });

    const res = await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } });

    assert.equal(res.statusCode, 410);
    assert.equal(res.body.code, 'OTP_CONTENT_PURGED');
    assert.equal((await prisma.otp.findUniqueOrThrow({ where: { id: otp.id } })).isRevealed, false);
    assert.equal(await prisma.otpReveal.count(), 0);
  });

  test('an OTP whose content row is missing (without a purge timestamp) also returns 410', async () => {
    const { alice, storeS, sender } = await seedBase();
    const otp = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date() });
    await prisma.otpContent.delete({ where: { otpId: otp.id } });

    const res = await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } });
    assert.equal(res.statusCode, 410);
    assert.equal(await prisma.otpReveal.count(), 0);
  });

  test('two users revealing at the same time: exactly one succeeds', async () => {
    const { alice, bob, storeS, sender } = await seedBase();
    const otp = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date() });

    const results = await Promise.all([
      call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } }),
      call(revealOTP, { params: { id: String(otp.id) }, body: { userId: bob.id } }),
    ]);

    assert.deepEqual(results.map((r) => r.statusCode).sort(), [200, 400]);
    assert.equal(await prisma.otpReveal.count({ where: { otpId: otp.id } }), 1);
  });

  test('invalid id → 400, unknown id → 404, missing user → 401', async () => {
    const { alice } = await seedBase();
    assert.equal((await call(revealOTP, { params: { id: 'abc' }, body: { userId: alice.id } })).statusCode, 400);
    assert.equal((await call(revealOTP, { params: { id: '-3' }, body: { userId: alice.id } })).statusCode, 400);
    assert.equal((await call(revealOTP, { params: { id: '999999' }, body: { userId: alice.id } })).statusCode, 404);
    assert.equal((await call(revealOTP, { params: { id: '1' }, body: {} })).statusCode, 401);
  });
});

// ===========================================================================
// 4. Dashboard list and admin OTP History
// ===========================================================================
describe('OTP lists', () => {
  beforeEach(resetDb);

  async function seedLists() {
    const base = await seedBase();
    const { alice, storeS, sender } = base;
    const now = Date.now();
    const hidden = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 1 * 60_000), code: '111111' });
    const revealed = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 2 * 60_000), code: '222222', message: 'Pesan 222222' });
    await call(revealOTP, { params: { id: String(revealed.id) }, body: { userId: alice.id } });
    const archived = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 20 * DAY), purgedAt: new Date(now - 13 * DAY) });
    await prisma.otpNotification.createMany({
      data: [
        { otpId: archived.id, userId: alice.id, recipientName: 'Alice', recipientEmail: 'alice@test.local', status: 'SENT', smtpMessageId: '<a@x>' },
        { otpId: archived.id, userId: null, recipientName: 'Old Staff', recipientEmail: 'old@test.local', status: 'FAILED', errorMessage: 'rejected' },
      ],
    });
    return { ...base, hidden, revealed, archived };
  }

  test('dashboard: hidden, revealed and archived OTPs are shaped correctly and never expose ciphertext', async () => {
    const { alice, hidden, revealed, archived } = await seedLists();

    const res = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: { page: '1', limit: '10' } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.totalItems, 3);
    const byId = new Map<number, any>(res.body.data.map((o: any) => [o.id, o]));

    const h = byId.get(hidden.id);
    assert.equal(h.storePhoneNumber, '081100000001', 'receiving number is included for the detail popup');
    assert.equal(h.code, null);
    assert.equal(h.message, null);
    assert.equal(h.hasMessage, true);
    assert.equal(h.contentPurgedAt, null);

    const r = byId.get(revealed.id);
    assert.equal(r.code, '222222');
    assert.equal(r.message, 'Pesan 222222');
    assert.equal(r.reveal.user.name, 'Alice');

    const a = byId.get(archived.id);
    assert.equal(a.code, null);
    assert.equal(a.hasMessage, false);
    assert.ok(a.contentPurgedAt);
    assert.deepEqual(a.notifications.map((n: any) => [n.recipientName, n.status, n.errorMessage]), [
      ['Alice', 'SENT', null],
      ['Old Staff', 'FAILED', 'rejected'],
    ]);
    assert.equal('smtpMessageId' in a.notifications[0], false, 'internal SMTP id is not sent to the browser');

    const json = JSON.stringify(res.body);
    for (const forbidden of ['codeNonce', 'codeAuthTag', 'messageNonce', 'messageAuthTag', '111111', '"content"']) {
      assert.equal(json.includes(forbidden), false, `response must not contain ${forbidden}`);
    }
  });

  test('dashboard content status filter: active, archived, or all', async () => {
    const { alice, hidden, revealed, archived } = await seedLists();
    const ids = async (contentStatus?: string) => {
      const res = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: contentStatus ? { contentStatus } : {} });
      return { total: res.body.totalItems, ids: res.body.data.map((o: any) => o.id).sort() };
    };
    assert.deepEqual(await ids('active'), { total: 2, ids: [hidden.id, revealed.id].sort() });
    assert.deepEqual(await ids('archived'), { total: 1, ids: [archived.id] });
    assert.equal((await ids()).total, 3, 'no filter = all');
    assert.equal((await ids('something-else')).total, 3, 'unknown value = all');
  });

  test('date filters use WIB calendar days (dashboard, its export, and OTP History)', async () => {
    const { alice, storeS, sender } = await seedBase();
    // 14 Des 00:30 WIB (13 Des UTC), 14 Des 23:30 WIB, dan 15 Des 00:30 WIB (masih 14 Des UTC)
    const earlyMorning = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-12-13T17:30:00Z') });
    const lateNight = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-12-14T16:30:00Z') });
    const nextDay = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-12-14T17:30:00Z') });
    const oneDay = { startDate: '2026-12-14', endDate: '2026-12-14' };
    const sorted = (rows: any[]) => rows.map((o) => o.id).sort();
    const expected = [earlyMorning.id, lateNight.id].sort();

    const list = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: { ...oneDay, limit: '50' } });
    assert.deepEqual(sorted(list.body.data), expected, 'dashboard: 14 Dec WIB = 00:00-23:59 WIB');

    const exported = await call(exportUserOTPs, { params: { id: String(alice.id) }, query: oneDay });
    assert.deepEqual(sorted(exported.body.data), expected, 'export follows the same WIB days');

    const history = await call(getOTPHistories, { query: { receivedStartDate: '2026-12-14', receivedEndDate: '2026-12-14', limit: '50' } });
    assert.deepEqual(sorted(history.body.data), expected, 'OTP History uses WIB days too');
    assert.ok(!sorted(history.body.data).includes(nextDay.id));

    // Tanggal tidak valid diabaikan (tidak membuat error 500)
    const invalid = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: { startDate: 'not-a-date' } });
    assert.equal(invalid.statusCode, 200);
    assert.equal(invalid.body.totalItems, 3);
  });

  test('dashboard search matches store/sender names but not the (encrypted) code', async () => {
    const { alice } = await seedLists();
    const bySender = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: { search: 'Shop' } });
    assert.equal(bySender.body.totalItems, 3);
    const byCode = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: { search: '111111' } });
    assert.equal(byCode.body.totalItems, 0);
  });

  test('OTP History content status filter: active, archived, or all', async () => {
    const { hidden, revealed, archived } = await seedLists();
    const ids = async (contentStatus?: string) => {
      const res = await call(getOTPHistories, { query: contentStatus ? { contentStatus } : {} });
      return { total: res.body.totalItems, ids: res.body.data.map((o: any) => o.id).sort() };
    };
    assert.deepEqual(await ids('active'), { total: 2, ids: [hidden.id, revealed.id].sort() });
    assert.deepEqual(await ids('archived'), { total: 1, ids: [archived.id] });
    assert.equal((await ids()).total, 3, 'no filter = all');
  });

  test('OTP History includes the purge date and email log, but no content', async () => {
    const { archived, hidden } = await seedLists();
    const res = await call(getOTPHistories, { query: { page: '1', limit: '10' } });
    assert.equal(res.statusCode, 200);
    const a = res.body.data.find((o: any) => o.id === archived.id);
    assert.ok(a.contentPurgedAt);
    assert.equal(a.notifications.length, 2);
    const h = res.body.data.find((o: any) => o.id === hidden.id);
    assert.equal(h.contentPurgedAt, null);
    assert.deepEqual(h.notifications, []);
    const json = JSON.stringify(res.body);
    // No content keys (note: "type":"code" is the OTP type, not its content)
    for (const forbidden of ['"code":', '"message":', 'Nonce', 'AuthTag', '"content"']) {
      assert.equal(json.includes(forbidden), false, `response must not contain ${forbidden}`);
    }
  });
});

// ===========================================================================
// 5. Settings API
// ===========================================================================
describe('Excel export of the dashboard OTP list', () => {
  beforeEach(resetDb);

  async function seedExport() {
    const base = await seedBase();
    const { alice, storeS, storeT, sender } = base;
    const now = Date.now();
    const hidden = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 1 * 60_000), code: '012345', message: 'Kode 012345' });
    const revealed = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 2 * 60_000), code: '022222', message: 'Kode 022222' });
    await call(revealOTP, { params: { id: String(revealed.id) }, body: { userId: alice.id } });
    // Direveal lalu kontennya dihapus oleh retensi
    const revealedThenPurged = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 3 * 60_000), code: '033333', message: 'Kode 033333' });
    await call(revealOTP, { params: { id: String(revealedThenPurged.id) }, body: { userId: alice.id } });
    await prisma.$transaction([
      prisma.otpContent.delete({ where: { otpId: revealedThenPurged.id } }),
      prisma.otp.update({ where: { id: revealedThenPurged.id }, data: { contentPurgedAt: new Date() } }),
    ]);
    // OTP store lain yang tidak menjadi tanggung jawab Alice
    const otherStore = await createOtp({ storeId: storeT.id, senderId: sender.id, receivedDate: new Date(now - 4 * 60_000), code: '044444' });
    return { ...base, hidden, revealed, revealedThenPurged, otherStore };
  }

  const exportFor = (userId: number, query: Record<string, string> = {}, handler = exportUserOTPs) =>
    call(handler, { params: { id: String(userId) }, query });

  test('exports every matching OTP (not just one page), newest first, only from the user\'s stores', async () => {
    const { alice, hidden, revealed, revealedThenPurged, otherStore } = await seedExport();
    const res = await exportFor(alice.id, { page: '1', limit: '1' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data.map((o: any) => o.id), [hidden.id, revealed.id, revealedThenPurged.id], 'page/limit are ignored; sorted newest first');
    assert.equal(res.body.totalItems, 3);
    assert.equal(res.body.exportedItems, 3);
    assert.equal(res.body.truncated, false);
    assert.ok(!res.body.data.some((o: any) => o.id === otherStore.id), 'other stores are never exported');
  });

  test('only revealed, not-purged OTPs carry their code and message', async () => {
    const { alice, hidden, revealed, revealedThenPurged } = await seedExport();
    const byId = new Map<number, any>((await exportFor(alice.id)).body.data.map((o: any) => [o.id, o]));

    const h = byId.get(hidden.id);
    assert.equal(h.code, null, 'unrevealed code is never exported');
    assert.equal(h.message, null, 'unrevealed message is never exported');
    assert.equal(h.hasMessage, true);

    const r = byId.get(revealed.id);
    assert.equal(r.code, '022222', 'leading zero kept');
    assert.equal(r.message, 'Kode 022222');
    assert.equal(r.reveal.user.name, 'Alice');
    assert.equal(r.reveal.user.email, 'alice@test.local', 'revealer email is included for traceback');

    const p = byId.get(revealedThenPurged.id);
    assert.equal(p.code, null);
    assert.equal(p.message, null);
    assert.ok(p.contentPurgedAt);
    assert.equal(p.reveal.user.name, 'Alice', 'who revealed it is kept after the purge');

    const json = JSON.stringify(byId.get(hidden.id));
    for (const forbidden of ['012345', 'Nonce', 'AuthTag', '"content"']) {
      assert.equal(json.includes(forbidden), false, `export must not contain ${forbidden}`);
    }
  });

  test('follows the same filters as the list: content status, search and sort', async () => {
    const { alice, hidden, revealed, revealedThenPurged } = await seedExport();
    const ids = async (query: Record<string, string>) => (await exportFor(alice.id, query)).body.data.map((o: any) => o.id);

    assert.deepEqual(await ids({ contentStatus: 'active' }), [hidden.id, revealed.id]);
    assert.deepEqual(await ids({ contentStatus: 'archived' }), [revealedThenPurged.id]);
    assert.deepEqual(await ids({ sort: 'asc' }), [revealedThenPurged.id, revealed.id, hidden.id]);
    assert.deepEqual(await ids({ search: 'no such store' }), []);

    // Hasil ekspor sama persis dengan gabungan semua halaman daftar
    const list = await call(getPaginatedOTPs, { params: { id: String(alice.id) }, query: { contentStatus: 'active', page: '1', limit: '100' } });
    assert.deepEqual(await ids({ contentStatus: 'active' }), list.body.data.map((o: any) => o.id));
  });

  test('stops at the row limit and reports that the export was cut short', async () => {
    const { alice, hidden, revealed } = await seedExport();
    const res = await exportFor(alice.id, {}, createExportUserOTPs(2));
    assert.deepEqual(res.body.data.map((o: any) => o.id), [hidden.id, revealed.id]);
    assert.equal(res.body.totalItems, 3);
    assert.equal(res.body.exportedItems, 2);
    assert.equal(res.body.truncated, true);
  });

  test('a user without stores gets an empty export; an invalid user id is rejected', async () => {
    const { carol } = await seedBase();
    await prisma.userResponsibility.deleteMany({ where: { userId: carol.id } });
    const empty = await exportFor(carol.id);
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(empty.body, { data: [], totalItems: 0, exportedItems: 0, truncated: false });
    assert.equal((await call(exportUserOTPs, { params: { id: 'abc' }, query: {} })).statusCode, 400);
  });
});

describe('Excel export of OTP History (admin)', () => {
  beforeEach(resetDb);

  async function seedHistory() {
    const base = await seedBase();
    const { alice, bob, storeS, storeT, sender } = base;
    const now = Date.now();
    // Belum direveal (Store S)
    const hidden = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 1 * 60_000), code: '012345', message: 'Kode 012345' });
    // Direveal oleh Bob (Store T, lewat SMS)
    const bySms = await createOtp({ storeId: storeT.id, senderId: sender.id, receivedDate: new Date(now - 2 * 60_000), code: '022222', message: 'Kode 022222' });
    await prisma.otp.update({ where: { id: bySms.id }, data: { receivedVia: 'SMS' } });
    await call(revealOTP, { params: { id: String(bySms.id) }, body: { userId: bob.id } });
    // Direveal oleh Alice lalu kontennya dihapus oleh retensi (Store S)
    const purged = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now - 3 * 60_000), code: '033333', message: 'Kode 033333' });
    await call(revealOTP, { params: { id: String(purged.id) }, body: { userId: alice.id } });
    await prisma.$transaction([
      prisma.otpContent.delete({ where: { otpId: purged.id } }),
      prisma.otp.update({ where: { id: purged.id }, data: { contentPurgedAt: new Date() } }),
    ]);
    // Log email untuk OTP yang belum direveal
    await prisma.otpNotification.createMany({
      data: [
        { otpId: hidden.id, userId: alice.id, recipientName: 'Alice', recipientEmail: 'alice@test.local', status: 'SENT', sentAt: new Date() },
        { otpId: hidden.id, userId: bob.id, recipientName: 'Bob', recipientEmail: 'bob@test.local', status: 'FAILED', errorMessage: 'Mailbox unavailable', sentAt: new Date() },
      ],
    });
    return { ...base, hidden, bySms, purged };
  }

  const exportHistory = (query: Record<string, string> = {}, handler = exportOTPHistories) => call(handler, { query });
  const ids = async (query: Record<string, string>) => (await exportHistory(query)).body.data.map((o: any) => o.id);

  test('exports every matching OTP from every store (not just one page), with traceback details', async () => {
    const { hidden, bySms, purged } = await seedHistory();
    const res = await exportHistory({ page: '1', limit: '1' });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data.map((o: any) => o.id), [hidden.id, bySms.id, purged.id], 'page/limit are ignored; newest first');
    assert.equal(res.body.totalItems, 3);
    assert.equal(res.body.exportedItems, 3);
    assert.equal(res.body.truncated, false);

    const byId = new Map<number, any>(res.body.data.map((o: any) => [o.id, o]));
    assert.equal(byId.get(bySms.id).store.phoneNumber, '081100000002', 'receiving number is included');
    assert.equal(byId.get(bySms.id).reveal.user.email, 'bob@test.local', 'who revealed it is included');
    assert.equal(byId.get(purged.id).reveal.user.name, 'Alice', 'kept after the content purge');
    assert.ok(byId.get(purged.id).contentPurgedAt);
    assert.deepEqual(
      byId.get(hidden.id).notifications.map((n: any) => [n.recipientEmail, n.status, n.errorMessage]),
      [['alice@test.local', 'SENT', null], ['bob@test.local', 'FAILED', 'Mailbox unavailable']],
      'email log is included'
    );
  });

  test('never contains an OTP code or message, revealed or not', async () => {
    await seedHistory();
    const json = JSON.stringify((await exportHistory()).body);
    for (const forbidden of ['012345', '022222', '033333', 'Kode ', '"code":', '"message":', '"content"', 'Nonce', 'AuthTag', 'hasMessage']) {
      assert.equal(json.includes(forbidden), false, `export must not contain ${forbidden}`);
    }
  });

  test('follows the same search, filters and sorting as the OTP History list', async () => {
    const { hidden, bySms, purged } = await seedHistory();
    const todayWib = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

    assert.deepEqual(await ids({ contentStatus: 'active' }), [hidden.id, bySms.id]);
    assert.deepEqual(await ids({ contentStatus: 'archived' }), [purged.id]);
    assert.deepEqual(await ids({ receivedVia: 'SMS' }), [bySms.id]);
    assert.deepEqual(await ids({ search: 'bob@test' }), [bySms.id], 'search matches the revealer email');
    assert.deepEqual(await ids({ search: 'Store T' }), [bySms.id]);
    assert.deepEqual(await ids({ revealStartDate: todayWib, revealEndDate: todayWib }), [bySms.id, purged.id]);
    assert.deepEqual(await ids({ sortOrder: 'asc' }), [purged.id, bySms.id, hidden.id]);
    assert.deepEqual(await ids({ sortBy: 'store', sortOrder: 'desc' }).then((r) => r[0]), bySms.id, 'Store T first');

    // Hasil ekspor sama persis dengan gabungan semua halaman daftar, untuk kombinasi filter apa pun
    for (const query of [{}, { contentStatus: 'active' }, { sortBy: 'store', sortOrder: 'asc' }, { search: 'Shopee', sortOrder: 'asc' }]) {
      const list = await call(getOTPHistories, { query: { ...query, page: '1', limit: '100' } });
      assert.deepEqual(await ids(query), list.body.data.map((o: any) => o.id), JSON.stringify(query));
    }
  });

  test('stops at the row limit and reports that the export was cut short', async () => {
    const { hidden, bySms } = await seedHistory();
    const res = await exportHistory({}, createExportOTPHistories(2));
    assert.deepEqual(res.body.data.map((o: any) => o.id), [hidden.id, bySms.id]);
    assert.equal(res.body.totalItems, 3);
    assert.equal(res.body.exportedItems, 2);
    assert.equal(res.body.truncated, true);
  });
});

describe('settings API', () => {
  beforeEach(resetDb);

  test('GET returns defaults (7 days / 6 months) when no settings row exists', async () => {
    const res = await call(getSettings);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.otpContentRetentionDays, 7);
    assert.equal(res.body.otpHistoryRetentionMonths, 6);
  });

  test('PUT saves valid values, including numeric strings and boundaries', async () => {
    for (const [days, months] of [[14, 3], ['10', '2'], [27, 1], [90, 4]] as const) {
      const res = await call(updateSettings, { body: { otpContentRetentionDays: days, otpHistoryRetentionMonths: months } });
      assert.equal(res.statusCode, 200, `${days}/${months}`);
      const saved = await prisma.systemSetting.findUniqueOrThrow({ where: { id: 'default' } });
      assert.deepEqual([saved.otpContentRetentionDays, saved.otpHistoryRetentionMonths], [Number(days), Number(months)]);
    }
  });

  test('PUT rejects invalid input with 400 and leaves the saved settings unchanged', async () => {
    await setRetention(7, 6);
    const invalidBodies = [
      { otpContentRetentionDays: 0, otpHistoryRetentionMonths: 6 },
      { otpContentRetentionDays: 91, otpHistoryRetentionMonths: 6 },
      { otpContentRetentionDays: 7, otpHistoryRetentionMonths: 0 },
      { otpContentRetentionDays: 7, otpHistoryRetentionMonths: 25 },
      { otpContentRetentionDays: 28, otpHistoryRetentionMonths: 1 },
      { otpContentRetentionDays: 7.5, otpHistoryRetentionMonths: 6 },
      { otpContentRetentionDays: 'abc', otpHistoryRetentionMonths: 6 },
      { otpContentRetentionDays: '', otpHistoryRetentionMonths: 6 },
      { otpContentRetentionDays: true, otpHistoryRetentionMonths: 6 },
      { otpContentRetentionDays: 7 },
      { otpRetentionDays: 7 },
      {},
    ];
    for (const body of invalidBodies) {
      const res = await call(updateSettings, { body });
      assert.equal(res.statusCode, 400, JSON.stringify(body));
      assert.ok(res.body.message);
    }
    const saved = await prisma.systemSetting.findUniqueOrThrow({ where: { id: 'default' } });
    assert.deepEqual([saved.otpContentRetentionDays, saved.otpHistoryRetentionMonths], [7, 6]);
  });
});

// ===========================================================================
// 6. Content purge job (days)
// ===========================================================================
describe('content purge job', () => {
  beforeEach(resetDb);

  test('removes only content older than the retention; keeps the header, reveal and email log', async () => {
    const { alice, storeS, sender } = await seedBase();
    await setRetention(7, 6);
    const now = new Date('2026-12-14T00:00:00Z');

    const fresh = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now.getTime() - 3 * DAY) });
    const atCutoff = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now.getTime() - 7 * DAY) });
    const old = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now.getTime() - 8 * DAY), isRevealed: true });
    await prisma.otpReveal.create({ data: { otpId: old.id, userId: alice.id } });
    await prisma.otpNotification.create({ data: { otpId: old.id, userId: alice.id, recipientName: 'Alice', recipientEmail: 'alice@test.local', status: 'SENT' } });

    const result = await cleanup.purgeExpiredOtpContent(now);
    assert.equal(result.purged, 1);
    assert.equal(result.retentionDays, 7);

    const oldAfter = await prisma.otp.findUniqueOrThrow({ where: { id: old.id }, include: { content: true, reveal: true, notifications: true } });
    assert.equal(oldAfter.content, null);
    assert.equal(oldAfter.contentPurgedAt?.toISOString(), now.toISOString());
    assert.ok(oldAfter.reveal, 'reveal record kept');
    assert.equal(oldAfter.notifications.length, 1, 'email log kept');
    assert.equal(oldAfter.isRevealed, true);

    for (const kept of [fresh, atCutoff]) {
      const row = await prisma.otp.findUniqueOrThrow({ where: { id: kept.id }, include: { content: true } });
      assert.ok(row.content, `OTP ${kept.id} keeps its content`);
      assert.equal(row.contentPurgedAt, null);
    }
  });

  test('running again purges nothing and keeps the original purge time', async () => {
    const { storeS, sender } = await seedBase();
    await setRetention(7, 6);
    const first = new Date('2026-12-14T00:00:00Z');
    const old = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(first.getTime() - 30 * DAY) });

    assert.equal((await cleanup.purgeExpiredOtpContent(first)).purged, 1);
    assert.equal((await cleanup.purgeExpiredOtpContent(new Date(first.getTime() + DAY))).purged, 0);
    assert.equal((await prisma.otp.findUniqueOrThrow({ where: { id: old.id } })).contentPurgedAt?.toISOString(), first.toISOString());
  });

  test('handles more rows than one batch', async () => {
    const { storeS, sender } = await seedBase();
    await setRetention(7, 6);
    const now = new Date();
    const total = 1203;
    const enc = encrypt('555555');
    for (let start = 0; start < total; start += 400) {
      const count = Math.min(400, total - start);
      await prisma.otp.createMany({
        data: Array.from({ length: count }, () => ({
          storeId: storeS.id, senderId: sender.id, receivedVia: 'SMS', type: 'code', receivedDate: new Date(now.getTime() - 20 * DAY),
        })),
      });
    }
    const ids = (await prisma.otp.findMany({ select: { id: true } })).map((o) => o.id);
    await prisma.otpContent.createMany({ data: ids.map((otpId) => ({ otpId, code: enc.encrypted, codeNonce: enc.nonce, codeAuthTag: enc.authTag })) });

    const result = await cleanup.purgeExpiredOtpContent(now);
    assert.equal(result.purged, total);
    assert.equal(await prisma.otpContent.count(), 0);
    assert.equal(await prisma.otp.count({ where: { contentPurgedAt: null } }), 0);
    assert.equal(await prisma.otp.count(), total, 'headers are kept');
  });
});

// ===========================================================================
// 7. History delete job (months)
// ===========================================================================
describe('history delete job', () => {
  beforeEach(resetDb);

  test('deletes OTPs older than the retention together with content, reveal and email log', async () => {
    const { alice, storeS, sender } = await seedBase();
    await setRetention(7, 6);
    const now = new Date('2026-12-14T00:00:00Z');

    const recent = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-07-01T00:00:00Z'), purgedAt: new Date('2026-07-08T00:00:00Z') });
    const expired = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-06-01T00:00:00Z') });
    await prisma.otpReveal.create({ data: { otpId: expired.id, userId: alice.id } });
    await prisma.otpNotification.create({ data: { otpId: expired.id, userId: alice.id, recipientName: 'Alice', recipientEmail: 'alice@test.local', status: 'SENT' } });

    const result = await cleanup.deleteExpiredOtpHistory(now);
    assert.equal(result.deleted, 1);
    assert.equal(result.cutoff.toISOString(), '2026-06-14T00:00:00.000Z');

    assert.equal(await prisma.otp.count({ where: { id: expired.id } }), 0);
    assert.equal(await prisma.otpContent.count({ where: { otpId: expired.id } }), 0);
    assert.equal(await prisma.otpReveal.count({ where: { otpId: expired.id } }), 0);
    assert.equal(await prisma.otpNotification.count({ where: { otpId: expired.id } }), 0);
    assert.equal(await prisma.otp.count({ where: { id: recent.id } }), 1);
  });

  test('month-end: on 31 March with 1 month, the cutoff is 28 February at the same time', async () => {
    const { storeS, sender } = await seedBase();
    await setRetention(7, 1);
    const now = new Date('2026-03-31T12:00:00Z');
    const before = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-02-28T11:59:59Z') });
    const afterCutoff = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date('2026-02-28T12:00:01Z') });

    const result = await cleanup.deleteExpiredOtpHistory(now);
    assert.equal(result.cutoff.toISOString(), '2026-02-28T12:00:00.000Z');
    assert.equal(await prisma.otp.count({ where: { id: before.id } }), 0);
    assert.equal(await prisma.otp.count({ where: { id: afterCutoff.id } }), 1);
  });

  test('invalid settings in the database fall back to defaults instead of deleting recent data', async () => {
    const { storeS, sender } = await seedBase();
    await prisma.systemSetting.create({ data: { id: 'default', otpContentRetentionDays: 0, otpHistoryRetentionMonths: 0 } });
    const now = new Date();
    const yesterday = await createOtp({ storeId: storeS.id, senderId: sender.id, receivedDate: new Date(now.getTime() - DAY) });

    const history = await cleanup.deleteExpiredOtpHistory(now);
    const content = await cleanup.purgeExpiredOtpContent(now);
    assert.equal(history.retentionMonths, 6);
    assert.equal(content.retentionDays, 7);
    assert.equal(history.deleted, 0);
    assert.equal(content.purged, 0);
    assert.ok(await prisma.otpContent.findUnique({ where: { otpId: yesterday.id } }));
  });

  test('no settings row at all uses the defaults', async () => {
    const settings = await cleanup.getRetentionSettings();
    assert.deepEqual(settings, { otpContentRetentionDays: 7, otpHistoryRetentionMonths: 6 });
  });
});

// ===========================================================================
// 8. Cascades when users, stores or OTPs are deleted
// ===========================================================================
describe('cascades', () => {
  beforeEach(resetDb);

  test('deleting a user keeps their email log rows (userId set to null, name/email kept)', async () => {
    const { alice } = await seedBase();
    const otp = await processOtpLogic({ storePhoneNumber: '081100000001', code: '123123' }, stubMailer().fn);

    await prisma.user.delete({ where: { id: alice.id } });

    const logs = await prisma.otpNotification.findMany({ where: { otpId: otp.id }, orderBy: { recipientEmail: 'asc' } });
    assert.equal(logs.length, 2);
    assert.deepEqual([logs[0]!.userId, logs[0]!.recipientName, logs[0]!.recipientEmail], [null, 'Alice', 'alice@test.local']);
  });

  test('deleting a store removes its OTPs with their content, reveals and email logs', async () => {
    const { alice, storeS } = await seedBase();
    const otp = await processOtpLogic({ storePhoneNumber: storeS.phoneNumber, code: '321321' }, stubMailer().fn);
    await call(revealOTP, { params: { id: String(otp.id) }, body: { userId: alice.id } });

    await prisma.store.delete({ where: { id: storeS.id } });

    assert.equal(await prisma.otp.count(), 0);
    assert.equal(await prisma.otpContent.count(), 0);
    assert.equal(await prisma.otpReveal.count(), 0);
    assert.equal(await prisma.otpNotification.count(), 0);
  });

  test('a content row cannot exist without its OTP (foreign key)', async () => {
    const enc = encrypt('000000');
    await assert.rejects(
      prisma.otpContent.create({ data: { otpId: 987654, code: enc.encrypted, codeNonce: enc.nonce, codeAuthTag: enc.authTag } })
    );
  });
});

// ===========================================================================
// 9. Job scheduling
// ===========================================================================
describe('job scheduling', () => {
  test('registers the content purge at 00:00 and the history cleanup at 00:30 WIB, without overlap', () => {
    const registered: { expression: string; options: any }[] = [];
    const originalSchedule = cron.schedule;
    (cron as any).schedule = (expression: string, _fn: unknown, options: unknown) => {
      registered.push({ expression, options });
      return { stop() {}, destroy() {} };
    };
    try {
      cleanup.startOtpCleanupJobs();
    } finally {
      (cron as any).schedule = originalSchedule;
    }
    assert.deepEqual(registered.map((r) => [r.expression, r.options.name, r.options.noOverlap, r.options.timezone]), [
      ['0 0 * * *', 'otp-content-purge', true, 'Asia/Jakarta'],
      ['30 0 * * *', 'otp-history-cleanup', true, 'Asia/Jakarta'],
    ]);
  });
});
