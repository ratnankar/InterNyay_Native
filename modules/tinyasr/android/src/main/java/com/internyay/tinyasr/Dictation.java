package com.internyay.tinyasr;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class Dictation {
  interface Events {
    void progress(int id, float fraction);

    void listening(int id);

    void result(int id, String json);

    void done(int id);

    void failed(int id, String code);
  }

  interface Microphone extends AutoCloseable {
    int read(float[] buffer) throws IOException;

    @Override
    void close();
  }

  interface Microphones {
    Microphone open() throws IOException;
  }

  private static final class Run {
    final int id;
    volatile boolean stopped;
    volatile boolean cancelled;

    Run(int id) {
      this.id = id;
    }
  }

  private static final int SAMPLE_RATE = 16000;
  private static final int CHUNK = SAMPLE_RATE / 10;
  private static final long MAX_SAMPLES = SAMPLE_RATE * 60L;

  private final ExecutorService worker = Executors.newSingleThreadExecutor();
  private final ModelStore store;
  private final Microphones microphones;
  private final Events events;
  private Run current;
  private long models;
  private String loaded;

  Dictation(ModelStore store, Microphones microphones, Events events) {
    this.store = store;
    this.microphones = microphones;
    this.events = events;
  }

  synchronized void start(int id, String language, String modelUrl, String vadUrl) {
    cancel();
    Run run = new Run(id);
    current = run;
    worker.execute(() -> record(run, language, modelUrl, vadUrl));
  }

  synchronized void stop() {
    if (current != null) current.stopped = true;
  }

  synchronized void cancel() {
    if (current != null) current.cancelled = true;
    current = null;
  }

  void release() {
    cancel();
    worker.execute(this::unload);
    worker.shutdown();
  }

  private void unload() {
    if (models != 0) TinyAsr.unload(models);
    models = 0;
    loaded = null;
  }

  private void record(Run run, String language, String modelUrl, String vadUrl) {
    if (run.cancelled) return;
    try {
      File vad = store.ensure(vadUrl, () -> run.cancelled || run.stopped, null);
      File asr = store.ensure(modelUrl, () -> run.cancelled || run.stopped, fraction -> {
        if (!run.cancelled) events.progress(run.id, fraction);
      });
      if (run.cancelled) return;
      if (run.stopped) {
        events.done(run.id);
        return;
      }
      load(asr, vad);
      listen(run, language);
    } catch (ModelStore.Cancelled error) {
      if (!run.cancelled) events.done(run.id);
    } catch (ModelStore.NoSpace error) {
      fail(run, "space");
    } catch (IOException error) {
      fail(run, store.fileFor(modelUrl).isFile() ? "audio-capture" : "network");
    } catch (RuntimeException error) {
      fail(run, "model");
    }
  }

  private void load(File asr, File vad) {
    if (models != 0 && asr.getPath().equals(loaded)) return;
    unload();
    try {
      models = TinyAsr.load(asr.getPath(), vad.getPath(), Math.max(1, Math.min(2, Runtime.getRuntime().availableProcessors() / 2)));
      loaded = asr.getPath();
    } catch (RuntimeException error) {
      asr.delete();
      vad.delete();
      throw error;
    }
  }

  private void listen(Run run, String language) throws IOException {
    long session = TinyAsr.open(models, language);
    try {
      try (Microphone microphone = microphones.open()) {
        events.listening(run.id);
        float[] buffer = new float[CHUNK];
        long total = 0;
        while (!run.stopped && !run.cancelled && total < MAX_SAMPLES) {
          int count = microphone.read(buffer);
          if (count < 0) throw new IOException("The microphone stopped");
          total += count;
          emit(run, TinyAsr.push(session, buffer, count));
        }
      }
      if (run.cancelled) return;
      emit(run, TinyAsr.finish(session));
      events.done(run.id);
    } finally {
      TinyAsr.close(session);
    }
  }

  private void emit(Run run, byte[] data) {
    if (data == null || data.length <= 2 || run.cancelled) return;
    events.result(run.id, new String(data, StandardCharsets.UTF_8));
  }

  private void fail(Run run, String code) {
    if (!run.cancelled) events.failed(run.id, code);
  }
}
