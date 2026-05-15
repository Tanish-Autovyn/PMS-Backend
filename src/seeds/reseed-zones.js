/**
 * Cleanup old zones and re-seed with Jaipur-based zones
 * Run: node src/seeds/reseed-zones.js
 */
const prisma = require('../config/database');

const reseed = async () => {
  console.log('🗑️  Cleaning up old parking data...\n');

  try {
    // Delete in dependency order
    const delTraffic = await prisma.trafficAnalytics.deleteMany({});
    console.log(`   Deleted ${delTraffic.count} traffic analytics records`);

    const delVehicleLogs = await prisma.vehicleLog.deleteMany({});
    console.log(`   Deleted ${delVehicleLogs.count} vehicle logs`);

    const delPayments = await prisma.payment.deleteMany({});
    console.log(`   Deleted ${delPayments.count} payments`);

    const delPaymentDues = await prisma.paymentDue.deleteMany({});
    console.log(`   Deleted ${delPaymentDues.count} payment dues`);

    const delReservations = await prisma.reservation.deleteMany({});
    console.log(`   Deleted ${delReservations.count} reservations`);

    const delComplaints = await prisma.complaint.deleteMany({});
    console.log(`   Deleted ${delComplaints.count} complaints`);

    const delAttendance = await prisma.workerAttendance.deleteMany({});
    console.log(`   Deleted ${delAttendance.count} worker attendance records`);

    const delWorkers = await prisma.worker.deleteMany({});
    console.log(`   Deleted ${delWorkers.count} workers`);

    const delPricing = await prisma.pricingRule.deleteMany({});
    console.log(`   Deleted ${delPricing.count} pricing rules`);

    const delSlots = await prisma.parkingSlot.deleteMany({});
    console.log(`   Deleted ${delSlots.count} parking slots`);

    const delZones = await prisma.parkingZone.deleteMany({});
    console.log(`   Deleted ${delZones.count} parking zones`);

    const delNotifications = await prisma.notification.deleteMany({});
    console.log(`   Deleted ${delNotifications.count} notifications`);

    console.log('\n✅ Cleanup complete!\n');
    console.log('▶️  Now run the seed scripts:');
    console.log('   node src/seeds/seed.js');
    console.log('   node src/seeds/add-zones.js');
    console.log('   node seed-vehicles.js');
    console.log('   node seed-workers.js');
  } catch (error) {
    console.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
};

reseed();
