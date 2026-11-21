import { SplitEngine, SplitMethod } from './split-engine.js';
import { BadRequestException } from '@nestjs/common';

describe('SplitEngine', () => {
  describe('EQUAL split', () => {
    it('splits evenly among 4 participants', () => {
      const shares = SplitEngine.calculateShares(100, SplitMethod.EQUAL, [
        { userId: 'u1' },
        { userId: 'u2' },
        { userId: 'u3' },
        { userId: 'u4' },
      ]);

      expect(shares).toHaveLength(4);
      shares.forEach((s) => {
        expect(s.shareAmount.toString()).toBe('25');
        expect(s.sharePercentage.toString()).toBe('25');
      });

      const totalShares = shares.reduce(
        (acc, s) => acc + Number(s.shareAmount),
        0,
      );
      expect(totalShares).toBe(100);
    });

    it('splits uneven amounts without losing cents (100 / 3)', () => {
      const shares = SplitEngine.calculateShares(100, SplitMethod.EQUAL, [
        { userId: 'u1' },
        { userId: 'u2' },
        { userId: 'u3' },
      ]);

      expect(shares).toHaveLength(3);
      expect(shares[0].shareAmount.toString()).toBe('33.34');
      expect(shares[1].shareAmount.toString()).toBe('33.33');
      expect(shares[2].shareAmount.toString()).toBe('33.33');

      const sum = shares.reduce((acc, s) => acc + Number(s.shareAmount), 0);
      expect(Math.round(sum * 100) / 100).toBe(100);

      const sumPct = shares.reduce((acc, s) => acc + Number(s.sharePercentage), 0);
      expect(Math.round(sumPct * 100) / 100).toBe(100);
    });
  });

  describe('PERCENTAGE split', () => {
    it('splits according to custom percentages', () => {
      const shares = SplitEngine.calculateShares(150, SplitMethod.PERCENTAGE, [
        { userId: 'u1', percentage: 50 },
        { userId: 'u2', percentage: 30 },
        { userId: 'u3', percentage: 20 },
      ]);

      expect(shares[0].shareAmount.toString()).toBe('75');
      expect(shares[1].shareAmount.toString()).toBe('45');
      expect(shares[2].shareAmount.toString()).toBe('30');
    });

    it('rejects percentages that do not sum to 100%', () => {
      expect(() =>
        SplitEngine.calculateShares(100, SplitMethod.PERCENTAGE, [
          { userId: 'u1', percentage: 50 },
          { userId: 'u2', percentage: 40 },
        ]),
      ).toThrow(BadRequestException);
    });
  });

  describe('EXACT split', () => {
    it('splits with explicit monetary amounts', () => {
      const shares = SplitEngine.calculateShares(90, SplitMethod.EXACT, [
        { userId: 'u1', amount: 30 },
        { userId: 'u2', amount: 40 },
        { userId: 'u3', amount: 20 },
      ]);

      expect(shares[0].shareAmount.toString()).toBe('30');
      expect(shares[1].shareAmount.toString()).toBe('40');
      expect(shares[2].shareAmount.toString()).toBe('20');
    });

    it('rejects exact amounts that do not sum to total', () => {
      expect(() =>
        SplitEngine.calculateShares(100, SplitMethod.EXACT, [
          { userId: 'u1', amount: 50 },
          { userId: 'u2', amount: 40 },
        ]),
      ).toThrow(BadRequestException);
    });
  });

  describe('Validation & Edge cases', () => {
    it('rejects non-positive totals', () => {
      expect(() =>
        SplitEngine.calculateShares(0, SplitMethod.EQUAL, [{ userId: 'u1' }]),
      ).toThrow(BadRequestException);
    });

    it('rejects duplicate participants', () => {
      expect(() =>
        SplitEngine.calculateShares(100, SplitMethod.EQUAL, [
          { userId: 'u1' },
          { userId: 'u1' },
        ]),
      ).toThrow(BadRequestException);
    });
  });
});

