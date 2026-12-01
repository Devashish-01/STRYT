package com.getcapacitor.myapp;

import static org.junit.Assert.*;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import java.util.Arrays;
import java.util.List;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

/**
 * Instrumented test, which will execute on an Android device.
 *
 * @see <a href="http://d.android.com/tools/testing">Testing documentation</a>
 */
@RunWith(AndroidJUnit4.class)
public class ExampleInstrumentedTest {

    @Test
    public void packagedAppHasExpectedPlaySettings() throws Exception {
        // Inspect the merged, installed package, including plugin manifest entries.
        Context appContext = InstrumentationRegistry.getInstrumentation().getTargetContext();

        assertEquals("in.stryt.app", appContext.getPackageName());
        ApplicationInfo info = appContext.getApplicationInfo();
        assertTrue(info.targetSdkVersion >= 36);
        assertEquals(0, info.flags & ApplicationInfo.FLAG_ALLOW_BACKUP);
        List<String> permissions = Arrays.asList(appContext.getPackageManager()
            .getPackageInfo(appContext.getPackageName(), PackageManager.GET_PERMISSIONS)
            .requestedPermissions);
        assertTrue(permissions.contains("android.permission.FOREGROUND_SERVICE_LOCATION"));
        assertTrue(permissions.contains("android.permission.ACCESS_BACKGROUND_LOCATION"));
        assertFalse(permissions.contains("android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS"));
    }
}
