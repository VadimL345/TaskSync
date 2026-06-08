import express from 'express';
import { register, login, googleLogin, getMe, refreshToken, logout, getUsers, verifyEmail, resendVerification, updateProfile, changePassword, deleteAccount } from '../controllers/authController';
import { protect } from '../middleware/authMiddleware';

const router = express.Router();

router.post('/register',             register);
router.post('/login',                login);
router.post('/google',               googleLogin);
router.post('/refresh',              refreshToken);
router.post('/logout',               logout);
router.get('/verify/:token',         verifyEmail);
router.post('/resend-verification',  resendVerification);
router.get('/me',                    protect, getMe);
router.get('/users',                 protect, getUsers);
router.put('/profile',               protect, updateProfile);
router.put('/password',              protect, changePassword);
router.delete('/account',            protect, deleteAccount);

export default router;
