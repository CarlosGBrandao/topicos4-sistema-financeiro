import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTotalWithInterest, determineOverdue } from '../src/services/loan.service.js';

test('calculateTotalWithInterest returns principal with interest applied', () => {
  const total = calculateTotalWithInterest(1000, 20);
  assert.equal(total, 1200);
});

test('determineOverdue respects status concluido', () => {
  const paymentDate = new Date();
  paymentDate.setDate(paymentDate.getDate() - 10);
  const overdue = determineOverdue(paymentDate, 'CONCLUIDO');
  assert.equal(overdue, false);
});

test('determineOverdue detects overdue loans', () => {
  const paymentDate = new Date();
  paymentDate.setDate(paymentDate.getDate() - 5);
  const overdue = determineOverdue(paymentDate, 'EM_ANDAMENTO');
  assert.equal(overdue, true);
});
