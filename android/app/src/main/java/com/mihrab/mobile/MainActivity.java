package com.mihrab.mobile;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
 private boolean bootMarkupReady=false;
 public class StartupBridge {
  @JavascriptInterface public void bootMarkupReady(){runOnUiThread(()->{MainActivity.this.bootMarkupReady=true;});}
 }
 @Override public void onCreate(Bundle savedInstanceState){
  SplashScreen splash=SplashScreen.installSplashScreen(this);
  registerPlugin(MihrabDevicePlugin.class);
  registerPlugin(MihrabSpeechPlugin.class);
  registerPlugin(MihrabCompassPlugin.class);
  registerPlugin(MihrabLocalSyncPlugin.class);
  registerPlugin(MihrabLlmPlugin.class);
  registerPlugin(MihrabAssistantVaultPlugin.class);
  super.onCreate(savedInstanceState);
  if (android.os.Build.VERSION.SDK_INT >= 35) {
   try {
    android.appwidget.AppWidgetManager.getInstance(this).setWidgetPreview(
        new android.content.ComponentName(this, MihrabPrayerWidget.class),
        android.appwidget.AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN,
        new android.widget.RemoteViews(getPackageName(), R.layout.prayer_widget_preview_image));
   } catch (RuntimeException error) {
    android.util.Log.w("MihrabWidget", "Could not register generated preview", error);
   }
  }
  splash.setKeepOnScreenCondition(()->!bootMarkupReady);
  splash.setOnExitAnimationListener(provider->provider.getView().animate().alpha(0f).setDuration(90).withEndAction(provider::remove).start());
  // Native fallback only: the HTML boot screen still hides uninitialized content.
  getBridge().getWebView().postDelayed(()->bootMarkupReady=true,12000);
  applyDisplayRefreshRate("balanced");
 }

 public float[] applyDisplayRefreshRate(String tier) {
  float applied = 60f;
  float maxRate = 60f;
  try {
   android.view.Window win = getWindow();
   if (win != null && android.os.Build.VERSION.SDK_INT >= 23) {
    android.view.Display display = android.os.Build.VERSION.SDK_INT >= 30
        ? getDisplay()
        : getWindowManager().getDefaultDisplay();
    if (display != null) {
     android.view.Display.Mode current = display.getMode();
     android.view.Display.Mode[] modes = display.getSupportedModes();
     android.view.Display.Mode bestHigh = current;
     android.view.Display.Mode best60 = current;
     float best60Diff = Math.abs(current.getRefreshRate() - 60f);
     maxRate = current.getRefreshRate();
     for (android.view.Display.Mode mode : modes) {
      if (mode.getPhysicalWidth() != current.getPhysicalWidth()
          || mode.getPhysicalHeight() != current.getPhysicalHeight()) continue;
      float rate = mode.getRefreshRate();
      if (rate > maxRate) { maxRate = rate; bestHigh = mode; }
      float diff60 = Math.abs(rate - 60f);
      if (rate <= 61.5f && (best60.getRefreshRate() > 61.5f || diff60 < best60Diff)) {
       best60 = mode;
       best60Diff = diff60;
      }
     }
     boolean wantHigh = "full".equals(tier);
     android.view.Display.Mode chosen = wantHigh ? bestHigh : best60;
     applied = chosen.getRefreshRate();
     android.view.WindowManager.LayoutParams params = win.getAttributes();
     params.preferredDisplayModeId = chosen.getModeId();
     params.preferredRefreshRate = applied;
     win.setAttributes(params);
    }
   }
   if (android.os.Build.VERSION.SDK_INT >= 26 && getBridge() != null && getBridge().getWebView() != null) {
    int priority = "eco".equals(tier)
        ? android.webkit.WebView.RENDERER_PRIORITY_BOUND
        : android.webkit.WebView.RENDERER_PRIORITY_IMPORTANT;
    getBridge().getWebView().setRendererPriorityPolicy(priority, false);
   }
  } catch (RuntimeException error) {
   android.util.Log.w("MihrabPerf", "Could not update display refresh mode", error);
  }
  return new float[]{ applied, maxRate };
 }

 @Override protected void load(){
  android.webkit.WebView view=findViewById(com.getcapacitor.android.R.id.webview);
  view.setBackgroundColor(android.graphics.Color.rgb(11,33,25));
  view.addJavascriptInterface(new StartupBridge(),"MihrabStartup");
  super.load();
 }
}
