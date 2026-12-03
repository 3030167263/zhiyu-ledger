package com.ccq.xiaozhangben.voice;
import android.annotation.SuppressLint;
import android.content.Context;
import android.media.*;
import android.os.*;
import java.util.concurrent.*;
import java.util.function.BooleanSupplier;

/** Foreground microphone -> local engine. Raw PCM exists only in one short RAM buffer. */
public final class LocalSpeechRunner {
 private static final java.util.concurrent.atomic.AtomicInteger microphoneStarts=new java.util.concurrent.atomic.AtomicInteger();
 public static int microphoneStarts(){return microphoneStarts.get();}
 public interface Listener{void ready();void partial(String text);void rms(float db);void finished(String text,long loadMs);void failed(String code);}
 private final ExecutorService worker=Executors.newSingleThreadExecutor();private final Handler main=new Handler(Looper.getMainLooper());
 private final Object gate=new Object();private volatile boolean cancelled,stopping;private AudioRecord recorder;private SmallAsrEngine engine;private final BooleanSupplier allowed;private final Listener listener;
 public LocalSpeechRunner(Context context,BooleanSupplier allowed,Listener listener){this.allowed=allowed;this.listener=listener;worker.execute(()->{try{if(cancelled||!allowed.getAsBoolean()){worker.shutdown();return;}engine=new SmallAsrEngine(context);if(cancelled||!allowed.getAsBoolean()){cleanup();return;}main.post(()->{if(!cancelled)listener.ready();});}catch(Throwable failure){cleanup();postError("MODEL_ABI_MISMATCH".equals(failure.getMessage())?"MODEL_ABI_MISMATCH":"MODEL_INIT_FAILED");worker.shutdown();}});}
 public void listen(){if(!cancelled&&!worker.isShutdown())try{worker.execute(this::capture);}catch(RejectedExecutionException ignored){}}
 public void finish(){stopping=true;stopRecorder();}
 public void cancel(){synchronized(gate){cancelled=true;stopRecorder();}if(!worker.isShutdown()){try{worker.execute(this::cleanup);worker.shutdown();}catch(RejectedExecutionException ignored){}}}
 private void stopRecorder(){synchronized(gate){if(recorder!=null)try{recorder.stop();}catch(IllegalStateException ignored){}}}
 private void postError(String code){main.post(()->{if(!cancelled)listener.failed(code);});}
 @SuppressLint("MissingPermission") // Both bridge and worker verify real runtime permission immediately before capture.
 private void capture(){short[] pcm=new short[3200];String previous="";long lastPartial=0;
  try{
   synchronized(gate){if(cancelled||stopping||!allowed.getAsBoolean()){cleanup();return;}int buffer=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);if(buffer<=0)throw new IllegalStateException("AUDIO_ERROR");
    recorder=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(buffer,12800));if(recorder.getState()!=AudioRecord.STATE_INITIALIZED)throw new IllegalStateException("AUDIO_ERROR");recorder.startRecording();microphoneStarts.incrementAndGet();}
   while(!cancelled&&!stopping){if(!allowed.getAsBoolean())throw new IllegalStateException("MICROPHONE_REQUIRED");int count=recorder.read(pcm,0,pcm.length,AudioRecord.READ_BLOCKING);if(cancelled||stopping)break;if(!allowed.getAsBoolean())throw new IllegalStateException("MICROPHONE_REQUIRED");if(count<=0)throw new IllegalStateException("AUDIO_ERROR");engine.accept(pcm,count);
    double sum=0;for(int i=0;i<count;i++)sum+=(double)pcm[i]*pcm[i];float db=(float)Math.max(-20,Math.min(20,20*Math.log10(Math.sqrt(sum/count)/32768+1e-6)+60));main.post(()->{if(!cancelled)listener.rms(db);});
    long now=SystemClock.elapsedRealtime();if(now-lastPartial>=250){String text=engine.result(false);if(!text.equals(previous)){previous=text;main.post(()->{if(!cancelled)listener.partial(text);});}lastPartial=now;}
   }
   stopRecorder();if(!cancelled&&allowed.getAsBoolean()){String text=engine.result(true);long load=engine.loadMs;main.post(()->{if(!cancelled)listener.finished(text,load);});}
  }catch(Throwable failure){if(!cancelled)postError(failure instanceof SecurityException?"MICROPHONE_REQUIRED":failure instanceof IllegalStateException&&"MICROPHONE_REQUIRED".equals(failure.getMessage())?"MICROPHONE_REQUIRED":"AUDIO_ERROR");}
  finally{java.util.Arrays.fill(pcm,(short)0);synchronized(gate){if(recorder!=null){try{recorder.release();}catch(RuntimeException ignored){}recorder=null;}}cleanup();worker.shutdown();}
 }
 private void cleanup(){if(engine!=null){engine.close();engine=null;}}
}
