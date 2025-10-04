import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.js';
import { listCeos, me } from '../controllers/user.controller.js';

const router = Router();

router.get('/', authMiddleware, me);
router.get('/ceos', authMiddleware, listCeos);

export default router;
