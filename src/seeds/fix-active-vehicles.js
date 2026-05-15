/**
 * Fix "Still Parked" vehicles — create ACTIVE reservations for vehicle logs
 * that have no exit time, so they appear in the Bookings tab for checkout.
 * 
 * Run: node src/seeds/fix-active-vehicles.js
 */
const { PrismaClient } = require('@prisma/client');
const QRCode = require('qrcode');
const prisma = new PrismaClient();

async function fix() {
  console.log('🔧 Fixing "Still Parked" vehicles — creating ACTIVE reservations...\n');

  // Find vehicle logs that have no exit time (still parked)
  const activeLogs = await prisma.vehicleLog.findMany({
    where: { exitTime: null },
    include: { zone: true }
  });

  console.log(`   Found ${activeLogs.length} vehicles still parked\n`);

  // Get a default user for logs that don't have userId
  const defaultUser = await prisma.user.findFirst({ where: { role: 'USER' } });
  if (!defaultUser) {
    console.error('❌ No USER found in database');
    return;
  }

  let created = 0;
  let skipped = 0;

  for (const log of activeLogs) {
    // Check if a reservation already exists for this vehicle + zone combo
    const existing = await prisma.reservation.findFirst({
      where: {
        vehicleNumber: log.vehicleNumber,
        status: 'ACTIVE'
      }
    });

    if (existing) {
      skipped++;
      continue;
    }

    // Find the OCCUPIED slot for this vehicle in this zone
    const slot = await prisma.parkingSlot.findFirst({
      where: { zoneId: log.zoneId, status: 'OCCUPIED' }
    });

    if (!slot) {
      // Try to find any available slot and mark it occupied
      const availSlot = await prisma.parkingSlot.findFirst({
        where: { zoneId: log.zoneId, status: 'AVAILABLE' }
      });
      if (!availSlot) {
        console.log(`   ⏩ No slots available in zone ${log.zone.name} for ${log.vehicleNumber}`);
        skipped++;
        continue;
      }

      await prisma.parkingSlot.update({
        where: { id: availSlot.id },
        data: { status: 'OCCUPIED' }
      });

      // Create reservation with this slot
      await createReservation(log, availSlot, defaultUser);
      created++;
    } else {
      // Check if this slot already has an active reservation
      const slotReservation = await prisma.reservation.findFirst({
        where: { slotId: slot.id, status: 'ACTIVE' }
      });

      if (slotReservation) {
        // This slot is already taken by another reservation, find a different one
        const altSlot = await prisma.parkingSlot.findFirst({
          where: { zoneId: log.zoneId, status: 'AVAILABLE' }
        });
        if (!altSlot) {
          skipped++;
          continue;
        }
        await prisma.parkingSlot.update({
          where: { id: altSlot.id },
          data: { status: 'OCCUPIED' }
        });
        await createReservation(log, altSlot, defaultUser);
      } else {
        await createReservation(log, slot, defaultUser);
      }
      created++;
    }
  }

  console.log(`\n✅ Created ${created} ACTIVE reservations`);
  console.log(`⏩ Skipped ${skipped} (already had reservations or no slots)`);

  await prisma.$disconnect();
}

async function createReservation(log, slot, defaultUser) {
  const userId = log.userId || defaultUser.id;
  const startTime = log.entryTime;
  const endTime = new Date(startTime.getTime() + 8 * 60 * 60 * 1000); // 8 hours booking

  // Get a pricing rule for this zone
  const pricing = await prisma.pricingRule.findFirst({
    where: { zoneId: log.zoneId, isActive: true }
  });
  const hourlyRate = pricing?.baseRate || 40;
  const hours = Math.ceil((Date.now() - startTime.getTime()) / (1000 * 60 * 60));
  const totalAmount = hours * hourlyRate;

  // Generate QR
  const qrData = JSON.stringify({ vehicle: log.vehicleNumber, slot: slot.slotNumber });
  const qrCode = await QRCode.toDataURL(qrData);

  const reservation = await prisma.reservation.create({
    data: {
      userId,
      slotId: slot.id,
      vehicleNumber: log.vehicleNumber,
      vehicleType: log.vehicleType || 'Car',
      startTime,
      endTime,
      actualEntry: startTime,
      status: 'ACTIVE',
      qrCode,
      totalAmount
    }
  });

  console.log(`   ✅ ${log.vehicleNumber} → ${slot.slotNumber} (${log.zone.name}) — ₹${totalAmount}`);
}

fix().catch(e => { console.error('❌', e); process.exit(1); });
