import type { Account, Category, TransactionDraft } from '../types';
import { TransactionForm } from './TransactionForm';
export function EntryComposer(props: {accounts: Account[]; categories: Category[]; onSubmit: (draft: TransactionDraft) => Promise<boolean>}) {
  // Keep legacy preference/backup keys intact, but no longer let them hide the form.
  return <div className="entry-composer"><TransactionForm {...props}/></div>;
}
