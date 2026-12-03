import {useState} from 'react';
import {Link} from 'react-router-dom';
import {ShieldCheck,X} from 'lucide-react';
import {backupReminderDue,DISMISS_BACKUP_KEY} from '../utils/backupService';
export function BackupReminder({hasRecords}:{hasRecords:boolean}){
  const [dismissed,setDismissed]=useState(false);
  if(dismissed || !backupReminderDue(hasRecords))return null;
  return <aside className="backup-reminder"><ShieldCheck size={18}/><Link to="/io">账本值得定期备份，去保存一份外部备份</Link><button className="icon-button" aria-label="关闭备份提醒" onClick={()=>{setDismissed(true);try{localStorage.setItem(DISMISS_BACKUP_KEY,new Date().toISOString());}catch{/* session dismissal remains */}}}><X size={16}/></button></aside>;
}
