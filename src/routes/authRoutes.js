const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/fund-wallet', authController.fundWallet);
router.get('/me', protect, authController.getMe);
router.post('/google', authController.googleAuth);
router.put('/profile', authController.updateProfile);
router.put('/password', authController.changePassword);

module.exports = router;