const prisma = require('../config/database');

exports.getDashboardAnalytics = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalZones, totalSlots, totalReservations, totalRevenue, totalDueRevenue,
      todayReservations, activeReservations, slotStats, recentLogs
    ] = await Promise.all([
      prisma.parkingZone.count({ where: { isActive: true } }),
      prisma.parkingSlot.count(),
      prisma.reservation.count(),
      prisma.payment.aggregate({ _sum: { amount: true }, where: { status: 'COMPLETED' } }),
      prisma.paymentDue.aggregate({ _sum: { amount: true }, where: { status: 'PAID' } }),
      prisma.reservation.count({ where: { createdAt: { gte: today } } }),
      prisma.reservation.count({ where: { status: { in: ['CONFIRMED', 'ACTIVE'] } } }),
      prisma.parkingSlot.groupBy({ by: ['status'], _count: { id: true } }),
      prisma.vehicleLog.findMany({
        take: 10, orderBy: { entryTime: 'desc' },
        include: { zone: { select: { name: true } } }
      })
    ]);

    const occupancyRate = slotStats.reduce((acc, s) => {
      if (s.status === 'OCCUPIED') acc.occupied = s._count.id;
      acc.total += s._count.id;
      return acc;
    }, { occupied: 0, total: 0 });

    res.json({
      overview: {
        totalZones, totalSlots, totalReservations,
        totalRevenue: (totalRevenue._sum.amount || 0) + (totalDueRevenue._sum.amount || 0),
        todayReservations, activeReservations,
        occupancyRate: occupancyRate.total > 0 ? Math.round((occupancyRate.occupied / occupancyRate.total) * 100) : 0
      },
      slotDistribution: slotStats.map(s => ({ status: s.status, count: s._count.id })),
      recentVehicleLogs: recentLogs
    });
  } catch (error) {
    next(error);
  }
};

exports.getRevenueAnalytics = async (req, res, next) => {
  try {
    const { period = '7days' } = req.query;
    let dateFrom = new Date();

    switch (period) {
      case '7days': dateFrom.setDate(dateFrom.getDate() - 7); break;
      case '30days': dateFrom.setDate(dateFrom.getDate() - 30); break;
      case '90days': dateFrom.setDate(dateFrom.getDate() - 90); break;
      case '1year': dateFrom.setFullYear(dateFrom.getFullYear() - 1); break;
      default: dateFrom.setDate(dateFrom.getDate() - 7);
    }

    const [payments, paidDues] = await Promise.all([
      prisma.payment.findMany({
        where: { status: 'COMPLETED', paidAt: { gte: dateFrom } },
        orderBy: { paidAt: 'asc' }
      }),
      prisma.paymentDue.findMany({
        where: { status: 'PAID', paidAt: { gte: dateFrom } },
        orderBy: { paidAt: 'asc' }
      })
    ]);

    // Group by date (include both reservation payments and paid dues)
    const revenueByDate = {};
    [...payments, ...paidDues].forEach(p => {
      if (p.paidAt) {
        const date = p.paidAt.toISOString().split('T')[0];
        revenueByDate[date] = (revenueByDate[date] || 0) + p.amount;
      }
    });

    const totalRevenue = [...payments, ...paidDues].reduce((sum, p) => sum + p.amount, 0);
    const avgDaily = Object.keys(revenueByDate).length > 0 ? totalRevenue / Object.keys(revenueByDate).length : 0;

    res.json({
      totalRevenue,
      avgDailyRevenue: Math.round(avgDaily * 100) / 100,
      transactionCount: payments.length + paidDues.length,
      revenueByDate: Object.entries(revenueByDate).map(([date, amount]) => ({ date, amount }))
    });
  } catch (error) {
    next(error);
  }
};

exports.getCongestionAnalytics = async (req, res, next) => {
  try {
    const analytics = await prisma.trafficAnalytics.findMany({
      orderBy: { date: 'desc' },
      take: 100,
      include: { zone: { select: { name: true, city: true } } }
    });

    // Get current congestion per zone
    const zones = await prisma.parkingZone.findMany({
      where: { isActive: true },
      include: { parkingSlots: { select: { status: true } } }
    });

    const congestionData = zones.map(zone => {
      const total = zone.parkingSlots.length;
      const occupied = zone.parkingSlots.filter(s => s.status === 'OCCUPIED' || s.status === 'RESERVED').length;
      const rate = total > 0 ? (occupied / total) * 100 : 0;
      let level = 'LOW';
      if (rate > 80) level = 'CRITICAL';
      else if (rate > 60) level = 'HIGH';
      else if (rate > 40) level = 'MEDIUM';

      return {
        zoneId: zone.id, zoneName: zone.name, city: zone.city,
        latitude: zone.latitude, longitude: zone.longitude,
        total, occupied, occupancyRate: Math.round(rate), congestionLevel: level
      };
    });

    res.json({ currentCongestion: congestionData, historicalData: analytics });
  } catch (error) {
    next(error);
  }
};

exports.getOccupancyTrends = async (req, res, next) => {
  try {
    const { zoneId, days = 7 } = req.query;
    const dateFrom = new Date();
    dateFrom.setDate(dateFrom.getDate() - parseInt(days));

    const where = { date: { gte: dateFrom } };
    if (zoneId) where.zoneId = zoneId;

    const analytics = await prisma.trafficAnalytics.findMany({
      where,
      orderBy: { date: 'asc' },
      include: { zone: { select: { name: true } } }
    });

    res.json(analytics);
  } catch (error) {
    next(error);
  }
};

exports.getPeakHourAnalysis = async (req, res, next) => {
  try {
    const analytics = await prisma.trafficAnalytics.groupBy({
      by: ['hour'],
      _avg: { avgOccupancy: true, totalEntries: true },
      _max: { peakOccupancy: true },
      where: { hour: { not: null } }
    });

    const peakHours = analytics
      .sort((a, b) => (b._avg.totalEntries || 0) - (a._avg.totalEntries || 0))
      .map(h => ({
        hour: h.hour,
        avgOccupancy: Math.round(h._avg.avgOccupancy || 0),
        avgEntries: Math.round(h._avg.totalEntries || 0),
        peakOccupancy: h._max.peakOccupancy
      }));

    res.json(peakHours);
  } catch (error) {
    next(error);
  }
};
