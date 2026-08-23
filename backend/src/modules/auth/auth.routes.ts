import { Router } from 'express';
import * as authController from './auth.controller';

const router = Router();

router.post('/register', ...authController.register);
router.post('/login', ...authController.login);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);
router.get('/google/url', authController.googleAuthUrl);
router.post('/google/callback', ...authController.googleCallback);
router.get('/me', authController.getMe);
router.patch('/profile', authController.updateProfile);
router.patch('/patient/profile', authController.updatePatientProfile);
router.post('/password', authController.changePassword);

export default router;