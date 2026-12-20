package com.sunusimusa.twochat.nativeapp

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import android.os.SystemClock
import java.io.File

internal data class NativeVoiceRecording(val file: File, val durationSeconds: Int)

internal class NativeVoiceRecorder(context: Context) {
    private val appContext = context.applicationContext
    private val outputFile = File(context.cacheDir, "2chat-voice-${System.currentTimeMillis()}.m4a")
    private var recorder: MediaRecorder? = null
    private var startedAt = 0L

    fun start() {
        check(recorder == null) { "A voice recording is already active." }
        val activeRecorder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            MediaRecorder(appContext)
        } else {
            @Suppress("DEPRECATION")
            MediaRecorder()
        }
        try {
            activeRecorder.setAudioSource(MediaRecorder.AudioSource.MIC)
            activeRecorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            activeRecorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            activeRecorder.setAudioEncodingBitRate(64000)
            activeRecorder.setAudioSamplingRate(44100)
            activeRecorder.setMaxDuration(120000)
            activeRecorder.setMaxFileSize(10L * 1024L * 1024L)
            activeRecorder.setOutputFile(outputFile.absolutePath)
            activeRecorder.prepare()
            activeRecorder.start()
            startedAt = SystemClock.elapsedRealtime()
            recorder = activeRecorder
        } catch (error: Exception) {
            runCatching { activeRecorder.reset() }
            activeRecorder.release()
            outputFile.delete()
            throw error
        }
    }

    fun stop(): NativeVoiceRecording {
        val activeRecorder = recorder ?: throw IllegalStateException("No voice recording is active.")
        val duration = ((SystemClock.elapsedRealtime() - startedAt) / 1000L).toInt().coerceAtLeast(1)
        return try {
            activeRecorder.stop()
            activeRecorder.release()
            recorder = null
            check(outputFile.exists() && outputFile.length() > 0L) { "Voice recording is empty." }
            check(outputFile.length() <= 10L * 1024L * 1024L) { "Voice message must be 10 MB or smaller." }
            NativeVoiceRecording(outputFile, duration)
        } catch (error: Exception) {
            runCatching { activeRecorder.release() }
            recorder = null
            outputFile.delete()
            throw error
        }
    }

    fun cancel() {
        recorder?.let { active ->
            runCatching { active.stop() }
            runCatching { active.reset() }
            active.release()
        }
        recorder = null
        outputFile.delete()
    }
}
