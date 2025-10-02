import { Router } from 'express';
import {
  createPartner,
  deletePartner,
  listPartners,
  togglePartnerActive,
  updatePartner
} from '../controllers/partners.controller.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', listPartners);
router.post('/', createPartner);
router.put('/:id', updatePartner);
router.patch('/:id/active', togglePartnerActive);
router.delete('/:id', deletePartner);

export default router;
