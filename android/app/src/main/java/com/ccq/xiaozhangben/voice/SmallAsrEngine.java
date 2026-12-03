package com.ccq.xiaozhangben.voice;
import android.content.Context;
import java.io.*;
import java.security.MessageDigest;
import org.json.*;

/** Lazy pinned model, local CPU only. No microphone, network or ledger access. */
public final class SmallAsrEngine implements AutoCloseable {
 public static final String MODEL_ID="zipformer-zh-14M-2023-02-23";
 private static final String REVISION="caf018c3b4ab7fabb313cbf89066283d38324682";
 private static final Object MODEL_PREPARATION_LOCK=new Object();
 private long handle;public final long loadMs;
 private static native long nativeCreate(String folder);
 private static native void nativeAccept(long handle,short[] pcm,int count);
 private static native String nativeResult(long handle,boolean finish);
 private static native void nativeClose(long handle);
 public static boolean bundled(Context context){try(InputStream file=context.getAssets().open("asr-zh-small/manifest.json")){return file.read()!=-1;}catch(IOException absent){return false;}}
 public SmallAsrEngine(Context context) throws Exception {
  // A deliberately single-ABI sideload can run through Android translation.
  // Do not decode financial speech with that unverified instruction path.
  String libDir=context.getApplicationInfo().nativeLibraryDir;
  if(android.os.Build.SUPPORTED_ABIS.length>0 && android.os.Build.SUPPORTED_ABIS[0].startsWith("x86") &&
     libDir!=null && new File(libDir).getName().startsWith("arm"))throw new IOException("MODEL_ABI_MISMATCH");
  long start=android.os.SystemClock.elapsedRealtime();synchronized(MODEL_PREPARATION_LOCK){System.loadLibrary("zhiyu_asr");
  JSONObject manifest;try(InputStream in=context.getAssets().open("asr-zh-small/manifest.json")){ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[4096];int n;while((n=in.read(buffer))!=-1)bytes.write(buffer,0,n);manifest=new JSONObject(bytes.toString("UTF-8"));}
  if(!REVISION.equals(manifest.getString("revision"))||manifest.getJSONArray("files").length()!=7)throw new IOException("MODEL_INVALID");
  File folder=new File(context.getNoBackupFilesDir(),"asr-zh-small-"+REVISION);if(!folder.isDirectory()&&!folder.mkdirs())throw new IOException("MODEL_STORAGE_FAILED");
  JSONArray files=manifest.getJSONArray("files");
  for(int i=0;i<files.length();i++){JSONObject f=files.getJSONObject(i);String name=f.getString("name");if(!name.matches("(?:encoder|decoder|joiner)_jit_trace-pnnx\\.ncnn\\.(?:bin|param)|tokens\\.txt"))throw new IOException("MODEL_INVALID");File target=new File(folder,name);
   if(!target.isFile()||target.length()!=f.getLong("bytes")||!sha(target).equals(f.getString("sha256"))){
    File temporary=new File(folder,name+".partial");try(InputStream in=context.getAssets().open("asr-zh-small/"+name);OutputStream out=new FileOutputStream(temporary)){byte[] buffer=new byte[16384];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);}
    if(temporary.length()!=f.getLong("bytes")||!sha(temporary).equals(f.getString("sha256")))throw new IOException("MODEL_INVALID");
    if(!temporary.renameTo(target))throw new IOException("MODEL_STORAGE_FAILED");
   }
  }
  handle=nativeCreate(folder.getAbsolutePath());if(handle==0)throw new IOException("MODEL_INIT_FAILED");}loadMs=android.os.SystemClock.elapsedRealtime()-start;
 }
 private static String sha(File file)throws Exception{MessageDigest digest=MessageDigest.getInstance("SHA-256");try(InputStream in=new FileInputStream(file)){byte[] b=new byte[16384];int n;while((n=in.read(b))!=-1)digest.update(b,0,n);}StringBuilder s=new StringBuilder();for(byte b:digest.digest())s.append(String.format(java.util.Locale.ROOT,"%02x",b&255));return s.toString();}
 public synchronized void accept(short[] pcm,int count){if(handle==0)throw new IllegalStateException("MODEL_CLOSED");nativeAccept(handle,pcm,count);}
 public synchronized String result(boolean finish){if(handle==0)throw new IllegalStateException("MODEL_CLOSED");return nativeResult(handle,finish).trim();}
 @Override public synchronized void close(){if(handle!=0){nativeClose(handle);handle=0;}}
}
