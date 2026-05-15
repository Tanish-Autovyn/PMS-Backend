const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ log: ['error'] });

async function main() {
  // Get users
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  const manager = await prisma.user.findFirst({ where: { role: 'PARKING_MANAGER' } });
  const user = await prisma.user.findFirst({ where: { role: 'USER' } });

  if (!admin || !manager || !user) {
    console.error('❌ Users not found. Run the main seed first.');
    return;
  }

  const users = [admin, manager, user];

  // Get all zones with available slots
  const zones = await prisma.parkingZone.findMany({
    include: {
      parkingSlots: { where: { status: 'AVAILABLE' }, take: 5 },
      pricingRules: { where: { isActive: true }, take: 1 }
    }
  });

  if (zones.length === 0) {
    console.error('❌ No zones found.');
    return;
  }

  const vehicleNumbers = [
    'MH01AB1234', 'MH02CD5678', 'DL03EF9012', 'KA04GH3456',
    'TN05JK7890', 'TS06LM2345', 'WB07NP6789', 'GJ08QR0123',
    'RJ09ST4567', 'MP10UV8901', 'KL11WX2345', 'AP12YZ6789',
    'UP13AB0123', 'HR14CD4567', 'PB15EF8901', 'MH04GH1234',
    'DL07JK5678', 'KA09LM9012', 'TN12NP3456', 'TS15QR7890',
    'MH20ST2345', 'DL25UV6789', 'KA30WX0123', 'TN35YZ4567',
    'GJ40AB8901', 'RJ45CD2345', 'MP50EF6789', 'KL55GH0123',
    'AP60JK4567', 'UP65LM8901'
  ];

  const vehicleTypes = ['Car', 'SUV', 'Motorcycle', 'Electric Vehicle', 'Van', 'Truck'];
  const now = new Date();
  let reservationCount = 0;

  // Check existing reservations
  const existingCount = await prisma.reservation.count();
  if (existingCount > 5) {
    console.log(`⚠️  Already have ${existingCount} reservations. Skipping.`);
    return;
  }

  console.log('🔄 Creating sample reservations...\n');

  for (let i = 0; i < 30; i++) {
    const zone = zones[i % zones.length];
    const slots = zone.parkingSlots;
    if (slots.length === 0) continue;

    const slot = slots[i % slots.length];
    const userObj = users[i % users.length];
    const baseRate = zone.pricingRules?.[0]?.baseRate || 50;

    let startTime, endTime, status, actualEntry, actualExit;

    if (i < 5) {
      // ACTIVE reservations (currently parked)
      startTime = new Date(now.getTime() - (2 + i) * 3600000);
      endTime = new Date(now.getTime() + (2 + i) * 3600000);
      status = 'ACTIVE';
      actualEntry = new Date(startTime.getTime() + 5 * 60000);
      actualExit = null;
    } else if (i < 10) {
      // CONFIRMED reservations (upcoming)
      startTime = new Date(now.getTime() + (1 + i) * 3600000);
      endTime = new Date(startTime.getTime() + (2 + (i % 4)) * 3600000);
      status = 'CONFIRMED';
      actualEntry = null;
      actualExit = null;
    } else if (i < 14) {
      // PENDING reservations
      startTime = new Date(now.getTime() + (5 + i) * 3600000);
      endTime = new Date(startTime.getTime() + 3 * 3600000);
      status = 'PENDING';
      actualEntry = null;
      actualExit = null;
    } else if (i < 22) {
      // COMPLETED reservations (past)
      const daysAgo = Math.floor(i / 3) + 1;
      startTime = new Date(now.getTime() - daysAgo * 86400000 - 4 * 3600000);
      endTime = new Date(startTime.getTime() + (2 + (i % 3)) * 3600000);
      status = 'COMPLETED';
      actualEntry = new Date(startTime.getTime() + 3 * 60000);
      actualExit = new Date(endTime.getTime() - 10 * 60000);
    } else if (i < 26) {
      // CANCELLED reservations
      const daysAgo = Math.floor(i / 2);
      startTime = new Date(now.getTime() - daysAgo * 86400000);
      endTime = new Date(startTime.getTime() + 2 * 3600000);
      status = 'CANCELLED';
      actualEntry = null;
      actualExit = null;
    } else {
      // EXPIRED reservations
      const daysAgo = 3 + i - 26;
      startTime = new Date(now.getTime() - daysAgo * 86400000 - 6 * 3600000);
      endTime = new Date(startTime.getTime() + 2 * 3600000);
      status = 'EXPIRED';
      actualEntry = null;
      actualExit = null;
    }

    const hours = Math.ceil((endTime - startTime) / 3600000);
    const totalAmount = hours * baseRate;

    try {
      const reservation = await prisma.reservation.create({
        data: {
          userId: userObj.id,
          slotId: slot.id,
          vehicleNumber: vehicleNumbers[i % vehicleNumbers.length],
          vehicleType: vehicleTypes[i % vehicleTypes.length],
          startTime,
          endTime,
          actualEntry,
          actualExit,
          status,
          totalAmount,
          notes: i % 3 === 0 ? `Booking #${i + 1} - auto generated` : null
        }
      });

      // Update slot status for active/confirmed reservations
      if (status === 'ACTIVE') {
        await prisma.parkingSlot.update({
          where: { id: slot.id },
          data: { status: 'OCCUPIED' }
        });
      } else if (status === 'CONFIRMED') {
        await prisma.parkingSlot.update({
          where: { id: slot.id },
          data: { status: 'RESERVED' }
        });
      }

      // Create payment for completed reservations
      if (status === 'COMPLETED') {
        await prisma.payment.create({
          data: {
            reservationId: reservation.id,
            userId: userObj.id,
            amount: totalAmount,
            currency: 'INR',
            method: ['CASH', 'CARD', 'UPI', 'WALLET'][i % 4],
            status: 'COMPLETED',
            transactionId: `TXN${Date.now()}${i}`,
            paidAt: actualExit || endTime
          }
        });
      }

      const icon = { ACTIVE: '🟢', CONFIRMED: '🔵', PENDING: '🟡', COMPLETED: '✅', CANCELLED: '❌', EXPIRED: '⏰' };
      console.log(`${icon[status]} ${vehicleNumbers[i % vehicleNumbers.length]} → ${zone.name} (${slot.slotNumber}) — ${status}`);
      reservationCount++;
    } catch (err) {
      console.log(`⚠️  Skipped reservation ${i}: ${err.message}`);
    }
  }

  const totalRes = await prisma.reservation.count();
  const totalPay = await prisma.payment.count();
  console.log(`\n🎉 Done! Created ${reservationCount} reservations. Total: ${totalRes} reservations, ${totalPay} payments`);
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
