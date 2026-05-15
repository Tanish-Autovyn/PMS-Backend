const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { emitToAdmins } = require('../sockets/socket');

// Get all payment dues
const getAllDues = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, search, vehicleNumber } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};

    // Zone-specific filtering for managers
    if (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.zoneId = req.user.zoneId;
    }

    if (status && status !== 'ALL') where.status = status;
    else if (!status) where.status = { in: ['PENDING', 'OVERDUE'] };
    if (vehicleNumber) where.vehicleNumber = { contains: vehicleNumber, mode: 'insensitive' };
    if (search) {
      where.OR = [
        { vehicleNumber: { contains: search, mode: 'insensitive' } },
        { reason: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [dues, total] = await Promise.all([
      prisma.paymentDue.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' }
      }),
      prisma.paymentDue.count({ where })
    ]);

    res.json({
      dues,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch payment dues', details: error.message });
  }
};

// Create a payment due
const createDue = async (req, res) => {
  try {
    const { vehicleNumber, amount, reason, zoneId, reservationId, notes } = req.body;
    const due = await prisma.paymentDue.create({
      data: { vehicleNumber: vehicleNumber.toUpperCase(), amount, reason, zoneId, reservationId, notes }
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'DUE_CREATED',
        module: 'PAYMENTS',
        description: `Payment due of ₹${amount} created for ${vehicleNumber}`,
        targetId: due.id
      }
    });

    // Check if vehicle should be auto-blacklisted (3+ unpaid dues)
    const dueCount = await prisma.paymentDue.count({
      where: { vehicleNumber: vehicleNumber.toUpperCase(), status: { in: ['PENDING', 'OVERDUE'] } }
    });

    if (dueCount >= 3) {
      const alreadyBlacklisted = await prisma.blacklistedVehicle.findFirst({
        where: { vehicleNumber: vehicleNumber.toUpperCase(), isActive: true }
      });
      if (!alreadyBlacklisted) {
        const bl = await prisma.blacklistedVehicle.create({
          data: {
            vehicleNumber: vehicleNumber.toUpperCase(),
            reason: `Auto-blacklisted: ${dueCount} unpaid dues`,
            blacklistType: 'UNPAID_DUES',
            blacklistedBy: 'SYSTEM'
          }
        });
        emitToAdmins('blacklist:auto', bl);
      }
    }

    emitToAdmins('due:created', due);
    res.status(201).json(due);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create due', details: error.message });
  }
};

// Mark due as paid
const markDuePaid = async (req, res) => {
  try {
    const due = await prisma.paymentDue.update({
      where: { id: req.params.id },
      data: { status: 'PAID', paidAt: new Date() }
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'DUE_PAID',
        module: 'PAYMENTS',
        description: `Payment due of ₹${due.amount} for ${due.vehicleNumber} marked as paid`,
        targetId: due.id
      }
    });

    res.json(due);
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark due as paid', details: error.message });
  }
};

// Waive a due
const waiveDue = async (req, res) => {
  try {
    const due = await prisma.paymentDue.update({
      where: { id: req.params.id },
      data: { status: 'WAIVED', notes: req.body.notes || 'Waived by admin' }
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'DUE_WAIVED',
        module: 'PAYMENTS',
        description: `Payment due of ₹${due.amount} for ${due.vehicleNumber} waived`,
        targetId: due.id
      }
    });

    res.json(due);
  } catch (error) {
    res.status(500).json({ error: 'Failed to waive due', details: error.message });
  }
};

// Get due stats
const getDueStats = async (req, res) => {
  try {
    // Zone-specific filtering for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const zoneFilter = isManager ? { zoneId: req.user.zoneId } : {};

    const [totalPending, totalOverdue, totalPaid, totalWaived] = await Promise.all([
      prisma.paymentDue.aggregate({ where: { status: 'PENDING', ...zoneFilter }, _sum: { amount: true }, _count: { id: true } }),
      prisma.paymentDue.aggregate({ where: { status: 'OVERDUE', ...zoneFilter }, _sum: { amount: true }, _count: { id: true } }),
      prisma.paymentDue.aggregate({ where: { status: 'PAID', ...zoneFilter }, _sum: { amount: true }, _count: { id: true } }),
      prisma.paymentDue.aggregate({ where: { status: 'WAIVED', ...zoneFilter }, _sum: { amount: true }, _count: { id: true } })
    ]);

    // Top unpaid vehicles
    const topUnpaid = await prisma.paymentDue.groupBy({
      by: ['vehicleNumber'],
      where: { status: { in: ['PENDING', 'OVERDUE'] }, ...zoneFilter },
      _sum: { amount: true },
      _count: { id: true },
      orderBy: { _sum: { amount: 'desc' } },
      take: 10
    });

    res.json({
      pending: { amount: totalPending._sum.amount || 0, count: totalPending._count.id },
      overdue: { amount: totalOverdue._sum.amount || 0, count: totalOverdue._count.id },
      paid: { amount: totalPaid._sum.amount || 0, count: totalPaid._count.id },
      waived: { amount: totalWaived._sum.amount || 0, count: totalWaived._count.id },
      topUnpaid: topUnpaid.map(v => ({
        vehicleNumber: v.vehicleNumber,
        totalAmount: v._sum.amount,
        dueCount: v._count.id
      }))
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
};

module.exports = { getAllDues, createDue, markDuePaid, waiveDue, getDueStats };
