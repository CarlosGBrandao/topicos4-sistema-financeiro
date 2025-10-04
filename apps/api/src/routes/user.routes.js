import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();

router.get('/', authMiddleware, (req, res) => {
  const u = req.user;
  res.json({
    data: {
      id: u.sub,
      name: u.name,
      email: u.email,
      role: u.role,
      loginEnabled: u.loginEnabled ?? true
    },
    error: null
  });
});

export default router;
