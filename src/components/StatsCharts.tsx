import { StatsChart } from './StatsChart';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Category, StatsMode, Transaction } from '../types';
import { categoryExpenseData, dailyExpenseData, summarize, weeklyExpenseData, yearlyExpenseData } from '../utils/stats';
import { centsToYuan, formatMoney } from '../utils/money';
import { CategoryIcon } from './CategoryIcon';

export function StatsCharts({
  transactions,
  categories,
  start,
  end,
  mode,
  month,
  year,
}: {
  transactions: Transaction[];
  categories: Category[];
  start: string;
  end: string;
  mode: StatsMode;
  month: string;
  year: string;
}) {
  const [reducedMotion,setReducedMotion]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{const media=window.matchMedia('(prefers-reduced-motion: reduce)');const changed=()=>setReducedMotion(media.matches);media.addEventListener('change',changed);return()=>media.removeEventListener('change',changed);},[]);
  const motion={animation:!reducedMotion,animationDuration:180,animationDurationUpdate:180};
  const periodTransactions = useMemo(()=>transactions.filter((transaction) => transaction.date >= start && transaction.date <= end),[transactions,start,end]);
  const expenseCategories = useMemo(()=>categoryExpenseData(periodTransactions, categories),[periodTransactions,categories]);
  const daily = useMemo(()=>dailyExpenseData(periodTransactions, start, end),[periodTransactions,start,end]);
  const weekly = mode === 'month' ? weeklyExpenseData(transactions, month) : [];
  const yearly = mode === 'year' ? yearlyExpenseData(transactions, year) : [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [categoryPage, setCategoryPage] = useState(1);
  const legend = useRef<HTMLDivElement>(null);
  const pageCount = Math.max(1, Math.ceil(expenseCategories.length / 8));
  const safePage = Math.min(categoryPage, pageCount);
  const visibleCategories = expenseCategories.slice((safePage - 1) * 8, safePage * 8);
  useEffect(() => { setCategoryPage(1); setSelectedId(null); }, [start, end, mode]);
  useEffect(() => {
    if (selectedId && !expenseCategories.some(item => item.category.id === selectedId)) setSelectedId(null);
  }, [expenseCategories, selectedId]);
  function selectCategory(id: string, locate = false) {
    setSelectedId(current => current === id ? null : id);
    if (locate && legend.current) {
      const row = [...legend.current.querySelectorAll<HTMLButtonElement>('button')].find(button => button.dataset.categoryId === id);
      if (row) {
        // Scroll only the legend; never jump the root page or cover its navigation.
        const bounds = row.getBoundingClientRect(), frame = legend.current.getBoundingClientRect();
        if (bounds.top < frame.top || bounds.bottom > frame.bottom) {
          legend.current.scrollTop += (bounds.top + bounds.bottom - frame.top - frame.bottom) / 2;
        }
      }
    }
  }
  const trendData =
    mode === 'year'
      ? yearly
      : daily.map((item) => ({
          label: item.date.slice(5),
          value: item.value,
        }));
  const trendValues = trendData.map((item) => item.value);
  const maxTrend = trendData[trendValues.indexOf(Math.max(...trendValues, 0))];
  const minTrend = trendData.filter((item) => item.value > 0).sort((a, b) => a.value - b.value)[0];
  const summary = summarize(periodTransactions);
  const trendTitle = mode === 'year' ? '年度趋势' : mode === 'day' ? '当日趋势' : '每日趋势';
  const averageLabel = mode === 'year' ? '月均' : mode === 'day' ? '本日' : '日均';

  const pieOption = {
    ...motion,
    tooltip: { trigger: 'item', formatter: (params: { dataIndex: number; percent: number }) => {
      const item = expenseCategories[params.dataIndex];
      if (!item) return '';
      const content = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = item.category.name;
      const amount = document.createElement('div');
      amount.textContent = `${formatMoney(item.value)} · ${params.percent}%`;
      content.append(name, amount);
      return content;
    } },
    series: [
      {
        type: 'pie',
        radius: ['54%', '80%'],
        center: ['50%', '52%'],
        // ECharts identifies sectors by ID, not display name (names may repeat).
        selectedMode: false,
        data: expenseCategories.map((item) => ({ id: item.category.id, name: item.category.id, value: centsToYuan(item.value), itemStyle:{color:categoryColor(item.category.id),opacity:selectedId && selectedId !== item.category.id ? .25 : 1,borderColor:'#ffffffa0',borderWidth:selectedId === item.category.id ? 3 : 1,borderRadius:2,shadowBlur:selectedId === item.category.id ? 12 : 5,shadowOffsetY:3,shadowColor:'#6258ea38'} })),
        emphasis: { scale: true, scaleSize: 6 },
        label: { show: false },
      },
    ],
  };

  const trendOption = {
    ...motion,
    tooltip: financialTooltip(trendData),
    grid: { top: 16, left: 10, right: 18, bottom: 12, containLabel: true },
    xAxis: { type: 'category', data: trendData.map((item) => item.label),axisLabel:{fontSize:12,color:'#7d84aa',hideOverlap:true},axisLine:{lineStyle:{color:'#dfe3f4'}},axisTick:{show:false},splitLine:{show:true,lineStyle:{color:'#e7eaf5',type:'dashed'}} },
    yAxis: { type: 'value', splitNumber: 3, axisLabel: { formatter: compactAxisMoney,fontSize:12,color:'#7d84aa',hideOverlap:true },splitLine:{lineStyle:{color:'#e7eaf5',type:'dashed'}} },
    series: [
      {
        name: '支出',
        type: 'line',
        smooth: true,
        symbolSize: 5,
        data: trendData.map((item) => centsToYuan(item.value)),
        itemStyle: { color: '#ed4d77' },
        areaStyle: { color: 'rgba(237,77,119,.10)' },
      },
    ],
  };

  const compareOption =
    mode === 'month'
      ? {
          ...motion,
          tooltip: financialTooltip(weekly),
          grid: { top: 16, left: 10, right: 18, bottom: 12, containLabel: true },
          xAxis: { type: 'category', data: weekly.map((item) => item.label), axisLabel: { fontSize:12, hideOverlap:true } },
          yAxis: { type: 'value', splitNumber:3, axisLabel: { formatter: compactAxisMoney, fontSize:12, hideOverlap:true } },
          series: [
            {
              type: 'bar',
              data: weekly.map((item) => centsToYuan(item.value)),
              itemStyle: { color: '#0f766e', borderRadius: [4, 4, 0, 0] },
            },
          ],
        }
      : mode === 'year'
        ? {
            ...motion,
            tooltip: financialTooltip(yearly),
            grid: { top: 16, left: 10, right: 18, bottom: 12, containLabel: true },
            xAxis: { type: 'category', data: yearly.map((item) => item.label), axisLabel: { fontSize:12, hideOverlap:true } },
            yAxis: { type: 'value', splitNumber:3, axisLabel: { formatter: compactAxisMoney, fontSize:12, hideOverlap:true } },
            series: [
              {
                type: 'bar',
                data: yearly.map((item) => centsToYuan(item.value)),
                itemStyle: { color: '#7c3aed', borderRadius: [4, 4, 0, 0] },
              },
            ],
          }
        : null;

  return (
    <div className="stats-grid stats-v19">
      <section className="panel chart-panel chart-panel-pie">
        <div className="panel-title">
          <h2><img className="section-art" src="./illustrations/pie-v15.png" alt="" aria-hidden="true"/>分类占比</h2>
          <span>{expenseCategories.length} 类</span>
        </div>
        <div className="pie-content">{expenseCategories.length > 0 ? <StatsChart option={pieOption} onEvents={{click:(event:{dataIndex:number}) => { const item=expenseCategories[event.dataIndex]; if(item)selectCategory(item.category.id,true); }}} /> : <p className="empty-text">本期还没有支出数据。</p>}
        <div ref={legend} className="category-legend" role="group" aria-label="分类颜色说明，点击突出对应扇区">
          {expenseCategories.map((item) => (
            <button key={item.category.id} data-category-id={item.category.id} className="category-legend-button" type="button" aria-pressed={selectedId === item.category.id} onClick={() => selectCategory(item.category.id)}>
              <span className="legend-heading"><span className="legend-color" style={{background:categoryColor(item.category.id)}} aria-hidden="true"/><CategoryIcon category={item.category}/><span>{item.category.name}</span></span>
              <span className="legend-values"><strong>{formatMoney(item.value)}</strong><span>{summary.expense ? (item.value/summary.expense*100).toFixed(2) : '0.00'}%</span></span>
            </button>
          ))}
        </div>
        </div>
      </section>

      <section className="panel chart-panel chart-panel-trend">
        <div className="panel-title">
          <h2><img className="section-art" src="./illustrations/bars-v15.png" alt="" aria-hidden="true"/>{trendTitle}</h2>
          <span>{averageLabel} {formatMoney(summary.expense / Math.max(trendData.length, 1))}</span>
        </div>
        <StatsChart option={trendOption} />
        <div className="insight-strip">
          <span>最高 {maxTrend?.label ?? '-'} {formatMoney(maxTrend?.value ?? 0)}</span>
          <span>最低 {minTrend?.label ?? '-'} {formatMoney(minTrend?.value ?? 0)}</span>
        </div>
      </section>

      <section className="panel chart-panel chart-panel-compare">
        <div className="panel-title">
          <h2><img className="section-art" src="./illustrations/bars-v15.png" alt="" aria-hidden="true"/>分类对比</h2>
          <span>{expenseCategories.length} 类</span>
        </div>
        {expenseCategories.length > 0 ? <>
          <div className="category-comparison-rows">
            {visibleCategories.map(item => <div className="category-comparison-row" key={item.category.id}>
              <div className="comparison-details"><span><span className="legend-color" style={{background:categoryColor(item.category.id)}} aria-hidden="true"/>{item.category.name}</span><strong>{formatMoney(item.value)}</strong></div>
              <StatsChart className="category-bar-mini" option={{...motion, tooltip:{show:false}, grid:{left:0,right:0,top:0,bottom:0},xAxis:{type:'value',show:false,max:centsToYuan(expenseCategories[0].value)},yAxis:{type:'category',show:false,data:[item.category.id]},series:[{type:'bar',data:[centsToYuan(item.value)],barWidth:10,showBackground:true,backgroundStyle:{color:'#7162f30d',borderRadius:6},itemStyle:{color:categoryColor(item.category.id),borderRadius:6}}]}}/>
            </div>)}
          </div>
          <div className="category-pagination"><button type="button" disabled={safePage <= 1} onClick={()=>setCategoryPage(safePage-1)}>上一页分类</button><span>{safePage} / {pageCount}</span><button type="button" disabled={safePage >= pageCount} onClick={()=>setCategoryPage(safePage+1)}>下一页分类</button></div>
        </> : <p className="empty-text">暂无分类支出。</p>}
      </section>

      {compareOption ? (
        <section className="panel chart-panel chart-panel-compare chart-panel-period">
          <div className="panel-title">
            <h2>{mode === 'year' ? '月度对比' : '周对比'}</h2>
            <span>{mode === 'year' ? year : month}</span>
          </div>
          <StatsChart option={compareOption} />
        </section>
      ) : null}
    </div>
  );
}

export function categoryColor(id: string) {
  const fixed:Record<string,string>={'expense-food':'#7162f3','expense-rent':'#a9b9fc','expense-commute':'#76d5cd','expense-daily':'#f7a7cb','expense-snacks':'#b9f080','expense-other':'#dab5f2','expense-study':'#5ab8ce','expense-entertainment':'#eda597','expense-medical':'#e7cd72','expense-clothes':'#a5c68c','expense-gift':'#bd99d3','expense-work':'#99b8cf'};
  if(fixed[id])return fixed[id];
  let hash=0;for(const char of id)hash=(hash*31+char.charCodeAt(0))>>>0;
  return `hsl(${hash%360},64%,${68+(hash>>>8)%15}%)`;
}

export function compactAxisMoney(yuan: number) {
  const absolute=Math.abs(yuan), unit=absolute>=1e8?'亿':absolute>=1e6?'M':absolute>=1000?'K':'';
  const scale=unit==='亿'?1e8:unit==='M'?1e6:unit==='K'?1000:1;
  return `¥${Number((yuan/scale).toFixed(1))}${unit}`;
}

function financialTooltip(items:{label:string;value:number}[]) {
  return {trigger:'axis',formatter:(params:{dataIndex:number}[])=>{
    const item=items[params[0]?.dataIndex];if(!item)return '';
    const node=document.createElement('div');node.textContent=`${item.label} · ${formatMoney(item.value)}`;return node;
  }};
}
