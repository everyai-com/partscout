import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectColumns, extractLines, landed, pickBest } from '../public/cost.js';
import { parseEvelta, parseRobu } from '../src/vendors.js';

test('detects columns with title rows above header', () => {
  const rows = [['My board rev A'], [], ['Designator', 'Comment', 'Footprint', 'Manufacturer Part Number', 'Manufacturer', 'Quantity'],
    ['C1,C2', '100nF', '0402', 'GRM155R71C104KA88D', 'Murata', '2'], ['U1', 'MCU', 'LQFP48', 'STM32F103C8T6', 'ST', '1']];
  const d = detectColumns(rows);
  assert.equal(d.headerRow, 2);
  assert.equal(d.map.mpn, 3); assert.equal(d.map.qty, 5); assert.equal(d.map.refdes, 0);
  const lines = extractLines(rows, d);
  assert.equal(lines.length, 2); assert.equal(lines[0].qty, 2);
});

test('guesses mpn column with no header match', () => {
  const rows = [['Ref', 'Thing', 'Qty'], ['U1', 'STM32F103C8T6', 1], ['U2', 'W25Q32JVSSIQ', 1]];
  const d = detectColumns(rows);
  assert.equal(d.map.mpn, 1);
});

test('landed cost: import duty + IGST, MOQ', () => {
  const offer = { currency: 'USD', origin: 'import', moq: 10, mult: 10, stock: 1000, priceBreaks: [{ qty: 1, price: 1 }, { qty: 10, price: 0.5 }] };
  const c = landed(offer, 3, { shipDays: [3, 5] }, 80);
  assert.equal(c.orderQty, 10); assert.equal(c.base, 400);
  assert.ok(Math.abs(c.total - (400 + 40 + 4 + 444 * 0.18)) < 1e-6);
  assert.equal(c.days, 5);
});

test('pickBest deadline', () => {
  const rows = [{ cost: { total: 10, days: 20, inStock: false } }, { cost: { total: 20, days: 4, inStock: true } }];
  assert.equal(pickBest(rows, 'cheapest').cost.total, 20); // out-of-stock pushed down
  assert.equal(pickBest(rows, 'deadline', 7).cost.days, 4);
});

test('parsers', () => {
  const ev = 'Quick view Compare STMicroelectronics SKU: 033-STM32F103C8T6TR STM32F103C8T6 - 32bit ARM 6 reviews MSRP Was Price Now ₹165.00 ex. GST Usually Delivered in 2-5 Days Add to Your List';
  const e = parseEvelta(ev, 'STM32F103C8T6');
  assert.equal(e[0].priceBreaks[0].price, 165); assert.equal(e[0].leadDays, 5);
  const rb = 'ARM Microcontroller Boards\nSTM32F103C8T6 Minimum System Board\nSKU: 31258\n(28)\n₹ 179\n(Incl. GST)\nARM Microcontrollers IC\nOut of Stock\nSTM32F103C8T6 LQFP-48 ARM Microcontroller-MCU\nSKU: 162178\n(1)\n₹ 217\n(Incl. GST)';
  const r = parseRobu(rb, 'STM32F103C8T6');
  assert.equal(r.length, 1); assert.equal(r[0].stock, 0); assert.equal(r[0].priceBreaks[0].price, 217); assert.ok(r[0].gstIncluded);
});

test('octopart parser', async () => {
  const { parseOctopart } = await import('../src/vendors.js');
  const t = ['STM32F103C8T6', '$', '3.390', 'Distributor', 'SKU', 'Stock', 'Min', 'Pkg', 'Bulk Pricing', '1', '10', '100', '1,000', '10,000',
    'Avnet', '2', 'STM32F103C8T6', '39,422', '1', 'USD', '3.124', '3.009', '2.965', '2.965', '2.965', '12h',
    'Future Electronics', '2', 'STM32F103C8T6', '100', '10', 'Tray', 'USD', '3.590', '3.450', '3.390', '3.390', 'Show All'].join('\n');
  const o = parseOctopart(t, 'STM32F103C8T6');
  assert.equal(o.length, 2); assert.equal(o[0].distributor, 'Avnet'); assert.equal(o[0].stock, 39422);
  assert.deepEqual(o[1].priceBreaks[0], { qty: 10, price: 3.59 }); assert.equal(o[1].moq, 10);
});
