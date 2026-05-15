const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Get all activity logs
const getActivityLogs = async (req, res) => {
  try {
    const { page = 1, limit = 20, module, action, userId, search } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};

    if (module) where.module = module;
    if (action) where.action = action;
    if (userId) where.userId = userId;
    if (search) {
      where.OR = [
        { description: { contains: search, mode: 'insensitive' } },
        { action: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true, role: true } }
        }
      }),
      prisma.activityLog.count({ where })
    ]);

    res.json({
      logs,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch activity logs', details: error.message });
  }
};

// Get recent activity (for dashboard feed)
const getRecentActivity = async (req, res) => {
  try {
    const { limit = 20 } = req.query;
    const logs = await prisma.activityLog.findMany({
      take: parseInt(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, role: true } }
      }
    });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch recent activity', details: error.message });
  }
};

// Create activity log (utility - also used internally)
const createLog = async (req, res) => {
  try {
    const { action, module, description, targetId, previousValue, newValue } = req.body;
    const log = await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action, module, description, targetId, previousValue, newValue,
        ipAddress: req.ip
      }
    });
    res.status(201).json(log);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create log', details: error.message });
  }
};

// Get activity stats
const getActivityStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [totalToday, totalAll, byModule, byAction] = await Promise.all([
      prisma.activityLog.count({ where: { createdAt: { gte: today } } }),
      prisma.activityLog.count(),
      prisma.activityLog.groupBy({ by: ['module'], _count: { id: true } }),
      prisma.activityLog.groupBy({ by: ['action'], _count: { id: true }, orderBy: { _count: { id: 'desc' } }, take: 10 })
    ]);

    res.json({
      totalToday, totalAll,
      byModule: byModule.map(m => ({ module: m.module, count: m._count.id })),
      topActions: byAction.map(a => ({ action: a.action, count: a._count.id }))
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
};

module.exports = { getActivityLogs, getRecentActivity, createLog, getActivityStats };
