package com.ccq.xiaozhangben.legacy;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;

/** Independent private queue. Never opens or writes the existing ledger database. */
public final class CandidateRepository extends SQLiteOpenHelper {
    private static final long LEASE_MS=60000L;
    static final String DATABASE="zhiyu_payment_candidates";
    public CandidateRepository(Context context){super(context.getApplicationContext(),DATABASE,null,1);}
    @Override public void onCreate(SQLiteDatabase db){throw new IllegalStateException("legacy_queue_missing");}
    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) { throw new IllegalStateException("unsupported_queue_version"); }
    public synchronized JSONObject list(int limit, String before, long now) throws org.json.JSONException {
        SQLiteDatabase db = getWritableDatabase(); cleanup(db, now); int size = Math.max(1, Math.min(50, limit)); JSONArray items = new JSONArray();
        long beforeTime = Long.MAX_VALUE; String beforeId = "~";
        if (before != null && !before.isEmpty()) {
            String[] pieces = before.split(":", 2);
            if (pieces.length != 2 || !pieces[1].matches("[a-f0-9-]{36}")) throw new IllegalArgumentException("invalid_cursor");
            beforeTime = Long.parseLong(pieces[0]); beforeId = pieces[1];
        }
        try (Cursor c = db.rawQuery("SELECT id,status,payload,created_at FROM candidates WHERE payload IS NOT NULL AND (created_at<? OR (created_at=? AND id<?)) ORDER BY created_at DESC,id DESC LIMIT ?", new String[]{String.valueOf(beforeTime), String.valueOf(beforeTime), beforeId, String.valueOf(size + 1)})) {
            String cursor = null;
            while (c.moveToNext()) {
                if (items.length() == size) { JSONObject last = items.getJSONObject(items.length()-1); cursor = last.getLong("createdAt") + ":" + last.getString("id"); break; }
                items.put(new JSONObject(c.getString(2)).put("status", c.getString(1)).put("createdAt", c.getLong(3)));
            }
            return new JSONObject().put("items", items).put("nextCursor", cursor == null ? JSONObject.NULL : cursor);
        }
    }
    public synchronized String claim(String id, long now) {
        SQLiteDatabase db = getWritableDatabase(); db.beginTransaction();
        try {
            cleanup(db, now); String lease = UUID.randomUUID().toString();
            db.execSQL("UPDATE candidates SET resume_status=status,status='processing',lease_id=?,lease_until=?,updated_at=? WHERE id=? AND status IN ('pending_confirmation','auto_pending_sync')", new Object[]{lease, now + LEASE_MS, now, id});
            try (Cursor c = db.rawQuery("SELECT lease_id FROM candidates WHERE id=?", new String[]{id})) {
                if (!c.moveToFirst() || !lease.equals(c.getString(0))) throw new IllegalStateException("candidate_busy_or_unavailable");
            }
            db.setTransactionSuccessful(); return lease;
        } finally { db.endTransaction(); }
    }
    public synchronized String orderHashFor(String id) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT order_hash FROM candidates WHERE id=?", new String[]{id})) {
            return c.moveToFirst() ? c.getString(0) : null;
        }
    }
    public synchronized void committed(String id, String lease, String ledgerId, long now) {
        if (ledgerId == null || ledgerId.isEmpty()) throw new IllegalArgumentException("missing_ledger_id");
        SQLiteDatabase db = getWritableDatabase(); db.beginTransaction();
        try {
            try (Cursor c = db.rawQuery("SELECT status,lease_id,ledger_id FROM candidates WHERE id=?", new String[]{id})) {
                if (!c.moveToFirst()) throw new IllegalStateException("candidate_missing");
                if ("committed".equals(c.getString(0)) && ledgerId.equals(c.getString(2))) { db.setTransactionSuccessful(); return; }
                if (!"processing".equals(c.getString(0)) || !lease.equals(c.getString(1))) throw new IllegalStateException("lease_mismatch");
            }
            ContentValues v = new ContentValues(); v.put("status", "committed"); v.put("ledger_id", ledgerId); v.putNull("payload"); v.putNull("lease_id"); v.putNull("lease_until"); v.putNull("resume_status"); v.put("updated_at", now);
            db.update("candidates", v, "id=?", new String[]{id}); db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
    }
    public synchronized void reject(String id, long now) {
        SQLiteDatabase db = getWritableDatabase(); cleanup(db, now);
        ContentValues v = new ContentValues(); v.put("status", "ignored"); v.putNull("payload"); v.put("updated_at", now);
        if (db.update("candidates", v, "id=? AND status IN ('pending_confirmation','auto_pending_sync')", new String[]{id}) != 1) throw new IllegalStateException("candidate_busy_or_unavailable");
    }
    private void cleanup(SQLiteDatabase db, long now) {
        db.execSQL("UPDATE candidates SET status=COALESCE(resume_status,'pending_confirmation'),lease_id=NULL,lease_until=NULL,resume_status=NULL WHERE status='processing' AND lease_until<=?", new Object[]{now});
    }
}
