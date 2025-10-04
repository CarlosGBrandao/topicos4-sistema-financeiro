import { Router } from 'express';
import {
  cancelLoan,
  createLoan,
  createOccurrence,
  getLoanById,
  listLoans,
  updateLoan,
  updateLoanStatus
} from '../controllers/loans.controller.js';
import {
  getLoanContract,
  getLoanDebt,
  getConfissaoDivida,
  getNotaPromissoria
} from '../pdf/pdf.controller.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/', listLoans);
router.post('/', createLoan);
router.get('/:id', getLoanById);
router.put('/:id', updateLoan);
router.patch('/:id/status', updateLoanStatus);
router.post('/:id/cancel', cancelLoan);
router.post('/:id/occurrences', createOccurrence);
router.get('/:id/documents/contract', getLoanContract);
router.get('/:id/documents/debt', getLoanDebt);
router.get('/:id/documents/confissao-divida', getConfissaoDivida);
router.get('/:id/documents/nota-promissoria', getNotaPromissoria);

export default router;
