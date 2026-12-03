import { NavLink, useLocation } from 'react-router-dom';
import { useLayoutEffect } from 'react';
import { BarChart3, CalendarDays, Home, ListOrdered, Settings, ShieldCheck, Sparkles } from 'lucide-react';

const navItems = [
  { to: '/', label: '首页', mobileLabel: '首页', icon: Home },
  { to: '/stats', label: '统计', mobileLabel: '统计', icon: BarChart3 },
  { to: '/bills', label: '账单', mobileLabel: '账单', icon: ListOrdered },
  { to: '/calendar', label: '日历', mobileLabel: '日历', icon: CalendarDays },
  { to: '/settings', label: '设置', mobileLabel: '设置', icon: Settings },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  useLayoutEffect(()=>{ window.scrollTo({top:0,left:0,behavior:'auto'}); },[location.pathname]);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <img className="brand-mark" src="./app-icon.png" alt="" />
          <div>
            <span>知余</span>
            <small>知收支，见生活</small>
          </div>
        </div>
        <div className="nav-section-label">
          <Sparkles size={13} />
          <span>复盘工作区</span>
        </div>
        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-item ${isActive || (item.to === '/settings' && location.pathname === '/io') ? 'active' : ''}`}
                title={item.label}
              >
                <Icon size={20} />
                <span className="nav-label" data-mobile-label={item.mobileLabel}>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="offline-note">
            <ShieldCheck size={15} />
            <span>本地存储 · 无需联网</span>
          </div>
          <p>账本与文字解析在本机运行。</p>
        </div>
      </aside>
      <main className="main-area"><div className="route-motion" key={location.pathname}>{children}</div></main>
    </div>
  );
}
