const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Get all workers
const getAllWorkers = async (req, res) => {
  try {
    const { page = 1, limit = 10, search, role, isActive, zoneId } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};

    if (role) where.role = role;
    if (isActive !== undefined) where.isActive = isActive === 'true';
    // Zone-specific filtering for managers
    if (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.zoneId = req.user.zoneId;
    } else if (zoneId) {
      where.zoneId = zoneId;
    }
    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [workers, total] = await Promise.all([
      prisma.worker.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          attendance: { orderBy: { date: 'desc' }, take: 5 },
          zone: { select: { id: true, name: true, city: true } }
        }
      }),
      prisma.worker.count({ where })
    ]);

    res.json({
      workers,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch workers', details: error.message });
  }
};

// Get worker by ID
const getWorkerById = async (req, res) => {
  try {
    const worker = await prisma.worker.findUnique({
      where: { id: req.params.id },
      include: { attendance: { orderBy: { date: 'desc' }, take: 30 } }
    });
    if (!worker) return res.status(404).json({ error: 'Worker not found' });
    res.json(worker);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch worker', details: error.message });
  }
};

// Create worker
const createWorker = async (req, res) => {
  try {
    const { firstName, lastName, email, phone, role, zoneId } = req.body;
    
    const data = {
      firstName,
      lastName,
      phone,
      role: role || 'ATTENDANT'
    };

    // Only set email if it's a non-empty string
    if (email && email.trim()) data.email = email.trim();
    // Only set zoneId if it's a valid non-empty string
    if (zoneId && zoneId.trim()) data.zoneId = zoneId.trim();

    const worker = await prisma.worker.create({ data });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'WORKER_CREATED',
        module: 'STAFF',
        description: `Worker ${firstName} ${lastName} added`,
        targetId: worker.id
      }
    });

    res.status(201).json(worker);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create worker', details: error.message });
  }
};

// Update worker
const updateWorker = async (req, res) => {
  try {
    const worker = await prisma.worker.update({
      where: { id: req.params.id },
      data: req.body
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'WORKER_UPDATED',
        module: 'STAFF',
        description: `Worker ${worker.firstName} ${worker.lastName} updated`,
        targetId: worker.id
      }
    });

    res.json(worker);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update worker', details: error.message });
  }
};

// Delete worker
const deleteWorker = async (req, res) => {
  try {
    const worker = await prisma.worker.update({
      where: { id: req.params.id },
      data: { isActive: false }
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'WORKER_DEACTIVATED',
        module: 'STAFF',
        description: `Worker ${worker.firstName} ${worker.lastName} deactivated`,
        targetId: worker.id
      }
    });

    res.json({ message: 'Worker deactivated' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete worker', details: error.message });
  }
};

// Mark attendance
const markAttendance = async (req, res) => {
  try {
    const { workerId, status, shiftStart, shiftEnd, notes } = req.body;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Check if already marked today
    const existing = await prisma.workerAttendance.findFirst({
      where: { workerId, date: { gte: today } }
    });
    if (existing) {
      const updated = await prisma.workerAttendance.update({
        where: { id: existing.id },
        data: { status, shiftEnd, notes }
      });
      return res.json(updated);
    }

    const attendance = await prisma.workerAttendance.create({
      data: {
        workerId,
        date: today,
        shiftStart: shiftStart ? new Date(shiftStart) : new Date(),
        shiftEnd: shiftEnd ? new Date(shiftEnd) : null,
        status: status || 'PRESENT',
        notes
      }
    });

    res.status(201).json(attendance);
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark attendance', details: error.message });
  }
};

// Get attendance for a date
const getAttendance = async (req, res) => {
  try {
    const { date, workerId } = req.query;
    const where = {};

    if (date) {
      const d = new Date(date);
      d.setHours(0, 0, 0, 0);
      const nextDay = new Date(d);
      nextDay.setDate(nextDay.getDate() + 1);
      where.date = { gte: d, lt: nextDay };
    }
    if (workerId) where.workerId = workerId;

    // Zone-specific filtering for managers
    if (req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.worker = { zoneId: req.user.zoneId };
    }

    const attendance = await prisma.workerAttendance.findMany({
      where,
      orderBy: { date: 'desc' },
      include: { worker: true }
    });

    res.json(attendance);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch attendance', details: error.message });
  }
};

// Get worker stats
const getWorkerStats = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Zone-specific filtering for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const zoneFilter = isManager ? { zoneId: req.user.zoneId } : {};

    const [total, active, onDuty, attendants, security, supervisors] = await Promise.all([
      prisma.worker.count({ where: { ...zoneFilter } }),
      prisma.worker.count({ where: { isActive: true, ...zoneFilter } }),
      isManager
        ? prisma.workerAttendance.count({ where: { date: { gte: today }, status: 'PRESENT', worker: { zoneId: req.user.zoneId } } })
        : prisma.workerAttendance.count({ where: { date: { gte: today }, status: 'PRESENT' } }),
      prisma.worker.count({ where: { role: 'ATTENDANT', isActive: true, ...zoneFilter } }),
      prisma.worker.count({ where: { role: 'SECURITY', isActive: true, ...zoneFilter } }),
      prisma.worker.count({ where: { role: 'SUPERVISOR', isActive: true, ...zoneFilter } })
    ]);

    res.json({ total, active, onDuty, byRole: { attendants, security, supervisors } });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
};

module.exports = { getAllWorkers, getWorkerById, createWorker, updateWorker, deleteWorker, markAttendance, getAttendance, getWorkerStats };
