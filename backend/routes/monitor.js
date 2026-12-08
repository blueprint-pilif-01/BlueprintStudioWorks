const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const monitorController = require('../controllers/monitorController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// Reading the page, with room for its refreshes.
const readLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: { error: 'Prea multe cereri. Încearcă din nou peste câteva minute.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
});

// Everything that changes something or makes the hub call out (a site, SMTP, Telegram).
const actionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: { error: 'Prea multe acțiuni într-un timp scurt. Încearcă din nou peste câteva minute.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
});

// One search asks every host known from the visit statistics, so it gets a tighter limit of its own.
const discoverLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 6,
  message: { error: 'Ai căutat de mai multe ori la rând. Încearcă din nou peste câteva minute.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false },
});

router.use(authenticateToken);
router.use(requireAdmin);

router.get('/', readLimiter, monitorController.overview);

router.post('/sites', actionLimiter, monitorController.addSite);
router.put('/sites/:id', actionLimiter, monitorController.updateSite);
router.delete('/sites/:id', actionLimiter, monitorController.removeSite);
router.post('/sites/:id/check', actionLimiter, monitorController.checkNow);
router.post('/sites/:id/key', actionLimiter, monitorController.newKey);

router.post('/discover', discoverLimiter, monitorController.discoverSites);
router.post('/discover/hide', actionLimiter, monitorController.hideDiscovered);

router.post('/telegram/link', actionLimiter, monitorController.telegramLink);
router.post('/telegram/verify', actionLimiter, monitorController.telegramVerify);
router.delete('/telegram', actionLimiter, monitorController.telegramUnlink);

router.post('/test', actionLimiter, monitorController.sendTest);

module.exports = router;
