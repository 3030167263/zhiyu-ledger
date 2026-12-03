import { useLedgerStore } from '../stores/ledgerStore';
import { formatMoney } from '../utils/money';
export function DeleteUndo() {
  const {undoTickets,undoDelete} = useLedgerStore();
  if(!undoTickets.length) return null;
  return <div className="undo-stack" aria-live="polite">{undoTickets.map(ticket=><div className="undo-ticket" key={ticket.id}><span>已删除 {formatMoney(ticket.transaction.amount)}</span><button onClick={()=>void undoDelete(ticket.id)}>撤销</button></div>)}</div>;
}
