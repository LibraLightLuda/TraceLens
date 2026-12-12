package io.github.libralightluda.tracelens;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.channels.FileChannel;
import java.util.Collections;
import ai.onnxruntime.*;

final class Vision {
    static final int SIDE = 528, SIZE = SIDE * SIDE;
    // Interleaved sRGB from the shared browser crop -> Smaug float32 NCHW.
    static FloatBuffer preprocess(byte[] rgb) {
        if (rgb.length != SIZE * 3) throw new IllegalArgumentException("RGB dimensions");
        FloatBuffer pixels = ByteBuffer.allocateDirect(rgb.length * 4)
                .order(ByteOrder.nativeOrder()).asFloatBuffer();
        for (int c = 0; c < 3; c++)
            for (int i = c; i < rgb.length; i += 3) pixels.put((rgb[i] & 255) / 255f);
        pixels.flip();
        return pixels;
    }

    static double predict(AssetManager assets, byte[] rgb) throws Exception {
        try (AssetFileDescriptor fd = assets.openFd("models/smaug.onnx");
             FileInputStream input = new FileInputStream(fd.getFileDescriptor())) {
            if (fd.getLength() != 181210404L) throw new IllegalStateException("model");
            ByteBuffer model = input.getChannel().map(FileChannel.MapMode.READ_ONLY,
                    fd.getStartOffset(), fd.getLength());
            return run(model, rgb);
        }
    }

    static double run(ByteBuffer model, byte[] rgb) throws Exception {
        OrtEnvironment env = OrtEnvironment.getEnvironment();
        try (OrtSession.SessionOptions opt = new OrtSession.SessionOptions()) {
            opt.setIntraOpNumThreads(Math.min(3, Runtime.getRuntime().availableProcessors()));
            opt.setInterOpNumThreads(1);
            opt.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.NO_OPT);
            try (OrtSession session = env.createSession(model, opt);
                 OnnxTensor pixels = OnnxTensor.createTensor(env, preprocess(rgb), new long[]{1,3,SIDE,SIDE});
                 OrtSession.Result result = session.run(Collections.singletonMap("pixels", pixels))) {
                OnnxTensor out = (OnnxTensor) result.get("logits").orElseThrow(IllegalStateException::new);
                double logit = out.getFloatBuffer().get(0);
                if (!Double.isFinite(logit)) throw new IllegalStateException("logit");
                return 1 / (1 + Math.exp(-logit));
            }
        }
    }
}
