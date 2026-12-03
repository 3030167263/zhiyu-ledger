package com.ccq.xiaozhangben;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.*;
import org.junit.runner.RunWith;
import org.json.*;
import java.io.*;
import java.nio.*;
import android.os.*;
import android.content.Context;
import com.ccq.xiaozhangben.voice.SmallAsrEngine;

/** APK-test-only synthetic audio. No permission, microphone or financial code. */
@RunWith(AndroidJUnit4.class)
public class LocalAsrOfflineTest {
 @Test public void cancelledPreparationCannotOpenMicrophone() throws Exception {
  Assert.assertTrue(Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"));
  int before=com.ccq.xiaozhangben.voice.LocalSpeechRunner.microphoneStarts();java.util.concurrent.atomic.AtomicInteger callbacks=new java.util.concurrent.atomic.AtomicInteger();
  com.ccq.xiaozhangben.voice.LocalSpeechRunner.Listener listener=new com.ccq.xiaozhangben.voice.LocalSpeechRunner.Listener(){public void ready(){callbacks.incrementAndGet();}public void partial(String text){callbacks.incrementAndGet();}public void rms(float db){callbacks.incrementAndGet();}public void finished(String text,long ms){callbacks.incrementAndGet();}public void failed(String code){callbacks.incrementAndGet();}};
  com.ccq.xiaozhangben.voice.LocalSpeechRunner runner=new com.ccq.xiaozhangben.voice.LocalSpeechRunner(InstrumentationRegistry.getInstrumentation().getTargetContext(),()->false,listener);
  runner.listen();runner.cancel();Thread.sleep(1500);Assert.assertEquals(before,com.ccq.xiaozhangben.voice.LocalSpeechRunner.microphoneStarts());Assert.assertEquals(0,callbacks.get());
 }
 @Test public void sixtyPinnedSyntheticUtterances() throws Exception {
  Assert.assertTrue("Only owned emulator",Build.HARDWARE.contains("ranchu")||Build.HARDWARE.contains("goldfish"));
  Context fixture=InstrumentationRegistry.getInstrumentation().getContext(),target=InstrumentationRegistry.getInstrumentation().getTargetContext();
  JSONArray manifest=new JSONArray(read(fixture,"speech-fixtures/manifest.json").replace("\uFEFF","")),results=new JSONArray();Assert.assertEquals(60,manifest.length());
  long start=SystemClock.elapsedRealtime(),peak=0;
  for(int i=0;i<manifest.length();i++){
   JSONObject item=manifest.getJSONObject(i);byte[] wav;try(InputStream in=fixture.getAssets().open("speech-fixtures/"+item.getString("file"))){ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);wav=out.toByteArray();}
   ByteBuffer data=ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);int offset=12,size=0,channels=0,rate=0,bits=0;
   while(offset+8<=wav.length){String tag=new String(wav,offset,4,"US-ASCII");int length=data.getInt(offset+4);if(tag.equals("fmt ")){channels=data.getShort(offset+10);rate=data.getInt(offset+12);bits=data.getShort(offset+22);}if(tag.equals("data")){size=length;offset+=8;break;}offset+=8+length+(length%2);}
   Assert.assertEquals(1,channels);Assert.assertEquals(16000,rate);Assert.assertEquals(16,bits);Assert.assertTrue(size>0&&offset+size<=wav.length);
   long decodeAt;String text;long load;
   try(SmallAsrEngine engine=new SmallAsrEngine(target)){load=engine.loadMs;decodeAt=SystemClock.elapsedRealtime();short[] pcm=new short[3200];int consumed=0;
    while(consumed<size){int count=Math.min(pcm.length,(size-consumed)/2);for(int j=0;j<count;j++)pcm[j]=data.getShort(offset+consumed+j*2);engine.accept(pcm,count);consumed+=count*2;}text=engine.result(true);
   }
   long elapsed=SystemClock.elapsedRealtime()-decodeAt;peak=Math.max(peak,Debug.getPss());results.put(new JSONObject(item.toString()).put("recognizedText",text).put("loadMs",load).put("decodeMs",elapsed).put("audioMs",size/32).put("rtf",(double)elapsed/(size/32)));Assert.assertFalse("Engine produced no text for synthetic case "+i,text.isEmpty());
  }
  JSONObject out=new JSONObject().put("status","engine_executed").put("syntheticOnly",true).put("humanSpeechVerified",false).put("microphoneUsed",false).put("model",SmallAsrEngine.MODEL_ID).put("peakProcessPssKB",peak).put("totalMs",SystemClock.elapsedRealtime()-start).put("results",results);
  try(OutputStreamWriter writer=new OutputStreamWriter(new FileOutputStream(new File(target.getCacheDir(),"v20-local-asr-offline.json")),"UTF-8")){writer.write(out.toString());}
 }
 private static String read(Context context,String asset)throws IOException{try(InputStream in=context.getAssets().open(asset)){ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);return out.toString("UTF-8");}}
}
