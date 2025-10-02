import { Router } from 'express';
import { getDashboardSummary } from '../controllers/dashboard.controller.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();

router.get('/summary', authMiddleware, getDashboardSummary);

export default router;
