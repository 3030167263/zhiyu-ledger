#include <jni.h>
#include <string>
#include <vector>
#include <memory>
#include "sherpa-ncnn/c-api/c-api.h"

namespace {
struct Engine {
 SherpaNcnnRecognizer* recognizer=nullptr; SherpaNcnnStream* stream=nullptr;
 ~Engine(){if(stream)DestroyStream(stream);if(recognizer)DestroyRecognizer(recognizer);}
};
Engine* engine(jlong handle){return reinterpret_cast<Engine*>(handle);}
std::string value(JNIEnv* env,jstring input){const char* utf=env->GetStringUTFChars(input,nullptr);std::string out=utf?utf:"";if(utf)env->ReleaseStringUTFChars(input,utf);return out;}
void error(JNIEnv* env){env->ThrowNew(env->FindClass("java/lang/IllegalStateException"),"MODEL_INIT_FAILED");}
}
extern "C" JNIEXPORT jlong JNICALL Java_com_ccq_xiaozhangben_voice_SmallAsrEngine_nativeCreate(JNIEnv* env,jclass,jstring folder){
 try{
  std::string dir=value(env,folder)+"/",ep=dir+"encoder_jit_trace-pnnx.ncnn.param",eb=dir+"encoder_jit_trace-pnnx.ncnn.bin",dp=dir+"decoder_jit_trace-pnnx.ncnn.param",db=dir+"decoder_jit_trace-pnnx.ncnn.bin",jp=dir+"joiner_jit_trace-pnnx.ncnn.param",jb=dir+"joiner_jit_trace-pnnx.ncnn.bin",tokens=dir+"tokens.txt";
  SherpaNcnnRecognizerConfig cfg{};cfg.feat_config.sampling_rate=16000;cfg.feat_config.feature_dim=80;
  cfg.model_config={ep.c_str(),eb.c_str(),dp.c_str(),db.c_str(),jp.c_str(),jb.c_str(),tokens.c_str(),0,2};cfg.decoder_config={"greedy_search",4};cfg.enable_endpoint=0;
  auto e=std::make_unique<Engine>();e->recognizer=CreateRecognizer(&cfg);if(!e->recognizer){error(env);return 0;}e->stream=CreateStream(e->recognizer);if(!e->stream){error(env);return 0;}return reinterpret_cast<jlong>(e.release());
 }catch(...){error(env);return 0;}
}
extern "C" JNIEXPORT void JNICALL Java_com_ccq_xiaozhangben_voice_SmallAsrEngine_nativeAccept(JNIEnv* env,jclass,jlong handle,jshortArray pcm,jint count){
 auto e=engine(handle);if(!e||!e->stream||count<0||count>env->GetArrayLength(pcm)){error(env);return;}
 std::vector<jshort> raw(count);env->GetShortArrayRegion(pcm,0,count,raw.data());std::vector<float> floats(count);for(int i=0;i<count;i++)floats[i]=raw[i]/32768.f;AcceptWaveform(e->stream,16000,floats.data(),count);while(IsReady(e->recognizer,e->stream))Decode(e->recognizer,e->stream);
}
extern "C" JNIEXPORT jstring JNICALL Java_com_ccq_xiaozhangben_voice_SmallAsrEngine_nativeResult(JNIEnv* env,jclass,jlong handle,jboolean finish){
 auto e=engine(handle);if(!e||!e->stream){error(env);return nullptr;}
 if(finish){std::vector<float> silence(8000,0);AcceptWaveform(e->stream,16000,silence.data(),silence.size());InputFinished(e->stream);while(IsReady(e->recognizer,e->stream))Decode(e->recognizer,e->stream);}
 const SherpaNcnnResult* r=GetResult(e->recognizer,e->stream);jstring out=env->NewStringUTF(r&&r->text?r->text:"");if(r)DestroyResult(r);return out;
}
extern "C" JNIEXPORT void JNICALL Java_com_ccq_xiaozhangben_voice_SmallAsrEngine_nativeClose(JNIEnv*,jclass,jlong handle){delete engine(handle);}
