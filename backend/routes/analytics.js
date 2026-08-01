const express = require('express');
const rateLimit = require('express-rate-limit');
const analyticsController = require('../controllers/analyticsController');

const router = express.Router();

const eventLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
});

router.post('/event', eventLimiter, analyticsController.ingestEvent);

module.exports = router;
