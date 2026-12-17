const assert = require('node:assert/strict');
const test = require('node:test');
const storekit = require('..');

const subscription = {
  productType: storekit.ProductType.AutoRenewable,
  signedTransaction: 'signed.transaction.jws',
  signedRenewalInfo: 'signed.renewal.jws',
};

test('subscription verification preserves both signed strings', () => {
  assert.deepEqual(storekit.verificationRecord(subscription), {
    signedTransactionInfo: subscription.signedTransaction,
    signedRenewalInfo: subscription.signedRenewalInfo,
  });
});

test('a missing renewal fails verification without consuming the transaction', () => {
  for (const signedRenewalInfo of [undefined, null, '']) {
    const pending = { ...subscription, signedRenewalInfo };
    assert.throws(() => storekit.verificationRecord(pending), (error) => {
      assert.ok(error instanceof storekit.StoreKitError);
      assert.equal(error.code, storekit.StoreKitErrorCode.RenewalInfoMissing);
      assert.equal(error.code, 'renewalInfoMissing');
      return true;
    });
    assert.equal(pending.signedTransaction, subscription.signedTransaction);
  }
});

test('non-consumables only send the transaction JWS', () => {
  const lifetime = { ...subscription, productType: storekit.ProductType.NonConsumable };
  assert.deepEqual(storekit.verificationRecord(lifetime), { signedTransactionInfo: lifetime.signedTransaction });
});

test('purchases, entitlements and updates preserve renewal info across the JS bridge', {
  skip: process.platform !== 'darwin',
}, async (t) => {
  // Substitute the binding before the first call. No App Store session is needed.
  const loader = require.resolve('node-gyp-build');
  require(loader);
  const original = require.cache[loader].exports;
  t.after(() => { require.cache[loader].exports = original; });
  let emit;
  let starts = 0;
  let stops = 0;
  require.cache[loader].exports = () => ({
    purchase: async () => JSON.stringify({ outcome: 'purchased', transaction: subscription }),
    currentEntitlements: async () => JSON.stringify([subscription]),
    listen(callback) { starts++; emit = callback; },
    stopListening() { stops++; },
  });

  assert.deepEqual((await storekit.purchase('monthly')).transaction, subscription);
  assert.deepEqual(await storekit.currentEntitlements(), [subscription]);
  const received = [];
  const listener = (transaction) => received.push(transaction);
  const first = storekit.onTransaction(listener);
  const second = storekit.onTransaction(listener);
  first();
  first();
  assert.equal(starts, 1);
  assert.equal(stops, 0);
  emit(JSON.stringify(subscription));
  second();
  assert.deepEqual(received, [subscription]);
  assert.equal(stops, 1);

  const delayed = emit;
  const unsubscribe = storekit.onTransaction(listener);
  delayed(JSON.stringify(subscription));
  assert.equal(received.length, 1);
  emit(JSON.stringify(subscription));
  assert.equal(received.length, 2);
  unsubscribe();
});
