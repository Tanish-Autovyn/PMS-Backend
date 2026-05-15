const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const stateCodes = ['MH', 'DL', 'KA', 'TN', 'GJ', 'UP', 'RJ', 'WB', 'AP', 'TS', 'KL', 'MP', 'HR', 'PB', 'GA'];
const districtCodes = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '20', '22', '25'];
const letterCombos = ['AB', 'CD', 'EF', 'GH', 'JK', 'MN', 'PQ', 'RS', 'TU', 'VW', 'XY', 'ZA', 'BC', 'DE', 'FG', 'HJ', 'KL', 'NP', 'QR', 'ST'];
const vehicleTypes = ['Car', 'Car', 'Car', 'Car', 'Motorcycle', 'Motorcycle', 'SUV', 'SUV', 'Truck', 'Van', 'Electric Vehicle'];

function randomVehicleNumber() {
  const state = stateCodes[Math.floor(Math.random() * stateCodes.length)];
  const district = districtCodes[Math.floor(Math.random() * districtCodes.length)];
  const letters = letterCombos[Math.floor(Math.random() * letterCombos.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${state}${district}${letters}${num}`;
}

function randomDate(daysBack) {
  const now = new Date();
  return new Date(now.getTime() - Math.floor(Math.random() * daysBack * 24 * 60 * 60 * 1000));
}

async function seed() {
  console.log('🚗 Seeding 100 vehicle entries across parking zones...\n');

  const zones = await prisma.parkingZone.findMany({ select: { id: true, name: true } });
  const users = await prisma.user.findMany({ select: { id: true }, where: { role: 'USER' } });

  if (zones.length === 0) {
    console.error('No parking zones found. Run zone seeding first.');
    process.exit(1);
  }

  console.log(`   Found ${zones.length} zones, ${users.length} users`);

  const vehicleLogs = [];

  for (let i = 0; i < 100; i++) {
    const zone = zones[Math.floor(Math.random() * zones.length)];
    const vehicleNumber = randomVehicleNumber();
    const vehicleType = vehicleTypes[Math.floor(Math.random() * vehicleTypes.length)];
    const entryTime = randomDate(7); // within last 7 days
    const hasExited = Math.random() > 0.25; // 75% have exited
    const durationMinutes = hasExited ? Math.floor(30 + Math.random() * 480) : null; // 30 min to 8 hours
    const exitTime = hasExited ? new Date(entryTime.getTime() + durationMinutes * 60 * 1000) : null;
    const userId = users.length > 0 && Math.random() > 0.4 ? users[Math.floor(Math.random() * users.length)].id : null;

    vehicleLogs.push({
      vehicleNumber,
      vehicleType,
      userId,
      zoneId: zone.id,
      entryTime,
      exitTime,
      duration: durationMinutes
    });
  }

  await prisma.vehicleLog.createMany({ data: vehicleLogs });

  // Count vehicles per zone
  const zoneCounts = {};
  vehicleLogs.forEach(v => {
    const zone = zones.find(z => z.id === v.zoneId);
    zoneCounts[zone.name] = (zoneCounts[zone.name] || 0) + 1;
  });

  // Also update some parking slots to OCCUPIED for active vehicles (those without exit time)
  const activeVehicles = vehicleLogs.filter(v => !v.exitTime);
  console.log(`\n   ✅ Created ${vehicleLogs.length} vehicle log entries`);
  console.log(`   🚗 ${activeVehicles.length} vehicles currently parked (no exit time)`);
  console.log(`   🏁 ${vehicleLogs.length - activeVehicles.length} vehicles have exited\n`);

  console.log('   Vehicles per zone:');
  Object.entries(zoneCounts).sort((a, b) => b[1] - a[1]).forEach(([name, count]) => {
    console.log(`     ${name}: ${count} vehicles`);
  });

  // Mark some slots as OCCUPIED in zones with active vehicles
  for (const vehicle of activeVehicles) {
    const availableSlot = await prisma.parkingSlot.findFirst({
      where: { zoneId: vehicle.zoneId, status: 'AVAILABLE' }
    });
    if (availableSlot) {
      await prisma.parkingSlot.update({
        where: { id: availableSlot.id },
        data: { status: 'OCCUPIED' }
      });
    }
  }

  console.log(`\n   ✅ Updated ${activeVehicles.length} slots to OCCUPIED status`);

  await prisma.$disconnect();
  console.log('\n🎉 Vehicle seeding complete!');
}

seed().catch(e => { console.error(e); process.exit(1); });
