import type { SQLiteDatabase } from 'expo-sqlite';
import { canDeleteTransaction, canEditTransaction, validateTransaction, type TransactionInput } from '../domain/transactions';

export async function insertTransaction(db: SQLiteDatabase, input: TransactionInput, now = new Date().toISOString()): Promise<void> {
  validateTransaction(input);
  await db.runAsync(`INSERT OR IGNORE INTO transactions (id, owner_user_id, account_id, amount_minor, currency, category_id, type, status, occurred_at, merchant, description, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, input.id, input.ownerUserId, input.accountId, input.money.amountMinor, input.money.currency, input.categoryId ?? null, input.type, input.status, input.occurredAt, input.merchant ?? null, input.description ?? null, input.source ?? 'manual', now, now);
}

export async function listTransactions(db: SQLiteDatabase, ownerUserId: string): Promise<TransactionInput[]> {
  const rows = await db.getAllAsync<{ id: string; owner_user_id: string; account_id: string; amount_minor: number; currency: string; category_id: string | null; type: TransactionInput['type']; status: TransactionInput['status']; occurred_at: string; merchant: string | null; description: string | null; source: NonNullable<TransactionInput['source']> }>('SELECT id, owner_user_id, account_id, amount_minor, currency, category_id, type, status, occurred_at, merchant, description, source FROM transactions WHERE owner_user_id = ? ORDER BY occurred_at DESC', ownerUserId);
  return rows.map((row) => ({ id: row.id, ownerUserId: row.owner_user_id, accountId: row.account_id, categoryId: row.category_id ?? undefined, type: row.type, status: row.status, money: { amountMinor: row.amount_minor as TransactionInput['money']['amountMinor'], currency: row.currency }, occurredAt: row.occurred_at, merchant: row.merchant ?? undefined, description: row.description ?? undefined, source: row.source }));
}

export async function confirmedBalanceDelta(db: SQLiteDatabase, ownerUserId: string, currency: string): Promise<number> {
  const row = await db.getFirstAsync<{ total: number | null }>(`SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount_minor WHEN type = 'expense' THEN -amount_minor ELSE 0 END), 0) AS total FROM transactions WHERE owner_user_id = ? AND currency = ? AND status = 'confirmed'`, ownerUserId, currency);
  return row?.total ?? 0;
}

export async function confirmedExpenseTotal(db: SQLiteDatabase, ownerUserId: string, currency: string): Promise<number> {
  const row = await db.getFirstAsync<{ total: number | null }>(`SELECT COALESCE(SUM(amount_minor), 0) AS total FROM transactions WHERE owner_user_id = ? AND currency = ? AND type = 'expense' AND status = 'confirmed'`, ownerUserId, currency);
  return row?.total ?? 0;
}

export async function updateTransaction(db: SQLiteDatabase, ownerUserId: string, input: TransactionInput, now = new Date().toISOString()): Promise<void> {
  validateTransaction(input);
  if (!canEditTransaction(input.status)) throw new Error('Ignored transaction cannot be edited');
  await db.runAsync(`UPDATE transactions SET account_id = ?, amount_minor = ?, currency = ?, type = ?, status = ?, occurred_at = ?, merchant = ?, description = ?, updated_at = ? WHERE id = ? AND owner_user_id = ?`, input.accountId, input.money.amountMinor, input.money.currency, input.type, input.status, input.occurredAt, input.merchant ?? null, input.description ?? null, now, input.id, ownerUserId);
}

export async function deleteTransaction(db: SQLiteDatabase, ownerUserId: string, id: string, status: TransactionInput['status']): Promise<void> {
  if (!canDeleteTransaction(status)) throw new Error('Pending transaction cannot be deleted');
  await db.runAsync('DELETE FROM transactions WHERE id = ? AND owner_user_id = ?', id, ownerUserId);
}


/** Stores a user's global preference. Sharing is off until the user explicitly enables it. */
export async function setAutoShareConfirmedPurchases(db: SQLiteDatabase, ownerUserId: string, enabled: boolean, now = new Date().toISOString()): Promise<void> {
  await db.runAsync(
    `INSERT INTO purchase_share_preferences (owner_user_id, auto_share_confirmed_purchases, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(owner_user_id) DO UPDATE SET auto_share_confirmed_purchases = excluded.auto_share_confirmed_purchases, updated_at = excluded.updated_at`,
    ownerUserId, enabled ? 1 : 0, now,
  );
}

export async function getAutoShareConfirmedPurchases(db: SQLiteDatabase, ownerUserId: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ auto_share_confirmed_purchases: number }>(
    'SELECT auto_share_confirmed_purchases FROM purchase_share_preferences WHERE owner_user_id = ?',
    ownerUserId,
  );
  return row?.auto_share_confirmed_purchases === 1;
}

/** Confirm a detected expense and enqueue only a minimal local share reference when sharing is enabled. */
export async function reviewDetectedTransaction(db: SQLiteDatabase, ownerUserId: string, input: TransactionInput, status: 'confirmed' | 'ignored', now = new Date().toISOString()): Promise<void> {
  if (input.ownerUserId !== ownerUserId) throw new Error('Transaction owner mismatch');
  if (input.source === 'manual') throw new Error('Only detected transactions use the review flow');
  await db.withTransactionAsync(async () => {
    await updateTransaction(db, ownerUserId, { ...input, status }, now);
    if (status !== 'confirmed' || input.type !== 'expense') return;
    const enabled = await getAutoShareConfirmedPurchases(db, ownerUserId);
    if (!enabled) return;
    await db.runAsync(
      `INSERT OR IGNORE INTO purchase_share_outbox (id, owner_user_id, transaction_id, state, created_at, updated_at)
       VALUES (?, ?, ?, 'awaiting_sync', ?, ?)`,
      `share-${input.id}`, ownerUserId, input.id, now, now,
    );
  });
}
