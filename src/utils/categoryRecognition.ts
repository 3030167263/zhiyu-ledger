import {paidObject,sceneScores,sceneFamilyIds} from './expenseScenes';
import type { Category } from '../types';

const builtInAliases: Record<string, string[]> = {
  'expense-rent': ['房租', '租房', '房屋'],
  'expense-utilities': ['水电', '燃气', '水费', '电费', '物业'],
  'expense-food': ['吃饭', '吃', '餐饮', '早餐', '早饭', '午饭', '晚饭', '外卖', '食堂', '奶茶', '咖啡', '喝茶'],
  'expense-commute': ['交通', '通勤', '地铁', '公交', '打车', '出租车', '高铁', '机票'],
  'expense-daily': ['日用', '日用品', '百货', '超市', '买菜', '生活用品'],
  'expense-clothes': ['衣服', '服饰', '鞋子', '裤子'],
  'expense-snacks': ['零食', '饮料', '水果'],
  'expense-entertainment': ['娱乐', '电影', '游戏', '演出'],
  'expense-medical': ['医疗', '看病', '药', '医院'],
  'expense-study': ['学习', '书', '课程', '培训'],
  'expense-work': ['工作', '办公', '打印'],
  'expense-gift': ['礼物', '送礼', '礼金'],
  'expense-other': ['其他', '杂项'],
  'income-salary': ['工资', '薪水', '实习工资'],
  'income-redpacket': ['红包'],
  'income-reimburse': ['报销'],
  'income-other': ['收入', '进账', '收到'],
};

export function normalizeRecognitionKeywords(words: readonly string[]): string[] {
  return [...new Set(words.map(word => word.trim()).filter(Boolean))];
}

/** Suggestions are resolved at read time: never rewrite an existing category. */
export function suggestedRecognitionKeywords(category: Pick<Category, 'name' | 'type'>): string[] {
  if (category.type === 'expense' && category.name.trim() === '烟酒饮料') {
    return ['香烟', '买烟', '卷烟', '烟草', '啤酒', '白酒', '红酒'];
  }
  return [];
}

export function getRecognitionKeywords(category: Category): string[] {
  // An explicitly saved [] disables suggestions, unlike an absent field.
  return category.recognitionKeywords === undefined
    ? suggestedRecognitionKeywords(category)
    : normalizeRecognitionKeywords(category.recognitionKeywords);
}

/** Ordered matching rules for local text and speech; no category migration. */
export function categoryRecognitionLayers(category: Category): string[][] {
  return [[category.name.trim()], getRecognitionKeywords(category), builtInAliases[category.id] ?? []];
}

export function categoryRecognitionCues(categories: Category[]): string[] {
  return normalizeRecognitionKeywords(categories.flatMap(category => [
    category.name, ...getRecognitionKeywords(category), ...(builtInAliases[category.id] ?? []),
  ]));
}

/** Resolve ties explicitly instead of picking the first category in storage order. */
export function matchCategory(text: string, categories: Category[], type: Category['type']): { category?: Category; candidates: Category[] } {
  const object=type==='expense'?paidObject(text):text;
  const ranked=categories.filter(c=>c.type===type).map(category=>{
    const [names,keywords,aliases]=categoryRecognitionLayers(category);
    const size=(words:string[],where:string)=>Math.max(0,...words.filter(w=>w && where.includes(w)).map(w=>w.length));
    const inherited=type==='expense'?sceneFamilyIds(category.id,category.name).flatMap(id=>builtInAliases[id]||[]):[];
    const pref=size(keywords,object),name=size(names,object),alias=size([...aliases,...inherited],object);
    const concept=type==='expense'?sceneScores(object,category.id,category.name):0;
    const rank=pref?5:name?4:alias>1&&category.id!=='income-other'?2:concept?1:alias?0.5:0;
    return {category,rank,length:pref||name||(rank===1?concept:alias)};
  });
  const rank = Math.max(0, ...ranked.map(item => item.rank));
  const length = Math.max(0, ...ranked.filter(item => item.rank === rank).map(item => item.length));
  const candidates = rank ? ranked.filter(item => item.rank === rank && item.length === length).map(item => item.category) : [];
  return { category: candidates.length === 1 ? candidates[0] : undefined, candidates };
}
