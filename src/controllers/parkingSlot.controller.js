const prisma = require('../config/database');
const { AppError } = require('../middleware/error.middleware');

exports.getSlotsByZone = async (req, res, next) => {
  try {
    const { zoneId } = req.params;
    const { status, type, floor } = req.query;

    const where = { zoneId };
    if (status) where.status = status;
    if (type) where.type = type;
    if (floor) where.floor = parseInt(floor);

    const slots = await prisma.parkingSlot.findMany({
      where,
      orderBy: [{ floor: 'asc' }, { slotNumber: 'asc' }],
      include: {
        reservations: {
          where: { status: { in: ['CONFIRMED', 'ACTIVE'] } },
          take: 1,
          orderBy: { startTime: 'desc' }
        }
      }
    });

    res.json(slots);
  } catch (error) {
    next(error);
  }
};

exports.getAllSlots = async (req, res, next) => {
  try {
    const { page = 1, limit = 50, status, zoneId } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};
    if (status) where.status = status;
    if (zoneId) where.zoneId = zoneId;

    const [slots, total] = await Promise.all([
      prisma.parkingSlot.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { slotNumber: 'asc' },
        include: {
          zone: { select: { name: true, city: true } },
          reservations: {
            where: { status: { in: ['ACTIVE', 'CONFIRMED'] } },
            take: 1,
            orderBy: { startTime: 'desc' },
            select: { vehicleNumber: true, startTime: true, endTime: true, actualEntry: true, status: true, userId: true, totalAmount: true }
          }
        }
      }),
      prisma.parkingSlot.count({ where })
    ]);

    // Flatten active reservation info onto the slot
    const enrichedSlots = slots.map(slot => ({
      ...slot,
      activeReservation: slot.reservations?.[0] || null,
      reservations: undefined
    }));

    res.json({
      slots: enrichedSlots,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.updateSlotStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const slot = await prisma.parkingSlot.update({
      where: { id: req.params.id },
      data: { status }
    });

    const io = req.app.get('io');
    if (io) io.emit('slot:updated', slot);

    res.json({ message: 'Slot status updated', slot });
  } catch (error) {
    next(error);
  }
};

exports.createSlot = async (req, res, next) => {
  try {
    const { slotNumber, floor, section, type, zoneId } = req.body;
    const slot = await prisma.parkingSlot.create({
      data: { slotNumber, floor: parseInt(floor), section, type, zoneId }
    });
    res.status(201).json({ message: 'Slot created', slot });
  } catch (error) {
    next(error);
  }
};

exports.deleteSlot = async (req, res, next) => {
  try {
    await prisma.parkingSlot.update({
      where: { id: req.params.id },
      data: { isActive: false }
    });
    res.json({ message: 'Slot deactivated' });
  } catch (error) {
    next(error);
  }
};

exports.getSlotAvailability = async (req, res, next) => {
  try {
    const stats = await prisma.parkingSlot.groupBy({
      by: ['status'],
      _count: { id: true }
    });

    const availability = {
      available: 0, reserved: 0, occupied: 0, maintenance: 0, total: 0
    };

    stats.forEach(s => {
      availability[s.status.toLowerCase()] = s._count.id;
      availability.total += s._count.id;
    });

    res.json(availability);
  } catch (error) {
    next(error);
  }
};
