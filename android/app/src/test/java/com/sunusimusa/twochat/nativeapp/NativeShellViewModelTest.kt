package com.sunusimusa.twochat.nativeapp

import org.junit.Assert.assertEquals
import org.junit.Test

class NativeShellViewModelTest {
    @Test
    fun startsAtHome() {
        val viewModel = NativeShellViewModel()

        assertEquals(NativeTopLevelDestination.Home, viewModel.destination)
    }

    @Test
    fun navigationUpdatesTheCurrentDestination() {
        val viewModel = NativeShellViewModel()

        viewModel.navigateTo(NativeTopLevelDestination.ChatList)
        assertEquals(NativeTopLevelDestination.ChatList, viewModel.destination)

        viewModel.navigateTo(NativeTopLevelDestination.Shorts)
        assertEquals(NativeTopLevelDestination.Shorts, viewModel.destination)
    }

    @Test
    fun routesRoundTripToTheirDestination() {
        NativeTopLevelDestination.values().forEach { destination ->
            assertEquals(destination, NativeTopLevelDestination.fromRoute(destination.route))
        }
    }
}
