# electron-storekit

StoreKit 2 in-app purchases for Electron (and Node) on macOS.

Electron's built-in `inAppPurchase` module wraps the original StoreKit API, which gives you receipts. This package wraps **StoreKit 2**: typed products, async purchases, `Transaction.updates`, and the **signed JWS transaction** that Apple's App Store Server Library and every modern backend expect.

- macOS 13+, Apple silicon and Intel (one universal binary, no Xcode needed to install)
- Electron main process (or plain Node inside a signed app bundle)
- No server and no vendor lock-in: you get StoreKit's data and decide what to do with it

## Install

```sh
yarn add github:thomasdao/electron-storekit#COMMIT_SHA
```

Replace `COMMIT_SHA` with the full commit hash. The fork ships compiled JavaScript, types and a universal macOS binary. Installation requires no build step.

## Use

```js
const storekit = require('electron-storekit');

async function deliver(transaction) {
  await recordOnYourServer(transaction);
  await storekit.finish(transaction.id);
}

// Subscribe before showing purchase UI. Failed deliveries stay unfinished.
storekit.onTransaction((transaction) => {
  deliver(transaction).catch((error) => console.error('Delivery failed', error.code));
});

const products = await storekit.products(['com.example.pro.monthly']);

const result = await storekit.purchase(products[0].id, {
  appAccountToken: '6f9619ff-8b86-4011-b42d-00c04fc964ff', // optional, your user's UUID
});
if (result.outcome === storekit.PurchaseOutcome.Purchased) {
  await deliver(result.transaction);
}

// "Restore Purchases" button
await storekit.sync();
const owned = await storekit.currentEntitlements();
await restoreOnYourServer(owned);
```

### Signed subscription data

Purchases, current entitlements, history and transaction events expose the original
`signedTransaction`. Auto-renewable subscriptions also include `signedRenewalInfo`
when StoreKit returns a verified renewal for the same original transaction and
environment. A newer status never replaces the transaction ID you need to finish.

If renewal information is unavailable, the transaction is still delivered.
Apps that require renewal data can leave it unfinished and retry with fresh
StoreKit data. Reserve `sync()` for an explicit
Restore action. Verify both JWS signatures and their association on the server.
Do not log the signed strings.

### API

- `products(ids)`: products from App Store Connect; unknown ids are left out.
- `purchase(productId, { appAccountToken? })`: shows Apple's sheet, resolves `{ outcome, transaction }`. `outcome` is `purchased`, `pending` (Ask to Buy, bank) or `cancelled`.
- `finish(transactionId)`: tell StoreKit the purchase is delivered. Until then StoreKit redelivers it through `onTransaction`, even after a crash.
- `currentEntitlements()`: transactions that entitle this Apple account now.
- `latestTransactions()` returns one transaction per `originalId` from StoreKit history, including expired, refunded and revoked purchases. Use it for server reconciliation. A newer purchase wins over an older renewal, and the latest signature wins for the same transaction or purchase date. The result has no guaranteed order. Use `currentEntitlements()` to check current access.
- `sync()`: force an App Store sync; may show a sign-in sheet.
- `onTransaction(listener)`: returns an unsubscribe function.

Every transaction carries `signedTransaction` (the JWS), `verified` (StoreKit's on-device check), ids, product, dates, `revocationDate`, `appAccountToken` and `environment`.

## Things to know

- **Verify on your server.** `verified` is a hint. Send the signed data to your backend and verify it with Apple's [App Store Server Library](https://github.com/apple/app-store-server-library-node) before granting anything.
- **Main process only.** Call it from Electron's main process and reach it from pages over IPC (see `example/`).
- **Signed builds only.** StoreKit answers only an app whose bundle id has products in App Store Connect. Unsigned `electron .` and plain `node` get `Unable to Complete Request`. Test with a sandbox Apple account on a signed development build, or a Mac App Store build.
- **Mac App Store sandbox.** MAS builds need `com.apple.security.app-sandbox` and `com.apple.security.network.client` entitlements.

## Example

```sh
npm install && npm run build
cd example && npm install && PRODUCT_IDS=com.example.pro.monthly npm start
```

## Build from source

Requires Xcode 15+ (Swift 5.9+). Run `npm run build` to build the TypeScript entry point and universal Node-API addon. To rebuild only the addon, run `npm run prebuilds`.

The build compiles Swift and C++ for Intel and Apple silicon separately, then uses `lipo` to merge and verify both architectures in `prebuilds/darwin-x64+arm64/electron-storekit.node`. Commit that file and `dist/` alongside the corresponding source changes.

Run `npm run build:ts && node --test test/verification.test.js` for offline verification tests.

## License

MIT
