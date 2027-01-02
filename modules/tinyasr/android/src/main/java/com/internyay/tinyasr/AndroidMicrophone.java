package com.internyay.tinyasr;

import android.annotation.SuppressLint;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import java.io.IOException;

final class AndroidMicrophone implements Dictation.Microphone {
  private static final int SAMPLE_RATE = 16000;

  private final AudioRecord record;
  private short[] raw = new short[0];

  @SuppressLint("MissingPermission")
  AndroidMicrophone() throws IOException {
    int minimum = AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
    try {
      record = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(minimum, SAMPLE_RATE * 8));
    } catch (IllegalArgumentException | SecurityException error) {
      throw new IOException("The microphone is not available", error);
    }
    if (record.getState() != AudioRecord.STATE_INITIALIZED) {
      record.release();
      throw new IOException("The microphone is not available");
    }
    record.startRecording();
    if (record.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
      record.release();
      throw new IOException("The microphone is busy");
    }
  }

  @Override
  public int read(float[] buffer) {
    if (raw.length != buffer.length) raw = new short[buffer.length];
    int count = record.read(raw, 0, raw.length);
    for (int i = 0; i < count; i++) buffer[i] = raw[i] / 32768f;
    return count;
  }

  @Override
  public void close() {
    try {
      record.stop();
    } finally {
      record.release();
    }
  }
}
