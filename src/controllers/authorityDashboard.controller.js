const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Authority Dashboard - comprehensive live data
const getAuthorityDashboard = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Zone filter for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const zoneFilter = isManager ? { zoneId: req.user.zoneId } : {};
    const slotZoneFilter = isManager ? { zone: { id: req.user.zoneId } } : {};
    const slotZoneIdFilter = isManager ? { zoneId: req.user.zoneId } : {};

    // Core stats
    const [
      totalZones, totalSlots, activeVehicles, occupiedSlots, availableSlots,
      reservedSlots, maintenanceSlots, blacklistedCount, activeComplaints,
      pendingPayments, todayVehicleLogs, todayRevenue, todayDueRevenue, workersOnDuty, totalWorkers
    ] = await Promise.all([
      isManager ? 1 : prisma.parkingZone.count({ where: { isActive: true } }),
      prisma.parkingSlot.count({ where: { isActive: true, ...slotZoneIdFilter } }),
      prisma.vehicleLog.count({ where: { exitTime: null, ...zoneFilter } }),
      prisma.parkingSlot.count({ where: { status: 'OCCUPIED', ...slotZoneIdFilter } }),
      prisma.parkingSlot.count({ where: { status: 'AVAILABLE', ...slotZoneIdFilter } }),
      prisma.parkingSlot.count({ where: { status: 'RESERVED', ...slotZoneIdFilter } }),
      prisma.parkingSlot.count({ where: { status: 'MAINTENANCE', ...slotZoneIdFilter } }),
      prisma.blacklistedVehicle.count({ where: { isActive: true, ...(isManager ? { zoneId: req.user.zoneId } : {}) } }),
      prisma.complaint.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW', 'ESCALATED'] }, ...(isManager ? { zoneId: req.user.zoneId } : {}) } }),
      prisma.paymentDue.aggregate({ where: { status: { in: ['PENDING', 'OVERDUE'] }, ...(isManager ? { zoneId: req.user.zoneId } : {}) }, _sum: { amount: true }, _count: { id: true } }),
      prisma.vehicleLog.count({ where: { entryTime: { gte: today }, ...zoneFilter } }),
      isManager
        ? prisma.payment.aggregate({
            where: { status: 'COMPLETED', paidAt: { gte: today }, reservation: { slot: { zoneId: req.user.zoneId } } },
            _sum: { amount: true }
          })
        : prisma.payment.aggregate({ where: { status: 'COMPLETED', paidAt: { gte: today } }, _sum: { amount: true } }),
      prisma.paymentDue.aggregate({ where: { status: 'PAID', paidAt: { gte: today }, ...(isManager ? { zoneId: req.user.zoneId } : {}) }, _sum: { amount: true } }),
      isManager
        ? prisma.workerAttendance.count({ where: { date: { gte: today }, status: 'PRESENT', worker: { zoneId: req.user.zoneId } } })
        : prisma.workerAttendance.count({ where: { date: { gte: today }, status: 'PRESENT' } }),
      prisma.worker.count({ where: { isActive: true, ...(isManager ? { zoneId: req.user.zoneId } : {}) } })
    ]);

    // Recent vehicle entries/exits
    const recentEntries = await prisma.vehicleLog.findMany({
      where: zoneFilter,
      take: 10, orderBy: { entryTime: 'desc' },
      include: { zone: { select: { name: true } } }
    });

    // Recent complaints
    const recentComplaints = await prisma.complaint.findMany({
      where: isManager ? { zoneId: req.user.zoneId } : {},
      take: 5, orderBy: { createdAt: 'desc' },
      include: { createdBy: { select: { firstName: true, lastName: true } } }
    });

    // Recent activity feed
    const recentActivity = await prisma.activityLog.findMany({
      where: isManager ? { userId: req.user.id } : {},
      take: 15, orderBy: { createdAt: 'desc' },
      include: { user: { select: { firstName: true, lastName: true, role: true } } }
    });

    // Occupancy by zone
    const zones = await prisma.parkingZone.findMany({
      where: { isActive: true, ...(isManager ? { id: req.user.zoneId } : {}) },
      include: {
        parkingSlots: { select: { status: true } }
      }
    });

    const zoneOccupancy = zones.map(z => ({
      id: z.id, name: z.name,
      total: z.parkingSlots.length,
      occupied: z.parkingSlots.filter(s => s.status === 'OCCUPIED').length,
      available: z.parkingSlots.filter(s => s.status === 'AVAILABLE').length,
      reserved: z.parkingSlots.filter(s => s.status === 'RESERVED').length,
      occupancyRate: z.parkingSlots.length > 0 ? Math.round((z.parkingSlots.filter(s => s.status === 'OCCUPIED').length / z.parkingSlots.length) * 100) : 0
    }));

    // Check for capacity warnings (>90%)
    const capacityWarnings = zoneOccupancy.filter(z => z.occupancyRate >= 90);

    res.json({
      cards: {
        totalVehiclesActive: activeVehicles,
        occupiedSlots,
        availableSlots,
        reservedSlots,
        maintenanceSlots,
        todayRevenue: (todayRevenue._sum.amount || 0) + (todayDueRevenue._sum.amount || 0),
        pendingPayments: pendingPayments._sum.amount || 0,
        pendingPaymentCount: pendingPayments._count.id,
        blacklistedVehicles: blacklistedCount,
        activeComplaints,
        workersOnDuty,
        totalWorkers,
        todayEntries: todayVehicleLogs,
        totalZones,
        totalSlots
      },
      recentEntries,
      recentComplaints,
      recentActivity,
      zoneOccupancy,
      capacityWarnings
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch authority dashboard', details: error.message });
  }
};

// Dashboard charts data
const getDashboardCharts = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Zone filter for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;

    // Daily revenue trend (last 30 days)
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [payments, paidDues] = await Promise.all([
      isManager
        ? prisma.payment.findMany({
            where: { status: 'COMPLETED', paidAt: { gte: thirtyDaysAgo }, reservation: { slot: { zoneId: req.user.zoneId } } },
            select: { amount: true, paidAt: true }
          })
        : prisma.payment.findMany({
            where: { status: 'COMPLETED', paidAt: { gte: thirtyDaysAgo } },
            select: { amount: true, paidAt: true }
          }),
      prisma.paymentDue.findMany({
        where: { status: 'PAID', paidAt: { gte: thirtyDaysAgo }, ...(isManager ? { zoneId: req.user.zoneId } : {}) },
        select: { amount: true, paidAt: true }
      })
    ]);

    const revenueByDay = {};
    for (let i = 0; i < 30; i++) {
      const d = new Date(thirtyDaysAgo);
      d.setDate(d.getDate() + i);
      revenueByDay[d.toISOString().split('T')[0]] = 0;
    }
    [...payments, ...paidDues].forEach(p => {
      if (p.paidAt) {
        const key = p.paidAt.toISOString().split('T')[0];
        if (revenueByDay[key] !== undefined) revenueByDay[key] += p.amount;
      }
    });
    const dailyRevenue = Object.entries(revenueByDay).map(([date, amount]) => ({ date, amount }));

    // Peak parking hours (entries by hour)
    const vehicleLogs = await prisma.vehicleLog.findMany({
      where: { entryTime: { gte: thirtyDaysAgo }, ...(isManager ? { zoneId: req.user.zoneId } : {}) },
      select: { entryTime: true }
    });

    const hourly = new Array(24).fill(0);
    vehicleLogs.forEach(v => { hourly[v.entryTime.getHours()]++; });
    const peakHours = hourly.map((count, hour) => ({ hour, count }));

    // Most active zones
    const zoneActivity = await prisma.vehicleLog.groupBy({
      by: ['zoneId'],
      where: { entryTime: { gte: thirtyDaysAgo }, ...(isManager ? { zoneId: req.user.zoneId } : {}) },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10
    });

    const zoneIds = zoneActivity.map(z => z.zoneId);
    const zoneNames = await prisma.parkingZone.findMany({
      where: { id: { in: zoneIds } },
      select: { id: true, name: true }
    });
    const zoneNameMap = Object.fromEntries(zoneNames.map(z => [z.id, z.name]));

    const activeZones = zoneActivity.map(z => ({
      zoneId: z.zoneId, name: zoneNameMap[z.zoneId] || 'Unknown', entries: z._count.id
    }));

    // Complaint trends (last 30 days)
    const complaints = await prisma.complaint.findMany({
      where: { createdAt: { gte: thirtyDaysAgo }, ...(isManager ? { zoneId: req.user.zoneId } : {}) },
      select: { createdAt: true, status: true }
    });

    const complaintsByDay = {};
    for (let i = 0; i < 30; i++) {
      const d = new Date(thirtyDaysAgo);
      d.setDate(d.getDate() + i);
      complaintsByDay[d.toISOString().split('T')[0]] = 0;
    }
    complaints.forEach(c => {
      const key = c.createdAt.toISOString().split('T')[0];
      if (complaintsByDay[key] !== undefined) complaintsByDay[key]++;
    });
    const complaintTrend = Object.entries(complaintsByDay).map(([date, count]) => ({ date, count }));

    // Payment status distribution
    const paymentDist = isManager
      ? await prisma.payment.groupBy({
          by: ['status'],
          where: { reservation: { slot: { zoneId: req.user.zoneId } } },
          _count: { id: true },
          _sum: { amount: true }
        })
      : await prisma.payment.groupBy({
          by: ['status'],
          _count: { id: true },
          _sum: { amount: true }
        });

    // Blacklist reports (by type)
    const blacklistDist = await prisma.blacklistedVehicle.groupBy({
      by: ['blacklistType'],
      where: { isActive: true },
      _count: { id: true }
    });

    res.json({
      dailyRevenue,
      peakHours,
      activeZones,
      complaintTrend,
      paymentDistribution: paymentDist.map(p => ({ status: p.status, count: p._count.id, amount: p._sum.amount || 0 })),
      blacklistDistribution: blacklistDist.map(b => ({ type: b.blacklistType, count: b._count.id }))
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch chart data', details: error.message });
  }
};

module.exports = { getAuthorityDashboard, getDashboardCharts };
