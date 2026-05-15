const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Search vehicle history
const searchVehicleHistory = async (req, res) => {
  try {
    const { vehicleNumber, phone, ticketId } = req.query;

    if (!vehicleNumber && !phone && !ticketId) {
      return res.status(400).json({ error: 'Provide vehicleNumber, phone, or ticketId to search' });
    }

    let result = { vehicle: null, entries: [], reservations: [], payments: [], dues: [], blacklistHistory: [], complaints: [] };

    if (ticketId) {
      // Search by reservation/ticket ID
      const reservation = await prisma.reservation.findUnique({
        where: { id: ticketId },
        include: { slot: { include: { zone: true } }, payment: true, user: { select: { firstName: true, lastName: true, email: true, phone: true } } }
      });
      if (reservation) {
        result.vehicle = reservation.vehicleNumber;
        result.reservations = [reservation];
        if (reservation.payment) result.payments = [reservation.payment];
      }
      return res.json(result);
    }

    let searchVehicle = vehicleNumber;

    if (phone && !vehicleNumber) {
      // Find vehicle by user phone
      const user = await prisma.user.findFirst({ where: { phone: { contains: phone } } });
      if (user) {
        const logs = await prisma.vehicleLog.findMany({ where: { userId: user.id }, take: 1, orderBy: { createdAt: 'desc' } });
        if (logs.length > 0) searchVehicle = logs[0].vehicleNumber;
        const reservations = await prisma.reservation.findMany({ where: { userId: user.id }, take: 1, orderBy: { createdAt: 'desc' } });
        if (reservations.length > 0) searchVehicle = searchVehicle || reservations[0].vehicleNumber;
      }
      if (!searchVehicle) return res.json(result);
    }

    if (!searchVehicle) return res.json(result);

    result.vehicle = searchVehicle.toUpperCase();

    // Zone filter for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const zoneFilter = isManager ? { zoneId: req.user.zoneId } : {};

    // Get entry/exit history (vehicle logs)
    result.entries = await prisma.vehicleLog.findMany({
      where: { vehicleNumber: { equals: searchVehicle, mode: 'insensitive' }, ...zoneFilter },
      orderBy: { entryTime: 'desc' },
      take: 50,
      include: { zone: { select: { name: true, address: true } } }
    });

    // Get reservations
    result.reservations = await prisma.reservation.findMany({
      where: {
        vehicleNumber: { equals: searchVehicle, mode: 'insensitive' },
        ...(isManager ? { slot: { zoneId: req.user.zoneId } } : {})
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        slot: { include: { zone: { select: { name: true } } } },
        payment: true
      }
    });

    // Get payment dues
    result.dues = await prisma.paymentDue.findMany({
      where: { vehicleNumber: { equals: searchVehicle, mode: 'insensitive' }, ...(isManager ? { zoneId: req.user.zoneId } : {}) },
      orderBy: { createdAt: 'desc' }
    });

    // Get blacklist history
    result.blacklistHistory = await prisma.blacklistedVehicle.findMany({
      where: { vehicleNumber: { equals: searchVehicle, mode: 'insensitive' } },
      orderBy: { createdAt: 'desc' }
    });

    // Get complaints
    result.complaints = await prisma.complaint.findMany({
      where: { vehicleNumber: { equals: searchVehicle, mode: 'insensitive' } },
      orderBy: { createdAt: 'desc' }
    });

    // Compute summary
    const totalVisits = result.entries.length;
    const totalPayments = result.reservations.reduce((sum, r) => sum + (r.payment?.amount || 0), 0);
    const pendingDues = result.dues.filter(d => d.status === 'PENDING' || d.status === 'OVERDUE').reduce((sum, d) => sum + d.amount, 0);
    const totalDuration = result.entries.reduce((sum, e) => sum + (e.duration || 0), 0);
    const zonesUsed = [...new Set(result.entries.map(e => e.zone?.name).filter(Boolean))];
    const isBlacklisted = result.blacklistHistory.some(b => b.isActive);

    result.summary = {
      totalVisits,
      totalPayments,
      pendingDues,
      totalDurationMinutes: totalDuration,
      zonesUsed,
      isBlacklisted,
      complaintCount: result.complaints.length
    };

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to search vehicle history', details: error.message });
  }
};

// Get vehicle frequency stats (most frequent vehicles)
const getVehicleFrequency = async (req, res) => {
  try {
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const topVehicles = await prisma.vehicleLog.groupBy({
      by: ['vehicleNumber'],
      where: isManager ? { zoneId: req.user.zoneId } : {},
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20
    });

    res.json(topVehicles.map(v => ({ vehicleNumber: v.vehicleNumber, visits: v._count.id })));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch vehicle frequency', details: error.message });
  }
};

module.exports = { searchVehicleHistory, getVehicleFrequency };
