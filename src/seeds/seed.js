const prisma = require('../config/database');
const bcrypt = require('bcryptjs');

const seed = async () => {
  console.log('🌱 Seeding database...');

  try {
    // Create Admin User
    const adminPassword = await bcrypt.hash('admin123', 12);
    const admin = await prisma.user.upsert({
      where: { email: 'admin@smartparking.com' },
      update: {},
      create: {
        email: 'admin@smartparking.com',
        password: adminPassword,
        firstName: 'Admin',
        lastName: 'User',
        phone: '+91-9876543210',
        role: 'ADMIN',
        isActive: true,
        isVerified: true
      }
    });
    console.log('✅ Admin user created:', admin.email);

    // Create Parking Manager
    const managerPassword = await bcrypt.hash('manager123', 12);
    const manager = await prisma.user.upsert({
      where: { email: 'manager@smartparking.com' },
      update: {},
      create: {
        email: 'manager@smartparking.com',
        password: managerPassword,
        firstName: 'Parking',
        lastName: 'Manager',
        phone: '+91-9876543211',
        role: 'PARKING_MANAGER',
        isActive: true,
        isVerified: true
      }
    });
    console.log('✅ Parking manager created:', manager.email);

    // Create Regular User
    const userPassword = await bcrypt.hash('user123', 12);
    const user = await prisma.user.upsert({
      where: { email: 'user@smartparking.com' },
      update: {},
      create: {
        email: 'user@smartparking.com',
        password: userPassword,
        firstName: 'John',
        lastName: 'Driver',
        phone: '+91-9876543212',
        role: 'USER',
        isActive: true,
        isVerified: true
      }
    });
    console.log('✅ Regular user created:', user.email);

    // Create Parking Zones
    const zones = [
      {
        name: 'MI Road City Center',
        address: 'Mirza Ismail Road, C-Scheme',
        city: 'Jaipur',
        state: 'Rajasthan',
        zipCode: '302001',
        latitude: 26.9166,
        longitude: 75.8009,
        totalSlots: 100,
        description: 'Premium city center parking on MI Road with 24/7 security',
        operatingHours: { openTime: '06:00', closeTime: '23:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
      },
      {
        name: 'World Trade Park Mall',
        address: 'D-Block, Malviya Nagar Industrial Area',
        city: 'Jaipur',
        state: 'Rajasthan',
        zipCode: '302017',
        latitude: 26.8682,
        longitude: 75.8055,
        totalSlots: 200,
        description: 'Multi-level parking at World Trade Park mall with valet service',
        operatingHours: { openTime: '08:00', closeTime: '22:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
      },
      {
        name: 'Jaipur Airport Parking',
        address: 'Sanganer, Tonk Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        zipCode: '302029',
        latitude: 26.8242,
        longitude: 75.8122,
        totalSlots: 500,
        description: 'Long-term and short-term parking at Jaipur International Airport',
        operatingHours: { openTime: '00:00', closeTime: '23:59', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
      },
      {
        name: 'Sitapura IT Park',
        address: 'RIICO Industrial Area, Sitapura',
        city: 'Jaipur',
        state: 'Rajasthan',
        zipCode: '302022',
        latitude: 26.7835,
        longitude: 75.8514,
        totalSlots: 150,
        description: 'Underground parking for Sitapura IT Park employees',
        operatingHours: { openTime: '07:00', closeTime: '21:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] }
      },
      {
        name: 'Jaipur Junction Parking',
        address: 'Station Road, near Jaipur Junction Railway Station',
        city: 'Jaipur',
        state: 'Rajasthan',
        zipCode: '302006',
        latitude: 26.9196,
        longitude: 75.7879,
        totalSlots: 120,
        description: 'Convenient parking near Jaipur Junction railway station',
        operatingHours: { openTime: '05:00', closeTime: '23:00', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] }
      }
    ];

    for (const zoneData of zones) {
      const zone = await prisma.parkingZone.create({ data: zoneData });

      // Create slots for each zone
      const slots = [];
      const types = ['REGULAR', 'REGULAR', 'REGULAR', 'REGULAR', 'HANDICAPPED', 'EV_CHARGING', 'VIP', 'MOTORCYCLE', 'COMPACT'];
      const statuses = ['AVAILABLE', 'AVAILABLE', 'AVAILABLE', 'OCCUPIED', 'RESERVED'];

      for (let i = 1; i <= zoneData.totalSlots; i++) {
        slots.push({
          slotNumber: `${zone.name.substring(0, 2).toUpperCase()}-${String(i).padStart(3, '0')}`,
          floor: Math.ceil(i / 50),
          section: String.fromCharCode(65 + Math.floor((i - 1) / 25) % 4),
          type: types[Math.floor(Math.random() * types.length)],
          status: statuses[Math.floor(Math.random() * statuses.length)],
          zoneId: zone.id
        });
      }
      await prisma.parkingSlot.createMany({ data: slots });

      // Create pricing rules
      await prisma.pricingRule.create({
        data: {
          zoneId: zone.id,
          name: `${zone.name} - Standard`,
          baseRate: 30 + Math.floor(Math.random() * 50),
          peakRate: 50 + Math.floor(Math.random() * 50),
          peakStart: '08:00',
          peakEnd: '20:00',
          weekendRate: 40 + Math.floor(Math.random() * 30),
          slotType: 'REGULAR',
          isActive: true
        }
      });

      console.log(`✅ Zone created: ${zone.name} with ${zoneData.totalSlots} slots`);
    }

    // Create sample analytics data
    const allZones = await prisma.parkingZone.findMany();
    const now = new Date();
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      for (const zone of allZones) {
        for (let hour = 6; hour <= 22; hour++) {
          const date = new Date(now);
          date.setDate(date.getDate() - dayOffset);
          date.setHours(hour, 0, 0, 0);

          await prisma.trafficAnalytics.create({
            data: {
              zoneId: zone.id,
              date,
              hour,
              totalEntries: Math.floor(Math.random() * 30) + 5,
              totalExits: Math.floor(Math.random() * 25) + 3,
              peakOccupancy: Math.floor(Math.random() * zone.totalSlots * 0.9),
              avgOccupancy: Math.random() * 80 + 10,
              congestionLevel: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'][Math.floor(Math.random() * 4)],
              revenue: Math.floor(Math.random() * 5000) + 1000
            }
          });
        }
      }
    }
    console.log('✅ Analytics data created');

    // Create sample notifications
    await prisma.notification.createMany({
      data: [
        { userId: user.id, title: 'Welcome!', message: 'Welcome to Smart Parking System', type: 'SYSTEM' },
        { userId: user.id, title: 'Booking Confirmed', message: 'Your parking slot has been reserved', type: 'BOOKING' },
        { userId: admin.id, title: 'System Alert', message: 'High congestion detected at MI Road City Center', type: 'ALERT' }
      ]
    });

    console.log('\n🎉 Database seeded successfully!');
    console.log('\n📋 Login Credentials:');
    console.log('   Admin: admin@smartparking.com / admin123');
    console.log('   Manager: manager@smartparking.com / manager123');
    console.log('   User: user@smartparking.com / user123');
  } catch (error) {
    console.error('❌ Seed error:', error);
  } finally {
    await prisma.$disconnect();
  }
};

seed();
