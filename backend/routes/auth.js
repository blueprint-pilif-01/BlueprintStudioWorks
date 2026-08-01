const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Too many attempts. Try again later.' },
  standardHeaders: true,
  skipSuccessfulRequests: true,
  validate: { xForwardedForHeader: false },
});

// Tighter limit for the email-sending / token-consuming password flows.
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: 'Too many requests. Try again later.' },
  standardHeaders: true,
  validate: { xForwardedForHeader: false },
});

router.post('/admin/login', loginLimiter, authController.adminLogin);
router.post('/client/login', loginLimiter, authController.clientLogin);
router.post('/client/accept-invite', authController.acceptInvite);

router.post('/forgot-password', passwordResetLimiter, authController.forgotPassword);
router.post('/reset-password', passwordResetLimiter, authController.resetPassword);
router.post('/change-password', authenticateToken, authController.changePassword);

router.get('/me', authenticateToken, authController.me);

module.exports = router;
