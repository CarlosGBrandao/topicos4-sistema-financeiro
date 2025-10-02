import { Router } from 'express';
import { me } from '../controllers/user.controller.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();

router.get('/', authMiddleware, me);

export default router;
