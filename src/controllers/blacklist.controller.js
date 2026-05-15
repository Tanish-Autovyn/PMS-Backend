const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { emitToAdmins, emitToAll } = require('../sockets/socket');

// Get all blacklisted vehicles
const getAllBlacklisted = async (req, res) => {
  try {
    const { page = 1, limit = 10, search, isActive, blacklistType } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};

    // Zone-specific filtering for managers
    if (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.zoneId = req.user.zoneId;
    }

    if (isActive !== undefined) where.isActive = isActive === 'true';
    if (blacklistType) where.blacklistType = blacklistType;
    if (search) {
      where.OR = [
        { vehicleNumber: { contains: search, mode: 'insensitive' } },
        { reason: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [vehicles, total] = await Promise.all([
      prisma.blacklistedVehicle.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' }
      }),
      prisma.blacklistedVehicle.count({ where })
    ]);

    res.json({
      vehicles,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch blacklisted vehicles', details: error.message });
  }
};

// Check if vehicle is blacklisted
const checkVehicle = async (req, res) => {
  try {
    const { vehicleNumber } = req.params;
    const blacklisted = await prisma.blacklistedVehicle.findFirst({
      where: { vehicleNumber: { equals: vehicleNumber, mode: 'insensitive' }, isActive: true }
    });

    if (blacklisted) {
      // Real-time alert for blacklisted vehicle detected
      emitToAdmins('blacklist:alert', {
        vehicleNumber,
        reason: blacklisted.reason,
        blacklistType: blacklisted.blacklistType,
        message: `⚠️ BLACKLISTED VEHICLE DETECTED: ${vehicleNumber}`
      });

      // Create notification for admins + concerned zone manager
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
      if (blacklisted.zoneId) {
        const zoneManager = await prisma.user.findFirst({ where: { role: 'PARKING_MANAGER', zoneId: blacklisted.zoneId } });
        if (zoneManager) admins.push(zoneManager);
      }
      for (const admin of admins) {
        await prisma.notification.create({
          data: {
            userId: admin.id,
            title: '⚠️ Blacklisted Vehicle Alert',
            message: `Blacklisted vehicle ${vehicleNumber} detected! Reason: ${blacklisted.reason}`,
            type: 'ALERT',
            metadata: { vehicleNumber, blacklistId: blacklisted.id }
          }
        });
      }
    }

    res.json({ isBlacklisted: !!blacklisted, details: blacklisted });
  } catch (error) {
    res.status(500).json({ error: 'Failed to check vehicle', details: error.message });
  }
};

// Blacklist a vehicle
const blacklistVehicle = async (req, res) => {
  try {
    const { vehicleNumber, reason, blacklistType, notes, duration } = req.body;

    // Check if already blacklisted
    const existing = await prisma.blacklistedVehicle.findFirst({
      where: { vehicleNumber: { equals: vehicleNumber, mode: 'insensitive' }, isActive: true }
    });
    if (existing) return res.status(400).json({ error: 'Vehicle already blacklisted' });

    const expiresAt = duration ? new Date(Date.now() + duration * 24 * 60 * 60 * 1000) : null;

    const { zoneId } = req.body;
    const vehicle = await prisma.blacklistedVehicle.create({
      data: {
        vehicleNumber: vehicleNumber.toUpperCase(),
        reason,
        blacklistType: blacklistType || 'MANUAL',
        notes,
        duration,
        expiresAt,
        blacklistedBy: req.user.id,
        zoneId: zoneId || (req.user.role === 'PARKING_MANAGER' ? req.user.zoneId : null)
      }
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'VEHICLE_BLACKLISTED',
        module: 'BLACKLIST',
        description: `Vehicle ${vehicleNumber} blacklisted: ${reason}`,
        targetId: vehicle.id
      }
    });

    emitToAdmins('blacklist:added', vehicle);
    res.status(201).json(vehicle);
  } catch (error) {
    res.status(500).json({ error: 'Failed to blacklist vehicle', details: error.message });
  }
};

// Remove from blacklist
const unblacklistVehicle = async (req, res) => {
  try {
    const vehicle = await prisma.blacklistedVehicle.update({
      where: { id: req.params.id },
      data: { isActive: false }
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'VEHICLE_UNBLACKLISTED',
        module: 'BLACKLIST',
        description: `Vehicle ${vehicle.vehicleNumber} removed from blacklist`,
        targetId: vehicle.id
      }
    });

    emitToAdmins('blacklist:removed', vehicle);
    res.json({ message: 'Vehicle removed from blacklist', vehicle });
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove from blacklist', details: error.message });
  }
};

// Auto-blacklist check (vehicles with 3+ unpaid dues)
const autoBlacklistCheck = async (req, res) => {
  try {
    const duesByVehicle = await prisma.paymentDue.groupBy({
      by: ['vehicleNumber'],
      where: { status: { in: ['PENDING', 'OVERDUE'] } },
      _count: { id: true }
    });

    const toBlacklist = duesByVehicle.filter(d => d._count.id >= 3);
    const results = [];

    for (const item of toBlacklist) {
      const existing = await prisma.blacklistedVehicle.findFirst({
        where: { vehicleNumber: item.vehicleNumber, isActive: true }
      });
      if (!existing) {
        const bl = await prisma.blacklistedVehicle.create({
          data: {
            vehicleNumber: item.vehicleNumber,
            reason: `Auto-blacklisted: ${item._count.id} unpaid dues`,
            blacklistType: 'UNPAID_DUES',
            blacklistedBy: 'SYSTEM'
          }
        });
        results.push(bl);
        emitToAdmins('blacklist:auto', bl);
      }
    }

    res.json({ message: `Auto-blacklist check complete`, blacklisted: results.length, vehicles: results });
  } catch (error) {
    res.status(500).json({ error: 'Auto-blacklist check failed', details: error.message });
  }
};

// Get blacklist stats
const getBlacklistStats = async (req, res) => {
  try {
    // Zone-specific filtering for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const zoneFilter = isManager ? { zoneId: req.user.zoneId } : {};

    const [total, active, manual, unpaidDues, fraud] = await Promise.all([
      prisma.blacklistedVehicle.count({ where: { ...zoneFilter } }),
      prisma.blacklistedVehicle.count({ where: { isActive: true, ...zoneFilter } }),
      prisma.blacklistedVehicle.count({ where: { blacklistType: 'MANUAL', isActive: true, ...zoneFilter } }),
      prisma.blacklistedVehicle.count({ where: { blacklistType: 'UNPAID_DUES', isActive: true, ...zoneFilter } }),
      prisma.blacklistedVehicle.count({ where: { blacklistType: 'FRAUD', isActive: true, ...zoneFilter } })
    ]);

    res.json({ total, active, inactive: total - active, byType: { manual, unpaidDues, fraud } });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
};

module.exports = { getAllBlacklisted, checkVehicle, blacklistVehicle, unblacklistVehicle, autoBlacklistCheck, getBlacklistStats };
