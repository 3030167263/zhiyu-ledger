import {LegacyReviewLink} from '../features/legacyReview/LegacyReview';
import { CreditCard, Plus, Trash2, Database, ChevronRight, Wallet, LayoutGrid, BarChart3, X, BookOpen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {AccountEditor,parseBalance} from '../components/AccountEditor';
import { DailyReminderSetting } from '../components/DailyReminder';
import { AccountBadge, accountIconOptions } from '../components/AccountBadge';
import { AdaptiveSelect } from '../components/AdaptiveSelect';
import { CategoryIcon, CategoryIconPicker, recommendIcon } from '../components/CategoryIcon';
import { CategoryEditor } from '../components/CategoryEditor';
import { PageHeader } from '../components/PageHeader';
import { useLedgerStore } from '../stores/ledgerStore';
import type { Account, Category, CategoryType } from '../types';
import { currentMonthString } from '../utils/date';
import { formatMoney } from '../utils/money';
import {validateAmount} from '../utils/amountEditor';
import { accountDisplayText } from '../utils/accountBrand';
import { getManualDefaultAccountId, setManualDefaultAccountId } from '../utils/manualAccountPreference';

export function Settings() {
  const location = useLocation();
  const {
    accounts,
    categories,
    budgets,
    addAccount,
    updateAccount,
    deleteAccount, setArchived, transactions,
    addCategory,
    updateCategory,
    deleteCategory,
    upsertBudget,
    deleteBudget,
  } = useLedgerStore();
  const [accountName, setAccountName] = useState('');
  const [accountIcon, setAccountIcon] = useState('wallet');
  const [accountBalance, setAccountBalance] = useState('0');
  const [categoryName, setCategoryName] = useState('');
  const [selectedIcon, setCategoryIcon] = useState<string|null>(null);
  const categoryIcon=selectedIcon??recommendIcon(categoryName,categories);
  const [categoryType, setCategoryType] = useState<CategoryType>('expense');
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingAccount,setEditingAccount]=useState<Account|null>(null);
  const [configError,setConfigError]=useState('');
  const [showTip,setShowTip]=useState(true);
  const configLock=useRef(false);
  const [budgetMonth, setBudgetMonth] = useState(currentMonthString());
  const [budgetCategoryId, setBudgetCategoryId] = useState('total');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [manualDefaultAccountId, setManualDefaultAccountIdState] = useState('');
  const budgetSettingsRef = useRef<HTMLElement>(null);
  const expenseCategories = categories.filter((category) => category.type === 'expense');
  const categoryMap = new Map(categories.map((category) => [category.id, category]));

  useEffect(() => {
    const defaultAccountId = getManualDefaultAccountId(accounts);
    setManualDefaultAccountIdState(defaultAccountId);
  }, [accounts]);

  useEffect(() => {
    if (location.hash !== '#budget-settings') return;
    const frame = window.requestAnimationFrame(() => {
      budgetSettingsRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.hash]);

  function chooseManualDefaultAccount(accountId: string) {
    setManualDefaultAccountIdState(accountId);
    setManualDefaultAccountId(accountId);
  }

  async function createAccount() {
    if (!accountName.trim() || configLock.current) return;
    try{const balance=parseBalance(accountBalance);configLock.current=true;setConfigError('');
      if(await addAccount({ name: accountName.trim(), icon: accountIcon, balance })){setAccountName('');setAccountBalance('0');}
    }catch(cause){setConfigError(cause instanceof Error?cause.message:'账户保存失败');}finally{configLock.current=false;}
  }

  function editAccount(id: string) {
    const account = accounts.find((item) => item.id === id);
    if (!account) return;
    setEditingAccount(account);
  }

  async function removeAccount(id: string) {
    if(!(await deleteAccount(id))) return false;
    if(manualDefaultAccountId===id) chooseManualDefaultAccount('');
    setEditingAccount(null); return true;
  }
  async function toggleAccount(account:Account) {
    if(configLock.current) return;
    configLock.current=true;
    try {
      if(await setArchived(account.id,!account.archived) && !account.archived && manualDefaultAccountId===account.id)
        chooseManualDefaultAccount('');
    } finally {configLock.current=false;}
  }

  async function createCategory() {
    if (!categoryName.trim() || configLock.current) return;
    configLock.current=true;
    try {if(await addCategory({ name: categoryName.trim(), icon: categoryIcon, type: categoryType })){setCategoryName('');setCategoryIcon(null);}}
    finally{configLock.current=false;}
  }

  function editCategory(id: string) {
    const category = categories.find((item) => item.id === id);
    if (!category) return;
    setEditingCategory(category);
  }

  async function saveCategory(category: Category) {
    if(!editingCategory)return;
    if(!(await updateCategory(category,editingCategory))){const message=useLedgerStore.getState().error;await useLedgerStore.getState().loadAll();throw Error(message||'分类保存失败');}
    setEditingCategory(null);
  }

  async function saveBudget() {
    if(configLock.current)return;
    const validation=validateAmount(budgetAmount);
    if(!validation.cents || !/^\d{4}-(0[1-9]|1[0-2])$/.test(budgetMonth)){setConfigError(validation.error || '请选择有效月份');return;}
    configLock.current=true;setConfigError('');
    try {if(await upsertBudget({
      month: budgetMonth,
      categoryId: budgetCategoryId === 'total' ? null : budgetCategoryId,
      amount:validation.cents,
    }))setBudgetAmount('');}finally{configLock.current=false;}
  }

  return (
    <>
      <div className="illustrated-heading"><PageHeader title="账本配置" description="账户、分类与预算都在这里设置，让记账更清晰高效。" /><img src="./illustrations/settings-v15.png" alt=""/></div>
      {showTip&&<section className="settings-intro">
        <img src="./illustrations/bulb-v15.png" alt=""/>
        <span className="section-kicker">配置小贴士</span>
        <strong>把常用账户、分类和预算，整理成你的记录习惯。</strong>
        <button className="icon-button" aria-label="关闭配置小贴士" onClick={()=>setShowTip(false)}><X size={16}/></button>
      </section>}
      <Link to="/io#backup" className="data-management-link"><span><Database size={20}/><strong>换手机／备份账本</strong><small>检查备份、恢复账本、导入导出</small></span><ChevronRight size={20}/></Link>
      <DailyReminderSetting />
      <LegacyReviewLink/>
      <Link to="/onboarding" className="data-management-link"><span><BookOpen size={20} /><strong>认识知余</strong><small>重新查看使用引导</small></span><ChevronRight size={20}/></Link>
      {configError&&<p className="category-editor-error" role="alert">{configError}</p>}
      <div className="settings-grid">
        <section className="panel settings-panel">
          <div className="panel-title">
            <div><h2><Wallet size={20}/>账户管理</h2><p className="hint-text">管理资金账户，设置默认账户，方便快速记账。</p></div>
          </div>
          <div className="default-payment-setting">
            <div>
              <span className="section-kicker"><CreditCard size={14} /> 手动记账</span>
              <strong>默认支付账户</strong>
              <p>{manualDefaultAccountId?"手动新增账单会自动选中它；语音记账仍按识别结果填写。":"请选择默认账户。选择前，每笔手动记账都需要指定账户。"}</p>
            </div>
            {accounts.length > 0 ? (
              <AdaptiveSelect
                value={manualDefaultAccountId}
                onChange={chooseManualDefaultAccount}
                options={[{value:'',label:'请选择默认账户'},...accounts.filter(a=>!a.archived).map((account) => ({ value: account.id, label: accountDisplayText(account) }))]}
                ariaLabel="默认支付账户"
              />
            ) : null}
          </div>
          <div className="inline-form account-form">
            <input value={accountName} onChange={(event) => setAccountName(event.target.value)} placeholder="账户名称" />
            <AdaptiveSelect
              value={accountIcon}
              onChange={setAccountIcon}
              options={accountIconOptions.map((option) => ({ value: option.value, label: option.label }))}
              ariaLabel="账户图标"
            />
            <button className="button primary" type="button" onClick={createAccount}>
              <Plus size={16} />
              <span>添加</span>
            </button>
          </div>
          <details className="account-starting-balance"><summary>起始余额：{accountBalance || '0'} 元 · 修改</summary><label>起始余额<input value={accountBalance} onChange={(event) => setAccountBalance(event.target.value)} inputMode="decimal" placeholder="初始余额" aria-label="起始余额"/></label><small>仅用于新账户，不会修改已有账户。</small></details>
          <div className="manage-list">
            {accounts.map((account) => (
              <div className="manage-row" key={account.id}>
                <button type="button" onClick={() => editAccount(account.id)}>
                  <span className="account-cell"><AccountBadge account={account} /> {account.name}{account.archived?"（已停用）":""}</span>
                  <strong className={account.balance<0?'expense':account.balance>0?'income':''}>{formatMoney(account.balance)}</strong>
                </button>
                <button className="text-button" type="button" onClick={() => void toggleAccount(account)} aria-label={(account.archived?'启用':'停用')+account.name}>
                  {account.archived?'启用':'停用'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="panel settings-panel">
          <div className="panel-title">
            <div><h2><LayoutGrid size={20}/>分类管理</h2><p className="hint-text">自定义收支分类，让每一笔记账都有迹可循。</p></div>
          </div>
          <div className="inline-form category-form">
            <input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="分类名称" />
            <AdaptiveSelect
              value={categoryType}
              onChange={(value) => setCategoryType(value as CategoryType)}
              options={[{ value: 'expense', label: '支出' }, { value: 'income', label: '收入' }]}
              ariaLabel="分类类型"
            />
            <button className="button primary" type="button" onClick={createCategory}>
              <Plus size={16} />
              <span>添加</span>
            </button>
          </div>
          <CategoryIconPicker value={categoryIcon} onChange={setCategoryIcon} name={categoryName} categories={categories} />
          <p className="category-editor-help">点击分类可修改名称、图标和识别关键词，让语音 / 文字记账更符合你的习惯。</p>
          <div className={`manage-list two-col category-manage-list ${showAllCategories ? 'expanded' : ''}`}>
            {categories.map((category) => (
              <div className="manage-row" key={category.id}>
                <button type="button" onClick={() => editCategory(category.id)}>
                  <span className="category-cell"><CategoryIcon category={category} /><span>{category.name}</span></span>
                  <em>{category.type === 'expense' ? '支出' : '收入'}</em>
                </button>
                <button className="icon-button danger" type="button" onClick={() => deleteCategory(category.id)} disabled={category.isDefault} title={category.isDefault ? '默认分类不可删除' : '删除分类'}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          {categories.length > 6 ? (
            <button className="mobile-list-toggle" type="button" onClick={() => setShowAllCategories((current) => !current)}>
              {showAllCategories ? '收起分类列表' : `查看全部 ${categories.length} 个分类`}
            </button>
          ) : null}
        </section>

        <section className="panel settings-wide settings-panel budget-settings-target" id="budget-settings" ref={budgetSettingsRef} tabIndex={-1}>
          <div className="panel-title">
            <div><h2><BarChart3 size={20}/>预算管理</h2><p className="hint-text">设置每月预算，合理规划支出。</p></div>
          </div>
          <div className="inline-form budget-form">
            <input type="month" value={budgetMonth} onChange={(event) => setBudgetMonth(event.target.value)} />
            <AdaptiveSelect
              value={budgetCategoryId}
              onChange={setBudgetCategoryId}
              options={[
                { value: 'total', label: '月度总预算' },
                ...expenseCategories.map((category) => ({ value: category.id, label: category.name })),
              ]}
              ariaLabel="预算分类"
            />
            <input value={budgetAmount} onChange={(event) => setBudgetAmount(event.target.value)} inputMode="decimal" placeholder="预算金额" />
            <button className="button primary" type="button" onClick={saveBudget}>
              <Plus size={16} />
              <span>保存</span>
            </button>
          </div>
          <div className="manage-list two-col">
            {budgets.map((budget) => {
              const category = budget.categoryId ? categoryMap.get(budget.categoryId) : undefined;
              return (
                <div className="manage-row" key={budget.id}>
                  <button type="button" onClick={()=>{setBudgetMonth(budget.month);setBudgetCategoryId(budget.categoryId||'total');setBudgetAmount((budget.amount/100).toFixed(2));budgetSettingsRef.current?.scrollIntoView({block:'start'});}}>
                    <span className="budget-manage-label"><span>{budget.month} · </span>{category ? <><CategoryIcon category={category} /><span>{category.name}</span></> : budget.categoryId ? '原分类已不存在' : '月度总预算'}</span>
                    <strong>{formatMoney(budget.amount)}</strong>
                  </button>
                  <button className="icon-button danger" type="button" onClick={() => deleteBudget(budget.id)} title="删除预算">
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      {editingCategory ? <CategoryEditor key={editingCategory.id} category={editingCategory} categories={categories} onSave={saveCategory} onCancel={() => setEditingCategory(null)} /> : null}
      {editingAccount&&<AccountEditor key={editingAccount.id} account={editingAccount} deleteReason={editingAccount.balance!==0?'余额不为零，不能永久删除。':transactions.some(t=>t.accountId===editingAccount.id||t.toAccountId===editingAccount.id)?'账户有历史账单，不能永久删除。':''} onRemove={()=>removeAccount(editingAccount.id)} onSave={updateAccount} onCancel={()=>setEditingAccount(null)}/>}
    </>
  );
}
