package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import org.junit.Test;

/**
 * Example local unit test, which will execute on the development machine (host).
 *
 * @see <a href="http://d.android.com/tools/testing">Testing documentation</a>
 */
public class ExampleUnitTest {

    @Test public void cancelledGestureCannotRestartMicrophone() {
        com.ccq.xiaozhangben.voice.SpeechSessionCoordinator sessions = new com.ccq.xiaozhangben.voice.SpeechSessionCoordinator();
        String id="voice-test-001";
        sessions.cancel(id);
        assertThrows(IllegalStateException.class,()->sessions.begin(id,"localSmall"));
        var next=sessions.begin("voice-test-002","localSmall");
        assertFalse(sessions.stop(next));
        sessions.ready(next);
        assertTrue(sessions.stop(next));
        sessions.finish(next);
        assertFalse(sessions.accepts(next));
    }
}
