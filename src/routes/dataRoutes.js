const express = require('express');
const router = express.Router();
const dataController = require('../controllers/dataController');

router.get('/plans', dataController.getPlans);
router.post('/buy', dataController.buyData);
router.get('/history/:userId', dataController.getHistory);
router.get('/users/search', dataController.searchUsers);
router.post('/transfer', dataController.transferFunds); // <-- Put it here!

module.exports = router;