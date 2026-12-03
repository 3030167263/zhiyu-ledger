package com.ccq.xiaozhangben.legacy;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Manual review of existing rows only. No capture, new candidates, or ledger writer. */
@CapacitorPlugin(name="ZhiyuLegacyReview")
public final class LegacyReviewPlugin extends Plugin {
    private CandidateRepository queue;
    private CandidateRepository queue(){
        if(!getContext().getDatabasePath(CandidateRepository.DATABASE).isFile())throw new IllegalStateException("legacy_queue_missing");
        if(queue==null)queue=new CandidateRepository(getContext());return queue;
    }
    @PluginMethod public void listCandidates(PluginCall call) { try { if(!getContext().getDatabasePath(CandidateRepository.DATABASE).isFile()){call.resolve(new JSObject().put("items",new org.json.JSONArray()).put("nextCursor",org.json.JSONObject.NULL));return;} call.resolve(JSObject.fromJSONObject(queue().list(call.getInt("limit", 20), call.getString("cursor"), System.currentTimeMillis()))); } catch (Exception ex) { call.reject("candidate_read_failed"); } }
    @PluginMethod public void claimCandidate(PluginCall call) { try { String id = call.getString("candidateId"); if (id == null) throw new IllegalArgumentException(); call.resolve(new JSObject().put("leaseId", queue().claim(id, System.currentTimeMillis()))); } catch (Exception ex) { call.reject("candidate_busy_or_unavailable"); } }
    @PluginMethod public void rejectCandidate(PluginCall call) { try { String id = call.getString("candidateId"); if (id == null) throw new IllegalArgumentException(); queue().reject(id, System.currentTimeMillis()); call.resolve(); } catch (Exception ex) { call.reject("candidate_reject_failed"); } }
    @PluginMethod public void markCommitted(PluginCall call) { try {
        String id = call.getString("candidateId"), lease = call.getString("leaseId"), ledgerId = call.getString("ledgerTransactionId");
        if (id == null || lease == null || ledgerId == null) throw new IllegalArgumentException();
        // Read-only proof: this plugin must not turn a candidate/UI guess into
        // success or open a second financial writer. Only the ledger repo commits.
        java.io.File ledger = getContext().getDatabasePath("xiaozhangbenSQLite.db");
        if (!ledger.isFile()) throw new IllegalStateException("formal_commit_missing");
        try (android.database.sqlite.SQLiteDatabase db = android.database.sqlite.SQLiteDatabase.openDatabase(ledger.getPath(), null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY);
             android.database.Cursor proof = db.rawQuery("SELECT record_id FROM zhiyu_detected_commits WHERE candidate_id=? AND record_id=?", new String[]{id,ledgerId})) {
            if (!proof.moveToFirst()) {
                // An alternate candidate can represent the same reliable order.
                String order = queue().orderHashFor(id);
                if(order==null)throw new IllegalStateException("formal_commit_missing");
                try(android.database.Cursor byOrder=db.rawQuery("SELECT record_id FROM zhiyu_detected_commits WHERE order_hash=? AND record_id=?",new String[]{order,ledgerId})){
                    if(!byOrder.moveToFirst())throw new IllegalStateException("formal_commit_missing");
                }
            }
        }
        queue().committed(id, lease, ledgerId, System.currentTimeMillis()); call.resolve();
    } catch (Exception ex) { call.reject("candidate_ack_failed"); } }
    @Override protected void handleOnDestroy(){if(queue!=null)queue.close();}
}
