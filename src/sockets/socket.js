const jwt = require('jsonwebtoken');
const config = require('../config/constants');

let ioInstance = null;

const initializeSocket = (io) => {
  ioInstance = io;

  // Authentication middleware for socket
  io.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.split(' ')[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, config.jwt.secret);
        socket.user = decoded;
      } catch (err) {
        // Allow connection without auth for public updates
      }
    }
    next();
  });

  io.on('connection', (socket) => {
    console.log(`🔌 Client connected: ${socket.id}`);

    // Join user-specific room
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'ADMIN' || socket.user.role === 'PARKING_MANAGER') {
        socket.join('admin-room');
      }
    }

    // Join zone room for live updates
    socket.on('join:zone', (zoneId) => {
      socket.join(`zone:${zoneId}`);
    });

    socket.on('leave:zone', (zoneId) => {
      socket.leave(`zone:${zoneId}`);
    });

    // Handle parking slot updates
    socket.on('slot:update', (data) => {
      io.to(`zone:${data.zoneId}`).emit('slot:updated', data);
      io.to('admin-room').emit('slot:updated', data);
    });

    // Handle traffic alerts
    socket.on('traffic:alert', (data) => {
      io.emit('traffic:alert', data);
    });

    // Handle blacklist alerts
    socket.on('blacklist:check', async (data) => {
      io.to('admin-room').emit('blacklist:alert', data);
    });

    // Handle complaint submissions
    socket.on('complaint:submit', (data) => {
      io.to('admin-room').emit('complaint:new', data);
    });

    // Handle capacity warnings
    socket.on('capacity:warning', (data) => {
      io.to('admin-room').emit('capacity:warning', data);
    });

    // Handle overstay detection
    socket.on('overstay:detected', (data) => {
      io.to('admin-room').emit('overstay:alert', data);
    });

    // Handle worker absence
    socket.on('worker:absent', (data) => {
      io.to('admin-room').emit('worker:absence', data);
    });

    socket.on('disconnect', () => {
      console.log(`🔌 Client disconnected: ${socket.id}`);
    });
  });
};

const getIO = () => ioInstance;

// Helper functions to emit events
const emitToUser = (userId, event, data) => {
  if (ioInstance) ioInstance.to(`user:${userId}`).emit(event, data);
};

const emitToZone = (zoneId, event, data) => {
  if (ioInstance) ioInstance.to(`zone:${zoneId}`).emit(event, data);
};

const emitToAdmins = (event, data) => {
  if (ioInstance) ioInstance.to('admin-room').emit(event, data);
};

const emitToAll = (event, data) => {
  if (ioInstance) ioInstance.emit(event, data);
};

module.exports = { initializeSocket, getIO, emitToUser, emitToZone, emitToAdmins, emitToAll };
