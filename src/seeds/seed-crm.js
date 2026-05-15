const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function seedCRMData() {
  console.log('🌱 Seeding CRM data...\n');

  // Get existing users and zones
  const users = await prisma.user.findMany();
  const zones = await prisma.parkingZone.findMany();
  const admin = users.find(u => u.role === 'ADMIN') || users[0];
  const manager = users.find(u => u.role === 'PARKING_MANAGER') || users[1];

  if (!admin || zones.length === 0) {
    console.log('❌ Need at least 1 user and 1 zone. Run base seed first.');
    return;
  }

  // ===== COMPLAINTS =====
  console.log('📝 Creating complaints...');
  const complaintData = [
    { subject: 'Overcharged for parking', description: 'I was charged ₹200 for 1 hour parking when the rate is ₹50/hr', category: 'OVERCHARGING', priority: 'HIGH', status: 'OPEN', vehicleNumber: 'MH12AB1234', createdById: admin.id },
    { subject: 'Staff was rude', description: 'The attendant at Zone 3 was very rude and unhelpful', category: 'MISBEHAVIOR', priority: 'MEDIUM', status: 'UNDER_REVIEW', vehicleNumber: 'MH14CD5678', createdById: admin.id, assignedToId: manager?.id },
    { subject: 'Slot was already occupied', description: 'I reserved slot A-12 but it was already occupied when I arrived', category: 'SLOT_ISSUES', priority: 'HIGH', status: 'ESCALATED', createdById: admin.id },
    { subject: 'Car scratched while parked', description: 'Found scratches on my car after parking for 3 hours at Zone B', category: 'VEHICLE_DAMAGE', priority: 'CRITICAL', status: 'OPEN', vehicleNumber: 'MH01EF9012', createdById: admin.id },
    { subject: 'No security at night', description: 'Zone A has no security guard after 10 PM', category: 'SECURITY', priority: 'HIGH', status: 'UNDER_REVIEW', createdById: admin.id, assignedToId: manager?.id },
    { subject: 'System showed wrong availability', description: 'App showed 5 available slots but all were full', category: 'SYSTEM_ERROR', priority: 'MEDIUM', status: 'RESOLVED', createdById: admin.id, resolutionNotes: 'Sync issue fixed', resolvedAt: new Date() },
    { subject: 'Attendant asked for extra money', description: 'The parking attendant asked for ₹50 tip for "safe parking"', category: 'PARKING_STAFF', priority: 'CRITICAL', status: 'OPEN', createdById: admin.id },
    { subject: 'EV charging slot not working', description: 'The EV charging point at slot EV-3 is not functioning', category: 'SLOT_ISSUES', priority: 'MEDIUM', status: 'CLOSED', createdById: admin.id, closedAt: new Date() },
    { subject: 'Wrong parking zone charge', description: 'Charged VIP rate at regular slot', category: 'OVERCHARGING', priority: 'LOW', status: 'RESOLVED', createdById: admin.id, resolvedAt: new Date() },
    { subject: 'General feedback', description: 'Parking needs better lighting', category: 'OTHER', priority: 'LOW', status: 'OPEN', createdById: admin.id },
  ];
  for (const c of complaintData) {
    await prisma.complaint.create({ data: c });
  }
  console.log(`  ✅ ${complaintData.length} complaints created`);

  // ===== BLACKLISTED VEHICLES =====
  console.log('🚫 Creating blacklisted vehicles...');
  const blacklistData = [
    { vehicleNumber: 'MH12XX9999', reason: 'Multiple unpaid dues (5 instances)', blacklistType: 'UNPAID_DUES', blacklistedBy: 'SYSTEM', isActive: true },
    { vehicleNumber: 'MH14YY8888', reason: 'Fraudulent reservation attempts', blacklistType: 'FRAUD', blacklistedBy: admin.id, isActive: true, notes: 'Used stolen card details' },
    { vehicleNumber: 'MH01ZZ7777', reason: 'Overstay violation - parked 48hrs', blacklistType: 'OVERSTAY', blacklistedBy: admin.id, isActive: true, duration: 30, expiresAt: new Date(Date.now() + 30 * 86400000) },
    { vehicleNumber: 'DL05AB1234', reason: 'Parking violation - double parking', blacklistType: 'VIOLATION', blacklistedBy: admin.id, isActive: true },
    { vehicleNumber: 'KA03CD5678', reason: 'Previously blacklisted - resolved', blacklistType: 'MANUAL', blacklistedBy: admin.id, isActive: false },
    { vehicleNumber: 'MH20EF4321', reason: 'Auto-blacklisted: 4 unpaid dues', blacklistType: 'UNPAID_DUES', blacklistedBy: 'SYSTEM', isActive: true },
    { vehicleNumber: 'GJ01GH8765', reason: 'Repeated parking violations', blacklistType: 'VIOLATION', blacklistedBy: admin.id, isActive: true },
  ];
  for (const b of blacklistData) {
    await prisma.blacklistedVehicle.create({ data: b });
  }
  console.log(`  ✅ ${blacklistData.length} blacklisted vehicles created`);

  // ===== PAYMENT DUES =====
  console.log('💰 Creating payment dues...');
  const dueData = [
    { vehicleNumber: 'MH12XX9999', amount: 150, reason: 'UNPAID_PARKING', status: 'PENDING' },
    { vehicleNumber: 'MH12XX9999', amount: 200, reason: 'OVERSTAY_FINE', status: 'OVERDUE' },
    { vehicleNumber: 'MH12XX9999', amount: 100, reason: 'UNPAID_PARKING', status: 'PENDING' },
    { vehicleNumber: 'MH14YY8888', amount: 500, reason: 'PENALTY', status: 'OVERDUE' },
    { vehicleNumber: 'MH14YY8888', amount: 250, reason: 'UNPAID_PARKING', status: 'PENDING' },
    { vehicleNumber: 'MH01ZZ7777', amount: 300, reason: 'OVERSTAY_FINE', status: 'PAID', paidAt: new Date() },
    { vehicleNumber: 'MH20EF4321', amount: 175, reason: 'UNPAID_PARKING', status: 'PENDING' },
    { vehicleNumber: 'MH20EF4321', amount: 100, reason: 'UNPAID_PARKING', status: 'OVERDUE' },
    { vehicleNumber: 'MH20EF4321', amount: 225, reason: 'OVERSTAY_FINE', status: 'PENDING' },
    { vehicleNumber: 'MH20EF4321', amount: 150, reason: 'UNPAID_PARKING', status: 'OVERDUE' },
    { vehicleNumber: 'DL05AB1234', amount: 80, reason: 'UNPAID_PARKING', status: 'WAIVED', notes: 'Waived by admin - first offense' },
    { vehicleNumber: 'MH12AB1234', amount: 120, reason: 'UNPAID_PARKING', status: 'PAID', paidAt: new Date() },
  ];
  for (const d of dueData) {
    await prisma.paymentDue.create({ data: d });
  }
  console.log(`  ✅ ${dueData.length} payment dues created`);

  // ===== WORKERS =====
  console.log('👷 Creating workers...');
  const workerData = [
    { firstName: 'Rajesh', lastName: 'Kumar', phone: '9876543210', role: 'ATTENDANT', zoneId: zones[0]?.id },
    { firstName: 'Amit', lastName: 'Sharma', phone: '9876543211', role: 'SECURITY', zoneId: zones[0]?.id },
    { firstName: 'Priya', lastName: 'Patel', phone: '9876543212', email: 'priya@smartparking.com', role: 'SUPERVISOR', zoneId: zones[0]?.id },
    { firstName: 'Suresh', lastName: 'Singh', phone: '9876543213', role: 'ATTENDANT', zoneId: zones[1]?.id },
    { firstName: 'Deepak', lastName: 'Verma', phone: '9876543214', role: 'SECURITY', zoneId: zones[1]?.id },
    { firstName: 'Meena', lastName: 'Devi', phone: '9876543215', role: 'ATTENDANT', zoneId: zones[2]?.id || zones[0]?.id },
    { firstName: 'Vikram', lastName: 'Joshi', phone: '9876543216', role: 'SUPERVISOR', zoneId: zones[2]?.id || zones[0]?.id },
    { firstName: 'Ravi', lastName: 'Tiwari', phone: '9876543217', role: 'ATTENDANT', zoneId: zones[3]?.id || zones[0]?.id },
    { firstName: 'Anil', lastName: 'Gupta', phone: '9876543218', role: 'SECURITY', zoneId: zones[3]?.id || zones[0]?.id },
    { firstName: 'Sunita', lastName: 'Rao', phone: '9876543219', role: 'ATTENDANT', isActive: false },
  ];
  const createdWorkers = [];
  for (const w of workerData) {
    createdWorkers.push(await prisma.worker.create({ data: w }));
  }
  console.log(`  ✅ ${workerData.length} workers created`);

  // ===== WORKER ATTENDANCE =====
  console.log('📋 Creating attendance records...');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);

  let attendCount = 0;
  for (const worker of createdWorkers.filter(w => w.isActive)) {
    // Today
    await prisma.workerAttendance.create({
      data: {
        workerId: worker.id,
        date: today,
        shiftStart: new Date(today.getTime() + 8 * 3600000),
        shiftEnd: new Date(today.getTime() + 16 * 3600000),
        status: Math.random() > 0.2 ? 'PRESENT' : 'LATE'
      }
    });
    // Yesterday
    await prisma.workerAttendance.create({
      data: {
        workerId: worker.id,
        date: yesterday,
        shiftStart: new Date(yesterday.getTime() + 8 * 3600000),
        shiftEnd: new Date(yesterday.getTime() + 16 * 3600000),
        status: Math.random() > 0.1 ? 'PRESENT' : 'ABSENT'
      }
    });
    attendCount += 2;
  }
  console.log(`  ✅ ${attendCount} attendance records created`);

  // ===== ACTIVITY LOGS =====
  console.log('📜 Creating activity logs...');
  const logData = [
    { userId: admin.id, action: 'VEHICLE_BLACKLISTED', module: 'BLACKLIST', description: 'Vehicle MH14YY8888 blacklisted for fraud' },
    { userId: admin.id, action: 'COMPLAINT_CREATED', module: 'COMPLAINTS', description: 'Complaint "Overcharged for parking" created' },
    { userId: admin.id, action: 'COMPLAINT_UPDATED', module: 'COMPLAINTS', description: 'Complaint status changed to UNDER_REVIEW' },
    { userId: admin.id, action: 'DUE_CREATED', module: 'PAYMENTS', description: 'Payment due of ₹150 for MH12XX9999' },
    { userId: admin.id, action: 'WORKER_CREATED', module: 'STAFF', description: 'Worker Rajesh Kumar added' },
    { userId: admin.id, action: 'DUE_PAID', module: 'PAYMENTS', description: 'Due of ₹300 for MH01ZZ7777 marked paid' },
    { userId: admin.id, action: 'COMPLAINT_RESOLVED', module: 'COMPLAINTS', description: 'Complaint "System showed wrong availability" resolved' },
    { userId: admin.id, action: 'VEHICLE_UNBLACKLISTED', module: 'BLACKLIST', description: 'Vehicle KA03CD5678 removed from blacklist' },
    { userId: admin.id, action: 'WORKER_UPDATED', module: 'STAFF', description: 'Worker Vikram Joshi promoted to supervisor' },
    { userId: admin.id, action: 'ZONE_UPDATED', module: 'ZONES', description: 'Zone A pricing updated' },
    { userId: admin.id, action: 'USER_DEACTIVATED', module: 'USERS', description: 'User test@test.com deactivated' },
    { userId: admin.id, action: 'DUE_WAIVED', module: 'PAYMENTS', description: 'Due waived for DL05AB1234 - first offense' },
  ];
  for (const l of logData) {
    await prisma.activityLog.create({ data: l });
  }
  console.log(`  ✅ ${logData.length} activity logs created`);

  // ===== VEHICLE LOGS (extra for history search) =====
  console.log('🚗 Creating extra vehicle logs...');
  const vehicleNums = ['MH12AB1234', 'MH14CD5678', 'MH01EF9012', 'MH12XX9999', 'MH14YY8888', 'DL05AB1234', 'KA03CD5678'];
  let vlogCount = 0;
  for (const vn of vehicleNums) {
    const logCount = Math.floor(Math.random() * 5) + 2;
    for (let i = 0; i < logCount; i++) {
      const entryTime = new Date(Date.now() - Math.random() * 30 * 86400000);
      const duration = Math.floor(Math.random() * 480) + 30;
      const exitTime = new Date(entryTime.getTime() + duration * 60000);
      await prisma.vehicleLog.create({
        data: {
          vehicleNumber: vn,
          vehicleType: 'CAR',
          zoneId: zones[Math.floor(Math.random() * Math.min(zones.length, 5))].id,
          entryTime,
          exitTime,
          duration
        }
      });
      vlogCount++;
    }
  }
  console.log(`  ✅ ${vlogCount} vehicle logs created`);

  console.log('\n✨ CRM seed data complete!');
  console.log('Summary:');
  console.log(`  Complaints: ${complaintData.length}`);
  console.log(`  Blacklisted Vehicles: ${blacklistData.length}`);
  console.log(`  Payment Dues: ${dueData.length}`);
  console.log(`  Workers: ${workerData.length}`);
  console.log(`  Attendance Records: ${attendCount}`);
  console.log(`  Activity Logs: ${logData.length}`);
  console.log(`  Vehicle Logs: ${vlogCount}`);
}

seedCRMData()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
