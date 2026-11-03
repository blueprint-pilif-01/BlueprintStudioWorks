const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

router.use(authenticateToken);
router.use(requireAdmin);

router.get('/sites', analyticsController.getAdminAnalyticsSites);
router.get('/', analyticsController.getAnalytics);

module.exports = router;
