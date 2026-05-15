const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ log: ['error'] });

async function main() {
  console.log('🚗 Adding 50 more vehicles currently parked...\n');

  // Get users
  const users = await prisma.user.findMany({ take: 10 });
  if (users.length === 0) {
    console.error('❌ No users found. Run the main seed first.');
    return;
  }

  // Get zones with available slots
  const zones = await prisma.parkingZone.findMany({
    include: {
      parkingSlots: { where: { status: 'AVAILABLE' }, take: 10 },
      pricingRules: { where: { isActive: true }, take: 1 }
    }
  });

  if (zones.length === 0) {
    console.error('❌ No zones found.');
    return;
  }

  // 50 Indian vehicle registration numbers
  const vehicles = [
    'MH01CK4521', 'MH02PA7834', 'DL04RF1256', 'KA05SG9087',
    'TN06HJ2341', 'TS07KL6723', 'WB08MN4589', 'GJ09PQ1267',
    'RJ10RS8945', 'MP11TU3478', 'KL12VW7812', 'AP13XY2356',
    'UP14AZ6790', 'HR15BC1234', 'PB16DE5678', 'MH03FG9012',
    'DL06HI3456', 'KA08JK7890', 'TN11LM1234', 'TS14NO5678',
    'MH22PQ9012', 'DL27RS3456', 'KA32TU7890', 'TN37VW1234',
    'GJ42XY5678', 'RJ47AZ9012', 'MP52BC3456', 'KL57DE7890',
    'AP62FG1234', 'UP67HI5678', 'HR72JK9012', 'PB77LM3456',
    'MH82NO7890', 'DL87PQ1234', 'KA92RS5678', 'TN97TU9012',
    'TS02VW3456', 'WB07XY7890', 'GJ12AZ1234', 'RJ17BC5678',
    'MP22DE9012', 'KL27FG3456', 'AP32HI7890', 'UP37JK1234',
    'HR42LM5678', 'PB47NO9012', 'MH52PQ3456', 'DL57RS7890',
    'KA62TU1234', 'TN67VW5678'
  ];

  const vehicleTypes = ['Car', 'Car', 'SUV', 'Car', 'Motorcycle', 'Electric Vehicle', 'Car', 'SUV', 'Van', 'Car'];
  const now = new Date();
  let count = 0;
  let slotIdx = 0;

  for (let i = 0; i < 50; i++) {
    // Pick a zone that still has available slots
    const zone = zones.find(z => z.parkingSlots.length > slotIdx % (z.parkingSlots.length || 1));
    const zoneToUse = zones[i % zones.length];
    const slots = zoneToUse.parkingSlots;

    if (slots.length === 0) continue;
    const slot = slots[i % slots.length];
    if (!slot) continue;

    const userObj = users[i % users.length];
    const baseRate = zoneToUse.pricingRules?.[0]?.baseRate || 50;

    // Vehicle entered between 30min and 6 hours ago
    const hoursAgo = 0.5 + Math.random() * 5.5;
    const entryTime = new Date(now.getTime() - hoursAgo * 3600000);
    const endTime = new Date(now.getTime() + (1 + Math.random() * 4) * 3600000);
    const hours = Math.ceil((endTime - entryTime) / 3600000);
    const totalAmount = hours * baseRate;

    try {
      // Create reservation (ACTIVE)
      const reservation = await prisma.reservation.create({
        data: {
          userId: userObj.id,
          slotId: slot.id,
          vehicleNumber: vehicles[i],
          vehicleType: vehicleTypes[i % vehicleTypes.length],
          startTime: entryTime,
          endTime: endTime,
          actualEntry: new Date(entryTime.getTime() + Math.random() * 5 * 60000),
          status: 'ACTIVE',
          totalAmount
        }
      });

      // Mark slot as OCCUPIED
      await prisma.parkingSlot.update({
        where: { id: slot.id },
        data: { status: 'OCCUPIED' }
      });

      // Create vehicle log (no exit yet)
      await prisma.vehicleLog.create({
        data: {
          vehicleNumber: vehicles[i],
          vehicleType: vehicleTypes[i % vehicleTypes.length],
          userId: userObj.id,
          zoneId: zoneToUse.id,
          entryTime: reservation.actualEntry || entryTime
        }
      });

      console.log(`🟢 ${vehicles[i]} → ${zoneToUse.name} (${slot.slotNumber}) — parked ${hoursAgo.toFixed(1)}h ago`);
      count++;

      // Remove used slot from the available list so we don't double-assign
      const slotIndex = zoneToUse.parkingSlots.findIndex(s => s.id === slot.id);
      if (slotIndex !== -1) zoneToUse.parkingSlots.splice(slotIndex, 1);

    } catch (err) {
      // Slot might already be occupied - skip
      console.log(`⚠️  Skipped ${vehicles[i]}: ${err.message.slice(0, 60)}`);
    }
  }

  // Print summary
  const totalActive = await prisma.reservation.count({ where: { status: 'ACTIVE' } });
  const totalOccupied = await prisma.parkingSlot.count({ where: { status: 'OCCUPIED' } });
  const totalLogs = await prisma.vehicleLog.count({ where: { exitTime: null } });

  console.log(`\n🎉 Done! Added ${count} vehicles.`);
  console.log(`📊 Total active reservations: ${totalActive}`);
  console.log(`📊 Total occupied slots: ${totalOccupied}`);
  console.log(`📊 Total vehicles currently parked (logs): ${totalLogs}`);
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
