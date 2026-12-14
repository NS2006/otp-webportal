import { encrypt } from '../src/jobs/EncryptionHandler.js';
import { prisma } from '../src/config/prisma.js';

async function main() {
  console.log('🌱 Starting database seeding...');

  // =====================================================================
  // 1. Clean up existing data (Optional, prevents duplicates on re-seed)
  // =====================================================================
  await prisma.otpNotification.deleteMany();
  await prisma.otpReveal.deleteMany();
  await prisma.otpContent.deleteMany();
  await prisma.otp.deleteMany();
  await prisma.userResponsibility.deleteMany();
  await prisma.user.deleteMany();
  await prisma.store.deleteMany();
  await prisma.sender.deleteMany();
  await prisma.systemSetting.deleteMany();

  // =====================================================================
  // 2. Create System Settings
  // =====================================================================
  await prisma.systemSetting.create({
    data: { id: 'default', otpContentRetentionDays: 7, otpHistoryRetentionMonths: 6 },
  });

  // =====================================================================
  // 3. Create Users
  // =====================================================================
  const admin = await prisma.user.create({
    data: { name: 'Admin Utama', email: 'admin@otp.com', phoneNumber: '081234567890', isAdmin: true },
  });
  const staff1 = await prisma.user.create({
    data: { name: 'Staff Jakarta', email: 'staff1@otp.com', phoneNumber: '081234567891', isAdmin: false },
  });
  const staff2 = await prisma.user.create({
    data: { name: 'Staff Bandung', email: 'staff2@otp.com', phoneNumber: '081234567892', isAdmin: false },
  });
  const users = [admin, staff1, staff2];

  // User yang di-assign ke tiap store (untuk contoh log email notifikasi)
  const recipientsByStore = new Map<number, typeof users>();

  // =====================================================================
  // 4. Create Stores
  // =====================================================================
  const storeA = await prisma.store.create({
    data: { name: 'Toko Jakarta Pusat', phoneNumber: '08111222333' },
  });
  const storeB = await prisma.store.create({
    data: { name: 'Toko Bandung Selatan', phoneNumber: '08222333444' },
  });
  const stores = [storeA, storeB];

  // =====================================================================
  // 5. Create User Responsibilities (Mapping Users to Stores)
  // =====================================================================
  await prisma.userResponsibility.createMany({
    data: [
      { userId: admin.id, storeId: storeA.id },
      { userId: admin.id, storeId: storeB.id },
      { userId: staff1.id, storeId: storeA.id },
      { userId: staff2.id, storeId: storeB.id },
    ],
  });

  recipientsByStore.set(storeA.id, [admin, staff1]);
  recipientsByStore.set(storeB.id, [admin, staff2]);

  // =====================================================================
  // 6. Create Senders
  // =====================================================================
  const senders = await Promise.all([
    prisma.sender.create({ data: { name: 'Google', phoneNumber: '14155552671' } }),
    prisma.sender.create({ data: { name: 'WhatsApp', phoneNumber: '15550000000' } }),
    prisma.sender.create({ data: { name: 'Bank BCA', phoneNumber: '62811111111' } }),
  ]);

  // =====================================================================
  // 7. Generate Dummy OTPs
  // =====================================================================
  const channels = ['WA', 'WA4B', 'SMS'];
  const types = ['code', 'link'];

  console.log('Generating OTPs with AES-256-GCM encryption...');

  // 20 OTP baru (konten masih ada) + 4 OTP lama (konten sudah di-purge / diarsipkan)
  const RECENT_OTPS = 20;
  const ARCHIVED_OTPS = 4;

  for (let i = 0; i < RECENT_OTPS + ARCHIVED_OTPS; i++) {
    const isArchived = i >= RECENT_OTPS;

    // Randomize basic fields
    const randomStore = stores[Math.floor(Math.random() * stores.length)]!;
    const randomSender = senders[Math.floor(Math.random() * senders.length)]!;
    const randomVia = channels[Math.floor(Math.random() * channels.length)]!;
    const randomType = types[Math.floor(Math.random() * types.length)]!;

    // Generate dates: OTP baru tersebar di 5 hari terakhir, OTP arsip berumur 10-60 hari
    const date = new Date();
    if (isArchived) {
      date.setDate(date.getDate() - (10 + Math.floor(Math.random() * 50)));
    } else {
      date.setHours(date.getHours() - Math.floor(Math.random() * 120));
    }

    // Generate Plaintext Code & Message
    const plainCode = randomType === 'code'
      ? Math.floor(100000 + Math.random() * 900000).toString() // e.g. "823910"
      : `https://verify.com/v/${crypto.randomUUID().slice(0, 8)}`; // e.g. "https://verify.com/v/a1b2c3d4"

    const plainMessage = `Ini adalah pesan OTP rahasia Anda: ${plainCode}. Jangan berikan kepada siapapun.`;

    // ENCRYPT THE DATA
    const encryptedCodeData = encrypt(plainCode);
    const encryptedMessageData = encrypt(plainMessage);

    // Randomize reveal status
    const isRevealed = Math.random() > 0.5;
    const randomUser = users[Math.floor(Math.random() * users.length)]!;

    // Contoh log email: semua penerima store terkirim, kecuali satu contoh gagal
    const recipients = recipientsByStore.get(randomStore.id) ?? [];
    const notifiedAt = new Date(date.getTime() + 1000 * 5);

    await prisma.otp.create({
      data: {
        receivedDate: date,
        receivedVia: randomVia,
        type: randomType,

        // Save encrypted Code & Message (OTP arsip tidak lagi memiliki konten)
        ...(isArchived
          ? { contentPurgedAt: new Date(date.getTime() + 1000 * 60 * 60 * 24 * 7) }
          : {
            content: {
              create: {
                code: encryptedCodeData.encrypted,
                codeNonce: encryptedCodeData.nonce,
                codeAuthTag: encryptedCodeData.authTag,

                message: encryptedMessageData.encrypted,
                messageNonce: encryptedMessageData.nonce,
                messageAuthTag: encryptedMessageData.authTag,
              },
            },
          }),

        storeId: randomStore.id,
        senderId: randomSender.id,

        isRevealed: isRevealed,

        notifications: {
          create: recipients.map((user, idx) => {
            const failed = i === 0 && idx === recipients.length - 1;
            return {
              userId: user.id,
              recipientName: user.name,
              recipientEmail: user.email,
              status: failed ? 'FAILED' : 'SENT',
              errorMessage: failed ? '550 5.1.1 Recipient address rejected (seed example)' : null,
              smtpMessageId: failed ? null : `<seed-${i}-${idx}@otp.local>`,
              sentAt: notifiedAt,
            };
          }),
        },

        // If it's revealed, magically create the relation too!
        ...(isRevealed && {
          reveal: {
            create: {
              userId: randomUser.id,
              revealedAt: new Date(date.getTime() + 1000 * 60 * 5) // Revealed 5 mins after received
            }
          }
        })
      },
    });
  }

  console.log('✅ Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });