import { ArrowRight, ChevronRight, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';

export function WelcomePage() {
  return <section className="brand-welcome brand-screen" aria-label="知余欢迎页" aria-busy="true">
    <div className="welcome-identity">
      <img className="welcome-logo" src="./branding/app-icon.png" alt="" />
      <img className="welcome-wordmark" src="./branding/wordmark.png" alt="知余，知收支，见生活" />
    </div>
    <p className="welcome-motto">记录每一笔，<br />让生活更从容。</p>
    <span className="brand-loading-status" role="status">正在打开你的本地账本…</span>
  </section>;
}

const features = [
  { title: '快速记账', description: '快速记录收支，支持多场景分类。', className: 'quick' },
  { title: '消费洞察', description: '图表呈现消费习惯，发现生活可能。', className: 'insights' },
  { title: '本地安心', description: '账本保存在本机，离线也能查看。', className: 'local' },
];

function FeatureDetails({ feature, onClose }: { feature: typeof features[number]; onClose: () => void }) {
  const layer = useRef<HTMLDivElement>(null), sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    const focus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; sheet.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const fit = () => { if (layer.current && viewport) { layer.current.style.top = `${viewport.offsetTop}px`; layer.current.style.height = `${viewport.height}px`; } };
    fit(); viewport?.addEventListener('resize', fit); viewport?.addEventListener('scroll', fit);
    return () => { document.body.style.overflow = overflow; viewport?.removeEventListener('resize', fit); viewport?.removeEventListener('scroll', fit); focus?.focus({ preventScroll: true }); };
  }, []);
  const explanation = feature.className === 'quick' ? '快速记录收支，支持多场景分类，让记录变得简单自然。支持手动填写，也可用手机输入法转写语音。完成输入后点击“生成账单”，核对草稿再保存。' : feature.className === 'insights' ? '自动生成图表，直观呈现你的消费习惯，帮你看见更多生活可能。按日、周、月、年查看分类、趋势与收支。日历显示每天的净收支，点击日期可查看明细。' : '账本保存在本机，离线也能查看，留住你的每一笔生活记录。账本和文字解析在本机运行。换机或卸载前请导出备份；输入法语音是否联网由你使用的输入法决定。';
  return createPortal(<div ref={layer} className="brand-detail-layer">
    <button className="brand-detail-backdrop" aria-label="关闭功能说明" onClick={onClose} />
    <section ref={sheet} className="brand-detail-sheet" role="dialog" aria-modal="true" aria-label={feature.title} tabIndex={-1} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key === 'Tab') { event.preventDefault(); sheet.current?.querySelector<HTMLButtonElement>('button')?.focus(); }
    }}>
      <header><h2>{feature.title}</h2><button aria-label="关闭" onClick={onClose}><X size={22} /></button></header>
      <p>{explanation}</p>
    </section>
  </div>, document.body);
}

export function BrandIntro({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    content.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);
  return <section className={`brand-screen brand-guide brand-guide-${step}`} aria-label="知余使用引导"
    onKeyDown={event => {
      if (!expanded && event.key === 'ArrowRight') setStep(1);
      if (!expanded && event.key === 'ArrowLeft') setStep(0);
    }}
    onTouchStart={event => { const touch = event.touches[0]; start.current = { x: touch.clientX, y: touch.clientY }; }}
    onTouchEnd={event => {
      const previous = start.current; start.current = null;
      if (!previous) return;
      const touch = event.changedTouches[0], dx = touch.clientX - previous.x, dy = touch.clientY - previous.y;
      if (!expanded && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) setStep(dx < 0 ? 1 : 0);
    }}>
    <div ref={content} className="brand-guide-content" key={step}>
      <h1 ref={heading} tabIndex={-1}>{step === 0 ? <>记录每一笔，<br />看见更好的生活</> : '让记账更轻松'}</h1>
      <div className="brand-heading-rule" aria-hidden="true" />
      {step === 0 ? <>
        <p className="brand-guide-copy">从一杯咖啡到一次旅行，<br />每一笔支出都是生活的注脚。<br />知余，帮你轻松记录收支，<br />让数字更有温度，看见更好的自己。</p>
        <div className="brand-receipt-frame"><img className="brand-receipt" src="./branding/receipt.png" alt="紫色账单、金币与生活消费图标" /></div>
      </> : <>
        <p className="brand-guide-copy">我们为你准备了贴心的功能，<br />帮你轻松管理收支，更好地理解生活。</p>
        <div className="brand-features">
          {features.map(feature => {
            return <div key={feature.title}>
              <button type="button" className="brand-feature" aria-haspopup="dialog" onClick={() => setExpanded(feature.className)}>
              <img className="brand-feature-icon" src={`./branding/feature-${feature.className}.svg`} alt="" />
              <span className="brand-feature-copy"><strong>{feature.title}</strong><span>{feature.description}</span></span>
              <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>;
          })}
        </div>
        <img className="brand-shield" src="./branding/shield.jpg" alt="保护本地账本的玻璃盾牌" />
      </>}
    </div>
    <footer className="brand-guide-footer">
      <nav className="brand-guide-dots" aria-label="引导页码">
        {[0, 1].map(index => <button key={index} type="button" aria-label={`引导第${index + 1}页`} aria-current={step === index ? 'step' : undefined} onClick={() => setStep(index)}><span /></button>)}
      </nav>
      {error && <p role="alert" className="brand-guide-error">{error}</p>}
      {step === 0 ? <button className="brand-guide-next" type="button" onClick={() => setStep(1)}>下一页 <ArrowRight size={18} /></button> :
        <button className="brand-guide-start" type="button" onClick={() => {
          try { onDone(); } catch { setError('暂时无法保存引导状态，请重试。你的账本没有变化。'); }
        }}>开始使用 <ArrowRight size={23} /></button>}
    </footer>
    {expanded && <FeatureDetails feature={features.find(feature => feature.className === expanded)!} onClose={() => setExpanded(null)} />}
  </section>;
}
