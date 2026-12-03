import ReactECharts from 'echarts-for-react';
import { useEffect, useRef, type ComponentProps } from 'react';
import { tooltipPosition } from '../utils/chartTooltip';

/** A body-mounted tooltip cannot be clipped by the glass card's overflow. */
export function StatsChart({ option, onEvents, onChartReady, className = '' }: {
  option: ComponentProps<typeof ReactECharts>['option'];
  onEvents?: ComponentProps<typeof ReactECharts>['onEvents'];
  onChartReady?: ComponentProps<typeof ReactECharts>['onChartReady'];
  className?: string;
}) {
  const chart = useRef<ReactECharts>(null);
  const layer = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => { layer.current?.remove(); layer.current = null; }, []);
  return <ReactECharts ref={chart} onEvents={onEvents} onChartReady={onChartReady} className={`chart ${className}`} option={{
    ...option,
    tooltip: {
      ...option.tooltip,
      renderMode: 'html', confine: false,
      appendTo: (container: HTMLElement) => {
        if (!layer.current) {
          layer.current = container.ownerDocument.createElement('div');
          layer.current.className = 'ledger-chart-tooltip-layer';
          // Bound the overlay itself, too. A transient old tooltip size must not
          // expand Android's layout viewport before ECharts repositions it.
          Object.assign(layer.current.style, { position: 'fixed', inset: '0', overflow: 'hidden', pointerEvents: 'none', zIndex: '40' });
          container.ownerDocument.body.append(layer.current);
        }
        return layer.current;
      },
      className: 'ledger-chart-tooltip', transitionDuration: 0,
      extraCssText: 'white-space:normal;max-width:min(280px,calc(100vw - 24px));overflow-wrap:anywhere;box-sizing:border-box;',
      position: (point: number[], _params: unknown, _dom: unknown, _rect: unknown, size: { contentSize: number[] }) => {
        const rect = chart.current?.getEchartsInstance().getDom().getBoundingClientRect();
        if (!rect) return point;
        const view = window.visualViewport;
        const left = view?.offsetLeft ?? 0, top = view?.offsetTop ?? 0;
        const right = left + (view?.width ?? window.innerWidth);
        const bottom = top + (view?.height ?? window.innerHeight);
        const nav = document.querySelector('.sidebar')?.getBoundingClientRect();
        // A mobile bottom bar is persistent; never put the detail behind it.
        const visibleBottom = nav && nav.width > nav.height && nav.top > top ? Math.min(bottom, nav.top) : bottom;
        const safe = getComputedStyle(document.documentElement);
        const inset = (side: string) => parseFloat(safe.getPropertyValue(`--app-safe-${side}`)) || 0;
        return tooltipPosition(point, size.contentSize, rect, {
          left: left + inset('left') + 12, right: right - inset('right') - 12,
          top: top + inset('top') + 8, bottom: visibleBottom - 8,
        });
      },
    },
  }} />;
}
