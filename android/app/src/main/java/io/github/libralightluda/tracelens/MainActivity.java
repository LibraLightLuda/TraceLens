package io.github.libralightluda.tracelens;

import android.annotation.SuppressLint;
import android.app.*;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.print.PrintManager;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import androidx.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class MainActivity extends ComponentActivity {
    static final int PICK_IMAGE=1, PICK_TEXT=2, SAVE_REPORT=3;
    private final ExecutorService background = Executors.newSingleThreadExecutor();
    private WebView web;
    private LocalContent local;
    private String reportToSave;
    private boolean started, scanning;
    private boolean binaryMessages;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        local = new LocalContent(getAssets());
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            TextView info = new TextView(this);
            info.setGravity(Gravity.CENTER);
            info.setText("TraceLens\nAndroid System WebView를 업데이트한 뒤 앱을 다시 열어 주세요.");
            setContentView(info);
            return;
        }
        binaryMessages = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER);
        initBrowser();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { back(); }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void initBrowser() {
        FrameLayout panel = new FrameLayout(this);
        panel.setBackgroundColor(Color.rgb(246,248,253));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            panel.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets space = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(space.left,space.top,space.right,space.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        panel.addView(web);
        setContentView(panel);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !LocalContent.local(req.getUrl()) || !"/".equals(req.getUrl().getPath());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req) {
                if (req.isForMainFrame() && !LocalContent.local(req.getUrl())) return local.blocked();
                return local.handle(req.getUrl());
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                panel.removeView(view);
                view.destroy();
                web=null;
                toast("화면 처리가 중단되었습니다. 앱을 다시 열어 주세요.");
                finish();
                return true;
            }
        });
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        WebViewCompat.addWebMessageListener(web,"TraceAndroid",Collections.singleton(LocalContent.ORIGIN),
                (view,msg,origin,mainFrame,reply)->{
                    if (!mainFrame || !LocalContent.local(origin)) return;
                    if (binaryMessages && msg.getType()==WebMessageCompat.TYPE_ARRAY_BUFFER) {
                        runVision(msg.getArrayBuffer());
                        return;
                    }
                    String body = msg.getData();
                    if (body == null || body.length() > 500000) return;
                    try {
                        JSONObject data = new JSONObject(body);
                        dispatch(data.getString("action"), data.optString("text",""));
                    } catch (JSONException | ActivityNotFoundException | SecurityException ex) {
                        toast("요청을 처리할 수 없습니다. 사용할 앱과 권한을 확인해 주세요.");
                    }
                });
        web.loadUrl(LocalContent.ORIGIN+"/");
    }

    private void dispatch(String action, String text) {
        switch (action) {
            case "ready":
                send("ready", binaryMessages ? "native" : "wasm");
                if (!started) {
                    started = true;
                    receive(getIntent());
                    setIntent(new Intent());
                }
                break;
            case "pickImage": pick(true); break;
            case "pickText": pick(false); break;
            case "pasteImage": paste(true); break;
            case "pasteText": paste(false); break;
            case "save":
                reportToSave=text;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("text/plain")
                        .putExtra(Intent.EXTRA_TITLE,"TraceLens-"+System.currentTimeMillis()+".txt"),SAVE_REPORT);
                break;
            case "share":
                startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_TEXT,text),"리포트 공유"));
                break;
            case "print":
                PrintManager print = getSystemService(PrintManager.class);
                if (print != null) print.print("TraceLens",web.createPrintDocumentAdapter("TraceLens"),null);
                break;
            case "theme":
                boolean dark = text.equals("dark");
                ((View)web.getParent()).setBackgroundColor(dark ? Color.rgb(13,19,33):Color.rgb(246,248,253));
                if (Build.VERSION.SDK_INT >= 30) {
                    WindowInsetsController c=getWindow().getInsetsController();
                    int flags = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    if(c!=null)c.setSystemBarsAppearance(dark?0:flags,flags);
                }
                break;
            default: break;
        }
    }
    private void pick(boolean image) {
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).setType(image?"image/*":"*/*");
        if (image) intent.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});
        startActivityForResult(intent, image?PICK_IMAGE:PICK_TEXT);
    }
    private void paste(boolean image) {
        ClipboardManager manager = getSystemService(ClipboardManager.class);
        ClipData clip = manager == null ? null : manager.getPrimaryClip();
        if (clip==null || clip.getItemCount()==0) { toast("클립보드가 비어 있습니다.");return; }
        ClipData.Item item=clip.getItemAt(0);
        if (image && item.getUri()!=null) readUri(item.getUri(),true);
        else if (item.getText()!=null && !image) receiveText(item.getText());
        else if (image && item.getText()!=null && item.getText().toString().startsWith("https://"))
            send("url",item.getText().toString());
        else toast(image?"복사한 이미지 또는 HTTPS 주소가 없습니다.":"복사한 텍스트가 없습니다.");
    }
    private void receiveText(CharSequence value) {
        if(value==null||value.length()>30000) { toast("30,000자 이하의 글을 선택해 주세요.");return; }
        send("text",value.toString());
    }
    private void receive(Intent incoming) {
        if (!Intent.ACTION_SEND.equals(incoming.getAction())) return;
        String mime = incoming.getType();
        if (mime==null) return;
        try {
            Uri uri=Build.VERSION.SDK_INT>=33 ? incoming.getParcelableExtra(Intent.EXTRA_STREAM,Uri.class)
                    : incoming.getParcelableExtra(Intent.EXTRA_STREAM);
            if (uri==null && incoming.getClipData()!=null && incoming.getClipData().getItemCount()>0)
                uri=incoming.getClipData().getItemAt(0).getUri();
            if (uri!=null) readUri(uri,mime.startsWith("image/"));
            else if(mime.startsWith("text/")) receiveText(incoming.getCharSequenceExtra(Intent.EXTRA_TEXT));
        } catch(RuntimeException ex) {toast("공유한 내용을 읽을 수 없습니다.");}
    }
    private void readUri(Uri uri, boolean image) {
        if (!"content".equals(uri.getScheme())) { toast("시스템 파일 선택기로 다시 열어 주세요.");return; }
        background.execute(()->{
            try(InputStream in=getContentResolver().openInputStream(uri)){
                byte[] bytes=LocalContent.readLimited(in,image?LocalContent.IMAGE_LIMIT:LocalContent.TEXT_LIMIT);
                String path=local.offer(bytes);
                runOnUiThread(()->send(image?"image":"file",path));
            } catch(IOException | RuntimeException ex){
                runOnUiThread(()->toast(image?"파일을 읽지 못했습니다. 이미지 크기(최대 12MB)와 접근 권한을 확인하세요.":"파일을 읽지 못했습니다. 120KB 이하의 텍스트 파일을 선택하세요."));
            }
        });
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        String report=reportToSave;
        reportToSave=null;
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        Uri uri=data.getData();
        if(request==PICK_IMAGE || request==PICK_TEXT) readUri(uri,request==PICK_IMAGE);
        else if(request==SAVE_REPORT && report!=null && "content".equals(uri.getScheme())){
            background.execute(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException();
                    out.write(("\ufeff"+report).getBytes(StandardCharsets.UTF_8));
                } catch(IOException | RuntimeException ex) {
                    runOnUiThread(()->toast("파일을 저장하지 못했습니다."));return;
                }
                runOnUiThread(()->toast("리포트를 저장했습니다."));
            });
        }
    }
    private void runVision(byte[] rgb) {
        if(scanning || rgb==null || rgb.length!=Vision.SIZE*3) {send("visionError","");return;}
        scanning=true;
        background.execute(()->{
            try {
                double score=Vision.predict(getAssets(),rgb);
                runOnUiThread(()->{scanning=false;send("score",Double.toString(score));});
            }catch(Exception | LinkageError | OutOfMemoryError ex) {
                runOnUiThread(()->{scanning=false;send("visionError","");});
            }
        });
    }
    private void toast(String value) {
        if(!isDestroyed())Toast.makeText(this,value,Toast.LENGTH_LONG).show();
    }
    private void send(String type,String value) {
        if(web==null || isDestroyed())return;
        web.evaluateJavascript("window.TraceLensReceive?.("+JSONObject.quote(type)+","+JSONObject.quote(value)+")",null);
    }
    private void back() {
        if(web==null){finish();return;}
        web.evaluateJavascript("window.TraceLensBack?.()",value->{if(!"true".equals(value)) finish();});
    }

    @Override protected void onDestroy() {
        local.clear();
        background.shutdownNow();
        if(web!=null){web.stopLoading();web.destroy();web=null;}
        super.onDestroy();
    }
}

