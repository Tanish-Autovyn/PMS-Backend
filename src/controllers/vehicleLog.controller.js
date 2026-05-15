const prisma = require('../config/database');
const { AppError } = require('../middleware/error.middleware');

exports.createVehicleLog = async (req, res, next) => {
  try {
    const { vehicleNumber, vehicleType, zoneId, userId } = req.body;

    // Check if vehicle is blacklisted and send alert
    const blacklisted = await prisma.blacklistedVehicle.findFirst({
      where: { vehicleNumber: { equals: vehicleNumber, mode: 'insensitive' }, isActive: true }
    });
    if (blacklisted) {
      const io = req.app.get('io');
      if (io) {
        io.to('admin-room').emit('blacklist:alert', {
          vehicleNumber,
          reason: blacklisted.reason,
          blacklistType: blacklisted.blacklistType,
          message: `⚠️ BLACKLISTED VEHICLE ENTERING PARKING: ${vehicleNumber}`
        });
      }
      // Create notification for admins + concerned zone manager
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
      const zoneManager = await prisma.user.findFirst({ where: { role: 'PARKING_MANAGER', zoneId, isActive: true } });
      if (zoneManager) admins.push(zoneManager);
      for (const admin of admins) {
        await prisma.notification.create({
          data: {
            userId: admin.id,
            title: '⚠️ Blacklisted Vehicle Entry Alert',
            message: `Blacklisted vehicle ${vehicleNumber} is entering the parking zone! Reason: ${blacklisted.reason}`,
            type: 'ALERT',
            metadata: { vehicleNumber, blacklistId: blacklisted.id, zoneId }
          }
        });
        if (io) io.to(`user:${admin.id}`).emit('notification:new', { title: '⚠️ Blacklisted Vehicle Entry', message: `Blacklisted vehicle ${vehicleNumber} entering parking!` });
      }
    }

    const log = await prisma.vehicleLog.create({
      data: { vehicleNumber, vehicleType, zoneId, userId, entryTime: new Date() },
      include: { zone: { select: { name: true } } }
    });

    const io = req.app.get('io');
    if (io) io.emit('vehicle:entry', log);

    res.status(201).json({ message: 'Vehicle entry logged', log });
  } catch (error) {
    next(error);
  }
};

exports.exitVehicle = async (req, res, next) => {
  try {
    const log = await prisma.vehicleLog.update({
      where: { id: req.params.id },
      data: { exitTime: new Date() }
    });

    // Calculate duration
    const duration = Math.ceil((log.exitTime - log.entryTime) / (1000 * 60));
    await prisma.vehicleLog.update({
      where: { id: req.params.id },
      data: { duration }
    });

    const io = req.app.get('io');
    if (io) io.emit('vehicle:exit', { ...log, duration });

    res.json({ message: 'Vehicle exit logged', log: { ...log, duration } });
  } catch (error) {
    next(error);
  }
};

exports.getAllLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search, zoneId, dateFrom, dateTo } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    if (search) where.vehicleNumber = { contains: search, mode: 'insensitive' };
    // Zone-specific filtering for managers
    if (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.zoneId = req.user.zoneId;
    } else if (zoneId) {
      where.zoneId = zoneId;
    }
    if (dateFrom || dateTo) {
      where.entryTime = {};
      if (dateFrom) where.entryTime.gte = new Date(dateFrom);
      if (dateTo) where.entryTime.lte = new Date(dateTo);
    }

    const [logs, total] = await Promise.all([
      prisma.vehicleLog.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { entryTime: 'desc' },
        include: {
          zone: { select: { name: true, city: true } },
          user: { select: { firstName: true, lastName: true } }
        }
      }),
      prisma.vehicleLog.count({ where })
    ]);

    res.json({
      logs,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.getActiveVehicles = async (req, res, next) => {
  try {
    const zoneFilter = (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) ? { zoneId: req.user.zoneId } : {};
    const logs = await prisma.vehicleLog.findMany({
      where: { exitTime: null, ...zoneFilter },
      orderBy: { entryTime: 'desc' },
      include: {
        zone: { select: { name: true } },
        user: { select: { firstName: true, lastName: true } }
      }
    });
    res.json(logs);
  } catch (error) {
    next(error);
  }
};
