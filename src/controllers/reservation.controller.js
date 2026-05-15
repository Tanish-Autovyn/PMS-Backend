const prisma = require('../config/database');
const QRCode = require('qrcode');
const { AppError } = require('../middleware/error.middleware');
const { createNotification } = require('./notification.controller');

// Helper: notify admin + zone manager for a given zoneId
async function notifyAdminAndManager(zoneId, title, message, type, metadata, io) {
  // Find all admins
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true }
  });
  // Find zone manager
  const zoneManagers = zoneId ? await prisma.user.findMany({
    where: { role: 'PARKING_MANAGER', zoneId, isActive: true },
    select: { id: true }
  }) : [];

  const recipients = [...admins, ...zoneManagers];
  for (const recipient of recipients) {
    await createNotification(recipient.id, title, message, type, metadata);
    if (io) {
      io.to(`user:${recipient.id}`).emit('notification:new', {
        title, message, type, createdAt: new Date()
      });
    }
  }
}

exports.createReservation = async (req, res, next) => {
  try {
    const { slotId, vehicleNumber, vehicleType, startTime, endTime, notes } = req.body;
    const userId = req.user.id;

    // Check slot availability
    const slot = await prisma.parkingSlot.findUnique({ where: { id: slotId } });
    if (!slot) throw new AppError('Slot not found', 404);
    if (slot.status !== 'AVAILABLE') throw new AppError('Slot is not available', 400);

    // Check if vehicle is blacklisted and send alert
    const blacklisted = await prisma.blacklistedVehicle.findFirst({
      where: { vehicleNumber: { equals: vehicleNumber, mode: 'insensitive' }, isActive: true }
    });
    if (blacklisted) {
      const io = req.app.get('io');
      // Send real-time alert
      if (io) {
        io.to('admin-room').emit('blacklist:alert', {
          vehicleNumber,
          reason: blacklisted.reason,
          blacklistType: blacklisted.blacklistType,
          message: `⚠️ BLACKLISTED VEHICLE ATTEMPTING BOOKING: ${vehicleNumber}`
        });
      }
      // Create notification for admins + concerned zone manager
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
      const zoneManager = await prisma.user.findFirst({ where: { role: 'PARKING_MANAGER', zoneId: slot.zoneId, isActive: true } });
      if (zoneManager) admins.push(zoneManager);
      for (const admin of admins) {
        await prisma.notification.create({
          data: {
            userId: admin.id,
            title: '⚠️ Blacklisted Vehicle Booking Attempt',
            message: `Blacklisted vehicle ${vehicleNumber} attempted to book a slot! Reason: ${blacklisted.reason}`,
            type: 'ALERT',
            metadata: { vehicleNumber, blacklistId: blacklisted.id, zoneId: slot.zoneId }
          }
        });
        if (io) io.to(`user:${admin.id}`).emit('notification:new', { title: '⚠️ Blacklisted Vehicle Booking Attempt', message: `Blacklisted vehicle ${vehicleNumber} attempted to book a slot!` });
      }
      throw new AppError(`Vehicle ${vehicleNumber} is blacklisted: ${blacklisted.reason}`, 403);
    }

    // Check for overlapping reservations
    const overlapping = await prisma.reservation.findFirst({
      where: {
        slotId,
        status: { in: ['PENDING', 'CONFIRMED', 'ACTIVE'] },
        OR: [
          { startTime: { lte: new Date(endTime) }, endTime: { gte: new Date(startTime) } }
        ]
      }
    });
    if (overlapping) throw new AppError('Slot has overlapping reservation', 409);

    // Calculate pricing — find any active pricing rule for the zone
    const pricingRule = await prisma.pricingRule.findFirst({
      where: { zoneId: slot.zoneId, isActive: true }
    });
    const hours = Math.ceil((new Date(endTime) - new Date(startTime)) / (1000 * 60 * 60));
    const rate = pricingRule?.baseRate || 50;
    const totalAmount = hours * rate;

    // Create reservation
    const reservation = await prisma.reservation.create({
      data: {
        userId, slotId, vehicleNumber, vehicleType,
        startTime: new Date(startTime), endTime: new Date(endTime),
        status: 'CONFIRMED', totalAmount, notes
      },
      include: { slot: { include: { zone: true } }, user: { select: { firstName: true, lastName: true, email: true } } }
    });

    // Generate QR Code
    const qrData = JSON.stringify({ vehicle: vehicleNumber, slot: slot.slotNumber });
    const qrCode = await QRCode.toDataURL(qrData);
    await prisma.reservation.update({ where: { id: reservation.id }, data: { qrCode } });

    // Update slot status
    await prisma.parkingSlot.update({ where: { id: slotId }, data: { status: 'RESERVED' } });

    // Create vehicle log so vehicle shows in vehicle history
    await prisma.vehicleLog.create({
      data: {
        vehicleNumber,
        vehicleType,
        userId,
        zoneId: slot.zoneId,
        entryTime: new Date(startTime)
      }
    });

    // Emit socket event
    const io = req.app.get('io');
    if (io) {
      io.emit('slot:updated', { id: slotId, status: 'RESERVED' });
      io.emit('reservation:created', reservation);
    }

    // Notify admin & zone manager about new booking
    const zoneName = reservation.slot?.zone?.name || 'Parking Zone';
    const slotNumber = reservation.slot?.slotNumber || 'N/A';
    const startFormatted = new Date(startTime).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const endFormatted = new Date(endTime).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    
    await notifyAdminAndManager(
      slot.zoneId,
      'New Booking 🎉',
      `Slot ${slotNumber} at ${zoneName} booked.\n` +
      `Vehicle: ${vehicleNumber}\n` +
      `From: ${startFormatted}\n` +
      `To: ${endFormatted}\n` +
      `Amount: ₹${totalAmount}`,
      'BOOKING_CONFIRMED',
      { reservationId: reservation.id, slotNumber, zoneName, totalAmount },
      io
    );

    res.status(201).json({ message: 'Reservation created', reservation: { ...reservation, qrCode } });
  } catch (error) {
    next(error);
  }
};

exports.getUserReservations = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, search } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = { userId: req.user.id };
    if (status) where.status = status;
    if (search) where.vehicleNumber = { contains: search, mode: 'insensitive' };

    const [reservations, total] = await Promise.all([
      prisma.reservation.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          slot: { include: { zone: { select: { name: true, address: true, city: true } } } },
          payment: true
        }
      }),
      prisma.reservation.count({ where })
    ]);

    res.json({
      reservations,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.getAllReservations = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, search } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};
    if (status) where.status = status;
    if (search) where.vehicleNumber = { contains: search, mode: 'insensitive' };

    // Zone-specific filtering for managers
    if (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.slot = { zoneId: req.user.zoneId };
    }

    const [reservations, total] = await Promise.all([
      prisma.reservation.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { firstName: true, lastName: true, email: true } },
          slot: { include: { zone: { select: { name: true, city: true } } } },
          payment: true
        }
      }),
      prisma.reservation.count({ where })
    ]);

    res.json({
      reservations,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.cancelReservation = async (req, res, next) => {
  try {
    const reservation = await prisma.reservation.findUnique({ where: { id: req.params.id } });
    if (!reservation) throw new AppError('Reservation not found', 404);

    if (req.user.role === 'USER' && reservation.userId !== req.user.id) {
      throw new AppError('Not authorized', 403);
    }

    if (['COMPLETED', 'CANCELLED'].includes(reservation.status)) {
      throw new AppError('Cannot cancel this reservation', 400);
    }

    await prisma.reservation.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' }
    });

    await prisma.parkingSlot.update({
      where: { id: reservation.slotId },
      data: { status: 'AVAILABLE' }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('slot:updated', { id: reservation.slotId, status: 'AVAILABLE' });
      io.emit('reservation:cancelled', { id: req.params.id });
    }

    // Notify admin & zone manager about cancellation
    const cancelledSlot = await prisma.parkingSlot.findUnique({ where: { id: reservation.slotId }, select: { zoneId: true } });
    await notifyAdminAndManager(
      cancelledSlot?.zoneId,
      'Reservation Cancelled',
      `Reservation #${req.params.id.slice(-6).toUpperCase()} has been cancelled.`,
      'BOOKING_CANCELLED',
      { reservationId: req.params.id },
      io
    );

    res.json({ message: 'Reservation cancelled' });
  } catch (error) {
    next(error);
  }
};

exports.checkIn = async (req, res, next) => {
  try {
    const reservation = await prisma.reservation.findUnique({
      where: { id: req.params.id },
      include: { slot: true }
    });
    if (!reservation) throw new AppError('Reservation not found', 404);

    // Check if vehicle is blacklisted and send alert on check-in
    const blacklisted = await prisma.blacklistedVehicle.findFirst({
      where: { vehicleNumber: { equals: reservation.vehicleNumber, mode: 'insensitive' }, isActive: true }
    });
    if (blacklisted) {
      const io = req.app.get('io');
      if (io) {
        io.to('admin-room').emit('blacklist:alert', {
          vehicleNumber: reservation.vehicleNumber,
          reason: blacklisted.reason,
          blacklistType: blacklisted.blacklistType,
          message: `⚠️ BLACKLISTED VEHICLE ENTERING PARKING: ${reservation.vehicleNumber}`
        });
      }
      // Create notification for admins + concerned zone manager
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
      const zoneManager = await prisma.user.findFirst({ where: { role: 'PARKING_MANAGER', zoneId: reservation.slot.zoneId, isActive: true } });
      if (zoneManager) admins.push(zoneManager);
      for (const admin of admins) {
        await prisma.notification.create({
          data: {
            userId: admin.id,
            title: '⚠️ Blacklisted Vehicle Entry Alert',
            message: `Blacklisted vehicle ${reservation.vehicleNumber} is entering the parking zone! Reason: ${blacklisted.reason}`,
            type: 'ALERT',
            metadata: { vehicleNumber: reservation.vehicleNumber, blacklistId: blacklisted.id, zoneId: reservation.slot.zoneId }
          }
        });
        if (io) io.to(`user:${admin.id}`).emit('notification:new', { title: '⚠️ Blacklisted Vehicle Entry', message: `Blacklisted vehicle ${reservation.vehicleNumber} entering parking!` });
      }
    }

    await prisma.reservation.update({
      where: { id: req.params.id },
      data: { status: 'ACTIVE', actualEntry: new Date() }
    });

    await prisma.parkingSlot.update({
      where: { id: reservation.slotId },
      data: { status: 'OCCUPIED' }
    });

    // Update vehicle log entry time (log was created at booking) or create if missing
    const existingLog = await prisma.vehicleLog.findFirst({
      where: {
        vehicleNumber: reservation.vehicleNumber,
        zoneId: reservation.slot.zoneId,
        exitTime: null
      }
    });
    if (existingLog) {
      await prisma.vehicleLog.update({
        where: { id: existingLog.id },
        data: { entryTime: new Date() }
      });
    } else {
      await prisma.vehicleLog.create({
        data: {
          vehicleNumber: reservation.vehicleNumber,
          vehicleType: reservation.vehicleType,
          userId: reservation.userId,
          zoneId: reservation.slot.zoneId,
          entryTime: new Date()
        }
      });
    }

    const io = req.app.get('io');
    if (io) io.emit('slot:updated', { id: reservation.slotId, status: 'OCCUPIED' });

    res.json({ message: 'Check-in successful' });
  } catch (error) {
    next(error);
  }
};

exports.checkOut = async (req, res, next) => {
  try {
    const reservation = await prisma.reservation.findUnique({
      where: { id: req.params.id },
      include: { slot: true }
    });
    if (!reservation) throw new AppError('Reservation not found', 404);

    await prisma.reservation.update({
      where: { id: req.params.id },
      data: { status: 'COMPLETED', actualExit: new Date() }
    });

    await prisma.parkingSlot.update({
      where: { id: reservation.slotId },
      data: { status: 'AVAILABLE' }
    });

    // Update vehicle log
    await prisma.vehicleLog.updateMany({
      where: {
        vehicleNumber: reservation.vehicleNumber,
        zoneId: reservation.slot.zoneId,
        exitTime: null
      },
      data: {
        exitTime: new Date(),
        duration: Math.ceil((new Date() - reservation.actualEntry) / (1000 * 60))
      }
    });

    // Get socket instance
    const io = req.app.get('io');

    // Create payment record if payment was collected
    const { paymentDone, amount, method, notes } = req.body;
    let payment = null;
    if (paymentDone && amount) {
      payment = await prisma.payment.create({
        data: {
          reservationId: reservation.id,
          userId: reservation.userId,
          amount: parseFloat(amount),
          method: method || 'CASH',
          status: 'COMPLETED',
          transactionId: `TXN-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          paidAt: new Date()
        }
      });

      // Notify admin & zone manager about payment receipt
      await notifyAdminAndManager(
        reservation.slot.zoneId,
        'Payment Received ✅',
        `Payment of ₹${amount} received for vehicle ${reservation.vehicleNumber}.\nMethod: ${method || 'CASH'}\nTransaction ID: ${payment.transactionId}`,
        'PAYMENT_RECEIVED',
        { reservationId: reservation.id, paymentId: payment.id, amount },
        io
      );
    } else {
      // No payment collected — create a payment due
      const dueAmount = reservation.totalAmount || 0;
      if (dueAmount > 0) {
        await prisma.paymentDue.create({
          data: {
            vehicleNumber: reservation.vehicleNumber,
            amount: dueAmount,
            reason: 'UNPAID_PARKING',
            zoneId: reservation.slot.zoneId,
            reservationId: reservation.id,
            notes: 'Auto-created: Vehicle checked out without payment'
          }
        });

        // Notify admin & zone manager about unpaid checkout
        await notifyAdminAndManager(
          reservation.slot.zoneId,
          'Unpaid Checkout ⚠️',
          `Vehicle ${reservation.vehicleNumber} checked out without payment. Due: ₹${dueAmount}`,
          'PAYMENT',
          { reservationId: reservation.id, amount: dueAmount },
          io
        );
      }
    }

    if (io) io.emit('slot:updated', { id: reservation.slotId, status: 'AVAILABLE' });

    res.json({ message: 'Check-out successful', payment });
  } catch (error) {
    next(error);
  }
};
