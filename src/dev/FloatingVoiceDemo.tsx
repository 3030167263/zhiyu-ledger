import {useLedgerStore} from '../stores/ledgerStore';
import {StrictMode} from 'react';import {createRoot} from 'react-dom/client';import {HashRouter} from 'react-router-dom';import App from '../App';import {createMockSpeechPort} from './mockSpeechPort';import '../styles.css';import '../scheme-b.css';import '../scheme-b-final.css';import '../immersion-v16.css';import '../brand-v17.css';import '../brand-v18.css';import '../stats-v19.css';
if(import.meta.env.DEV){
 const root=createRoot(document.getElementById('root')!),port=createMockSpeechPort();
 const probe={starts:0,stops:0,cancels:0,permissions:0,configures:0,fail:false,delay:0};
 const start=port.start,stop=port.stop,cancel=port.cancel,permission=port.requestPermissions,configure=port.configure;
 port.start=async input=>{probe.starts++;if(probe.fail)throw Error('MODEL_INIT_FAILED');return start(input);};
 port.stop=async input=>{probe.stops++;return stop(input);};port.cancel=async input=>{probe.cancels++;return cancel(input);};
 port.requestPermissions=async()=>{probe.permissions++;await new Promise(r=>setTimeout(r,250));return permission();};
 port.configure=async input=>{probe.configures++;if(probe.delay)await new Promise(r=>setTimeout(r,probe.delay));return configure(input);};
 Object.assign(window,{__v21VoiceProbe:probe,__testLedger:useLedgerStore});
 root.render(<StrictMode><HashRouter><App voicePort={port}/></HashRouter><aside style={{position:'fixed',top:0,left:0,zIndex:15,fontSize:10,pointerEvents:'none'}}>隔离预览：模拟语音回调，不使用麦克风；账本由测试上下文隔离。</aside></StrictMode>);if(import.meta.hot)import.meta.hot.dispose(()=>root.unmount());
}
