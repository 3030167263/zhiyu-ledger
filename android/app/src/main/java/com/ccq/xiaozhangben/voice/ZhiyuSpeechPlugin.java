package com.ccq.xiaozhangben.voice;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.*;
import androidx.core.content.ContextCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import org.json.JSONObject;

/** v21: only the bundled local recognizer. No system/cloud speech service. */
@CapacitorPlugin(name="ZhiyuSpeech",permissions={@Permission(alias="microphone",strings={Manifest.permission.RECORD_AUDIO})})
public final class ZhiyuSpeechPlugin extends Plugin {
 private final Handler main=new Handler(Looper.getMainLooper());
 private final SpeechSessionCoordinator sessions=new SpeechSessionCoordinator();
 private SharedPreferences localPreferences;
 private LocalSpeechRunner runner;
 private volatile boolean foreground,destroyed,permissionPending;
 private Runnable readyTimeout,resultTimeout,durationTimeout;
 @Override public void load(){localPreferences=getContext().getSharedPreferences("zhiyu_local_voice_v20",0);foreground=getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED);}
 private boolean enabled(){return localPreferences.getBoolean("enabled",false);}
 private boolean granted(){return ContextCompat.checkSelfPermission(getContext(),Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED;}
 private boolean front(){return !destroyed&&foreground&&!getActivity().isFinishing();}
 private void onMain(PluginCall call,Runnable action){main.post(()->{if(destroyed){call.reject("UNAVAILABLE");return;}try{action.run();}catch(RuntimeException failure){call.reject("NATIVE_OPERATION_FAILED");}});}
 private JSObject settings(){return new JSObject().put("enabled",false).put("localEnabled",enabled()).put("allowSystemRecognition",false).put("autoSaveEnabled",false);}
 @PluginMethod public void getSettings(PluginCall call){onMain(call,()->call.resolve(settings()));}
 @PluginMethod public void configure(PluginCall call){onMain(call,()->{
  if(!front()){call.reject("NOT_FOREGROUND");return;}Boolean local=call.getBoolean("localEnabled");
  if(local==null){call.reject("LOCAL_MODE_ONLY");return;}
  if(!localPreferences.edit().putBoolean("enabled",local).commit()){call.reject("SETTINGS_SAVE_FAILED");return;}
  if(!local)cancelActive("FEATURE_DISABLED");call.resolve(settings());
 });}
 @PluginMethod public void getCapabilities(PluginCall call){onMain(call,()->{
  boolean bundled=SmallAsrEngine.bundled(getContext());
  call.resolve(new JSObject().put("supported",true).put("available",bundled).put("localModelBundled",bundled).put("localModelId",SmallAsrEngine.MODEL_ID).put("localEngineVersion","2.1.15")
   .put("localMicrophoneStarts",LocalSpeechRunner.microphoneStarts()).put("onDeviceServiceAvailable",false).put("systemServiceAvailable",false)
   .put("chineseOnDeviceReady",JSONObject.NULL).put("chineseDownloadable",false).put("canCheckLanguageSupport",false).put("androidApiLevel",Build.VERSION.SDK_INT).put("queriedMode","localSmall"));
 });}
 @Override @PluginMethod public void requestPermissions(PluginCall call){onMain(call,()->{
  if(!front()||!enabled()){call.reject("FEATURE_DISABLED");return;}
  if(permissionPending){call.reject("PERMISSION_BUSY");return;}
  if(granted()){call.resolve(new JSObject().put("microphone","granted"));return;}
  if(getPermissionState("microphone")==PermissionState.DENIED){call.resolve(new JSObject().put("microphone","denied"));return;}
  permissionPending=true;
  try{requestPermissionForAlias("microphone",call,"microphoneResult");}catch(RuntimeException failure){permissionPending=false;call.reject("PERMISSION_UNAVAILABLE");}
 });}
 @PermissionCallback private void microphoneResult(PluginCall call){permissionPending=false;call.resolve(new JSObject().put("microphone",getPermissionState("microphone").toString()));}
 // Kept as an explicit refusal for older callers; never downloads or switches services.
 @PluginMethod public void requestLanguageDownload(PluginCall call){call.reject("LOCAL_MODE_ONLY");}
 @PluginMethod public void start(PluginCall call){onMain(call,()->{
  if(!"localSmall".equals(call.getString("mode"))){call.reject("LOCAL_MODE_ONLY");return;}
  if(!front()){call.reject("NOT_FOREGROUND");return;}if(!enabled()){call.reject("FEATURE_DISABLED");return;}if(!granted()){call.reject("MICROPHONE_REQUIRED");return;}
  if(!"zh-CN".equals(call.getString("language"))){call.reject("INVALID_LANGUAGE");return;}
  SpeechSessionCoordinator.Session session;
  try{session=sessions.begin(call.getString("sessionId"),"localSmall");}catch(RuntimeException failure){call.reject(failure.getMessage());return;}
  if(!SmallAsrEngine.bundled(getContext())){fail(session,"MODEL_NOT_AVAILABLE");call.reject("MODEL_NOT_AVAILABLE");return;}
  readyTimeout=()->fail(session,"READY_TIMEOUT");main.postDelayed(readyTimeout,9000);
  try{
   runner=new LocalSpeechRunner(getContext(),()->front()&&granted()&&enabled(),new LocalSpeechRunner.Listener(){
    public void ready(){
     if(!sessions.accepts(session))return;if(!front()||!granted()||!enabled()){fail(session,"INTERRUPTED");return;}
     sessions.ready(session);if(readyTimeout!=null)main.removeCallbacks(readyTimeout);
     durationTimeout=()->stopSession(session);main.postDelayed(durationTimeout,20000);emit(session,"ready",new JSObject());
     if(sessions.accepts(session)&&runner!=null)runner.listen();
    }
    public void partial(String text){if(sessions.accepts(session)&&front())emit(session,"partial",new JSObject().put("text",text).put("recognitionConfidence",JSONObject.NULL));}
    public void rms(float db){if(sessions.accepts(session)&&session.phase==SpeechSessionCoordinator.Phase.LISTENING)emit(session,"rms",new JSObject().put("rmsDb",db));}
    public void finished(String text,long ms){
     if(!sessions.accepts(session))return;if(!front()||!granted()||!enabled()){fail(session,"INTERRUPTED");return;}if(text.isEmpty()){fail(session,"NO_MATCH");return;}
     emit(session,"final",new JSObject().put("text",text.length()>2000?text.substring(0,2000):text).put("modelLoadMs",ms).put("recognitionConfidence",JSONObject.NULL));release(session);
    }
    public void failed(String code){fail(session,code);}
   });call.resolve(new JSObject().put("accepted",true));
  }catch(RuntimeException failure){fail(session,"START_FAILED");call.reject("START_FAILED");}
 });}
 @PluginMethod public void stop(PluginCall call){onMain(call,()->{
  SpeechSessionCoordinator.Session s=sessions.active();if(s!=null&&s.id.equals(call.getString("sessionId"))){if(s.phase==SpeechSessionCoordinator.Phase.PREPARING)cancelActive("RELEASED_BEFORE_READY");else stopSession(s);}call.resolve();
 });}
 private void stopSession(SpeechSessionCoordinator.Session s){
  if(!sessions.stop(s))return;if(durationTimeout!=null)main.removeCallbacks(durationTimeout);
  resultTimeout=()->fail(s,"RESULT_TIMEOUT");main.postDelayed(resultTimeout,10000);if(runner!=null)runner.finish();emit(s,"endSpeech",new JSObject());
 }
 @PluginMethod public void cancel(PluginCall call){onMain(call,()->{
  String id=call.getString("sessionId");if(!SpeechSessionCoordinator.validId(id)){call.reject("INVALID_SESSION");return;}
  SpeechSessionCoordinator.Session s=sessions.active();if(s!=null&&s.id.equals(id))cancelActive("CANCELLED");else sessions.cancel(id);call.resolve();
 });}
 private void emit(SpeechSessionCoordinator.Session s,String kind,JSObject data){if(!sessions.accepts(s))return;data.put("sessionId",s.id).put("seq",s.nextSequence()).put("kind",kind).put("mode","localSmall").put("at",System.currentTimeMillis());notifyListeners("speechEvent",data);}
 private void cancelActive(String reason){SpeechSessionCoordinator.Session s=sessions.active();if(s==null)return;emit(s,"cancelled",new JSObject().put("errorCode",reason).put("terminal",true));release(s);}
 private void fail(SpeechSessionCoordinator.Session s,String code){if(!sessions.accepts(s))return;emit(s,"error",new JSObject().put("errorCode",code).put("terminal",true));release(s);}
 private void release(SpeechSessionCoordinator.Session s){
  LocalSpeechRunner previous=runner;runner=null;if(previous!=null)previous.cancel();sessions.finish(s);
  for(Runnable task:new Runnable[]{readyTimeout,resultTimeout,durationTimeout})if(task!=null)main.removeCallbacks(task);readyTimeout=resultTimeout=durationTimeout=null;
 }
 private void lifecycle(Runnable task){if(Looper.myLooper()==Looper.getMainLooper())task.run();else main.post(task);}
 @Override protected void handleOnResume(){lifecycle(()->foreground=true);}
 @Override protected void handleOnPause(){lifecycle(()->{foreground=false;cancelActive("APP_HIDDEN");});}
 @Override protected void handleOnStop(){handleOnPause();}
 @Override protected void handleOnDestroy(){lifecycle(()->{foreground=false;cancelActive("DESTROYED");destroyed=true;});}
}
