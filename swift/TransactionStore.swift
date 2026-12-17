import StoreKit

/// Transactions handed to JavaScript but not finished yet, so `finish` can
/// find them by id. One StoreKit hands out can also be found in
/// `Transaction.unfinished` after a relaunch.
actor TransactionStore {
    static let shared = TransactionStore()

    private var pending: [UInt64: Transaction] = [:]

    func remember(_ verification: VerificationResult<Transaction>) async -> TransactionPayload {
        let transaction = verification.unsafePayloadValue
        pending[transaction.id] = transaction
        return await TransactionPayload(verification)
    }

    /// History is for reconciliation. A revocation is itself a state update.
    static func latestTransactions() async -> [TransactionPayload] {
        var latest: [UInt64: VerificationResult<Transaction>] = [:]
        for await result in Transaction.all {
            let transaction = result.unsafePayloadValue
            if let previous = latest[transaction.originalID]?.unsafePayloadValue {
                // Match server ordering. A re-signed older purchase must not
                // supersede a more recent renewal in the same chain.
                if transaction.id == previous.id || transaction.purchaseDate == previous.purchaseDate {
                    guard transaction.signedDate > previous.signedDate else { continue }
                } else {
                    guard transaction.purchaseDate > previous.purchaseDate else { continue }
                }
            }
            latest[transaction.originalID] = result
        }

        // Only look up renewal info for the selected transactions.
        var payloads: [TransactionPayload] = []
        for result in latest.values {
            payloads.append(await TransactionPayload(result))
        }
        return payloads
    }

    func finish(_ identifier: UInt64) async throws {
        if let transaction = pending.removeValue(forKey: identifier) {
            await transaction.finish()
            return
        }
        for await verification in Transaction.unfinished {
            let transaction = verification.unsafePayloadValue
            if transaction.id == identifier {
                await transaction.finish()
                return
            }
        }
        throw BridgeError(code: .transactionNotFound, message: "No unfinished transaction with id \(identifier)")
    }
}
