const prisma = require('../config/database');
const { AppError } = require('../middleware/error.middleware');

exports.getPricingRules = async (req, res, next) => {
  try {
    const { zoneId, isActive } = req.query;
    const where = {};
    if (zoneId) where.zoneId = zoneId;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    const rules = await prisma.pricingRule.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { zone: { select: { name: true, city: true } } }
    });
    res.json(rules);
  } catch (error) {
    next(error);
  }
};

exports.createPricingRule = async (req, res, next) => {
  try {
    const { zoneId, name, baseRate, peakRate, peakStart, peakEnd, weekendRate, slotType } = req.body;

    const rule = await prisma.pricingRule.create({
      data: {
        zoneId, name, baseRate: parseFloat(baseRate),
        peakRate: peakRate ? parseFloat(peakRate) : null,
        peakStart, peakEnd,
        weekendRate: weekendRate ? parseFloat(weekendRate) : null,
        slotType: slotType || 'REGULAR'
      },
      include: { zone: { select: { name: true } } }
    });
    res.status(201).json({ message: 'Pricing rule created', rule });
  } catch (error) {
    next(error);
  }
};

exports.updatePricingRule = async (req, res, next) => {
  try {
    const { name, baseRate, peakRate, peakStart, peakEnd, weekendRate, isActive } = req.body;
    const rule = await prisma.pricingRule.update({
      where: { id: req.params.id },
      data: {
        name, baseRate: baseRate ? parseFloat(baseRate) : undefined,
        peakRate: peakRate ? parseFloat(peakRate) : undefined,
        peakStart, peakEnd,
        weekendRate: weekendRate ? parseFloat(weekendRate) : undefined,
        isActive
      }
    });
    res.json({ message: 'Pricing rule updated', rule });
  } catch (error) {
    next(error);
  }
};

exports.deletePricingRule = async (req, res, next) => {
  try {
    await prisma.pricingRule.delete({ where: { id: req.params.id } });
    res.json({ message: 'Pricing rule deleted' });
  } catch (error) {
    next(error);
  }
};
