/**
 * Demo data: OTP edge cases (content retention, archived OTPs, and email notification log).
 *
 * Adds a separate, clearly marked set of demo data next to existing data. Nothing else is
 * changed and no email is sent (rows are inserted directly).
 *
 *   npx tsx prisma/demo-edge-cases.ts            # (re)create the demo data
 *   npx tsx prisma/demo-edge-cases.ts --remove   # remove all demo data
 *
 * Demo markers (used for removal):
 *   - stores  : name starts with "[DEMO]"
 *   - users   : email ends with "@demo.local"
 *   - senders : phoneNumber starts with "DEMO-"
 *
 * To view: Mock Login as "Budi Santoso" (budi@demo.local, admin) -> Dashboard and OTP History.
 * Times are relative to when the script runs.
 */
import { prisma } from '../src/config/prisma.js';
import { encrypt } from '../src/jobs/EncryptionHandler.js';
import { subtractMonths } from '../src/jobs/OtpCleanup.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

type Status = 'SENT' | 'FAILED';

async function removeDemoData() {
  // Deleting the stores and senders cascades to their OTPs, content, reveals and email logs
  const stores = await prisma.store.deleteMany({ where: { name: { startsWith: '[DEMO]' } } });
  const senders = await prisma.sender.deleteMany({ where: { phoneNumber: { startsWith: 'DEMO-' } } });
  const users = await prisma.user.deleteMany({ where: { email: { endsWith: '@demo.local' } } });
  return { stores: stores.count, senders: senders.count, users: users.count };
}

async function createDemoData() {
  const now = Date.now();
  const ago = (ms: number) => new Date(now - ms);

  // ------------------------------------------------------------------ users
  const mkUser = (name: string, email: string, extra: { isAdmin?: boolean; isActive?: boolean } = {}) =>
    prisma.user.create({ data: { name, email, phoneNumber: '0899000000', ...extra } });

  const budi = await mkUser('Budi Santoso', 'budi@demo.local', { isAdmin: true });
  const sari = await mkUser('Sari Dewi', 'sari@demo.local');
  const andi = await mkUser('Andi Wijaya', 'andi@demo.local');
  const rina = await mkUser('Rina Putri', 'rina@demo.local');
  // Inactive: assigned to the store but never emailed
  const dedi = await mkUser('Dedi Kurniawan', 'dedi@demo.local', { isActive: false });

  // ----------------------------------------------------------------- stores
  const storeA = await prisma.store.create({ data: { name: '[DEMO] Toko Edge Case', phoneNumber: '089900000001' } });
  const storeB = await prisma.store.create({
    data: { name: '[DEMO] Toko Cabang Dengan Nama Yang Sangat Panjang Sekali Untuk Uji Tampilan', phoneNumber: '089900000002' },
  });
  await prisma.userResponsibility.createMany({
    data: [
      ...[budi, sari, andi, rina, dedi].map((u) => ({ userId: u.id, storeId: storeA.id })),
      { userId: budi.id, storeId: storeB.id },
    ],
  });

  // ---------------------------------------------------------------- senders
  const shopee = await prisma.sender.create({ data: { name: 'Shopee', phoneNumber: 'DEMO-SHOPEE' } });
  const tokopedia = await prisma.sender.create({ data: { name: 'Tokopedia', phoneNumber: 'DEMO-TOKOPEDIA' } });
  const bca = await prisma.sender.create({ data: { name: 'Bank BCA', phoneNumber: 'DEMO-BCA' } });
  const gojek = await prisma.sender.create({ data: { name: 'Gojek', phoneNumber: 'DEMO-GOJEK' } });

  // Email log recipients (snapshot of name & email at send time)
  const activeTeam = [budi, sari, andi, rina];
  const log = (
    recipients: { id: number | null; name: string; email: string }[],
    sentAt: Date,
    failures: Record<string, string> = {}
  ) =>
    recipients.map((r, i) => {
      const error = failures[r.email];
      const status: Status = error ? 'FAILED' : 'SENT';
      return {
        userId: r.id,
        recipientName: r.name,
        recipientEmail: r.email,
        status,
        errorMessage: error ? error.slice(0, 255) : null,
        smtpMessageId: error ? null : `<demo-${sentAt.getTime()}-${i}@demo.local>`,
        sentAt,
      };
    });
  const team = activeTeam.map((u) => ({ id: u.id, name: u.name, email: u.email }));

  interface DemoOtp {
    label: string;
    storeId: number;
    senderId: number;
    receivedVia: 'WA' | 'WA4B' | 'SMS';
    type: 'code' | 'link';
    receivedDate: Date;
    code: string;
    message: string | null;
    revealedBy?: { userId: number; after: number };
    /** Content already deleted by the retention job (archived) */
    purged?: boolean;
    /** Content row missing but not yet marked purged (as if the job ran while the page was open) */
    contentMissingNotMarked?: boolean;
    notifications: ReturnType<typeof log>;
  }

  const longError =
    '421 4.4.2 Connection dropped due to timeout while sending message data; the remote server closed the connection unexpectedly. ' +
    'Please retry later. Reference: DEMO-TRACE-7f3a9c21-55e1-4b0e-9d8f-2a6c1e0b4d77 (smtp.demo.local relay pool B, attempt 3 of 3, last response after 120s)';

  const sixMonthsAgo = subtractMonths(new Date(now), 6).getTime();

  const otps: DemoOtp[] = [
    {
      label: '1. Fresh, hidden, emailed to 4 people (shows "+2 more"); inactive Dedi not emailed',
      storeId: storeA.id, senderId: shopee.id, receivedVia: 'WA', type: 'code', receivedDate: ago(10 * MINUTE),
      code: '482913', message: 'Kode verifikasi Shopee Anda: 482913. JANGAN BERIKAN kode ini kepada siapa pun.',
      notifications: log(team, ago(10 * MINUTE - 5000)),
    },
    {
      label: '2. Link OTP with a very long URL, already revealed',
      storeId: storeA.id, senderId: tokopedia.id, receivedVia: 'WA4B', type: 'link', receivedDate: ago(1 * HOUR),
      code: 'https://accounts.tokopedia.com/otp/verify?token=9f2c4e1a7b3d5e8f0a1c2b3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f&redirect=https%3A%2F%2Fseller.tokopedia.com%2Fhome',
      message: 'Klik tautan berikut untuk masuk ke Tokopedia Seller: https://accounts.tokopedia.com/otp/verify?token=9f2c4e1a7b3d5e8f0a1c2b3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f&redirect=https%3A%2F%2Fseller.tokopedia.com%2Fhome. Tautan berlaku 5 menit.',
      revealedBy: { userId: sari.id, after: 3 * MINUTE },
      notifications: log(team, ago(1 * HOUR - 5000)),
    },
    {
      label: '3. No original message; one recipient address rejected',
      storeId: storeA.id, senderId: bca.id, receivedVia: 'SMS', type: 'code', receivedDate: ago(3 * HOUR),
      code: '771045', message: null,
      notifications: log(team, ago(3 * HOUR - 5000), {
        'rina@demo.local': '550 5.1.1 <rina@demo.local>: Recipient address rejected: User unknown in virtual mailbox table',
      }),
    },
    {
      label: '4. SMTP server down: every email failed',
      storeId: storeA.id, senderId: gojek.id, receivedVia: 'WA', type: 'code', receivedDate: ago(5 * HOUR),
      code: '3390', message: 'Kode OTP GoBiz kamu 3390. Jangan kasih tahu siapa pun, termasuk pihak Gojek.',
      notifications: log(team, ago(5 * HOUR - 5000), Object.fromEntries(
        team.map((r) => [r.email, 'connect ECONNREFUSED 10.20.30.40:587'])
      )),
    },
    {
      label: '5. Very long SMTP error (stored up to 255 characters)',
      storeId: storeA.id, senderId: shopee.id, receivedVia: 'WA4B', type: 'code', receivedDate: ago(8 * HOUR),
      code: '605218', message: 'Kode verifikasi Shopee Anda: 605218.',
      notifications: log(team, ago(8 * HOUR - 5000), { 'andi@demo.local': longError }),
    },
    {
      label: '6. Emailed to a user who was later deleted (log keeps name & email)',
      storeId: storeA.id, senderId: bca.id, receivedVia: 'SMS', type: 'code', receivedDate: ago(1 * DAY),
      code: '118822', message: 'BCA: Kode OTP Anda 118822. Berlaku 3 menit.',
      revealedBy: { userId: budi.id, after: 2 * MINUTE },
      notifications: log(
        [{ id: budi.id, name: budi.name, email: budi.email }, { id: null, name: 'Former Staff', email: 'former.staff@demo.local' }],
        ago(1 * DAY - 5000)
      ),
    },
    {
      label: '7. Content removed while the page is open: shows as hidden, clicking Show turns it into an archived card',
      storeId: storeA.id, senderId: tokopedia.id, receivedVia: 'WA', type: 'code', receivedDate: ago(2 * DAY),
      code: '904512', message: 'Kode verifikasi Tokopedia: 904512.',
      contentMissingNotMarked: true,
      notifications: log(team, ago(2 * DAY - 5000)),
    },
    {
      label: '8. Almost at the content limit (6 days 22 hours old): purged by the next midnight job',
      storeId: storeA.id, senderId: gojek.id, receivedVia: 'WA', type: 'code', receivedDate: ago(6 * DAY + 22 * HOUR),
      code: '5521', message: 'Kode OTP GoBiz kamu 5521.',
      notifications: log(team, ago(6 * DAY + 22 * HOUR - 5000)),
    },
    {
      label: '9. Archived, revealed before the content was purged',
      storeId: storeA.id, senderId: shopee.id, receivedVia: 'WA', type: 'code', receivedDate: ago(9 * DAY),
      code: '310774', message: 'Kode verifikasi Shopee Anda: 310774.',
      revealedBy: { userId: andi.id, after: 4 * MINUTE }, purged: true,
      notifications: log(team, ago(9 * DAY - 5000)),
    },
    {
      label: '10. Archived, never revealed, one email failed',
      storeId: storeA.id, senderId: bca.id, receivedVia: 'SMS', type: 'code', receivedDate: ago(12 * DAY),
      code: '665100', message: 'BCA: Kode OTP Anda 665100.', purged: true,
      notifications: log(team, ago(12 * DAY - 5000), { 'sari@demo.local': '452 4.2.2 Mailbox full' }),
    },
    {
      label: '11. Archived, no email record (received before email logging started)',
      storeId: storeA.id, senderId: tokopedia.id, receivedVia: 'WA4B', type: 'link', receivedDate: ago(20 * DAY),
      code: 'https://tokopedia.link/otp/legacy', message: 'Masuk dengan tautan: https://tokopedia.link/otp/legacy', purged: true,
      notifications: [],
    },
    {
      label: '12. Archived link OTP, 2 months old, revealed',
      storeId: storeA.id, senderId: tokopedia.id, receivedVia: 'WA', type: 'link', receivedDate: ago(61 * DAY),
      code: 'https://tokopedia.link/otp/abc123', message: 'Masuk dengan tautan: https://tokopedia.link/otp/abc123',
      revealedBy: { userId: rina.id, after: 1 * MINUTE }, purged: true,
      notifications: log(team, ago(61 * DAY - 5000)),
    },
    {
      label: '13. Almost at the history limit (6 months minus 5 days): fully deleted in ~5 days',
      storeId: storeA.id, senderId: gojek.id, receivedVia: 'SMS', type: 'code', receivedDate: new Date(sixMonthsAgo + 5 * DAY),
      code: '1203', message: 'Kode OTP GoBiz kamu 1203.', purged: true,
      notifications: log(team, new Date(sixMonthsAgo + 5 * DAY + 5000)),
    },
    {
      label: '14. Store with a very long name (only Budi assigned), hidden',
      storeId: storeB.id, senderId: shopee.id, receivedVia: 'WA', type: 'code', receivedDate: ago(30 * MINUTE),
      code: '842001', message: 'Kode verifikasi Shopee Anda: 842001.',
      notifications: log([{ id: budi.id, name: budi.name, email: budi.email }], ago(30 * MINUTE - 5000)),
    },
  ];

  for (const o of otps) {
    const keepContent = !o.purged && !o.contentMissingNotMarked;
    const code = encrypt(o.code);
    const message = o.message ? encrypt(o.message) : null;

    await prisma.otp.create({
      data: {
        storeId: o.storeId,
        senderId: o.senderId,
        receivedVia: o.receivedVia,
        type: o.type,
        receivedDate: o.receivedDate,
        isRevealed: Boolean(o.revealedBy),
        // Purged at the first midnight job after 7 days
        contentPurgedAt: o.purged ? new Date(o.receivedDate.getTime() + 7 * DAY) : null,
        ...(keepContent && {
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
        ...(o.revealedBy && {
          reveal: {
            create: {
              userId: o.revealedBy.userId,
              revealedAt: new Date(o.receivedDate.getTime() + o.revealedBy.after),
            },
          },
        }),
        notifications: { create: o.notifications },
      },
    });
    console.log(`  + ${o.label}`);
  }

  return otps.length;
}

async function main() {
  const removed = await removeDemoData();
  if (process.argv.includes('--remove')) {
    console.log(`Demo data removed (stores: ${removed.stores}, senders: ${removed.senders}, users: ${removed.users}).`);
    return;
  }
  console.log('Creating OTP edge-case demo data...');
  const count = await createDemoData();
  console.log(`Done: ${count} demo OTPs. Log in as "Budi Santoso" (budi@demo.local) to view them.`);
}

main()
  .catch((e) => {
    console.error('Demo data failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
