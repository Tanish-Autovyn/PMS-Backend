const bcrypt = require('bcryptjs');
const prisma = require('../config/database');

async function seedZoneManagers() {
  console.log('🔧 Creating zone-specific managers...\n');

  // Get all zones
  const zones = await prisma.parkingZone.findMany({
    select: { id: true, name: true },
    orderBy: { name: 'asc' }
  });

  if (zones.length === 0) {
    console.log('❌ No zones found. Run seed.js and add-zones.js first.');
    process.exit(1);
  }

  const password = await bcrypt.hash('manager123', 12);

  // Helper: generate email from zone name
  function makeEmail(zoneName) {
    return zoneName
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, '.')
      + '@smartparking.com';
  }

  // Helper: extract first/last name from zone name
  function makeNames(zoneName) {
    const words = zoneName.split(' ');
    return {
      firstName: words[0],
      lastName: words.length > 1 ? words.slice(1).join(' ') + ' Manager' : 'Manager'
    };
  }

  let created = 0;
  let skipped = 0;

  for (const zone of zones) {
    const email = makeEmail(zone.name);
    const { firstName, lastName } = makeNames(zone.name);

    // Check if already exists
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      // Update zoneId if not set
      if (!existing.zoneId) {
        await prisma.user.update({
          where: { id: existing.id },
          data: { zoneId: zone.id }
        });
        console.log(`🔄 Updated zoneId for: ${email}`);
      } else {
        console.log(`⏭️  Already exists: ${email}`);
      }
      skipped++;
      continue;
    }

    await prisma.user.create({
      data: {
        email,
        password,
        firstName,
        lastName,
        role: 'PARKING_MANAGER',
        zoneId: zone.id,
        isActive: true,
        isVerified: true
      }
    });

    console.log(`✅ Created: ${email} → ${zone.name}`);
    created++;
  }

  console.log(`\n📊 Summary: ${created} created, ${skipped} skipped`);
  console.log('🔑 All manager passwords: manager123');
  console.log('\n📋 Manager Accounts:');
  
  for (const zone of zones) {
    console.log(`   ${makeEmail(zone.name)}  →  ${zone.name}`);
  }
}

seedZoneManagers()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
