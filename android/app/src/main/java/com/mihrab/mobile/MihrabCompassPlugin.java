package com.mihrab.mobile;

import android.content.Context;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.view.Surface;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "MihrabCompass")
public class MihrabCompassPlugin extends Plugin implements SensorEventListener {
    private SensorManager manager;
    private Sensor rotation;
    private boolean requested;
    private float declination;
    private long lastUpdate;
    private final float[] matrix = new float[9];
    private final float[] adjusted = new float[9];
    private final float[] orientation = new float[3];

    @PluginMethod public void start(PluginCall call) {
        Double lat = call.getDouble("lat"), lng = call.getDouble("lng");
        if (lat == null || lng == null || !Double.isFinite(lat) || !Double.isFinite(lng) ||
            Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            call.reject("Invalid compass location");
            return;
        }
        getActivity().runOnUiThread(() -> {
            manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
            rotation = manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
            if (rotation == null && manager != null) rotation = manager.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR);
            declination = new GeomagneticField(lat.floatValue(), lng.floatValue(), 0, System.currentTimeMillis()).getDeclination();
            requested = rotation != null && manager.registerListener(this, rotation, SensorManager.SENSOR_DELAY_UI);
            JSObject result = new JSObject();
            result.put("available", requested);
            call.resolve(result);
        });
    }
    @PluginMethod public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            requested = false;
            if (manager != null) manager.unregisterListener(this);
            call.resolve();
        });
    }
    @Override protected void handleOnPause() { if (manager != null) manager.unregisterListener(this); }
    @Override protected void handleOnResume() {
        if (requested && manager != null) manager.registerListener(this, rotation, SensorManager.SENSOR_DELAY_UI);
    }
    @Override protected void handleOnDestroy() {
        requested = false;
        if (manager != null) manager.unregisterListener(this);
    }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    @Override public void onSensorChanged(SensorEvent event) {
        if (!requested || event.timestamp - lastUpdate < 80_000_000L) return;
        lastUpdate = event.timestamp;
        SensorManager.getRotationMatrixFromVector(matrix, event.values);
        int x = SensorManager.AXIS_X, y = SensorManager.AXIS_Y;
        switch (getActivity().getWindowManager().getDefaultDisplay().getRotation()) {
            case Surface.ROTATION_90: x = SensorManager.AXIS_Y; y = SensorManager.AXIS_MINUS_X; break;
            case Surface.ROTATION_180: x = SensorManager.AXIS_MINUS_X; y = SensorManager.AXIS_MINUS_Y; break;
            case Surface.ROTATION_270: x = SensorManager.AXIS_MINUS_Y; y = SensorManager.AXIS_X; break;
        }
        if (!SensorManager.remapCoordinateSystem(matrix, x, y, adjusted)) return;
        SensorManager.getOrientation(adjusted, orientation);
        JSObject data = new JSObject();
        data.put("heading", (Math.toDegrees(orientation[0]) + declination + 360) % 360);
        data.put("status", event.accuracy);
        if (event.values.length >= 5 && Float.isFinite(event.values[4]) && event.values[4] >= 0) {
            data.put("accuracyDegrees", Math.toDegrees(event.values[4]));
        }
        notifyListeners("heading", data);
    }
}
