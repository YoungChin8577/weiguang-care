package com.jiaoyou.care;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativePrint")
public class NativePrintPlugin extends Plugin {
    private WebView pendingPrintWebView;

    private void destroyPendingWebView() {
        if (pendingPrintWebView != null) {
            try {
                pendingPrintWebView.stopLoading();
                pendingPrintWebView.destroy();
            } catch (Exception ignored) { }
            pendingPrintWebView = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        destroyPendingWebView();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void printHtml(final PluginCall call) {
        final String html = call.getString("html");
        final String title = call.getString("title", "微光同行护理台");
        if (html == null || html.isEmpty()) {
            call.reject("html is required");
            return;
        }
        if (getActivity() == null) {
            call.reject("activity unavailable");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                destroyPendingWebView();
                WebView webView = new WebView(getContext());
                WebSettings settings = webView.getSettings();
                settings.setJavaScriptEnabled(false);
                settings.setDefaultTextEncodingName("utf-8");

                webView.setWebViewClient(new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        return true;
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        try {
                            PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                            if (pm != null) {
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(title);
                                pm.print(title, adapter, new PrintAttributes.Builder().build());
                                call.resolve();
                            } else {
                                call.reject("PrintManager unavailable");
                            }
                        } catch (Exception ex) {
                            call.reject("Print failed: " + ex.getMessage());
                        }
                    }
                });

                pendingPrintWebView = webView;
                webView.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
            } catch (Exception e) {
                destroyPendingWebView();
                call.reject("WebView init failed: " + e.getMessage());
            }
        });
    }
}
