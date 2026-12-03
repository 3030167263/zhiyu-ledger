import {EditConflict} from '../utils/editConflict';
import {useLedgerStore} from '../stores/ledgerStore';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eraser, Save } from 'lucide-react';
import { AdaptiveSelect } from './AdaptiveSelect';
import type { Account, Category, Transaction, TransactionDraft, TransactionType } from '../types';
import { formatInputMoney } from '../utils/money';
import { validateAmount } from '../utils/amountEditor';
import { isValidLedgerDate } from '../utils/backup';
import { todayString } from '../utils/date';
import { accountDisplayText } from '../utils/accountBrand';
import { getManualDefaultAccountId } from '../utils/manualAccountPreference';

const typeLabels: Record<TransactionType, string> = {
  expense: '支出',
  income: '收入',
  transfer: '转账',
};

interface TransactionFormProps {
  accounts: Account[];
  categories: Category[];
  initial?: Transaction;
  onSubmit: (draft: TransactionDraft, expected?: number) => Promise<boolean>;
  onCancel?: () => void;
}

export function TransactionForm({ accounts, categories, initial, onSubmit, onCancel }: TransactionFormProps) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'expense');
  const availableCategories = useMemo(() => categories.filter((category) => category.type === type), [categories, type]);
  const fallbackAccountId = getManualDefaultAccountId(accounts);
  const selectable=(a:Account)=>!a.archived || a.id===initial?.accountId;
  const selectableTarget=(a:Account)=>!a.archived || a.id===initial?.toAccountId;
  const [amount, setAmount] = useState(initial ? formatInputMoney(initial.amount) : '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? availableCategories[0]?.id ?? '');
  const [accountId, setAccountId] = useState(initial?.accountId ?? fallbackAccountId);
  const [toAccountId, setToAccountId] = useState(initial?.toAccountId ?? accounts.find((account) => !account.archived && account.id !== fallbackAccountId)?.id ?? '');
  const [date, setDate] = useState(initial?.date ?? todayString());
  const [note, setNote] = useState(initial?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [conflict,setConflict]=useState<EditConflict|null>(null);
  function describe(row:Transaction) {
    const source=accounts.find(a=>a.id===row.accountId)?.name ?? '原账户';
    const target=row.type==='transfer' ? ' → '+(accounts.find(a=>a.id===row.toAccountId)?.name ?? '原账户') : '';
    return [row.date,typeLabels[row.type]+' '+formatInputMoney(row.amount)+' 元',source+target,categories.find(c=>c.id===row.categoryId)?.name,row.note].filter(Boolean).join(' · ');
  }
  const savingLock = useRef(false);
  const [justSaved, setJustSaved] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (type !== 'transfer' && !availableCategories.some((category) => category.id === categoryId)) {
      setCategoryId(availableCategories[0]?.id ?? '');
    }
  }, [availableCategories, categoryId, type]);

  useEffect(() => {
    if (accountId && !accounts.some((account) => account.id === accountId && (!account.archived || account.id===initial?.accountId))) {
      setAccountId('');
    }
  }, [accountId, accounts, fallbackAccountId, initial?.accountId]);

  function resetForm() {
    setJustSaved(false);
    setType('expense');
    setAmount('');
    setCategoryId(categories.find((category) => category.type === 'expense')?.id ?? '');
    setAccountId(fallbackAccountId);
    setToAccountId(accounts.find((account) => !account.archived && account.id !== fallbackAccountId)?.id ?? '');
    setDate(todayString());
    setNote('');
    setFormError('');
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (savingLock.current || (conflict && !conflict.current)) return;
    const checked = validateAmount(amount);
    const cents = checked.cents;
    if (!cents) {
      setFormError(checked.error ?? '请输入大于 0 的金额');
      return;
    }
    if (!isValidLedgerDate(date)) { setFormError('请选择有效日期'); return; }
    if (!accountId) {
      setFormError('请选择账户');
      return;
    }
    if (type !== 'transfer' && !categoryId) {
      setFormError('请选择分类');
      return;
    }
    if (type === 'transfer' && (!toAccountId || !accounts.some(a=>a.id===toAccountId && selectableTarget(a)) || toAccountId === accountId)) {
      setFormError('请选择不同的转入账户');
      return;
    }

    savingLock.current = true;
    setSaving(true);
    try {
      const didSave = await onSubmit({
        type,
        amount: cents,
        categoryId: type === 'transfer' ? 'transfer' : categoryId,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        date,
        note,
      },conflict?.current?.updatedAt ?? initial?.updatedAt);
      if (!didSave) return;
      if (!initial) resetForm();
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 1250);
    } catch(error) {
      if(!(error instanceof EditConflict)) throw error;
      setConflict(error);
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="transaction-form" onSubmit={handleSubmit} onKeyDown={(event) => event.key === 'Escape' && resetForm()}>
      <div className="segmented">
        {(Object.keys(typeLabels) as TransactionType[]).map((item) => (
          <button key={item} type="button" className={type === item ? 'selected' : ''} onClick={() => setType(item)}>
            {typeLabels[item]}
          </button>
        ))}
      </div>

      <label className="amount-field">
        金额
        <span className="money-input">
          <b>¥</b>
          <input className="amount-input" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" aria-label="金额" />
        </span>
      </label>

      {type !== 'transfer' ? (
        <label className="category-field">
          分类
          <AdaptiveSelect
            value={categoryId}
            onChange={setCategoryId}
            options={availableCategories.map((category) => ({ value: category.id, label: category.name }))}
            ariaLabel="消费分类"
          />
        </label>
      ) : null}

      <label className="account-field">
        {type === 'transfer' ? '转出账户' : '支付账户'}
        <AdaptiveSelect
          value={accountId}
          onChange={setAccountId}
          options={[{value:'',label:'请选择账户'},...accounts.filter(selectable).map((account) => ({ value: account.id, label: accountDisplayText(account) }))]}
          ariaLabel={type === 'transfer' ? '转出账户' : '支付账户'}
        />
      </label>

      {type === 'transfer' ? (
        <label className="transfer-account-field">
          转入账户
          <AdaptiveSelect
            value={toAccountId}
            onChange={setToAccountId}
            options={[{value:'',label:'请选择账户'},...accounts.filter(selectableTarget).map((account) => ({ value: account.id, label: accountDisplayText(account) }))]}
            ariaLabel="转入账户"
          />
        </label>
      ) : null}

      <label className="date-field">
        日期
        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>

      <label className="note-field">
        备注
        <input value={note} maxLength={50} onChange={(event) => setNote(event.target.value)} placeholder="最多 50 字" />
      </label>

      {conflict&&<div className="form-error" role="alert"><strong>{conflict.message}</strong>
        {conflict.current&&<><p>目前保存：{describe(conflict.current)}</p><p>上方保留了你的输入。选择「保存我的修改」会用表单中的内容替换目前的账单。</p></>}
        <button type="button" className="button secondary" onClick={()=>{void useLedgerStore.getState().loadAll();onCancel?.();}}>{conflict.current?'保留目前账单':'返回账单'}</button>
      </div>}
      {formError ? <div className="form-error">{formError}</div> : null}

      <div className="form-actions">
        <button className="button secondary" type="button" onClick={initial ? onCancel : resetForm} title={initial ? '取消' : '清空'}>
          <Eraser size={16} />
          <span>{initial ? '取消' : '清空'}</span>
        </button>
        <button className={'button primary ' + (justSaved ? 'form-save-success' : '')} type="submit" disabled={saving || (!!conflict && !conflict.current)}>
          {justSaved ? <Check size={16} /> : <Save size={16} />}
          <span>{saving ? '保存中' : justSaved ? (initial ? '已更新' : '已保存') : conflict ? '保存我的修改' : initial ? '更新' : '保存'}</span>
        </button>
      </div>
    </form>
  );
}
