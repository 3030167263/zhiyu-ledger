import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, X } from 'lucide-react';
import { Layout } from './components/Layout';
import { Bills } from './pages/Bills';
import { CalendarPage } from './pages/Calendar';
import { Dashboard } from './pages/Dashboard';
import { IO } from './pages/IO';
import { Settings } from './pages/Settings';
const Stats=lazy(()=>import('./pages/Stats').then(module=>({default:module.Stats})));
import { useLedgerStore } from './stores/ledgerStore';
import { LedgerLoading } from './components/LedgerLoading';
import { FeedbackToast } from './components/FeedbackToast';
import { DeleteUndo } from './components/DeleteUndo';
import {BackupReminder} from './components/BackupReminder';
import { listenReminder, reconcileDailyReminder } from './services/dailyReminder';
import { BrandIntro, WelcomePage } from './components/BrandIntro';
import { completeOnboarding, needsOnboarding } from './utils/onboarding';
import {RecordDetail} from './pages/RecordDetail';
import {LegacyReview} from './features/legacyReview/LegacyReview';
import {FloatingVoiceEntry} from './features/voiceEntry/FloatingVoiceEntry';
import type {SpeechPort} from './features/voiceEntry/platform/types';

export default function App({voicePort}:{voicePort?:SpeechPort}={}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [showIntro, setShowIntro] = useState(needsOnboarding);
  useEffect(() => {
    let disposed = false;
    const listener = listenReminder(() => { if (!disposed) { navigate('/bills'); window.scrollTo(0, 0); } }).catch(() => undefined);
    const resume = () => { if (!document.hidden) void reconcileDailyReminder().catch(() => { /* Settings retains the preference and offers retry. */ }); };
    resume(); document.addEventListener('visibilitychange', resume);
    return () => { disposed = true; document.removeEventListener('visibilitychange', resume); void listener.then(handle => handle?.remove()).catch(() => undefined); };
  }, [navigate]);
  const { loading, error, feedback, transactions, loadAll, clearError, clearFeedback } = useLedgerStore();
  const didLoad = useRef(false);
  const didPaint=useRef(false);
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    const shell = document.getElementById('startup-welcome');
    if (!shell) return;
    // Keep the same HTML welcome until the actual destination can paint.
    const images = [...document.querySelectorAll<HTMLImageElement>('#root img')];
    void Promise.all(images.map(image => image.decode().catch(() => undefined))).then(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (cancelled) return;
        shell.remove();
        performance.mark('welcome-handoff');
        window.dispatchEvent(new Event('startup-handoff'));
      }));
    });
    return () => { cancelled = true; };
  }, [loading]);
  useEffect(()=>{
    if(loading || didPaint.current)return;
    const frame=requestAnimationFrame(()=>{performance.mark('ledger-ready');didPaint.current=true;});
    return()=>cancelAnimationFrame(frame);
  },[loading]);

  useEffect(() => {
    if (didLoad.current) return;
    didLoad.current = true;
    void loadAll();
  }, [loadAll]);

  if (loading) return document.getElementById('startup-welcome') ? null : <WelcomePage />;
  if ((showIntro || location.pathname === '/onboarding') && !error) return <BrandIntro key={location.pathname === '/onboarding' ? 'replay' : 'first-use'} onDone={() => {
    completeOnboarding(); setShowIntro(false);
    if (location.pathname === '/onboarding') navigate('/settings', { replace: true });
  }} />;

  return (
    <><Layout>
      {error ? (
        <div className="toast-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button type="button" onClick={() => void loadAll()}>重新读取</button>
          <button type="button" onClick={clearError} title="关闭">
            <X size={16} />
          </button>
        </div>
      ) : null}
      <FeedbackToast feedback={feedback} onDismiss={clearFeedback} />
      <DeleteUndo/>
      {!loading&&<BackupReminder hasRecords={transactions.length>0}/>}
      {loading ? (
        <LedgerLoading />
      ) : (
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/stats" element={<Suspense fallback={<LedgerLoading/>}><Stats /></Suspense>} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/bills/:recordId" element={<RecordDetail />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/io" element={<IO />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/smart-bookkeeping" element={<Navigate to="/settings/legacy-review" replace />} />
          <Route path="/settings/legacy-review" element={<LegacyReview />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </Layout><FloatingVoiceEntry port={voicePort}/></>
  );
}
