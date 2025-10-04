import { Router } from 'express';
import {
  getDividendsReport,
  printDividendsReport,
  exportDividendsReport,
  getLoansReport,
  printLoansReport,
  exportLoansReport
} from '../controllers/reports.controller.js';
import { authMiddleware } from '../middlewares/auth.js';

const router = Router();

router.use(authMiddleware);

router.get('/dividends', getDividendsReport);
router.get('/dividends/print', printDividendsReport);
router.get('/dividends/export', exportDividendsReport);
router.get('/loans', getLoansReport);
router.get('/loans/print', printLoansReport);
router.get('/loans/export', exportLoansReport);

export default router;
