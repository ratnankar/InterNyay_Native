package com.internyay.tinyasr

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class TinyAsrModule : Module() {
  private var dictation: Dictation? = null

  private fun send(id: Int, type: String, extra: Map<String, Any?> = emptyMap()) {
    sendEvent("onVoice", mapOf<String, Any?>("id" to id, "type" to type) + extra)
  }

  private fun engine(): Dictation = dictation ?: run {
    val context = appContext.reactContext ?: throw Exceptions.AppContextLost()
    val store = ModelStore(File(context.noBackupFilesDir, "tinyasr/${TinyAsr.version()}"))
    val events = object : Dictation.Events {
      override fun progress(id: Int, fraction: Float) = send(id, "progress", mapOf("fraction" to fraction.toDouble()))
      override fun listening(id: Int) = send(id, "listening")
      override fun result(id: Int, json: String) = send(id, "result", mapOf("json" to json))
      override fun done(id: Int) = send(id, "done")
      override fun failed(id: Int, code: String) = send(id, "error", mapOf("code" to code))
    }
    Dictation(store, { AndroidMicrophone() }, events).also { dictation = it }
  }

  override fun definition() = ModuleDefinition {
    Name("TinyAsr")

    Events("onVoice")

    Function("isAvailable") {
      TinyAsr.AVAILABLE
    }

    Function("version") {
      if (TinyAsr.AVAILABLE) TinyAsr.version() else 0
    }

    Function("start") { id: Int, language: String, modelUrl: String, vadUrl: String ->
      if (TinyAsr.AVAILABLE) engine().start(id, language, modelUrl, vadUrl)
    }

    Function("stop") {
      dictation?.stop()
      Unit
    }

    Function("cancel") {
      dictation?.cancel()
      Unit
    }

    OnDestroy {
      dictation?.release()
      dictation = null
    }
  }
}
