package com.ccq.xiaozhangben.voice;

import java.util.LinkedHashSet;

/** Main-thread-only token/sequence guard. No audio, database or transcript storage. */
public final class SpeechSessionCoordinator {
    public enum Phase { PREPARING, LISTENING, STOPPING }
    public static final class Session {
        public final String id, mode;
        public Phase phase = Phase.PREPARING;
        private int sequence;
        private Session(String id, String mode) { this.id = id; this.mode = mode; }
        public int nextSequence() { return ++sequence; }
    }
    private Session active;
    private final LinkedHashSet<String> retired = new LinkedHashSet<>();
    public static boolean validId(String id) { return id != null && id.matches("[A-Za-z0-9_-]{8,100}"); }
    public Session begin(String id, String mode) {
        if (!validId(id)) throw new IllegalArgumentException("INVALID_SESSION");
        if (active != null) throw new IllegalStateException("BUSY");
        if (retired.contains(id)) throw new IllegalStateException("SESSION_EXPIRED");
        if (!"onDevice".equals(mode) && !"system".equals(mode) && !"localSmall".equals(mode)) throw new IllegalArgumentException("INVALID_MODE");
        active = new Session(id, mode); return active;
    }
    public Session active() { return active; }
    public boolean accepts(Session session) { return session != null && active == session; }
    public void ready(Session session) { if (accepts(session) && session.phase == Phase.PREPARING) session.phase = Phase.LISTENING; }
    public boolean stop(Session session) {
        if (!accepts(session) || session.phase != Phase.LISTENING) return false;
        session.phase = Phase.STOPPING; return true;
    }
    public void finish(Session session) {
        if (!accepts(session)) return;
        retire(session.id); active = null;
    }
    public void cancel(String id) {
        // Cancellation can arrive before start's posted main-thread runnable.
        if (validId(id)) retire(id);
        if (active != null && active.id.equals(id)) active = null;
    }
    private void retire(String id) {
        retired.add(id);
        while (retired.size() > 128) retired.remove(retired.iterator().next());
    }
    public static boolean chineseMainland(String tag) {
        if (tag == null) return false;
        String normalized = tag.replace('_', '-').toLowerCase(java.util.Locale.ROOT);
        return normalized.equals("zh-cn") || normalized.equals("zh-hans") || normalized.equals("zh-hans-cn") || normalized.equals("cmn-hans-cn");
    }
}
