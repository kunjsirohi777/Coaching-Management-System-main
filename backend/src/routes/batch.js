const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/authMiddleware');
const batchController = require('../controllers/batch_controller');

router.post('/', verifyToken, batchController.createBatch);
router.get('/', verifyToken, batchController.listBatches);
router.put('/:id', verifyToken, batchController.updateBatch);
router.post('/enroll', verifyToken, batchController.enrollStudent);
router.post('/transfer', verifyToken, batchController.transferStudent);
router.get('/enrollments', verifyToken, batchController.listEnrollments);

module.exports = router;
