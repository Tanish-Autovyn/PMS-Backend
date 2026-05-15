const cron = require('node-cron');
const prisma = require('../config/database');
const { emitToAll } = require('../sockets/socket');

const startCronJobs = () => {
  // Auto-cancel expired reservations (every 5 minutes)
  cron.schedule('*/5 * * * *', async () => {
    try {
      const now = new Date();
      const expired = await prisma.reservation.findMany({
        where: {
          status: { in: ['PENDING', 'CONFIRMED'] },
          startTime: { lt: new Date(now.getTime() - 30 * 60 * 1000) } // 30 min grace period
        }
      });

      for (const reservation of expired) {
        await prisma.reservation.update({
          where: { id: reservation.id },
          data: { status: 'EXPIRED' }
        });
        await prisma.parkingSlot.update({
          where: { id: reservation.slotId },
          data: { status: 'AVAILABLE' }
        });
      }

      if (expired.length > 0) {
        console.log(`⏰ Auto-expired ${expired.length} reservations`);
        emitToAll('reservations:expired', { count: expired.length });
      }
    } catch (error) {
      console.error('Cron - Auto-cancel error:', error);
    }
  });

  // Generate hourly analytics (every hour)
  cron.schedule('0 * * * *', async () => {
    try {
      const zones = await prisma.parkingZone.findMany({
        where: { isActive: true },
        include: { parkingSlots: { select: { status: true } } }
      });

      const now = new Date();
      for (const zone of zones) {
        const total = zone.parkingSlots.length;
        const occupied = zone.parkingSlots.filter(s => s.status === 'OCCUPIED' || s.status === 'RESERVED').length;
        const occupancyRate = total > 0 ? (occupied / total) * 100 : 0;

        let congestionLevel = 'LOW';
        if (occupancyRate > 80) congestionLevel = 'CRITICAL';
        else if (occupancyRate > 60) congestionLevel = 'HIGH';
        else if (occupancyRate > 40) congestionLevel = 'MEDIUM';

        // Count entries/exits in last hour
        const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        const entries = await prisma.vehicleLog.count({
          where: { zoneId: zone.id, entryTime: { gte: hourAgo } }
        });
        const exits = await prisma.vehicleLog.count({
          where: { zoneId: zone.id, exitTime: { gte: hourAgo } }
        });

        await prisma.trafficAnalytics.create({
          data: {
            zoneId: zone.id,
            date: now,
            hour: now.getHours(),
            totalEntries: entries,
            totalExits: exits,
            peakOccupancy: occupied,
            avgOccupancy: occupancyRate,
            congestionLevel
          }
        });
      }

      console.log('📊 Hourly analytics generated');
    } catch (error) {
      console.error('Cron - Analytics error:', error);
    }
  });

  // Generate daily worker attendance (every day at 8:00 AM)
  cron.schedule('0 8 * * *', async () => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      // Check if attendance already generated for today
      const existing = await prisma.workerAttendance.count({ where: { date: { gte: today } } });
      if (existing > 0) {
        console.log(`📋 Attendance already exists for today (${existing} records)`);
        return;
      }

      const activeWorkers = await prisma.worker.findMany({ where: { isActive: true }, select: { id: true } });
      const attendanceData = activeWorkers
        .filter(() => Math.random() > 0.15) // ~85% present
        .map(w => ({
          workerId: w.id,
          date: today,
          shiftStart: new Date(today.getTime() + 8 * 60 * 60 * 1000),
          status: Math.random() > 0.9 ? 'LATE' : 'PRESENT'
        }));

      if (attendanceData.length > 0) {
        await prisma.workerAttendance.createMany({ data: attendanceData });
        console.log(`📋 Auto-generated ${attendanceData.length} attendance records for today`);
      }
    } catch (error) {
      console.error('Cron - Attendance error:', error);
    }
  });

  // Also generate attendance on server startup if none exists for today
  (async () => {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const existing = await prisma.workerAttendance.count({ where: { date: { gte: today } } });
      if (existing === 0) {
        const activeWorkers = await prisma.worker.findMany({ where: { isActive: true }, select: { id: true } });
        const attendanceData = activeWorkers
          .filter(() => Math.random() > 0.15)
          .map(w => ({
            workerId: w.id,
            date: today,
            shiftStart: new Date(today.getTime() + 8 * 60 * 60 * 1000),
            status: Math.random() > 0.9 ? 'LATE' : 'PRESENT'
          }));
        if (attendanceData.length > 0) {
          await prisma.workerAttendance.createMany({ data: attendanceData });
          console.log(`📋 Startup: Generated ${attendanceData.length} attendance records for today`);
        }
      }
    } catch (error) {
      console.error('Startup attendance generation error:', error);
    }
  })();

  console.log('⏰ Cron jobs started');
};

module.exports = { startCronJobs };
