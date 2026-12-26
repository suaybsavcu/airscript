const test = require('node:test');
const assert = require('node:assert');

const yukle = () => import('../site/ihale.mjs');
const firsat = { nereden: 'İST', bolge: 'BALKANLAR', sehir: 'BELGRAD', indirim: 50, baslangic: 100, ucret: 29 };
const rakipYok = () => 1;

test('demo teklif kuralları sunucuyla aynı', async () => {
  const { ihaleAc, teklifVer, durum } = await yukle();
  const ihale = ihaleAc(firsat, 30);
  assert.match(teklifVer(ihale, 100), /yüksek olmalı/);
  assert.match(teklifVer(ihale, 100.5), /tam sayı/);
  assert.match(teklifVer(ihale, 10000), /en fazla/);
  assert.strictEqual(ihale.teklif, 100);
  assert.strictEqual(teklifVer(ihale, 101), null);
  assert.strictEqual(durum(ihale), 'onde');
});

test('demo: kazanan ücreti ödeyince rota açılır, ihale açıkken ödenemez', async () => {
  const { ihaleAc, teklifVer, ucretOde, ilerlet, durum } = await yukle();
  const ihale = ihaleAc(firsat, 2);
  teklifVer(ihale, 120);
  assert.strictEqual(ucretOde(ihale), false);
  ilerlet(ihale, rakipYok);
  ilerlet(ihale, rakipYok);
  assert.strictEqual(durum(ihale), 'kazandin');
  assert.match(teklifVer(ihale, 500), /kapandı/);
  assert.strictEqual(ucretOde(ihale), true);
  assert.strictEqual(durum(ihale), 'odendi');
});

test('demo: rakip teklifi öne geçer ama son saniyelerde gelmez', async () => {
  const { ihaleAc, teklifVer, ilerlet, durum } = await yukle();
  const ihale = ihaleAc(firsat, 30);
  teklifVer(ihale, 120);
  ilerlet(ihale, () => 0);
  assert.strictEqual(durum(ihale), 'gecildin');
  assert.ok(ihale.teklif > 120);
  teklifVer(ihale, 9999);
  ilerlet(ihale, () => 0);
  assert.strictEqual(ihale.teklif, 9999);
  const son = ihaleAc(firsat, 8);
  teklifVer(son, 120);
  ilerlet(son, () => 0);
  assert.strictEqual(durum(son), 'onde');
});

test('demo: panodaki metinler harf kutularına sığar', async () => {
  const { FIRSATLAR } = await yukle();
  for (const f of FIRSATLAR) {
    assert.ok([...f.bolge].length <= 11 && [...f.sehir].length <= 11, f.sehir);
    assert.strictEqual([...f.nereden].length, 3);
    assert.ok(f.baslangic < 1000);
  }
});
