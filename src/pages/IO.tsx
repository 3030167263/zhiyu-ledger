import type {Field,ImportChoices} from '../utils/importPlan';
import {runLedgerOperation} from '../utils/ledgerOperations';
import {ledgerRepository} from '../repositories/ledgerRepositorySelector';
import { useEffect, useMemo, useRef, useState } from 'react';
import {createPortal} from 'react-dom';
import {Link, useLocation} from 'react-router-dom';
import { ArrowLeft, Database, Download, FileText, Import, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { AdaptiveSelect } from '../components/AdaptiveSelect';
import { useLedgerStore } from '../stores/ledgerStore';
import type { ExportGranularity, ParsedImportTransaction } from '../types';
import { currentMonthString, getMonthRange, getWeekRange, todayString } from '../utils/date';
import { isValidLedgerDate, parseLedgerBackup, serializeLedgerBackup, type LedgerBackupV1 } from '../utils/backup';
import {buildCurrentBackup,listRecoveryPoints,restoreBackupSafely,readLastBackupAt,LAST_BACKUP_KEY,type RecoveryPoint} from '../utils/backupService';
import { exportLedgerTextFile } from '../utils/fileExport';
import { buildImportPreview, exportTransactionsMarkdown, parseMarkdownImport } from '../utils/markdown';

function monthStart(month: string) {
  return `${month}-01`;
}

function monthEnd(month: string) {
  return getMonthRange(month).end;
}

export function IO() {
  const { transactions, categories, accounts, budgets, loadAll, error, clearError } =
    useLedgerStore();
  const [exportMode, setExportMode] = useState<ExportGranularity>('month');
  const [rangeStart, setRangeStart] = useState(monthStart(currentMonthString()));
  const [rangeEnd, setRangeEnd] = useState(monthEnd(currentMonthString()));
  const [markdownInput, setMarkdownInput] = useState('');
  const [parsedRecords, setParsedRecords] = useState<ParsedImportTransaction[]>([]);
  const [importBusy, setImportBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const location = useLocation();
  useEffect(() => {
    if (location.hash === '#backup') document.getElementById('backup')?.scrollIntoView({block:'start'});
  }, [location.hash]);
  const checkInputRef = useRef<HTMLInputElement>(null);
  const [checkResult, setCheckResult] = useState('');
  const mdInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const operationLock=useRef(false);
  const [message,setMessage]=useState('');
  const [lastBackup,setLastBackup]=useState(readLastBackupAt);
  const [recoveryPoints,setRecoveryPoints]=useState<RecoveryPoint[]>([]);
  const [invalidPoints,setInvalidPoints]=useState<string[]>([]);
  const [recoveryStatus,setRecoveryStatus]=useState<'loading'|'ready'|'error'>('loading');
  const scan=useRef(0);
  async function refreshRecovery() {
    const token=++scan.current;setRecoveryStatus('loading');
    try { const result=await listRecoveryPoints();if(scan.current!==token)return;
      setRecoveryPoints(result.valid);setInvalidPoints(result.invalid);setRecoveryStatus('ready');
    } catch { if(scan.current===token)setRecoveryStatus('error'); }
  }
  const [restorePreview,setRestorePreview]=useState<{backup:LedgerBackupV1;source:string}|null>(null);
  const [confirmRestore,setConfirmRestore]=useState(false);
  useEffect(()=>{void refreshRecovery();return ()=>{scan.current++;};},[]);
  useEffect(()=>{if(!restorePreview)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=previous;};},[restorePreview]);

  const [allowDup,setAllowDup]=useState<number[]>([]),[fixSign,setFixSign]=useState<number[]>([]);
  const [fingerprint,setFingerprint]=useState<{text:string;hash:string}|null>(null);
  useEffect(()=>{let live=true;setFingerprint(null);
    if(markdownInput) void crypto.subtle.digest('SHA-256',new TextEncoder().encode(markdownInput.replace(/\r\n/g,'\n'))).then(buf=>{if(live)setFingerprint({text:markdownInput,hash:Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('')})}).catch(()=>{if(live)setMessage('无法校验文件标识，本次不导入');});
    return()=>{live=false;};
  },[markdownInput]);
  const issues=useMemo(()=>[
    ...transactions.filter(t=>!isValidLedgerDate(t.date)||!Number.isSafeInteger(t.amount)||t.amount<=0).map(t=>({key:t.id,link:'/bills?edit='+encodeURIComponent(t.id),label:(t.note||'无备注')+' · '+(t.amount/100)+' 元 · 日期 '+(t.date||'缺失')})),
    ...budgets.filter(b=>b.categoryId&&!categories.some(c=>c.id===b.categoryId)).map(b=>({key:b.id,link:'/settings#budget-settings',label:b.month+' 预算：原分类已不存在'}))
  ],[transactions,budgets,categories]);
  const [choices,setChoices]=useState<ImportChoices>({});
  function choose(line:number,field:Field,id:string){
    setChoices(all=>({...all,[line]:{...all[line],[field]:id}}));setAllowDup(all=>all.filter(i=>i!==line));
  }
  const preview = useMemo(
    () => buildImportPreview(parsedRecords.map(r=>fixSign.includes(r.sourceLine)?{...r,amount:Math.abs(r.amount)}:r), transactions, categories, accounts,choices),
    [parsedRecords, transactions, categories, accounts,fixSign,choices],
  );
  const ids=new Set(transactions.map(t=>t.id));
  const lineKey=(line:number)=>'import-'+fingerprint?.hash+'-'+line;
  const inspected=preview.map(item=>{
    const {record,duplicate}=item;
    const saved=ids.has('tx-'+lineKey(record.sourceLine));
    const reason=item.reason;
    return {...item,saved,reason,eligible:!reason&&!saved&&(!duplicate||allowDup.includes(record.sourceLine))};
  });
  const eligible=inspected.filter(x=>x.eligible);
  const duplicateCount=inspected.filter(x=>x.saved||x.duplicate&&!x.eligible).length;

  function renderPreview(text: string) {
    setAllowDup([]);setFixSign([]);setChoices({});setMarkdownInput(text);
    setParsedRecords(parseMarkdownImport(text));
  }

  async function loadMarkdownFile(file: File) {
    renderPreview(await file.text());
  }

  async function importMarkdown() {
    if(fingerprint?.text!==markdownInput||!eligible.length||operationLock.current)return;
    operationLock.current=true;setImportBusy(true);
    const rows=eligible.map(item=>({record:item.record,ids:item.ids,submissionKey:lineKey(item.record.sourceLine),allowDuplicate:allowDup.includes(item.record.sourceLine)}));
    try {
      const count=await runLedgerOperation(()=>ledgerRepository.importLines(rows));
      setMessage('导入完成，共写入 '+count+' 条记录，跳过 '+(duplicateCount+rows.length-count)+' 条重复记录。');
    } catch(cause) {
      setMessage(cause instanceof Error?cause.message:'导入失败，本次未写入。');
    } finally {
      await loadAll();operationLock.current=false;setImportBusy(false);
    }
  }

  async function exportMarkdown() {
    if(operationLock.current)return;
    if(rangeStart>rangeEnd){setMessage('开始日期不能晚于结束日期');return;}
    operationLock.current=true;
    setExportBusy(true);
    try {
      const text = exportTransactionsMarkdown({
      transactions,
      categories,
      accounts,
      granularity: exportMode,
      rangeStart,
      rangeEnd,
      });
      const destination = await exportLedgerTextFile(
        `账单-${exportMode}-${rangeStart}-至-${rangeEnd}.md`,
        text,
        'text/markdown;charset=utf-8',
      );
      setMessage(destination === 'shared' ? '已打开系统保存/分享面板。请在系统面板完成保存。' : 'Markdown 已开始下载。');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Markdown 导出失败');
    } finally {
      setExportBusy(false);
      operationLock.current=false;
    }
  }

  async function exportBackup(raw=false) {
    if(operationLock.current)return;
    operationLock.current=true;
    setExportBusy(true);
    try {
      const backup = await buildCurrentBackup();
      if(!raw)parseLedgerBackup(serializeLedgerBackup(backup));
      const destination = await exportLedgerTextFile(
        `${raw?'原始数据副本-非恢复备份':'账本备份'}-${todayString()}.json`,
        serializeLedgerBackup(backup),
        'application/json;charset=utf-8',
      );
      setCheckResult('');
      setMessage(raw?'已发起原始副本导出。此文件不能作为已验证的恢复备份。':destination === 'shared' ? '已打开系统保存/分享面板。保存后，请选择“检查备份文件”。' : '下载已开始。保存后，请选择“检查备份文件”。');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '备份导出失败');
    } finally {
      setExportBusy(false);
      operationLock.current=false;
    }
  }

  async function checkBackupFile(file: File) {
    if (operationLock.current) return;
    operationLock.current = true;
    setBackupBusy(true);
    setCheckResult('正在检查文件…');
    try {
      const backup = parseLedgerBackup(await file.text());
      const latest = backup.transactions.reduce((date, t) => t.date > date ? t.date : date, '');
      setCheckResult(file.name + '：文件检查通过，共 ' + backup.transactions.length + ' 笔。' + (latest ? '最后一笔日期：' + latest + '。' : '文件内没有账单。') + '文件导出时间：'+new Date(backup.exportedAt).toLocaleString('zh-CN')+'。当前账本未更改。');
    } catch {
      setCheckResult(file.name + '：文件检查未通过。请选择完整的知余 JSON 备份。当前账本未更改。');
    } finally {
      operationLock.current = false;
      setBackupBusy(false);
    }
  }

  async function importBackupFile(file: File) {
    if(operationLock.current)return;
    operationLock.current=true;
    setBackupBusy(true);
    try {
      const backup = parseLedgerBackup(await file.text());
      setConfirmRestore(false);setRestorePreview({backup,source:file.name});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '备份校验失败，未写入任何账本数据');
    } finally {
      setBackupBusy(false);
      operationLock.current=false;
    }
  }
  async function confirmBackupRestore(){
    if(!restorePreview||operationLock.current)return;
    operationLock.current=true;setBackupBusy(true);
    try{
      const warning=await restoreBackupSafely(restorePreview.backup);
      useLedgerStore.setState({undoTickets:[]});setRestorePreview(null);setConfirmRestore(false);
      await loadAll();
      setMessage(warning || (useLedgerStore.getState().error?'账本已恢复，页面读取失败。请重新打开，不要重复恢复。':'备份已恢复，覆盖前的账本已存为独立恢复点。'));
      await refreshRecovery();
    }catch(cause){setRestorePreview(null);setConfirmRestore(false);setMessage(cause instanceof Error?cause.message:'恢复失败，未完成覆盖');await loadAll();await refreshRecovery();}
    finally{operationLock.current=false;setBackupBusy(false);}
  }

  return (
    <>
      <Link className="text-button io-back" to="/settings"><ArrowLeft size={16}/>返回设置</Link>
      <div className="illustrated-heading"><PageHeader title="数据工作台" description="导出可读的 Markdown，或用完整备份把账本安全地带走。" /><img src="./illustrations/folder-v15.png" alt=""/></div>
      <section className="data-hero">
        <div><span className="section-kicker"><FileText size={14} /> 可读导出</span><strong>Markdown</strong><p>适合存档、复盘和交给 AI 整理。</p></div>
        <div><span className="section-kicker"><Database size={14} /> 完整迁移</span><strong>JSON 备份</strong><p>包含交易、账户、分类和预算。</p></div>
        <div><span className="section-kicker"><ShieldCheck size={14} /> 本地优先</span><strong>无需联网</strong><p>文件由你决定何时导出与恢复。</p></div>
      </section>
      {message&&<p className="io-status" role="status">{message}</p>}
      {error ? (
        <div className="toast-inline">
          <span>{error}</span>
          <button type="button" onClick={clearError}>
            关闭
          </button>
        </div>
      ) : null}
      <div className="io-grid">
        <section className="panel io-panel io-export-card">
          <div className="panel-title">
            <h2>
              <Download size={18} /> Markdown 导出
            </h2>
            <img className="workspace-art" src="./illustrations/document-v15.png" alt=""/>
          </div>
          <div className="io-forms">
            <label>
              粒度
              <AdaptiveSelect
                value={exportMode}
                onChange={(value) => setExportMode(value as ExportGranularity)}
                options={[
                  { value: 'day', label: '按日' },
                  { value: 'week', label: '按周' },
                  { value: 'month', label: '按月' },
                  { value: 'year', label: '按年' },
                ]}
                ariaLabel="导出粒度"
              />
            </label>
            <label>
              开始日期
              <input type="date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} />
            </label>
            <label>
              结束日期
              <input type="date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} />
            </label>
          </div>
          <div className="button-row">
            <button className="button primary" type="button" onClick={exportMarkdown} disabled={exportBusy}>
              <FileText size={16} />
              <span>{exportBusy ? '准备导出' : '导出 Markdown'}</span>
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                const week = getWeekRange();
                setExportMode('week');
                setRangeStart(week.start);
                setRangeEnd(week.end);
              }}
            >
              <RotateCcw size={16} />
              <span>本周</span>
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() => {
                const month = currentMonthString();
                setExportMode('month');
                setRangeStart(monthStart(month));
                setRangeEnd(monthEnd(month));
              }}
            >
              <RotateCcw size={16} />
              <span>本月</span>
            </button>
          </div>
          <p className="hint-text">导出文件适合直接粘给 AI 或存档，支持日 / 周 / 月 / 年四种粒度。</p>
        </section>

        <section className="panel io-panel io-import-card">
          <div className="panel-title">
            <h2>
              <Import size={18} /> Markdown 导入
            </h2>
            <span>{parsedRecords.length} 条待处理</span>
            <img className="workspace-art" src="./illustrations/import-v15.png" alt=""/>
          </div>
          <textarea
            className="io-textarea"
            value={markdownInput}
            onChange={(event) => renderPreview(event.target.value)}
            placeholder="粘贴 Markdown 账单内容"
          />
          <div className="button-row">
            <button className="button secondary" type="button" onClick={() => mdInputRef.current?.click()}>
              <Upload size={16} />
              <span>选择 .md 文件</span>
            </button>
            <button className="button primary" type="button" onClick={importMarkdown} disabled={importBusy || backupBusy || fingerprint?.text!==markdownInput || !eligible.length}>
              <Import size={16} />
              <span>{importBusy ? '导入中' : '确认导入'}</span>
            </button>
          </div>
          <input
            ref={mdInputRef}
            className="hidden-input"
            type="file"
            accept=".md,text/markdown"
            onChange={async (event) => {
              const input=event.currentTarget;
              const file = event.target.files?.[0];
              try{if (file) await loadMarkdownFile(file);}catch{setMessage('Markdown文件读取失败，未写入账本');}finally{input.value='';}
            }}
          />
          <div className="preview-summary">
            <span>待处理 {parsedRecords.length} 条</span>
            <span>重复 {duplicateCount} 条</span>
            <span>将导入 {eligible.length} 条</span>
          </div>
          <div className="preview-list">
            {inspected.map((item) => (
              <div className={`preview-row ${item.duplicate ? 'duplicate' : ''}`} key={`${item.record.sourceLine}-${item.record.date}`}>
                <span>{item.record.date}</span>
                <span>{item.record.type === 'income' ? '收入' : item.record.type === 'transfer' ? '转账' : '支出'}</span>
                <span>
                  {item.record.categoryName}
                </span>
                <span>{item.record.accountName}{item.record.toAccountName && ' → '+item.record.toAccountName}</span>
                <strong>{item.record.type==='expense'?'支出':item.record.type==='income'?'收入':'转账'} ¥{(item.record.amount / 100).toFixed(2)}</strong>
                <small>第 {item.record.sourceLine} 行 · {item.saved?'已导入':item.reason||(item.duplicate?'疑似重复':'可导入')}</small>
                {(['accountId','toAccountId','categoryId'] as const).map(field=>item.matches[field].length>1&&
                  <AdaptiveSelect key={field} ariaLabel={'第 '+item.record.sourceLine+' 行'+({accountId:'账户',toAccountId:'转入账户',categoryId:'分类'}[field])}
                    value={item.ids[field]||''} onChange={id=>choose(item.record.sourceLine,field,id)}
                    options={[{value:'',label:'有重名，请选择'},...item.matches[field].map((row,i)=>({value:row.id,label:row.name+' · '+(i+1)+'号'+('balance' in row?' · ¥'+(row.balance/100).toFixed(2)+(row.archived?'（已停用）':''):'')+' · '+row.id.slice(-6)}))]}/>)}
                {item.reason==='负数金额需确认'&&item.record.type==='expense'&&<button className="text-button" onClick={()=>setFixSign(a=>[...a,item.record.sourceLine])}>按支出 ¥{Math.abs(item.record.amount/100).toFixed(2)} 处理</button>}
                {item.duplicate&&!item.saved&&<label><input type="checkbox" checked={allowDup.includes(item.record.sourceLine)} onChange={e=>setAllowDup(a=>e.target.checked?[...a,item.record.sourceLine]:a.filter(n=>n!==item.record.sourceLine))}/>这是另一笔真实交易</label>}
              </div>
            ))}
          </div>
        </section>

        <section id="backup" className="panel io-panel io-backup-card">
          <div className="panel-title">
            <h2>
              <Upload size={18} /> 换手机／备份账本
            </h2>
            <img className="workspace-art" src="./illustrations/database-v15.png" alt=""/>
          </div>
          <div className="button-row">
            <button className="button primary" type="button" onClick={()=>void exportBackup()} disabled={exportBusy}>
              <Download size={16} />
              <span>{exportBusy ? '准备导出' : '导出备份'}</span>
            </button>
            <button className="button secondary" type="button" disabled={backupBusy || exportBusy || importBusy} onClick={() => checkInputRef.current?.click()}><ShieldCheck size={16}/>检查备份文件</button>
            <button className="button secondary" type="button" onClick={() => backupInputRef.current?.click()} disabled={backupBusy}>
              <Upload size={16} />
              <span>{'从备份恢复'}</span>
            </button>
          </div>
          <input
            ref={backupInputRef}
            className="hidden-input"
            type="file"
            accept=".json,application/json"
            onChange={async (event) => {
              const input=event.currentTarget;
              const file = event.target.files?.[0];
              if (file) await importBackupFile(file);
              input.value = '';
            }}
          />
          <input className="hidden-input" aria-label="选择文件进行只读检查" ref={checkInputRef} type="file" accept=".json,application/json" onChange={event => {
            const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
            if (file) void checkBackupFile(file);
          }}/>
          {checkResult && <p role="status" className="hint-text" style={{overflowWrap:'anywhere'}}>{checkResult}</p>}
          <p className="hint-text">检查文件只读取内容，不会恢复或覆盖账本。</p>
          <p className="hint-text">手机会打开系统保存/分享面板；备份包含交易、分类、账户和预算。导入时会覆盖当前本地数据，需要二次确认。</p>
          <p className="hint-text">上次记录的备份时间：{lastBackup?new Date(lastBackup).toLocaleString('zh-CN'):'尚未记录'}。恢复点只保存在本机，不代替换机或卸载前的外部备份。</p>
          <button className="text-button" onClick={()=>{try{const now=new Date().toISOString();localStorage.setItem(LAST_BACKUP_KEY,now);setLastBackup(now);setMessage('已记录你确认保存外部备份的时间。');}catch{setMessage('备份时间无法保存');}}}>我已保存外部备份</button>
          {issues.length>0&&<section><h3>账本需要修正</h3>{issues.map(issue=><p key={issue.key}>{issue.label} · <Link to={issue.link}>去修正</Link></p>)}<button onClick={()=>void exportBackup(true)}>留存原始副本（不是恢复备份）</button></section>}
          <details className="recovery-list"><summary>本机恢复点 · {recoveryStatus==='loading'?'正在读取':recoveryStatus==='error'?'无法读取':recoveryPoints.length+' 份可用，'+invalidPoints.length+' 份异常'}</summary>
            {recoveryStatus==='error'?<p role="alert">无法读取恢复点，请重试。 <button className="text-button" onClick={()=>void refreshRecovery()}>重试</button></p>:recoveryStatus==='ready'?<>
            {recoveryPoints.map(point=><button className="recovery-point" key={point.id} onClick={()=>{setConfirmRestore(false);setRestorePreview({backup:point.backup,source:`恢复点 ${new Date(point.createdAt).toLocaleString('zh-CN')}`});}}><span>{new Date(point.createdAt).toLocaleString('zh-CN')}</span><small>{point.backup.transactions.length} 笔 · 预览</small></button>)}
            {invalidPoints.map(id=><p key={id} className="hint-text">{new Date(Number(id.slice(0,13))).toLocaleString('zh-CN')} · 无法读取，原文件已保留</p>)}
            {!invalidPoints.length&&!recoveryPoints.length&&<p className="hint-text">首次恢复备份前，会保存当前账本。</p>}</>:null}
          </details>
        </section>
      </div>
      {restorePreview&&createPortal(<div className="modal-backdrop"><section className="modal restore-preview" role="dialog" aria-modal="true" aria-label="恢复备份预览" tabIndex={-1} onKeyDown={e=>{if(e.key==='Escape'&&!backupBusy)setRestorePreview(null);}}><h2>{confirmRestore?'确认覆盖当前账本？':'恢复预览'}</h2><p>{restorePreview.source}</p><div className="restore-counts"><span>账单 <strong>{restorePreview.backup.transactions.length}</strong></span><span>分类 <strong>{restorePreview.backup.categories.length}</strong></span><span>账户 <strong>{restorePreview.backup.accounts.length}</strong></span><span>预算 <strong>{restorePreview.backup.budgets.length}</strong></span></div><p>日期范围：{restorePreview.backup.transactions.length?`${restorePreview.backup.transactions.reduce((a,t)=>a<t.date?a:t.date,'9999-99-99')} 至 ${restorePreview.backup.transactions.reduce((a,t)=>a>t.date?a:t.date,'0000-00-00')}`:'无账单'}</p><p className="voice-warning">将替换当前 {transactions.length} 笔账单及账户、分类、预算。覆盖前保存恢复点；保存失败则禁止覆盖。</p><div className="button-row"><button className="button secondary" disabled={backupBusy} onClick={()=>setRestorePreview(null)}>取消</button><button className="button primary" disabled={backupBusy||importBusy} onClick={()=>confirmRestore?void confirmBackupRestore():setConfirmRestore(true)}>{backupBusy?'保存恢复点并恢复中…':confirmRestore?'确认恢复':'已核对，继续'}</button></div></section></div>,document.body)}
    </>
  );
}
