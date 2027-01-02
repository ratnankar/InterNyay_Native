package com.internyay.tinyasr;

final class TinyAsr {
  static final boolean AVAILABLE = loadLibrary();

  private TinyAsr() {}

  private static boolean loadLibrary() {
    try {
      System.loadLibrary("tinyasrjni");
      return true;
    } catch (UnsatisfiedLinkError | SecurityException error) {
      return false;
    }
  }

  static native int version();

  static native long load(String asrPath, String vadPath, int threads);

  static native void unload(long models);

  static native long open(long models, String language);

  static native byte[] push(long session, float[] audio, int count);

  static native byte[] finish(long session);

  static native void close(long session);
}
