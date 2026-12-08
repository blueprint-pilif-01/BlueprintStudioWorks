const express = require('express');
const router = express.Router();
const contractsController = require('../controllers/contractsController');
const signaturesController = require('../controllers/signaturesController');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// Admin only
router.use(authenticateToken);
router.use(requireAdmin);

router.get('/', contractsController.listContracts);
router.get('/templates', contractsController.listTemplates);
router.post('/templates', contractsController.createTemplate);
router.put('/templates/:id', contractsController.updateTemplate);
router.post('/generate', contractsController.generate);

router.get('/signatures', signaturesController.listSignatures);
router.post('/signatures', signaturesController.createSignature);
router.put('/signatures/:id', signaturesController.updateSignature);
router.delete('/signatures/:id', signaturesController.deleteSignature);
router.get('/signatures/:id/image', signaturesController.getSignatureImage);

router.get('/:id/pdf', contractsController.getAdminContractPdf);
router.post('/:id/cancel', contractsController.cancelContract);

module.exports = router;
