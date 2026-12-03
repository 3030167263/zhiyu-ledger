import type {Category,BudgetDraft} from '../types';
export function updatedCategory(current:Category|undefined,next:Category,before:Category) {
  if(!current)throw Error('该分类已删除，不能保存。');
  const patch:Partial<Pick<Category,'name'|'icon'|'recognitionKeywords'>>={};
  const changed=(k:'name'|'icon'|'recognitionKeywords')=>{
    const a=JSON.stringify(before[k]),b=JSON.stringify(next[k]),c=JSON.stringify(current[k]);
    if(a!==b&&a!==c&&b!==c)throw Error('该分类已被修改。请关闭编辑页，核对最新分类后再保存。');
    return a!==b;
  };
  if(changed('name'))patch.name=next.name;if(changed('icon'))patch.icon=next.icon;
  if(changed('recognitionKeywords'))patch.recognitionKeywords=next.recognitionKeywords;
  return patch;
}
export function validateBudget(d:BudgetDraft,category?:Category) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month)||!Number.isSafeInteger(d.amount)||d.amount<=0)throw Error('预算月份或金额无效');
  if(d.categoryId!==null && category?.type!=='expense')throw Error('原支出分类已变化，预算未保存。');
}
