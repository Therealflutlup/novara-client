package de.granit.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Granit-App: zeigt die Granit-Web-App und kann den Granit-Pack direkt in Minecraft importieren. */
public class MainActivity extends Activity {
    private static final String APP_URL = BuildConfig.APP_URL;
    private static final String HOST = Uri.parse(APP_URL).getHost();
    private static final String MINECRAFT = "com.mojang.minecraftpe";
    private static final int PICK_FILE = 7;

    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean importing;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF111214);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setUserAgentString(s.getUserAgentString() + " GranitApp/Android");

        web.addJavascriptInterface(new Bridge(), "GranitNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) {
                    if (u.getPath() != null && u.getPath().endsWith(".mcaddon")) { importPack(); return true; }
                    return false;
                }
                // fremde Links im Browser oeffnen
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) {}
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                v.loadDataWithBaseURL(null, "<html><body style='background:#111214;color:#ecebe6;font-family:sans-serif;text-align:center;padding-top:40%'>"
                        + "<h2>Keine Verbindung</h2><p style='color:#8f9098'>Der Granit-Server ist gerade nicht erreichbar.</p>"
                        + "<button style='background:#ef8a3a;border:0;border-radius:10px;padding:12px 20px;font-size:16px' onclick='GranitNative.reload()'>Nochmal versuchen</button></body></html>",
                        "text/html", "utf-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                try {
                    startActivityForResult(p.createIntent(), PICK_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url.endsWith(".mcaddon")) importPack();
        });

        if (state != null) web.restoreState(state);
        else web.loadUrl(APP_URL);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else web.evaluateJavascript("(function(){var b=document.getElementById('back');if(b&&!b.classList.contains('hidden')){b.click();return 1}return 0})()",
                r -> { if (!"1".equals(r)) MainActivity.super.onBackPressed(); });
    }

    /** Pack vom Granit-Server laden und an Minecraft uebergeben. */
    private void importPack() {
        if (importing) return;
        importing = true;
        toast("Granit-Pack wird geladen …");
        new Thread(() -> {
            try {
                File dir = new File(getCacheDir(), "packs");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("Speicher");
                File f = new File(dir, "Granit-Pack.mcaddon");
                HttpURLConnection c = (HttpURLConnection) new URL(APP_URL + "Granit-Pack.mcaddon").openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(30000);
                if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f)) {
                    byte[] buf = new byte[16384];
                    int n;
                    long total = 0;
                    while ((n = in.read(buf)) > 0) {
                        total += n;
                        if (total > 50L * 1024 * 1024) throw new Exception("zu groß");
                        out.write(buf, 0, n);
                    }
                }
                main.post(() -> openInMinecraft(f));
            } catch (Exception e) {
                main.post(() -> toast("Laden fehlgeschlagen – bist du online?"));
            } finally {
                importing = false;
            }
        }).start();
    }

    private void openInMinecraft(File f) {
        Uri uri = FileProvider.getUriForFile(this, "de.granit.app.files", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/octet-stream");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        i.setPackage(MINECRAFT);
        try {
            startActivity(i);
            toast("Minecraft importiert den Granit-Pack");
        } catch (ActivityNotFoundException e) {
            if (getPackageManager().getLaunchIntentForPackage(MINECRAFT) == null) {
                toast("Minecraft ist nicht installiert");
                return;
            }
            // Minecraft da, aber Aufruf klappt so nicht: Auswahl anzeigen
            i.setPackage(null);
            try { startActivity(Intent.createChooser(i, "Mit Minecraft öffnen")); } catch (ActivityNotFoundException ignored) { toast("Konnte Minecraft nicht öffnen"); }
        }
    }

    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_SHORT).show(); }

    /** Fuer die Web-App: window.GranitNative */
    private class Bridge {
        @JavascriptInterface public void importPack() { main.post(MainActivity.this::importPack); }
        @JavascriptInterface public boolean hasMinecraft() { return getPackageManager().getLaunchIntentForPackage(MINECRAFT) != null; }
        @JavascriptInterface public String platform() { return "android"; }
        @JavascriptInterface public void reload() { main.post(() -> web.loadUrl(APP_URL)); }
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.setVisibility(View.GONE); web.destroy(); }
        super.onDestroy();
    }
}
