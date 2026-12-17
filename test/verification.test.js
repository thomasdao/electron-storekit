const assert = require('node:assert/strict');
const test = require('node:test');
const storekit = require('..');

const subscription = {
  productType: storekit.ProductType.AutoRenewable,
  signedTransaction: 'signed.transaction.jws',
  signedRenewalInfo: 'signed.renewal.jws',
};

test('purchases, entitlements and updates preserve renewal info across the JS bridge', {
  skip: process.platform !== 'darwin',
}, async (t) => {
  // Substitute the binding before the first call. No App Store session is needed.
  const loader = require.resolve('node-gyp-build');
  require(loader);
  const original = require.cache[loader].exports;
  t.after(() => { require.cache[loader].exports = original; });
  const refunded = {
    originalId: '42',
    productType: storekit.ProductType.NonConsumable,
    revocationDate: '2026-01-01T00:00:00Z',
    signedTransaction: 'refunded.transaction.jws',
  };
  let emit;
  let starts = 0;
  let stops = 0;
  require.cache[loader].exports = () => ({
    purchase: async () => JSON.stringify({ outcome: 'purchased', transaction: subscription }),
    currentEntitlements: async () => JSON.stringify([subscription]),
    latestTransactions: async () => JSON.stringify([subscription, refunded]),
    listen(callback) { starts++; emit = callback; },
    stopListening() { stops++; },
  });

  assert.deepEqual((await storekit.purchase('monthly')).transaction, subscription);
  assert.deepEqual(await storekit.currentEntitlements(), [subscription]);
  const history = await storekit.latestTransactions();
  assert.deepEqual(history, [subscription, refunded]);
  const received = [];
  const listener = (transaction) => received.push(transaction);
  const first = storekit.onTransaction(listener);
  const second = storekit.onTransaction(listener);
  first();
  first();
  assert.equal(starts, 1);
  assert.equal(stops, 0);
  emit(JSON.stringify(subscription));
  const pending = { productType: subscription.productType, signedTransaction: subscription.signedTransaction };
  emit(JSON.stringify(pending));
  second();
  assert.deepEqual(received, [subscription, pending]);
  assert.equal(stops, 1);

  const delayed = emit;
  const unsubscribe = storekit.onTransaction(listener);
  delayed(JSON.stringify(subscription));
  assert.equal(received.length, 2);
  emit(JSON.stringify(subscription));
  assert.equal(received.length, 3);
  unsubscribe();
});
