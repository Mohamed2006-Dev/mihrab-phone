package com.mihrab.mobile;
import android.app.Activity;
import android.content.Intent;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

@CapacitorPlugin(name="MihrabSpeech")
public class MihrabSpeechPlugin extends Plugin {
  private boolean busy=false;
  private boolean available() {
    return SpeechRecognizer.isRecognitionAvailable(getContext()) &&
      new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).resolveActivity(getContext().getPackageManager())!=null;
  }
  @PluginMethod public void getStatus(PluginCall call) {
    JSObject result=new JSObject();result.put("available",available());result.put("mode","native-result");call.resolve(result);
  }
  @PluginMethod public void recognize(PluginCall call) {
    if(!available()){call.reject("Speech recognition unavailable");return;}
    if(busy){call.reject("Speech recognition is already active");return;}
    Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
    String language=call.getString("language", "en-US");
    if(language!=null&&language.matches("[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*"))intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,language);
    intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
    intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
    busy=true;
    try {startActivityForResult(call,intent,"recognized");}
    catch(Exception error){busy=false;call.reject("Unable to open speech recognition",error);}
  }
  @ActivityCallback private void recognized(PluginCall call,ActivityResult activity) {
    busy=false;if(call==null)return;
    JSObject result=new JSObject();
    if(activity.getResultCode()!=Activity.RESULT_OK||activity.getData()==null){result.put("cancelled",true);call.resolve(result);return;}
    ArrayList<String> texts=activity.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
    result.put("text",texts!=null&&!texts.isEmpty()?texts.get(0):"");call.resolve(result);
  }
}
