const prisma = require('../config/database');
const { AppError } = require('../middleware/error.middleware');

exports.getAllZones = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, city, isActive } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where = {};

    // Zone-specific filtering for managers — only show their zone
    if (req.user && req.user.role === 'PARKING_MANAGER' && req.user.zoneId) {
      where.id = req.user.zoneId;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } }
      ];
    }
    if (city) where.city = city;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    const [zones, total] = await Promise.all([
      prisma.parkingZone.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
        include: {
          parkingSlots: {
            select: { id: true, status: true }
          },
          pricingRules: {
            where: { isActive: true },
            take: 1
          }
        }
      }),
      prisma.parkingZone.count({ where })
    ]);

    const zonesWithAvailability = zones.map(zone => ({
      ...zone,
      availableSlots: zone.parkingSlots.filter(s => s.status === 'AVAILABLE').length,
      occupiedSlots: zone.parkingSlots.filter(s => s.status === 'OCCUPIED').length,
      reservedSlots: zone.parkingSlots.filter(s => s.status === 'RESERVED').length
    }));

    res.json({
      zones: zonesWithAvailability,
      pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
    });
  } catch (error) {
    next(error);
  }
};

exports.getZoneById = async (req, res, next) => {
  try {
    const zone = await prisma.parkingZone.findUnique({
      where: { id: req.params.id },
      include: {
        parkingSlots: true,
        pricingRules: { where: { isActive: true } }
      }
    });

    if (!zone) throw new AppError('Parking zone not found', 404);
    res.json(zone);
  } catch (error) {
    next(error);
  }
};

exports.createZone = async (req, res, next) => {
  try {
    const { name, address, city, state, zipCode, latitude, longitude, totalSlots, description, operatingHours } = req.body;

    const zone = await prisma.parkingZone.create({
      data: {
        name, address, city, state, zipCode,
        latitude: parseFloat(latitude),
        longitude: parseFloat(longitude),
        totalSlots: parseInt(totalSlots),
        description, operatingHours,
        image: req.file ? `/uploads/${req.file.filename}` : null
      }
    });

    // Auto-create parking slots
    const slots = [];
    for (let i = 1; i <= parseInt(totalSlots); i++) {
      slots.push({
        slotNumber: `${zone.name.substring(0, 2).toUpperCase()}-${String(i).padStart(3, '0')}`,
        floor: Math.ceil(i / 50),
        section: String.fromCharCode(65 + Math.floor((i - 1) / 25) % 4),
        zoneId: zone.id
      });
    }

    await prisma.parkingSlot.createMany({ data: slots });

    // Emit socket event
    const io = req.app.get('io');
    if (io) io.emit('zone:created', zone);

    res.status(201).json({ message: 'Parking zone created', zone });
  } catch (error) {
    next(error);
  }
};

exports.updateZone = async (req, res, next) => {
  try {
    const { name, address, city, state, zipCode, latitude, longitude, totalSlots, description, isActive, operatingHours } = req.body;

    const zone = await prisma.parkingZone.update({
      where: { id: req.params.id },
      data: {
        name, address, city, state, zipCode,
        latitude: latitude ? parseFloat(latitude) : undefined,
        longitude: longitude ? parseFloat(longitude) : undefined,
        totalSlots: totalSlots ? parseInt(totalSlots) : undefined,
        description, isActive, operatingHours,
        ...(req.file && { image: `/uploads/${req.file.filename}` })
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('zone:updated', zone);

    res.json({ message: 'Parking zone updated', zone });
  } catch (error) {
    next(error);
  }
};

exports.deleteZone = async (req, res, next) => {
  try {
    await prisma.parkingZone.update({
      where: { id: req.params.id },
      data: { isActive: false }
    });

    const io = req.app.get('io');
    if (io) io.emit('zone:deleted', { id: req.params.id });

    res.json({ message: 'Parking zone deactivated' });
  } catch (error) {
    next(error);
  }
};

exports.getNearbyZones = async (req, res, next) => {
  try {
    const { lat, lng, radius = 5 } = req.query;
    if (!lat || !lng) throw new AppError('Latitude and longitude required', 400);

    const zones = await prisma.parkingZone.findMany({
      where: { isActive: true },
      include: {
        parkingSlots: { select: { id: true, status: true } },
        pricingRules: { where: { isActive: true }, take: 1 }
      }
    });

    // Calculate distance using Haversine formula
    const toRad = (deg) => deg * (Math.PI / 180);
    const nearbyZones = zones.filter(zone => {
      const dLat = toRad(zone.latitude - parseFloat(lat));
      const dLon = toRad(zone.longitude - parseFloat(lng));
      const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(parseFloat(lat))) * Math.cos(toRad(zone.latitude)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distance = 6371 * c; // km
      zone.distance = Math.round(distance * 100) / 100;
      return distance <= parseFloat(radius);
    }).sort((a, b) => a.distance - b.distance);

    res.json(nearbyZones.map(zone => ({
      ...zone,
      availableSlots: zone.parkingSlots.filter(s => s.status === 'AVAILABLE').length
    })));
  } catch (error) {
    next(error);
  }
};
