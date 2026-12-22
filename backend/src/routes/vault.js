const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const vaultController = require('../controllers/vault_controller');

// Digital ID Cards
router.get('/id-card/:studentId', verifyToken, vaultController.getStudentIdCard);
router.get('/verify-id', vaultController.verifyIdCardToken);

// Bulk CSV Import
router.post('/import-students', verifyToken, vaultController.bulkImportStudents);

// Document Vault
router.post('/documents', verifyToken, vaultController.uploadDocument);
router.get('/documents', verifyToken, vaultController.listDocuments);
router.get('/documents/:id', verifyToken, vaultController.downloadDocument);
router.delete('/documents/:id', verifyToken, vaultController.deleteDocument);

module.exports = router;
