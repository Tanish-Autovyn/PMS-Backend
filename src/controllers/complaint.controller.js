const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { emitToAdmins, emitToUser } = require('../sockets/socket');

// Get all complaints with filters
const getAllComplaints = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, priority, category, search, assignedToId } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where = {};

    // Zone-specific filtering for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    if (isManager) {
      where.zoneId = req.user.zoneId;
    }

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (assignedToId) where.assignedToId = assignedToId;
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { vehicleNumber: { contains: search, mode: 'insensitive' } }
      ];
    }

    const [complaints, total] = await Promise.all([
      prisma.complaint.findMany({
        where, skip, take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
          assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
          assignedWorker: { select: { id: true, firstName: true, lastName: true, role: true, phone: true } }
        }
      }),
      prisma.complaint.count({ where })
    ]);

    res.json({
      complaints,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch complaints', details: error.message });
  }
};

// Get complaint by ID
const getComplaintById = async (req, res) => {
  try {
    const complaint = await prisma.complaint.findUnique({
      where: { id: req.params.id },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        assignedWorker: { select: { id: true, firstName: true, lastName: true, role: true, phone: true } }
      }
    });
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });
    res.json(complaint);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch complaint', details: error.message });
  }
};

// Create complaint
const createComplaint = async (req, res) => {
  try {
    const { subject, description, category, priority, vehicleNumber, zoneId, images } = req.body;
    const complaint = await prisma.complaint.create({
      data: {
        subject, description, category,
        priority: priority || 'MEDIUM',
        vehicleNumber, zoneId,
        images: images || [],
        createdById: req.user.id
      },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } }
      }
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'COMPLAINT_CREATED',
        module: 'COMPLAINTS',
        description: `Complaint "${subject}" created`,
        targetId: complaint.id
      }
    });

    // Real-time notification to admins
    emitToAdmins('complaint:new', complaint);

    // Create notification for admins + concerned zone manager only
    const notifyFilter = { role: 'ADMIN' };
    const admins = await prisma.user.findMany({ where: notifyFilter });
    // Also find the manager assigned to this specific zone
    if (zoneId) {
      const zoneManager = await prisma.user.findFirst({ where: { role: 'PARKING_MANAGER', zoneId: zoneId } });
      if (zoneManager) admins.push(zoneManager);
    }
    for (const admin of admins) {
      await prisma.notification.create({
        data: {
          userId: admin.id,
          title: 'New Complaint',
          message: `New complaint: ${subject}`,
          type: 'COMPLAINT'
        }
      });
      emitToUser(admin.id, 'notification:new', { title: 'New Complaint', message: subject });
    }

    res.status(201).json(complaint);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create complaint', details: error.message });
  }
};

// Update complaint
const updateComplaint = async (req, res) => {
  try {
    const { status, priority, assignedToId, assignedWorkerId, resolutionNotes } = req.body;
    const updateData = {};

    if (status) {
      updateData.status = status;
      if (status === 'RESOLVED') updateData.resolvedAt = new Date();
      if (status === 'CLOSED') updateData.closedAt = new Date();
    }
    if (priority) updateData.priority = priority;
    if (assignedToId) updateData.assignedToId = assignedToId;
    if (assignedWorkerId !== undefined) updateData.assignedWorkerId = assignedWorkerId || null;
    if (resolutionNotes) updateData.resolutionNotes = resolutionNotes;

    const complaint = await prisma.complaint.update({
      where: { id: req.params.id },
      data: updateData,
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
        assignedTo: { select: { id: true, firstName: true, lastName: true, email: true } },
        assignedWorker: { select: { id: true, firstName: true, lastName: true, role: true, phone: true } }
      }
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'COMPLAINT_UPDATED',
        module: 'COMPLAINTS',
        description: `Complaint updated: ${status || 'details changed'}`,
        targetId: complaint.id,
        newValue: updateData
      }
    });

    emitToAdmins('complaint:updated', complaint);

    res.json(complaint);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update complaint', details: error.message });
  }
};

// Delete complaint
const deleteComplaint = async (req, res) => {
  try {
    await prisma.complaint.delete({ where: { id: req.params.id } });
    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'COMPLAINT_DELETED',
        module: 'COMPLAINTS',
        description: 'Complaint deleted',
        targetId: req.params.id
      }
    });
    res.json({ message: 'Complaint deleted' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete complaint', details: error.message });
  }
};

// Get complaint stats
const getComplaintStats = async (req, res) => {
  try {
    // Zone-specific filtering for managers
    const isManager = req.user.role === 'PARKING_MANAGER' && req.user.zoneId;
    const zoneFilter = isManager ? { zoneId: req.user.zoneId } : {};

    const [total, open, underReview, escalated, resolved, closed] = await Promise.all([
      prisma.complaint.count({ where: { ...zoneFilter } }),
      prisma.complaint.count({ where: { status: 'OPEN', ...zoneFilter } }),
      prisma.complaint.count({ where: { status: 'UNDER_REVIEW', ...zoneFilter } }),
      prisma.complaint.count({ where: { status: 'ESCALATED', ...zoneFilter } }),
      prisma.complaint.count({ where: { status: 'RESOLVED', ...zoneFilter } }),
      prisma.complaint.count({ where: { status: 'CLOSED', ...zoneFilter } })
    ]);

    const [low, medium, high, critical] = await Promise.all([
      prisma.complaint.count({ where: { priority: 'LOW', ...zoneFilter } }),
      prisma.complaint.count({ where: { priority: 'MEDIUM', ...zoneFilter } }),
      prisma.complaint.count({ where: { priority: 'HIGH', ...zoneFilter } }),
      prisma.complaint.count({ where: { priority: 'CRITICAL', ...zoneFilter } })
    ]);

    // Category breakdown
    const categories = await prisma.complaint.groupBy({
      by: ['category'],
      where: { ...zoneFilter },
      _count: { id: true }
    });

    res.json({
      total, open, underReview, escalated, resolved, closed,
      byPriority: { low, medium, high, critical },
      byCategory: categories.map(c => ({ category: c.category, count: c._count.id }))
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
};

module.exports = { getAllComplaints, getComplaintById, createComplaint, updateComplaint, deleteComplaint, getComplaintStats };
