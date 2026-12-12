package app.via.android;

import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;
import com.journeyapps.barcodescanner.CaptureActivity;
import com.journeyapps.barcodescanner.DecoratedBarcodeView;
import com.journeyapps.barcodescanner.camera.CameraSettings;

/**
 * Custom CaptureActivity forcing strictly portrait orientation, continuous
 * autofocus, barcode scene mode, and tap-to-focus helper with torch toggle.
 */
public class PortraitCaptureActivity extends CaptureActivity {

  private DecoratedBarcodeView barcodeView;
  private boolean torchOn = false;

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
    super.onCreate(savedInstanceState);
    // Apply camera settings after super.onCreate has initialized the views
    applyCameraSettings();
    setupOverlay();
  }

  @Override
  protected DecoratedBarcodeView initializeContent() {
    barcodeView = super.initializeContent();
    return barcodeView;
  }

  @Override
  protected void onResume() {
    applyCameraSettings();
    super.onResume();
  }

  private void applyCameraSettings() {
    if (barcodeView == null) return;
    try {
      CameraSettings settings = barcodeView.getCameraSettings();
      if (settings == null) {
        settings = new CameraSettings();
      }
      settings.setAutoFocusEnabled(true);
      settings.setContinuousFocusEnabled(true);
      settings.setFocusMode(CameraSettings.FocusMode.CONTINUOUS);
      settings.setBarcodeSceneModeEnabled(true);
      settings.setMeteringEnabled(true);
      settings.setExposureEnabled(true);
      barcodeView.setCameraSettings(settings);
    } catch (Exception ignored) {}
  }

  private void setupOverlay() {
    if (barcodeView == null) return;

    // Tap anywhere on viewfinder to trigger camera refocus
    barcodeView.setOnClickListener(v -> triggerRefocus());
    if (barcodeView.getViewFinder() != null) {
      barcodeView.getViewFinder().setOnClickListener(v -> triggerRefocus());
    }

    // Torch / flashlight button in top-right corner
    try {
      TextView torchBtn = new TextView(this);
      torchBtn.setText("⚡ Linterna");
      torchBtn.setTextColor(Color.WHITE);
      torchBtn.setTextSize(13);
      torchBtn.setPadding(36, 22, 36, 22);

      android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
      bg.setColor(0x99000000);
      bg.setCornerRadius(32);
      torchBtn.setBackground(bg);

      FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
          ViewGroup.LayoutParams.WRAP_CONTENT,
          ViewGroup.LayoutParams.WRAP_CONTENT
      );
      lp.gravity = Gravity.TOP | Gravity.END;
      lp.setMargins(0, 56, 40, 0);
      torchBtn.setLayoutParams(lp);

      torchBtn.setOnClickListener(v -> {
        torchOn = !torchOn;
        if (torchOn) {
          barcodeView.setTorchOn();
          torchBtn.setText("⚡ Encendida");
          bg.setColor(0xDD22C55E);
        } else {
          barcodeView.setTorchOff();
          torchBtn.setText("⚡ Linterna");
          bg.setColor(0x99000000);
        }
      });

      barcodeView.addView(torchBtn);
    } catch (Exception ignored) {}
  }

  private void triggerRefocus() {
    if (barcodeView == null) return;
    try {
      barcodeView.getBarcodeView().changeCameraParameters(params -> {
        return params;
      });
    } catch (Exception ignored) {}
  }
}
