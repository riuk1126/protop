package com.arquizo.protop;

import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

// Puente propio de Protop: versión, guardar archivos en Descargas y actualizarse desde la misma app
@CapacitorPlugin(name = "ProtopNative")
public class ProtopNative extends Plugin {

  @PluginMethod
  public void info(PluginCall call) {
    JSObject r = new JSObject();
    try { r.put("version", getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionName); }
    catch (Exception e) { r.put("version", ""); }
    call.resolve(r);
  }

  /* ---------- guardar archivos exportados (por partes, porque un video puede pesar mucho) ---------- */
  private File tmpFor(String id) { File d = new File(getContext().getCacheDir(), "export"); d.mkdirs(); return new File(d, id + ".part"); }

  @PluginMethod
  public void saveStart(PluginCall call) {
    String id = Long.toString(System.nanoTime());
    tmpFor(id).delete();
    JSObject r = new JSObject(); r.put("id", id); call.resolve(r);
  }

  @PluginMethod
  public void saveChunk(PluginCall call) {
    try {
      byte[] b = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
      FileOutputStream o = new FileOutputStream(tmpFor(call.getString("id")), true); o.write(b); o.close();
      call.resolve();
    } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
  }

  @PluginMethod
  public void saveEnd(PluginCall call) {
    File f = tmpFor(call.getString("id"));
    String name = call.getString("name", "protop");
    String mime = call.getString("mime", "application/octet-stream");
    try {
      String where;
      if (Build.VERSION.SDK_INT >= 29) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Protop");
        Uri uri = getContext().getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (uri == null) throw new Exception("No se pudo crear el archivo");
        OutputStream o = getContext().getContentResolver().openOutputStream(uri);
        copy(new FileInputStream(f), o);
        where = "Descargas/Protop";
      } else {
        File d = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Protop"); d.mkdirs();
        copy(new FileInputStream(f), new FileOutputStream(new File(d, name)));
        where = "Descargas/Protop";
      }
      f.delete();
      JSObject r = new JSObject(); r.put("where", where); call.resolve(r);
    } catch (Exception e) { f.delete(); call.reject(String.valueOf(e.getMessage())); }
  }

  private static void copy(InputStream in, OutputStream out) throws Exception {
    byte[] buf = new byte[65536]; int n;
    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    in.close(); out.flush(); out.close();
  }

  /* ---------- descargas con avance ---------- */
  private File download(String url, File f) throws Exception {
    String u = url; HttpURLConnection c = null;
    for (int k = 0; k < 6; k++) {
      c = (HttpURLConnection) new URL(u).openConnection();
      c.setInstanceFollowRedirects(false); c.setConnectTimeout(20000); c.setReadTimeout(60000);
      int code = c.getResponseCode();
      if (code >= 300 && code < 400) { u = new URL(new URL(u), c.getHeaderField("Location")).toString(); c.disconnect(); continue; }
      if (code != 200) throw new Exception("HTTP " + code);
      break;
    }
    long total = c.getContentLength(); InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(f);
    byte[] buf = new byte[65536]; long got = 0; int n; int last = -1;
    while ((n = in.read(buf)) > 0) {
      out.write(buf, 0, n); got += n;
      if (total > 0) { int pc = (int) (got * 100 / total); if (pc != last) { last = pc; JSObject p = new JSObject(); p.put("p", pc); notifyListeners("updProgress", p); } }
    }
    out.close(); in.close(); c.disconnect();
    return f;
  }

  // Paquete nuevo de la app (el mismo de la computadora): se descarga, se descomprime y se usa al instante
  @PluginMethod
  public void downloadBundle(final PluginCall call) {
    final String url = call.getString("url");
    final String version = call.getString("version", "x");
    new Thread(() -> {
      try {
        File base = new File(getContext().getFilesDir(), "bundles"); base.mkdirs();
        File zip = download(url, new File(getContext().getCacheDir(), "bundle.zip"));
        File dir = new File(base, version);
        deleteDir(dir); dir.mkdirs();
        String root = dir.getCanonicalPath();
        ZipInputStream zin = new ZipInputStream(new FileInputStream(zip)); ZipEntry e;
        while ((e = zin.getNextEntry()) != null) {
          File out = new File(dir, e.getName());
          if (!out.getCanonicalPath().startsWith(root)) continue;
          if (e.isDirectory()) { out.mkdirs(); continue; }
          out.getParentFile().mkdirs();
          FileOutputStream o = new FileOutputStream(out); byte[] buf = new byte[65536]; int n;
          while ((n = zin.read(buf)) > 0) o.write(buf, 0, n);
          o.close();
        }
        zin.close(); zip.delete();
        if (!new File(dir, "index.html").exists()) throw new Exception("El paquete no trae la app");
        File[] old = base.listFiles(); if (old != null) for (File d : old) if (!d.getName().equals(version) && !d.getAbsolutePath().equals(currentPath())) deleteDir(d);
        JSObject r = new JSObject(); r.put("path", dir.getAbsolutePath()); call.resolve(r);
      } catch (Exception ex) { call.reject(String.valueOf(ex.getMessage())); }
    }).start();
  }
  private String currentPath() { return getContext().getSharedPreferences("CapWebViewSettings", Context.MODE_PRIVATE).getString("serverBasePath", ""); }
  private static void deleteDir(File d) { if (d == null || !d.exists()) return; File[] l = d.listFiles(); if (l != null) for (File f : l) deleteDir(f); d.delete(); }

  // APK nuevo (solo cuando cambia la base de la app): se descarga y se abre el instalador de Android
  @PluginMethod
  public void installUpdate(final PluginCall call) {
    final String url = call.getString("url", "https://github.com/riuk1126/protop/releases/latest/download/Protop.apk");
    final Context ctx = getContext();
    if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
      try {
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(i);
      } catch (Exception e) { }
      JSObject r = new JSObject(); r.put("status", "permission"); call.resolve(r); return;
    }
    new Thread(() -> {
      try {
        File dir = new File(ctx.getCacheDir(), "update"); dir.mkdirs();
        File f = download(url, new File(dir, "Protop.apk"));
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
        JSObject r = new JSObject(); r.put("status", "installing"); call.resolve(r);
      } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }).start();
  }
}
