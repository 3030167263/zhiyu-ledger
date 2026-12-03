import Dexie, { type Table } from 'dexie';
import type { Account, Budget, Category, Transaction } from '../types';
import { allDefaultCategories, defaultAccounts } from './defaults';

class LedgerDatabase extends Dexie {
  transactions!: Table<Transaction, string>;
  categories!: Table<Category, string>;
  accounts!: Table<Account, string>;
  budgets!: Table<Budget, string>;

  constructor() {
    super('ShenzhenInternLedger');
    this.version(1).stores({
      transactions: 'id, type, date, categoryId, accountId, toAccountId, createdAt',
      categories: 'id, type, sort, isDefault',
      accounts: 'id, sort',
      budgets: 'id, month, categoryId',
    });
    // Seed accounts only when IndexedDB creates the ledger. An intentionally
    // empty account list after permanent deletion must stay empty on reopen.
    this.on('populate',tx=>tx.table('accounts').bulkAdd(defaultAccounts));
  }
}

export const db = new LedgerDatabase();

export async function initializeDatabase() {
  await db.open();
  const categoryCount = await db.categories.count();
  if (categoryCount === 0) {
    await db.categories.bulkPut(allDefaultCategories);
  }

}
