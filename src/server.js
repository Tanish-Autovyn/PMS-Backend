require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
const path = require('path');

const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const parkingZoneRoutes = require('./routes/parkingZone.routes');
const parkingSlotRoutes = require('./routes/parkingSlot.routes');
const reservationRoutes = require('./routes/reservation.routes');
const vehicleLogRoutes = require('./routes/vehicleLog.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const paymentRoutes = require('./routes/payment.routes');
const notificationRoutes = require('./routes/notification.routes');
const reportRoutes = require('./routes/report.routes');
const pricingRoutes = require('./routes/pricing.routes');
const complaintRoutes = require('./routes/complaint.routes');
const blacklistRoutes = require('./routes/blacklist.routes');
const activityLogRoutes = require('./routes/activityLog.routes');
const paymentDueRoutes = require('./routes/paymentDue.routes');
const workerRoutes = require('./routes/worker.routes');
const vehicleHistoryRoutes = require('./routes/vehicleHistory.routes');
const authorityDashboardRoutes = require('./routes/authorityDashboard.routes');
const { initializeSocket } = require('./sockets/socket');
const { startCronJobs } = require('./services/cron.service');
const { errorHandler } = require('./middleware/error.middleware');

const app = express();
const server = http.createServer(app);

// Socket.io Setup
const io = new Server(server, {
  cors: {
    origin: function (origin, callback) {
      // Allow any localhost origin (any port) or no origin (server-to-server)
      if (!origin || /^https?:\/\/localhost(:\d+)?$/.test(origin) || /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Initialize Socket
initializeSocket(io);

// Make io accessible in routes
app.set('io', io);

// Security Middleware
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

// CORS - Allow any localhost port
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || /^https?:\/\/localhost(:\d+)?$/.test(origin) || /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Rate Limiting — disabled for development (was 100 req/15min)
// const limiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   max: 100,
//   message: { error: 'Too many requests, please try again later.' }
// });
// app.use('/api/', limiter);

// Body Parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Compression
app.use(compression());

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Static Files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/parking-zones', parkingZoneRoutes);
app.use('/api/parking-slots', parkingSlotRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/vehicle-logs', vehicleLogRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/blacklist', blacklistRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/payment-dues', paymentDueRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/vehicle-history', vehicleHistoryRoutes);
app.use('/api/authority-dashboard', authorityDashboardRoutes);

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date(), uptime: process.uptime() });
});

// Error Handler
app.use(errorHandler);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start Server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Environment: ${process.env.NODE_ENV}`);
  console.log(`🔗 API: http://localhost:${PORT}/api`);
  startCronJobs();
});

module.exports = { app, server, io };
