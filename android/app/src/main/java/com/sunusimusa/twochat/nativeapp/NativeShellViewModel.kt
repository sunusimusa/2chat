package com.sunusimusa.twochat.nativeapp

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel

/**
 * Owns the native shell's top-level destination across Activity recreation.
 * Feature data and network operations will move into dedicated ViewModels next.
 */
internal class NativeShellViewModel : ViewModel() {
    var destination by mutableStateOf(NativeTopLevelDestination.Home)
        private set

    fun navigateTo(destination: NativeTopLevelDestination) {
        this.destination = destination
    }
}
