package cg.ttcom.app;

import android.animation.ValueAnimator;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.ViewGroup.LayoutParams;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private static final long ANIMATION = 4000;
    /** Un hébergement gratuit met jusqu'à une minute à se réveiller. */
    private static final long PATIENCE = 90000;

    /** L'animation du logo, rangée dans l'application : elle démarre sans attendre le site. */
    private WebView intro;
    private long introStart;
    private boolean siteReady;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen logo = SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (getBridge() == null) return;

        // Le bouton retour revient à la page d'avant ; sur la première page, il met l'application de côté.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView view = getBridge().getWebView();
                if (intro == null && view.canGoBack()) view.goBack();
                else moveTaskToBack(true);
            }
        });

        showIntro();
        // Android garde le logo fixe jusqu'à la première image de l'animation : jamais d'écran vide.
        logo.setKeepOnScreenCondition(() -> intro != null && introStart == 0);
    }

    private void showIntro() {
        WebView site = getBridge().getWebView();
        intro = new WebView(this);
        intro.setBackgroundColor(getColor(R.color.fond));
        intro.getSettings().setJavaScriptEnabled(true);
        // Les touchers ne traversent pas jusqu'au site caché derrière ; ils passent l'animation si le site est prêt.
        intro.setOnTouchListener((view, event) -> {
            if (siteReady) hideIntro();
            return true;
        });
        intro.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                introStart = SystemClock.uptimeMillis();
                if (siteReady) hideIntroWhenPlayed();
            }
        });
        addContentView(intro, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        intro.loadUrl("file:///android_asset/public/lancement.html");

        String errorUrl = getBridge().getErrorUrl();
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                siteReady = true;
                if (url != null && url.equals(errorUrl)) hideIntro();
                else if (introStart != 0) hideIntroWhenPlayed();
            }
        });
        site.postDelayed(() -> {
            if (siteReady || isDestroyed()) return;
            site.stopLoading();
            site.loadUrl(errorUrl);
        }, PATIENCE);
    }

    private void hideIntroWhenPlayed() {
        if (intro == null) return;
        long length = ValueAnimator.areAnimatorsEnabled() ? ANIMATION : 0;
        intro.postDelayed(this::hideIntro, Math.max(0, introStart + length - SystemClock.uptimeMillis()));
    }

    private void hideIntro() {
        if (intro == null) return;
        WebView done = intro;
        intro = null;
        done.animate().alpha(0).setDuration(300).withEndAction(() -> {
            ((android.view.ViewGroup) done.getParent()).removeView(done);
            done.destroy();
        });
    }
}
