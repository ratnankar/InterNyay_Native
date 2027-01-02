package com.internyay.tinyasr;

import java.io.File;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.function.BooleanSupplier;
import java.util.zip.GZIPInputStream;

final class ModelStore {
  interface Progress {
    void report(float fraction);
  }

  static final class Cancelled extends IOException {}

  static final class NoSpace extends IOException {}

  private static final class Counter extends FilterInputStream {
    long read;

    Counter(InputStream input) {
      super(input);
    }

    @Override
    public int read() throws IOException {
      int value = super.read();
      if (value >= 0) read++;
      return value;
    }

    @Override
    public int read(byte[] buffer, int offset, int length) throws IOException {
      int count = super.read(buffer, offset, length);
      if (count > 0) read += count;
      return count;
    }
  }

  private final File directory;

  ModelStore(File directory) {
    this.directory = directory;
  }

  private static String nameOf(String url) {
    String name = url.substring(url.lastIndexOf('/') + 1);
    return name.endsWith(".gz") ? name.substring(0, name.length() - 3) : name;
  }

  File fileFor(String url) {
    return new File(directory, Integer.toHexString(url.hashCode()) + "-" + nameOf(url));
  }

  private void removeOlder(File target, String name) {
    File[] files = directory.listFiles();
    if (files == null) return;
    for (File file : files) {
      if (file.getName().endsWith("-" + name) && !file.equals(target) && !file.delete()) file.deleteOnExit();
    }
  }

  File ensure(String url, BooleanSupplier cancelled, Progress progress) throws IOException {
    File target = fileFor(url);
    if (target.isFile() && target.length() > 0) return target;
    if (!directory.isDirectory() && !directory.mkdirs()) throw new NoSpace();
    File partial = new File(target.getPath() + ".part");
    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
    connection.setConnectTimeout(15000);
    connection.setReadTimeout(30000);
    connection.setRequestProperty("Accept-Encoding", "identity");
    try {
      if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("Download failed: " + connection.getResponseCode());
      long total = connection.getContentLengthLong();
      if (total > 0 && directory.getUsableSpace() < total * 3) throw new NoSpace();
      try (Counter counter = new Counter(connection.getInputStream());
          InputStream input = new GZIPInputStream(counter, 65536);
          OutputStream output = new FileOutputStream(partial)) {
        byte[] buffer = new byte[65536];
        int percent = -1;
        for (int count; (count = input.read(buffer)) >= 0;) {
          if (cancelled.getAsBoolean()) throw new Cancelled();
          output.write(buffer, 0, count);
          int next = total > 0 ? (int) (counter.read * 100 / total) : -1;
          if (next != percent && progress != null) progress.report(next / 100f);
          percent = next;
        }
      }
      if (!partial.renameTo(target)) throw new IOException("Could not save the voice model");
      removeOlder(target, nameOf(url));
      return target;
    } finally {
      connection.disconnect();
      if (partial.exists() && !partial.delete()) partial.deleteOnExit();
    }
  }
}
