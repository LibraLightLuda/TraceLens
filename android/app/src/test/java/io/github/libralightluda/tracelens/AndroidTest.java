package io.github.libralightluda.tracelens;

import android.net.Uri;
import android.webkit.WebResourceResponse;
import android.content.*;
import android.app.Activity;
import android.content.pm.*;
import androidx.webkit.WebViewFeature;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import java.io.*;
import java.nio.FloatBuffer;
import java.nio.charset.StandardCharsets;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=28)
public class AndroidTest {
    private LocalContent content() {return new LocalContent(RuntimeEnvironment.getApplication().getAssets());}
    private Uri url(String path) {return Uri.parse(LocalContent.ORIGIN+path);}
    @Test public void loadBundledIndex() throws Exception {
        WebResourceResponse page=content().handle(url("/"));
        assertEquals(200,page.getStatusCode());
        assertTrue(page.getResponseHeaders().get("Content-Security-Policy").contains("frame-src 'none'"));
        try (InputStream in=page.getData()) {
            assertTrue(new String(LocalContent.readLimited(in,4096),StandardCharsets.UTF_8).contains("TraceLens"));
        }
    }
    @Test public void origins() {
        assertFalse(LocalContent.local(Uri.parse("https://appassets.androidplatform.net.test/")));
        assertFalse(LocalContent.local(Uri.parse("http://appassets.androidplatform.net/")));
        assertTrue(LocalContent.local(url("/")));
        assertEquals(404,content().handle(Uri.parse("file:///etc/private")).getStatusCode());
        assertEquals(404,content().handle(url("/assets/%2e%2e/secret")).getStatusCode());
        assertNull(content().handle(Uri.parse("https://example.com/file.jpeg")));
    }
    @Test public void shareOnce() throws Exception {
        LocalContent c=content();
        String path=c.offer(new byte[]{42,43});
        assertEquals(404,c.handle(url("/incoming/guess")).getStatusCode());
        assertArrayEquals(new byte[]{42,43},LocalContent.readLimited(c.handle(url(path)).getData(),2));
        assertEquals(404,c.handle(url(path)).getStatusCode());
    }
    @Test public void sizeBounds() throws Exception {
        assertEquals(5,LocalContent.readLimited(new ByteArrayInputStream(new byte[5]),5).length);
        assertThrows(IOException.class,()->LocalContent.readLimited(new ByteArrayInputStream(new byte[6]),5));
    }
    @Test public void moduleTypes() {
        assertEquals("application/wasm",LocalContent.mime("/assets/c2pa.wasm"));
        assertEquals("text/javascript",LocalContent.mime("worker.js"));
        assertEquals("font/woff2",LocalContent.mime("font.woff2"));
    }
    @Test public void colorOrder() {
        byte[] data=new byte[Vision.SIZE*3]; data[0]=(byte)255; data[1]=(byte)127; data[3]=(byte)64;
        FloatBuffer f=Vision.preprocess(data);
        assertEquals(1f,f.get(0),0f);
        assertEquals(64f/255f,f.get(1),0f);
        assertEquals(127f/255f,f.get(Vision.SIZE),0f);
        assertEquals(0f,f.get(2*Vision.SIZE),0f);
        assertThrows(IllegalArgumentException.class,()->Vision.preprocess(new byte[1]));
    }
    @Test public void shareFiltersAndPermissions() throws Exception {
        Context app=RuntimeEnvironment.getApplication();
        PackageManager pm=app.getPackageManager();
        for(String type:new String[]{"text/plain","image/jpeg","image/png","image/webp"}) {
            Intent intent=new Intent(Intent.ACTION_SEND).setType(type).setPackage(app.getPackageName());
            assertFalse(type,pm.queryIntentActivities(intent,PackageManager.MATCH_DEFAULT_ONLY).isEmpty());
        }
        String[] requested=pm.getPackageInfo(app.getPackageName(),PackageManager.GET_PERMISSIONS).requestedPermissions;
        java.util.List<String> perms=java.util.Arrays.asList(requested);
        assertFalse(perms.contains("android.permission.READ_EXTERNAL_STORAGE"));
        assertFalse(perms.contains("android.permission.READ_MEDIA_IMAGES"));
        assertFalse(perms.contains("android.permission.CAMERA"));
    }
}
