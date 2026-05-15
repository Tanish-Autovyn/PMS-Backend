const prisma = require('../config/database');
const { AppError } = require('../middleware/error.middleware');

exports.createPayment = async (req, res, next) => {
  try {
    const { reservationId, amount, method } = req.body;

    const reservation = await prisma.reservation.findUnique({ where: { id: reservationId } });
    if (!reservation) throw new AppError('Reservation not found', 404);

    const payment = await prisma.payment.create({
      data: {
        reservationId, userId: req.user.id, amount: parseFloat(amount),
        method: method || 'CASH', status: 'COMPLETED',
        transactionId: `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        paidAt: new Date()
      },
      include: { reservation: true }
    });

    res.status(201).json({ message: 'Payment successful', payment });
  } catch (error) {
    next(error);
  }
};

exports.getUserPayments = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where: { userId: req.user.id }, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: { reservation: { select: { vehicleNumber: true, startTime: true, endTime: true } } }
      }),
      prisma.payment.count({ where: { userId: req.user.id } })
    ]);

    res.json({
      payments,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.getAllPayments = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, method } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};
    if (status) where.status = status;
    if (method) where.method = method;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          reservation: { select: { vehicleNumber: true, startTime: true } }
        }
      }),
      prisma.payment.count({ where })
    ]);

    res.json({
      payments,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};
