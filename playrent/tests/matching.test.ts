import test from 'node:test';
import assert from 'node:assert/strict';
import { fitItem, skiLengthTarget, sizeLabelFor, polesTarget } from '../src/lib/matching.ts';
import { calcPrice } from '../src/lib/pricing.ts';
import type { Item } from '../src/lib/types.ts';

const base: Item = {
  id: 1, category: 'ski', name: 't', brand: 'b', description: '', levelMin: 1, levelMax: 2,
  sizeValue: 160, sizeLabel: null, weightMin: 55, weightMax: 85, flex: null, pricePerDay: 100, isDemo: true,
};
const user = { heightCm: 175, weightKg: 70, footEu: 42, level: 2 as const };

test('лижі правильної довжини — найкращий вибір', () => {
  const f = fitItem(user, { ...base, sizeValue: 165 });
  assert.equal(f.grade, 'best');
});
test('надто короткі лижі — не рекомендовано', () => {
  assert.equal(fitItem(user, { ...base, sizeValue: 120 }).grade, 'poor');
});
test('вага поза діапазоном знижує оцінку', () => {
  const heavy = { ...user, weightKg: 110 };
  assert.ok(fitItem(heavy, { ...base, sizeValue: 165 }).score < fitItem(user, { ...base, sizeValue: 165 }).score);
});
test('ботинок: точний розмір vs +2 EU', () => {
  const boot: Item = { ...base, category: 'ski_boots', sizeValue: 42, flex: 90, weightMin: null, weightMax: null };
  assert.equal(fitItem(user, boot).grade, 'best');
  assert.equal(fitItem(user, { ...boot, sizeValue: 44 }).grade, 'poor');
});
test('допоміжні цілі', () => {
  assert.equal(sizeLabelFor(175, 70), 'L');
  assert.equal(polesTarget(user).ideal, 120);
  assert.ok(skiLengthTarget({ ...user, level: 1 }).hi! < skiLengthTarget({ ...user, level: 3 }).hi!);
});
test('ціна зі знижкою', () => {
  assert.equal(calcPrice([100, 200], 1).total, 300);
  assert.equal(calcPrice([100, 200], 3).total, 810);
  assert.equal(calcPrice([100], 5).total, 425);
});
