const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
if (require.main === module) require('dotenv').config();

const connectDB = require('./config/database');
const errorHandler = require('./middleware/errorHandler');
const { startCartCleanupScheduler } = require('./utils/cartCleanup');

const app = express();

// Connect to MongoDB
if (require.main === module && process.env.STOREFRONT_ONLY === 'true') {
  if (!process.env.JWT_SECRET || !process.env.MONGODB_URI || process.env.DEMO_MODE !== 'true') {
    throw new Error('Storefront requires JWT_SECRET, MONGODB_URI and DEMO_MODE=true');
  }
  const database = process.env.MONGODB_URI.split('?')[0].split('/').pop();
  if (database !== 'foodielocal') throw new Error('Use the dedicated foodielocal database');
}

// Security middleware
if (process.env.RENDER) app.set('trust proxy', 1);
app.use(helmet());
app.use(compression());
if (process.env.STOREFRONT_ONLY === 'true') {
  app.use(express.static(require('path').join(__dirname, '..', 'docs')));
}

// CORS configuration
const corsOptions = {
  origin: new URL(process.env.FRONTEND_URL || 'http://localhost:3000').origin,
  credentials: true,
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || (process.env.STOREFRONT_ONLY === 'true' ? 360 : 100),
  message: {
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests from this IP, please try again later.',
    },
  },
});
app.use('/api/', limiter);
app.use('/api/', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Body parsing middleware
app.use(express.json({ limit: process.env.STOREFRONT_ONLY === 'true' ? '64kb' : '10mb' }));
if (process.env.STOREFRONT_ONLY !== 'true') app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files
if (process.env.STOREFRONT_ONLY !== 'true') app.use('/uploads', express.static('uploads'));

// Logging middleware
// Never log verification or password reset links.
app.use(morgan(':method :status :response-time ms'));

// Health check endpoint
app.get('/health', (req, res) => {
  if (process.env.NODE_ENV === 'production' && require('mongoose').connection.readyState !== 1) {
    return res.status(503).json({ success: false, message: 'Database unavailable' });
  }
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
  });
});

// API routes
app.get('/api/v1', (req, res) => {
  res.json({
    success: true,
    message: 'Hyperlocal Food Delivery API v1',
    version: '1.0.0',
  });
});

// Mount auth routes
if (process.env.NODE_ENV !== 'test') app.use('/api/v1/auth', rateLimit({ windowMs: 900000, max: 25 }));
app.use('/api/v1/auth', require('./routes/auth'));

// Mount user routes
app.use('/api/v1/users', require('./routes/users'));

// Mount chef routes
if (process.env.DEMO_MODE === 'true') {
  app.use('/api/v1/store', require('./routes/store'));
}
if (process.env.STOREFRONT_ONLY !== 'true' && process.env.DEMO_MODE !== 'true') {
  app.use('/api/v1/chefs', require('./routes/chefs'));

  // Mount meal routes
  app.use('/api/v1/meals', require('./routes/meals'));

  // Mount cart routes
  app.use('/api/v1/cart', require('./routes/cart'));

  // Mount order routes
  app.use('/api/v1/orders', require('./routes/orders'));
}
if (
  process.env.STOREFRONT_ONLY !== 'true' &&
  process.env.DEMO_MODE !== 'true' &&
  process.env.STRIPE_SECRET_KEY
) {
  app.use('/api/v1/payments', require('./routes/payments'));
}

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.originalUrl} not found`,
    },
  });
});

// Global error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

if (require.main === module)
  connectDB().then(() => {
    const server = app.listen(PORT, () => {
      console.log(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);

      // Start cart cleanup scheduler
      if (process.env.NODE_ENV !== 'test' && process.env.STOREFRONT_ONLY !== 'true') {
        startCartCleanupScheduler();
      }
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('SIGTERM received. Shutting down gracefully...');
      server.close(() => {
        console.log('Process terminated');
      });
    });
  });
module.exports = app;
