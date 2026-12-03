import type { ReactNode } from 'react';
export function HeroCard({children, illustration = 'ledger', className = ''}: {children: ReactNode; illustration?: string; className?: string}) {
  return <section className={`scheme-hero ${className}`}>{!className.includes('glass-hero')&&<img className="hero-texture" src="./illustrations/hero-texture-v15.png" alt="" aria-hidden="true"/>}<div className="scheme-hero-copy">{children}</div><img className="scheme-hero-art" src={`./illustrations/${illustration}-v15.png`} alt="" aria-hidden="true"/></section>;
}
