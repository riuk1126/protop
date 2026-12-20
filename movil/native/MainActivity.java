package com.arquizo.protop;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(ProtopNative.class);
    // Si se instaló un APK nuevo, se vuelve a la app que trae ese APK (no a un paquete descargado más viejo)
    try {
      int code = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
      SharedPreferences p = getSharedPreferences("protop", Context.MODE_PRIVATE);
      if (p.getInt("apkCode", -1) != code) {
        getSharedPreferences("CapWebViewSettings", Context.MODE_PRIVATE).edit().remove("serverBasePath").apply();
        p.edit().putInt("apkCode", code).apply();
      }
    } catch (Exception e) { }
    super.onCreate(savedInstanceState);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    immersive();
  }
  @Override
  public void onWindowFocusChanged(boolean hasFocus) { super.onWindowFocusChanged(hasFocus); if (hasFocus) immersive(); }
  // Pantalla completa para tener más lienzo; las barras salen deslizando desde el borde
  private void immersive() {
    try {
      WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
      WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
      c.hide(WindowInsetsCompat.Type.systemBars());
      c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    } catch (Exception e) { }
  }
}
