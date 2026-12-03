import type { Account, Category, TransactionType } from '../types';
import { toDateString } from './date';
import { categoryRecognitionCues, matchCategory } from './categoryRecognition';

export interface VoiceLedgerDraft {
  amount: number;
  type: Extract<TransactionType, 'expense' | 'income'>;
  categoryId: string;
  accountId: string;
  date: string;
  sourceText: string;
  warnings: string[];
}

export interface VoiceParseResult {
  items: VoiceLedgerDraft[];
  pending: VoiceLedgerDraft[];
  message?: string;
}

const chineseDigits: Record<string, number> = {
  '零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4,
  '五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
};

const chineseUnits: Record<string, number> = { '十': 10, '百': 100, '千': 1000, '万': 10000 };

function parseChineseInteger(value: string) {
  let total = 0;
  let section = 0;
  let current = 0;
  for (const char of value) {
    if (char in chineseDigits) {
      current = chineseDigits[char];
      continue;
    }
    const unit = chineseUnits[char];
    if (!unit) continue;
    if (unit === 10000) {
      total += (section + current) * unit;
      section = 0;
      current = 0;
    } else {
      section += (current || 1) * unit;
      current = 0;
    }
  }
  return total + section + current;
}

function parseSpokenNumber(value: string) {
  const normalized = value.replace('．', '.');
  if (/^\d+(?:\.\d+)?$/.test(normalized)) return Number(normalized);
  const [integerPart, decimalPart] = normalized.split('点');
  const integer = parseChineseInteger(integerPart);
  if (!decimalPart) return integer;
  const decimal = Array.from(decimalPart).map((char) => chineseDigits[char] ?? '').join('');
  return Number(String(integer) + '.' + (decimal || '0'));
}

function shiftCalendarDate(offset: number, reference: Date) {
  const date = new Date(reference);
  date.setDate(date.getDate() + offset);
  return toDateString(date);
}

function parseVoiceDate(text: string, reference: Date): string | undefined {
  const spokenDatePart = '(?:\\d{1,2}|[零〇一二两三四五六七八九十]+)';
  const full = text.match(new RegExp(`(20\\d{2})年(${spokenDatePart})月(${spokenDatePart})[日号]?`));
  const short = text.match(new RegExp(`(${spokenDatePart})月(${spokenDatePart})[日号]?`));
  const iso = text.match(/(20\d{2})[-/]([0-9]{1,2})[-/]([0-9]{1,2})/);
  const year = iso ? Number(iso[1]) : full ? Number(full[1]) : reference.getFullYear();
  const month = parseSpokenNumber(iso ? iso[2] : full ? full[2] : short?.[1] ?? '');
  const day = parseSpokenNumber(iso ? iso[3] : full ? full[3] : short?.[2] ?? '');
  if (!iso && !full && !short) {
    const relatives = [...text.matchAll(/前天|昨天|后天|明天|今天/g)];
    const relative = relatives[relatives.length - 1]?.[0];
    const offsets: Record<string, number> = { 前天: -2, 昨天: -1, 后天: 2, 明天: 1, 今天: 0 };
    return relative ? shiftCalendarDate(offsets[relative], reference) : undefined;
  }
  if (!month || !day) return '';
  const date = new Date(2000,0,1);date.setFullYear(year,month-1,day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? toDateString(date) : '';
}

function parseType(text: string): Extract<TransactionType, 'expense' | 'income'> {
  return /收入|收到|工资|薪水|进账|报销|红包|退款到账/.test(text) ? 'income' : 'expense';
}

function hasCategoryCue(text: string, categories: Category[], type: Extract<TransactionType, 'expense' | 'income'>) {
  return matchCategory(text, categories, type).candidates.length > 0;
}

function findAccount(text: string, accounts: Account[]) {
  const byName = accounts.find((account) => text.includes(account.name));
  if (byName) return byName;
  const aliases: Array<[string, string[]]> = [
    ['微信', ['微信', '微信支付']],
    ['支付宝', ['支付宝', '花呗']],
    ['现金', ['现金', '现付']],
    ['银行卡', ['银行卡', '信用卡', '储蓄卡', '银行支付', '刷卡']],
  ];
  for (const [accountName, words] of aliases) {
    if (!words.some((word) => text.includes(word))) continue;
    const matched = accounts.find((account) => account.name === accountName || account.name.includes(accountName));
    if (matched) return matched;
  }
  return undefined;
}

interface ParsedAmount {
  start: number;
  end: number;
  value: number;
}

const spokenAmount = '\\d+(?:[.．]\\d+)?|[零〇一二两三四五六七八九十百千万]+(?:点[零〇一二两三四五六七八九]+)?';
const spokenCurrencyWhole = '(?:\\d+|[零〇一二两三四五六七八九十百千万]+)';
const spokenCurrencyFraction = '[\\d零〇一二两三四五六七八九]{1,2}';
const currencyFractionBoundary = '(?=\\s*(?:[，,。；;、]|微信|支付宝|现金|银行卡|信用卡|刷卡|$))';

// Only propose alternatives for a tightly bounded financial unit. Never silently
// replace the ASR transcript or put a default amount into the ledger.
export const needsFractionChoice=(warning:string)=>warning.includes('小数单位错字');
export function fractionChoices(source:string):number[] {
  const hits=[...source.matchAll(new RegExp('(?:^|[^0-9.．点零〇一二两三四五六七八九十百千万])('+spokenCurrencyWhole+')(?:元|块)(?:钱)?([一二两三四五六七八九1-9])脚'+currencyFractionBoundary,'g'))];
  if(hits.length!==1)return [];
  const cents=parseSpokenNumber(hits[0][1])*100,part=parseSpokenNumber(hits[0][2])*10;
  return Number.isSafeInteger(cents+part)&&cents>=0?[cents+part,...(cents>0?[cents]:[])]:[];
}

function spokenFractionDigits(value: string) {
  return Array.from(value).map((char) => {
    if (/\d/.test(char)) return char;
    return String(chineseDigits[char] ?? '');
  }).join('');
}

function normalizedCurrencyDecimal(whole: string, fraction: string) {
  const wholeValue = parseSpokenNumber(whole);
  const fractionDigits = spokenFractionDigits(fraction);
  if (!Number.isFinite(wholeValue) || !fractionDigits) return `${whole}元${fraction}`;
  return `${wholeValue}.${fractionDigits}元`;
}

/**
 * Conversational Chinese normally omits “角”, e.g. “十块五”. Convert both
 * explicit and omitted jiao forms before the generic amount patterns run.
 */
function normalizeSpokenCurrencyDecimals(text: string) {
  const withJiao = text.replace(
    new RegExp(`(${spokenCurrencyWhole})(?:元|块)(?:钱)?(${spokenCurrencyFraction})(?:角|毛)(?:钱)?`, 'g'),
    (_match, whole: string, fraction: string) => normalizedCurrencyDecimal(whole, fraction),
  );
  return withJiao.replace(
    new RegExp(`(${spokenCurrencyWhole})(?:元|块)(?:钱)?(${spokenCurrencyFraction})(?:元|块)?${currencyFractionBoundary}`, 'g'),
    (_match, whole: string, fraction: string) => normalizedCurrencyDecimal(whole, fraction),
  );
}

interface Candidate {
  draft: VoiceLedgerDraft;
  total: boolean;
  unitPrice: boolean;
  actual: boolean;
  rejected?: boolean;
}

const moneyVerb = /花|消费|付|用了?|交|买|支出|收入|收到|工资|薪水|进账|报销|红包|吃|实付|合计|总共|一共|共/;
const totalCue = /一共|总共|合计|总计|共计|总额|共\s*$/;
const correctionCue = /不对|说错|改成|更正|不是|应该是/;
const uncertainCue = /大概|可能|好像|差不多|预算|余额|计划|准备|打算|明天要|还没|没有花|没买/;
const transferCue = /转账|转入|转出|提现|还信用卡|账户间/;

/** Numbers followed by count/date/time units are not money. */
function extractAmounts(text: string, categories: Category[]): ParsedAmount[] {
  const masked = text.replace(/(?:20\d{2}年)?[零〇一二两三四五六七八九十\d]+月[零〇一二两三四五六七八九十\d]+[日号]?|20\d{2}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}:\d{2}/g, match => ' '.repeat(match.length));
  const result: ParsedAmount[] = [];
  for (const match of masked.matchAll(new RegExp(spokenAmount, 'g'))) {
    const start = match.index!;
    const raw = match[0];
    const after = masked.slice(start + raw.length);
    if (/^\s*(?:瓶|杯|包|张|盒|碗|本|条|套|局|个|份|件|斤|公斤|千克|次|人|小时|分钟|天|年|月|日|号|点(?:钟)?|折|%|％)/.test(after)) continue;
    const before = masked.slice(Math.max(0, start - 18), start);
    if (/(?:尾号|编号|订单号|手机号)\s*$/.test(before)) continue;
    const explicit = /^\s*(?:元|块|rmb)/i.test(after);
    const category = hasCategoryCue(before, categories, parseType(before));
    const implicit = (moneyVerb.test(before) || category || correctionCue.test(before))
      && (/^\s*(?:$|微信|支付宝|现金|银行卡|信用卡|刷卡|不对|改成|不是|是)/.test(after)
        || categoryRecognitionCues(categories).some(word => word.length > 1 && after.trimStart().startsWith(word)));
    if (!explicit && !implicit) continue;
    const value = parseSpokenNumber(raw);
    result.push({ start, end: start + raw.length + (after.match(/^\s*(?:元钱|块钱|元|块|rmb)/i)?.[0].length ?? 0), value });
  }
  return result;
}

function parseSingle(text: string, categories: Category[], accounts: Account[], reference = new Date()): VoiceParseResult {
  const candidates: Candidate[] = [];
  const clauses = text.trim().split(/[，,。；;、！!\n]+/).map(value => value.trim()).filter(Boolean);
  /* Account context is assigned only after expense boundaries are known. */
  const accountIds = new Set(clauses.flatMap(clause => {
    const matches = [...clause.matchAll(/微信|支付宝|现金|银行卡|信用卡|刷卡|花呗/g)].map(match => findAccount(match[0], accounts)?.id);
    return [...accounts.filter(account => clause.includes(account.name)).map(account => account.id), ...matches.filter((id): id is string => Boolean(id))];
  }));
  const sharedAccount = clauses.length === 1 && extractAmounts(clauses[0],categories).length<2 && accountIds.size === 1 ? [...accountIds][0] : '';
  let dateContext = toDateString(reference);
  let topic = '';
  let contextOriginal = '';
  let correctionNext = false;

  function makeDraft(amount: number, snippet: string, original: string, date: string): VoiceLedgerDraft {
    const type = parseType(snippet);
    const categoryMatch = matchCategory(snippet, categories, type);
    const category = categoryMatch.category;
    const account = findAccount(snippet, accounts);
    const warnings: string[] = [];
    if (!category) warnings.push(categoryMatch.candidates.length > 1
      ? '分类匹配冲突，请选择：' + categoryMatch.candidates.map(item => item.name).join('、')
      : '请确认分类');
    if (!account && !sharedAccount) warnings.push('请确认支付方式');
    if (!date) warnings.push('日期无效，请重新选择');
    if (!Number.isSafeInteger(amount) || amount <= 0) warnings.push('请补全有效金额');
    if (uncertainCue.test(snippet)) warnings.push('金额或交易是否已发生不确定');
    // Observed small-model homophone: “三十五元两角” -> “三十五元两脚”.
    // Do NOT replace 脚 with 角 or guess cents; require explicit correction.
    if(new RegExp(`(?:元|块)(?:钱)?${spokenCurrencyFraction}脚`).test(snippet)){amount=0;warnings.push('金额后疑似有小数单位错字，请选择实际金额，或手动填写');}
    if (transferCue.test(snippet)) warnings.push('可能是账户转账，请使用手动转账功能核对，勿当作收支');
    return { amount: Number.isSafeInteger(amount) && amount > 0 ? amount : 0, type, categoryId: category?.id ?? '', accountId: account?.id ?? sharedAccount, date, sourceText: original, warnings };
  }

  for (const original of clauses) {
    const clause = normalizeSpokenCurrencyDecimals(original.replace(/人民币/gi, '元'));
    const clauseDate = parseVoiceDate(clause, reference);
    if (clauseDate !== undefined) dateContext = clauseDate;
    const amounts = extractAmounts(clause, categories);
    if (!amounts.length) {
      const account = findAccount(clause, accounts);
      if (account && candidates.length && !moneyVerb.test(clause)) candidates[candidates.length - 1].draft.accountId = account.id;
      if (hasCategoryCue(clause, categories, parseType(clause)) || /买|花|支出|收入|转账/.test(clause)) {
        topic = clause;
        contextOriginal = original;
        if (!/[瓶份件个斤]|每|单价/.test(clause)) candidates.push({ draft: makeDraft(0, clause, original, dateContext), total: false, unitPrice: false, actual: false });
      }
      if (correctionCue.test(clause)) correctionNext = true;
      continue;
    }
    let segmentStart = 0;
    amounts.forEach((amount, index) => {
      let segmentEnd = clause.length;
      const next = amounts[index + 1];
      if (next) {
        const gap = clause.slice(amount.end, next.start);
        const cues = [...gap.matchAll(/今天|昨天|前天|明天|[零〇一二两三四五六七八九十\d]+月|不对|不是|改成|更正|实际|实付|合计|总共|一共|共计|总额|共|餐饮|交通|日用品?|房租|收到|工资|花了|吃饭|打车|零食|饮料/g)];
        const categoryCues = categoryRecognitionCues(categories).filter(word => word.length > 1)
          .map(word => gap.indexOf(word)).filter(pos => pos >= 0);
        const cut = Math.min(...cues.map(cue => cue.index!), ...categoryCues);
        const correctionCut = /不是/.test(clause) ? gap.search(/(?:而)?是/) : -1;
        segmentEnd = amount.end + (correctionCut >= 0 ? Math.min(Number.isFinite(cut) ? cut : gap.length, correctionCut) : Number.isFinite(cut) ? cut : gap.length);
      }
      const snippet = clause.slice(segmentStart, segmentEnd);
      const prefix = clause.slice(segmentStart, amount.start);
      const total = totalCue.test(prefix) || (/其中|分别/.test(text) && /花|消费|支出/.test(prefix) && !hasCategoryCue(prefix, categories, parseType(prefix)));
      const transactionTotal = total && Boolean(hasCategoryCue(prefix, categories, parseType(prefix)) || /瓶|份|件|斤|数量/.test(topic) || candidates[candidates.length - 1]?.unitPrice);
      const actual = transactionTotal || /实付|实际支付|实际付|最终付|到手|到账/.test(prefix);
      const unitPrice = /每[^，,]*|单价|原价|标价/.test(prefix) && !actual && !total;
      const correcting = correctionNext || correctionCue.test(prefix) || (index > 0 && /不是/.test(clause) && /^(?:而)?是/.test(prefix.trim()));
      const context = (total || unitPrice || actual) && !hasCategoryCue(snippet, categories, parseType(snippet)) ? topic : '';
      const draft = makeDraft(Math.round(amount.value * 100), context + snippet, amounts.length === 1 ? original : original + '（本笔：' + snippet.trim() + '）', parseVoiceDate(snippet, reference) ?? dateContext);
      if (Math.abs(amount.value * 100 - Math.round(amount.value * 100)) > 0.00001) draft.warnings.push('金额超过两位小数，请核对后修改');
      const localDate = parseVoiceDate(snippet, reference);
      if (localDate !== undefined) dateContext = localDate;
      if (context) draft.sourceText = contextOriginal + '，' + original;
      if (correcting && candidates.length) {
        const previous = candidates[candidates.length - 1];
        previous.draft.amount = draft.amount;
        previous.draft.sourceText += '，' + original;
        if (findAccount(snippet, accounts)) previous.draft.accountId = draft.accountId;
        previous.draft.warnings = previous.draft.warnings.filter(warning => !warning.includes('金额'));
        if (clauseDate !== undefined) previous.draft.date = dateContext;
        if (hasCategoryCue(snippet, categories, draft.type)) {
          previous.draft.type = draft.type;
          previous.draft.categoryId = draft.categoryId;
          previous.draft.warnings = previous.draft.warnings.filter(warning => warning !== '请确认分类' && !warning.startsWith('分类匹配冲突'));
        }
        previous.draft.warnings.push(...draft.warnings.filter(warning => !warning.startsWith('请确认') && warning !== '请补全有效金额'));
        if (draft.amount <= 0) previous.draft.warnings.push('请补全有效金额');
        correctionNext = false;
      } else {
        candidates.push({ draft, total: total && !transactionTotal, unitPrice, actual });
      }
      if (hasCategoryCue(snippet, categories, parseType(snippet))) { topic = snippet; contextOriginal = original; }
      segmentStart = segmentEnd;
    });
  }

  for (let index = 0; index < candidates.length; index++) {
    const candidate = candidates[index];
    if (!candidate.unitPrice) continue;
    const later = candidates.slice(index + 1).find(next => !next.unitPrice);
    if (later && (later.total || later.actual) && later.draft.date === candidate.draft.date && (!later.draft.categoryId || !candidate.draft.categoryId || later.draft.categoryId === candidate.draft.categoryId)) {
      candidate.rejected = true;
      if (!later.draft.categoryId) later.draft.categoryId = candidate.draft.categoryId;
      later.draft.sourceText = candidate.draft.sourceText + '，' + later.draft.sourceText;
    } else candidate.draft.warnings.push('仅识别到单价，需确认实际支付总额');
  }

  const totals = candidates.filter(candidate => candidate.total && !candidate.rejected);
  const details = candidates.filter(candidate => !candidate.total && !candidate.unitPrice && !candidate.rejected && candidate.draft.amount > 0);
  for (const total of totals) {
    const group = details.filter(detail => detail.draft.date === total.draft.date && detail.draft.type === total.draft.type);
    if (!group.length) continue;
    total.rejected = true;
    if (group.reduce((sum, detail) => sum + detail.draft.amount, 0) !== total.draft.amount) {
      for (const detail of group) detail.draft.warnings.push('分项与总额不一致，请核对：' + total.draft.sourceText);
    }
  }
  const pending: VoiceLedgerDraft[] = [];
  const items: VoiceLedgerDraft[] = [];
  for (const { draft } of candidates.filter(candidate => !candidate.rejected)) {
    if (draft.categoryId) draft.warnings = draft.warnings.filter(warning => warning !== '请确认分类');
    if (!draft.accountId && sharedAccount) draft.accountId = sharedAccount;
    if (draft.accountId) draft.warnings = draft.warnings.filter(warning => warning !== '请确认支付方式');
    (draft.warnings.length ? pending : items).push(draft);
  }
  return { items, pending, message: items.length || pending.length ? '已生成 ' + items.length + ' 笔草稿，' + pending.length + ' 项待确认。核对原文后再入账。' : '没有找到可确认的交易，请补充项目、金额、日期和支付方式。' };
}

/** First bind continuations to an event. Only then interpret amounts and accounts. */
export function parseVoiceLedger(text:string,categories:Category[],accounts:Account[],reference=new Date()):VoiceParseResult {
  const num='(?:'+spokenAmount+')';
  const price=/单价|每(?:杯|个|件|份|盒|瓶|斤|套|张)|原价|标价/;
  const paid=/实付|实际(?:支付|付款|付)|最终(?:支付|付)|到手价/;
  const total=/^(?:一共|总共|合计|共计|总计|总额)/;
  const unknown=/忘了.{0,9}(?:付|账户)|不记得.{0,8}(?:付|账户)|(?:账户|支付方式)(?:不清楚|不确定)/;
  const explicitShared=/(?:都(?:是|用|走)|全部用|统一用|均用)([^，。；;\n]{1,18})/g;
  const accountOnly=(part:string)=>!!findAccount(part,accounts)&&!extractAmounts(part,categories).length&&
    /^(?:(?:用|走|通过|是|不是|从)?(?:微信|支付宝|银行卡|现金|刷卡|信用卡)(?:付的|付款|支付|付|结的账|结账)?|忘了.*)$/.test(part);
  type Group={start:number;end:number;shared?:string;total?:number};
  const groups:Group[]=[];let firstShared=0;
  const amounts=(t:string)=>extractAmounts(normalizeSpokenCurrencyDecimals(t),categories);
  for(const token of text.matchAll(/[^，,。；;、！!\n]+/g)){
    const clause=token[0],base=token.index!;
    let sub=0;
    for(const raw of clause.split(/后来|然后|接着/)){
      const idx=clause.indexOf(raw,sub);sub=idx+raw.length;const part=raw.trim();if(!part)continue;
      const start=base+idx+raw.indexOf(part),end=start+part.length;
      const prev=groups[groups.length-1];
      const prevText=prev?text.slice(prev.start,prev.end):'';
      const share=[...part.matchAll(explicitShared)].pop();
      if(share&&findAccount(share[1],accounts)&&share.index===0&&prev){
        for(const g of groups.slice(firstShared))g.shared=findAccount(share[1],accounts)?.id;
        firstShared=groups.length;continue;
      }
      if(total.test(part)&&prev&&groups.length>=2&&!price.test(prevText)){
        const n=amounts(part)[0];if(n){prev.total=Math.round(n.value*100);continue;}
      }
      const background=!!prev&&!amounts(prevText).length&&/^(?:刚)?(?:打完|看完|玩完|吃完|上完|下班|下课)/.test(prevText);
      const continuation=background||/^(?:用)?(?:微信|支付宝|现金|银行卡|刷卡)(?:支付|付了?|花了?|扣款|结账)/.test(part)||accountOnly(part)||unknown.test(part)&&!amounts(part).length||
        /^(?:花了?|付了?|消费|实际|实付|最终付|优惠|折扣|减免|合计|共计|一共|单价|每件|每份|不对|不是|是(?:微信|支付宝|银行卡|现金)|说错|改成|更正|应该是|没说总额)/.test(part)||
        new RegExp('^(?:是|为)?'+num+'(?:元|块|角|毛|钱|\\s|$)').test(part);
      if(prev&&continuation&&!(idx>0&&/后来|然后|接着/.test(clause.slice(0,idx))))prev.end=end;
      else groups.push({start,end});
    }
  }
  const all:VoiceLedgerDraft[]=[];let totalStart=0;let dateRef=reference;
  for(const group of groups){
    const original=text.slice(group.start,group.end);
    const day=parseVoiceDate(original,dateRef);if(day)dateRef=new Date(day+'T12:00:00');
    let joined=original.replace(/[，,。；;、！!\n]+/g,' ').trim();
    // Strip a rejected account only when a replacement is explicit.
    const corrected=joined.match(/不是\s*(微信|支付宝|现金|银行卡)\s*是\s*(微信|支付宝|现金|银行卡)/);
    if(corrected)joined=joined.replace(corrected[0],corrected[2]);
    const localAccount=corrected?findAccount(corrected[2],accounts):findAccount(joined,accounts);
    if(unknown.test(joined))joined=joined.replace(/\s*(?:忘了|不记得)(?:用哪个账户|哪个账户|怎么|用什么|怎么支付)[^，。；]*$/, '').trim();
    const firstPrice=joined.search(price), actual=joined.search(paid);
    const groupTotal=joined.search(/一共|合计|总共|总计/);
    let unitOnly=false;
    if(firstPrice>=0){
      const cut=actual>firstPrice?actual:groupTotal>firstPrice?groupTotal:-1;
      if(cut>=0)joined=joined.slice(0,firstPrice)+' 实付 '+joined.slice(cut);
      else {unitOnly=true;joined=joined.slice(0,firstPrice);}
    }
    const correction=joined.match(/(?:不对|说错了?|更正(?:为)?|改成|应该是)\s*(?:是|为)?\s*(?=[\d零〇一二两三四五六七八九十百千万])/);
    if(correction){const old=amounts(joined.slice(0,correction.index))[0];if(old)joined=joined.slice(0,old.start)+' 实付 '+joined.slice(correction.index!+correction[0].length);}
    const r=parseSingle(joined,categories,accounts,dateRef);
    let drafts=[...r.items,...r.pending];
    if(!drafts.length&&joined.trim()&&!/^(?:今天|昨天|前天|明天)$/.test(joined)){
      const type=parseType(joined);drafts=[{type,amount:0,date:day??toDateString(dateRef),accountId:'',categoryId:matchCategory(joined,categories,type).category?.id||'',sourceText:original,warnings:['请补全有效金额']}];
    }
    for(const d of drafts){
      if(drafts.length===1){d.sourceText=original;if(localAccount)d.accountId=localAccount.id;}
      if(!d.accountId&&group.shared)d.accountId=group.shared;
      if(unknown.test(original)&&drafts.length===1)d.accountId='';
      if(unitOnly){d.amount=0;d.warnings.push('仅识别到单价，请填写实付总额');}
      d.warnings=d.warnings.filter(w=>w!=='请确认支付方式');if(!d.accountId)d.warnings.push('请确认支付方式');
      all.push(d);
    }
    if(group.total!==undefined){const rows=all.slice(totalStart);if(rows.reduce((s,d)=>s+d.amount,0)!==group.total)for(const d of rows)d.warnings.push('分项与总额不一致，请核对');totalStart=all.length;}
  }
  return {items:all.filter(d=>!d.warnings.length),pending:all.filter(d=>d.warnings.length),message:all.length?undefined:'没有找到可确认的交易，请补充消费事项和金额。'};
}
