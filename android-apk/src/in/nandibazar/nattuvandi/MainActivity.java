package in.nandibazar.nattuvandi;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.SslErrorHandler;
import android.net.http.SslError;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Native Android launcher for the Nattu Vandi web app.
 *
 * This is an ONLINE wrapper: Next.js API routes and PostgreSQL must be hosted
 * at a permanent HTTPS address. The address is entered on first launch and can
 * be changed from the menu. Never hardcode a sandbox preview address into an
 * APK because sandbox preview addresses expire.
 */
public final class MainActivity extends Activity {
    private static final String PREFS = "nattu_vandi_settings";
    private static final String KEY_URL = "server_url";
    private static final int GREEN = Color.rgb(4, 120, 87);
    private static final int DARK = Color.rgb(15, 23, 42);
    private WebView webView;
    private ProgressBar progress;
    private String serverUrl;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(GREEN);
        getWindow().setNavigationBarColor(DARK);
        serverUrl = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_URL, "");
        if (serverUrl.isEmpty()) showSetup(); else showApp();
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private GradientDrawable background(int color, int radius) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(radius));
        return bg;
    }

    /** First-run configuration (and "Change server" menu option). */
    private void showSetup() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        LinearLayout outer = new LinearLayout(this);
        outer.setOrientation(LinearLayout.VERTICAL);
        outer.setGravity(Gravity.CENTER);
        outer.setPadding(dp(24), dp(28), dp(24), dp(28));
        outer.setBackgroundColor(Color.rgb(248, 250, 252));

        TextView icon = new TextView(this);
        icon.setText("🛺");
        icon.setTextSize(48);
        icon.setGravity(Gravity.CENTER);
        outer.addView(icon, new LinearLayout.LayoutParams(-1, dp(78)));

        TextView title = new TextView(this);
        title.setText("Nattu Vandi\nNandi Bazar");
        title.setTextSize(26);
        title.setTypeface(null, Typeface.BOLD);
        title.setTextColor(DARK);
        title.setGravity(Gravity.CENTER);
        outer.addView(title);

        TextView malayalam = new TextView(this);
        malayalam.setText("നാട്ടുവണ്ടി, നന്തി ബസാർ");
        malayalam.setTextSize(16);
        malayalam.setTextColor(GREEN);
        malayalam.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams ml = new LinearLayout.LayoutParams(-1, -2);
        ml.topMargin = dp(6);
        outer.addView(malayalam, ml);

        TextView info = new TextView(this);
        info.setText("Enter the permanent HTTPS address where your Nattu Vandi website and database are hosted. The APK needs an internet connection to show bookings and drivers.");
        info.setTextSize(14);
        info.setTextColor(Color.rgb(71, 85, 105));
        info.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams infoParams = new LinearLayout.LayoutParams(-1, -2);
        infoParams.topMargin = dp(28);
        outer.addView(info, infoParams);

        EditText field = new EditText(this);
        field.setSingleLine(true);
        field.setTextSize(15);
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        field.setHint("https://your-domain.com");
        field.setText(serverUrl);
        field.setSelectAllOnFocus(true);
        LinearLayout.LayoutParams fieldParams = new LinearLayout.LayoutParams(-1, dp(56));
        fieldParams.topMargin = dp(20);
        outer.addView(field, fieldParams);

        Button button = new Button(this);
        button.setText("Open Nattu Vandi");
        button.setTextColor(Color.WHITE);
        button.setAllCaps(false);
        button.setTextSize(16);
        button.setBackground(background(GREEN, 12));
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(-1, dp(52));
        buttonParams.topMargin = dp(14);
        outer.addView(button, buttonParams);

        button.setOnClickListener(v -> {
            String input = field.getText().toString().trim();
            String validated = validateServer(input);
            if (validated == null) {
                field.setError("Enter a valid permanent HTTPS website address");
                return;
            }
            serverUrl = validated;
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, serverUrl).apply();
            showApp();
        });

        TextView hint = new TextView(this);
        hint.setText("Need a hosted website? The temporary sandbox preview link expires. See the build guide included with the source project.");
        hint.setTextSize(12);
        hint.setGravity(Gravity.CENTER);
        hint.setTextColor(Color.rgb(100, 116, 139));
        LinearLayout.LayoutParams hintParams = new LinearLayout.LayoutParams(-1, -2);
        hintParams.topMargin = dp(20);
        outer.addView(hint, hintParams);
        setContentView(outer);
    }

    private String validateServer(String input) {
        try {
            Uri uri = Uri.parse(input);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getHost().isEmpty()
                || uri.getUserInfo() != null) return null;
            return "https://" + uri.getAuthority().toLowerCase(java.util.Locale.ROOT);
        } catch (Exception e) { return null; }
    }

    private void showApp() {
        LinearLayout frame = new LinearLayout(this);
        frame.setOrientation(LinearLayout.VERTICAL);
        frame.setBackgroundColor(Color.WHITE);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setVisibility(View.GONE);
        frame.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(248, 250, 252));
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true); // saved booking IDs
        webView.getSettings().setDatabaseEnabled(true);
        webView.getSettings().setLoadsImagesAutomatically(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.getSettings().setSupportMultipleWindows(false);
        WebView.setWebContentsDebuggingEnabled(false);
        CookieManager.getInstance().setAcceptCookie(true); // persistent driver/admin sessions
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return routeLink(req.getUrl());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return routeLink(Uri.parse(url));
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel(); // never bypass HTTPS certificate errors
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    Toast.makeText(MainActivity.this, "Can't reach the server. Check your connection or server address.", Toast.LENGTH_LONG).show();
                }
            }
            @Override public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
                progress.setVisibility(value >= 100 ? View.GONE : View.VISIBLE);
            }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("OK", (dialog, which) -> result.confirm())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("Yes", (dialog, which) -> result.confirm())
                    .setNegativeButton("Cancel", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsPrompt(WebView view, String url, String message,
                                                 String defaultValue, JsPromptResult result) {
                EditText input = new EditText(MainActivity.this);
                input.setText(defaultValue);
                new AlertDialog.Builder(MainActivity.this).setMessage(message).setView(input)
                    .setPositiveButton("OK", (dialog, which) -> result.confirm(input.getText().toString()))
                    .setNegativeButton("Cancel", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
        });
        frame.addView(webView, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(frame);
        webView.loadUrl(serverUrl + "/");
    }

    /** Open tel: and mailto: with the phone's apps, and external sites in a browser. */
    private boolean routeLink(Uri uri) {
        String scheme = uri.getScheme();
        if ("https".equalsIgnoreCase(scheme)) {
            Uri allowed = Uri.parse(serverUrl);
            if (allowed.getHost().equalsIgnoreCase(uri.getHost()) &&
                allowed.getPort() == uri.getPort()) return false;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(this, "No app available to open this link", Toast.LENGTH_SHORT).show();
        }
        return true;
    }

    @Override public boolean onCreateOptionsMenu(Menu menu) {
        menu.add("Change server address").setShowAsAction(MenuItem.SHOW_AS_ACTION_NEVER);
        return true;
    }
    @Override public boolean onOptionsItemSelected(MenuItem item) {
        if ("Change server address".contentEquals(item.getTitle())) {
            new AlertDialog.Builder(this)
                .setTitle("Change server address?")
                .setMessage("If you switch to a different website, bookings saved on this phone may not be available there.")
                .setPositiveButton("Continue", (dialog, which) -> showSetup())
                .setNegativeButton("Cancel", null).show();
            return true;
        }
        return super.onOptionsItemSelected(item);
    }
    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else if (webView != null) new AlertDialog.Builder(this).setMessage("Close Nattu Vandi?")
            .setPositiveButton("Close", (dialog, which) -> finish())
            .setNegativeButton("Stay", null).show();
        else super.onBackPressed();
    }
    @Override protected void onPause() {
        if (webView != null) { webView.onPause(); CookieManager.getInstance().flush(); }
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }
    @Override protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
