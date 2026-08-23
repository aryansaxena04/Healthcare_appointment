import { Router } from 'express';
import * as doctorController from './doctor.controller';

const router = Router();

// Public: Search doctors by specialization
router.get('/search', doctorController.getDoctorsBySpecialization);
router.get('/:id', doctorController.getDoctorById);

// Doctor profile
router.post('/profile', ...doctorController.createDoctorProfile);
router.get('/profile/me', doctorController.getDoctorProfile);
router.patch('/profile/me', doctorController.updateDoctorProfile);

// Schedule management
router.post('/schedule', ...doctorController.addSchedule);
router.get('/schedule', doctorController.getSchedules);
router.patch('/schedule/:id', doctorController.updateSchedule);
router.delete('/schedule/:id', doctorController.deleteSchedule);

// Leave management
router.post('/leave', ...doctorController.addLeave);
router.get('/leave', doctorController.getLeaves);
router.delete('/leave/:id', doctorController.deleteLeave);

// Dashboard
router.get('/dashboard', doctorController.getDoctorDashboard);

// Admin routes
router.get('/', ...doctorController.getAllDoctors);
router.patch('/:doctorId/availability', doctorController.updateDoctorAvailability);

export default router;