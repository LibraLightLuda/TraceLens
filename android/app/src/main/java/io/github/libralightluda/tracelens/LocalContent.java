package io.github.libralightluda.tracelens;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class LocalContent {
    static final String ORIGIN = "https://appassets.androidplatform.net";
    static final int IMAGE_LIMIT = 12 * 1024 * 1024, TEXT_LIMIT = 120000;
    private final AssetManager assets;
    private String pendingPath;
    private byte[] pendingBytes;

    LocalContent(AssetManager assets) { this.assets = assets; }

    static byte[] readLimited(InputStream input, int max) throws IOException {
        if (input == null) throw new IOException("Empty input");
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] chunk = new byte[32768];
        for (int n; (n = input.read(chunk)) != -1;) {
            if (n > max - bytes.size()) throw new IOException("Too large");
            bytes.write(chunk, 0, n);
        }
        return bytes.toByteArray();
    }

    synchronized String offer(byte[] data) {
        pendingBytes = data;
        pendingPath = "/incoming/" + UUID.randomUUID();
        return pendingPath;
    }
    synchronized void clear() {pendingPath = null; pendingBytes = null;}
    private synchronized byte[] take(String path) {
        if (!path.equals(pendingPath)) return null;
        byte[] data = pendingBytes;
        clear();
        return data;
    }
    static boolean local(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getEncodedAuthority());
    }
    static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }
    private WebResourceResponse response(String mime, InputStream in, int code) {
        Map<String,String> headers = new HashMap<>();
        headers.put("Cache-Control","no-store");
        headers.put("X-Content-Type-Options","nosniff");
        if ("text/html".equals(mime)) headers.put("Content-Security-Policy",
                "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; "
                + "style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' https: blob:; "
                + "object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'");
        return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null, code,
                code == 200 ? "OK" : "Not Found", headers, in);
    }
    WebResourceResponse blocked() {
        return response("text/plain", new ByteArrayInputStream(new byte[0]),404);
    }
    WebResourceResponse handle(Uri uri) {
        if (!local(uri)) return "https".equals(uri.getScheme()) ? null : blocked();
        String path = uri.getPath();
        if (path == null || path.contains("..") || path.contains("\\") || path.contains("//")) return blocked();
        if (path.equals("/")) path="/index.html";
        if (path.equals("/api/config")) return response("application/json",
                new ByteArrayInputStream("{\"model\":true,\"providers\":[]}".getBytes(StandardCharsets.UTF_8)),200);
        if (path.startsWith("/incoming/")) {
            byte[] value = take(path);
            return value == null ? blocked() : response(mime(path),new ByteArrayInputStream(value),200);
        }
        if (!path.matches("/(assets/[-a-zA-Z0-9_.]+|models/(smaug.onnx|LICENSE.txt)|index.html|scene.svg|mark.svg|NOTICE.txt)"))
            return blocked();
        try {
            return response(mime(path),assets.open(path.substring(1), AssetManager.ACCESS_STREAMING),200);
        } catch (IOException ex) {return blocked();}
    }
}
