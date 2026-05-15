const prisma = require('../config/database');

exports.generateReport = async (req, res, next) => {
  try {
    const { title, type, dateFrom, dateTo } = req.body;
    let data = {};

    switch (type) {
      case 'REVENUE':
        const payments = await prisma.payment.findMany({
          where: { paidAt: { gte: new Date(dateFrom), lte: new Date(dateTo) }, status: 'COMPLETED' }
        });
        data = {
          totalRevenue: payments.reduce((sum, p) => sum + p.amount, 0),
          transactionCount: payments.length,
          avgTransaction: payments.length > 0 ? payments.reduce((sum, p) => sum + p.amount, 0) / payments.length : 0
        };
        break;

      case 'OCCUPANCY':
        const analytics = await prisma.trafficAnalytics.findMany({
          where: { date: { gte: new Date(dateFrom), lte: new Date(dateTo) } }
        });
        data = {
          avgOccupancy: analytics.length > 0 ? analytics.reduce((sum, a) => sum + a.avgOccupancy, 0) / analytics.length : 0,
          peakOccupancy: Math.max(...analytics.map(a => a.peakOccupancy), 0),
          totalEntries: analytics.reduce((sum, a) => sum + a.totalEntries, 0)
        };
        break;

      case 'TRAFFIC':
        const logs = await prisma.vehicleLog.findMany({
          where: { entryTime: { gte: new Date(dateFrom), lte: new Date(dateTo) } }
        });
        data = {
          totalVehicles: logs.length,
          avgDuration: logs.filter(l => l.duration).reduce((sum, l) => sum + l.duration, 0) / (logs.filter(l => l.duration).length || 1)
        };
        break;

      default:
        data = { message: 'Custom report' };
    }

    const report = await prisma.report.create({
      data: {
        title, type,
        dateFrom: new Date(dateFrom), dateTo: new Date(dateTo),
        data, generatedBy: req.user.id
      }
    });

    res.status(201).json({ message: 'Report generated', report });
  } catch (error) {
    next(error);
  }
};

exports.getAllReports = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, type } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};
    if (type) where.type = type;

    const [reports, total] = await Promise.all([
      prisma.report.findMany({ where, skip, take: parseInt(limit), orderBy: { createdAt: 'desc' } }),
      prisma.report.count({ where })
    ]);

    res.json({
      reports,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.getReportById = async (req, res, next) => {
  try {
    const report = await prisma.report.findUnique({ where: { id: req.params.id } });
    if (!report) return res.status(404).json({ error: 'Report not found' });
    res.json(report);
  } catch (error) {
    next(error);
  }
};

exports.deleteReport = async (req, res, next) => {
  try {
    await prisma.report.delete({ where: { id: req.params.id } });
    res.json({ message: 'Report deleted' });
  } catch (error) {
    next(error);
  }
};
