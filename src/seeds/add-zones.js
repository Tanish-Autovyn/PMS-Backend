const prisma = require('../config/database');

const addZones = async () => {
  console.log('🅿️  Adding new parking zones...\n');

  const newZones = [
    {
      name: 'Hawa Mahal Heritage Parking',
      address: 'Hawa Mahal Road, Badi Choupad',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302002',
      latitude: 26.9239,
      longitude: 75.8267,
      totalSlots: 180,
      description: 'Heritage zone parking near Hawa Mahal with CCTV surveillance',
      operatingHours: { openTime: '06:00', closeTime: '23:59', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'City Palace Complex',
      address: 'Jaleb Chowk, City Palace',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302002',
      latitude: 26.9258,
      longitude: 75.8236,
      totalSlots: 90,
      description: 'Tourist parking at the historic City Palace complex',
      operatingHours: { openTime: '07:00', closeTime: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Mansarovar Central',
      address: 'Madhyam Marg, Mansarovar',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302020',
      latitude: 26.8674,
      longitude: 75.7546,
      totalSlots: 220,
      description: 'Multi-level automated parking in Mansarovar commercial hub',
      operatingHours: { openTime: '05:30', closeTime: '23:30', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Vaishali Nagar Market',
      address: 'Main Market Road, Vaishali Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302021',
      latitude: 26.9117,
      longitude: 75.7251,
      totalSlots: 350,
      description: 'Large capacity parking serving Vaishali Nagar market area',
      operatingHours: { openTime: '06:00', closeTime: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat'] }
    },
    {
      name: 'C-Scheme Premium',
      address: 'Bhawani Singh Road, C-Scheme',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302001',
      latitude: 26.9060,
      longitude: 75.7966,
      totalSlots: 130,
      description: 'Premium gated parking in upscale C-Scheme locality with EV charging',
      operatingHours: { openTime: '06:00', closeTime: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Raja Park Commercial',
      address: 'Kanti Nagar, Raja Park',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302004',
      latitude: 26.9042,
      longitude: 75.8085,
      totalSlots: 260,
      description: 'Commercial complex basement parking with reserved corporate bays',
      operatingHours: { openTime: '07:00', closeTime: '21:00', days: ['Mon','Tue','Wed','Thu','Fri'] }
    },
    {
      name: 'Tonk Road Business Hub',
      address: 'Tonk Road, near Durgapura',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302018',
      latitude: 26.8851,
      longitude: 75.8011,
      totalSlots: 170,
      description: 'Business district parking on Tonk Road with valet service',
      operatingHours: { openTime: '08:00', closeTime: '23:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Jagatpura Tech Zone',
      address: 'Jagatpura Flyover Road, Jagatpura',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302025',
      latitude: 26.8313,
      longitude: 75.8405,
      totalSlots: 140,
      description: 'Covered parking at Jagatpura technology and residential zone',
      operatingHours: { openTime: '07:00', closeTime: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Bani Park Residential',
      address: 'D-Block, Bani Park',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302016',
      latitude: 26.9330,
      longitude: 75.7808,
      totalSlots: 400,
      description: 'Residential area parking near Bani Park with 24/7 access',
      operatingHours: { openTime: '09:00', closeTime: '22:30', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Johari Bazaar Market',
      address: 'Johari Bazaar, Pink City',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302003',
      latitude: 26.9213,
      longitude: 75.8222,
      totalSlots: 80,
      description: 'Heritage market parking in famous Johari Bazaar jewellery market',
      operatingHours: { openTime: '06:00', closeTime: '23:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Malviya Nagar Square',
      address: 'Gaurav Tower Road, Malviya Nagar',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302017',
      latitude: 26.8555,
      longitude: 75.8109,
      totalSlots: 110,
      description: 'Street-level parking in busy Malviya Nagar shopping area',
      operatingHours: { openTime: '08:00', closeTime: '21:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Sodala Junction',
      address: 'Sodala Main Road, Sodala Circle',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302019',
      latitude: 26.9085,
      longitude: 75.7686,
      totalSlots: 95,
      description: 'Compact urban parking near Sodala junction commercial belt',
      operatingHours: { openTime: '08:00', closeTime: '00:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Jhotwara Industrial',
      address: 'RIICO Industrial Area, Jhotwara',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302012',
      latitude: 26.9412,
      longitude: 75.7449,
      totalSlots: 450,
      description: 'Large industrial zone parking for factory and warehouse workers',
      operatingHours: { openTime: '06:00', closeTime: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat'] }
    },
    {
      name: 'Amer Fort Tourist Parking',
      address: 'Amer Road, near Amer Fort',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302028',
      latitude: 26.9855,
      longitude: 75.8513,
      totalSlots: 60,
      description: 'Tourist parking near Amer Fort with shuttle service to the fort',
      operatingHours: { openTime: '06:00', closeTime: '23:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] }
    },
    {
      name: 'Nahargarh Hills Parking',
      address: 'Nahargarh Fort Road, Brahampuri',
      city: 'Jaipur',
      state: 'Rajasthan',
      zipCode: '302002',
      latitude: 26.9385,
      longitude: 75.8144,
      totalSlots: 300,
      description: 'Hilltop scenic parking near Nahargarh Fort with bike and car zones',
      operatingHours: { openTime: '06:00', closeTime: '22:00', days: ['Mon','Tue','Wed','Thu','Fri','Sat'] }
    }
  ];

  try {
    for (const zoneData of newZones) {
      // Check if zone already exists
      const existing = await prisma.parkingZone.findFirst({ where: { name: zoneData.name } });
      if (existing) {
        console.log(`⏩ Skipping (exists): ${zoneData.name}`);
        continue;
      }

      const zone = await prisma.parkingZone.create({ data: zoneData });

      // Create slots
      const slots = [];
      const types = ['REGULAR','REGULAR','REGULAR','REGULAR','HANDICAPPED','EV_CHARGING','VIP','MOTORCYCLE','COMPACT'];
      const statuses = ['AVAILABLE','AVAILABLE','AVAILABLE','OCCUPIED','RESERVED'];
      const prefix = zone.name.replace(/[^A-Z]/g, '').substring(0, 2) || zone.name.substring(0, 2).toUpperCase();

      for (let i = 1; i <= zoneData.totalSlots; i++) {
        slots.push({
          slotNumber: `${prefix}-${String(i).padStart(3, '0')}`,
          floor: Math.ceil(i / 50),
          section: String.fromCharCode(65 + Math.floor((i - 1) / 25) % 4),
          type: types[Math.floor(Math.random() * types.length)],
          status: statuses[Math.floor(Math.random() * statuses.length)],
          zoneId: zone.id
        });
      }
      await prisma.parkingSlot.createMany({ data: slots });

      // Create pricing rule
      await prisma.pricingRule.create({
        data: {
          zoneId: zone.id,
          name: `${zone.name} - Standard`,
          baseRate: 20 + Math.floor(Math.random() * 60),
          peakRate: 50 + Math.floor(Math.random() * 70),
          peakStart: '08:00',
          peakEnd: '20:00',
          weekendRate: 35 + Math.floor(Math.random() * 40),
          slotType: 'REGULAR',
          isActive: true
        }
      });

      // Create analytics data (last 7 days)
      const now = new Date();
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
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
              congestionLevel: ['LOW','MEDIUM','HIGH','CRITICAL'][Math.floor(Math.random() * 4)],
              revenue: Math.floor(Math.random() * 5000) + 500
            }
          });
        }
      }

      console.log(`✅ ${zone.name} — ${zoneData.totalSlots} slots (${zoneData.city})`);
    }

    const total = await prisma.parkingZone.count();
    const totalSlots = await prisma.parkingSlot.count();
    console.log(`\n🎉 Done! Total zones: ${total}, Total slots: ${totalSlots}`);
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
};

addZones();
