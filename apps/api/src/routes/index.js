import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import partnersRoutes from './partners.routes.js';
import loansRoutes from './loans.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/me', userRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/partners', partnersRoutes);
router.use('/loans', loansRoutes);

export default router;
