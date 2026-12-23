package com.sunusimusa.twochat.nativeapp

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.getValue
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController

/**
 * Transitional Navigation Compose host for the existing native screens.
 *
 * Screen implementations remain owned by NativeShellActivity during this
 * migration slice. The NavController owns the top-level back stack; the next
 * extraction moves each destination's UI and state into its own route module.
 */
@Composable
internal fun NativeNavigationHost(
    destination: NativeTopLevelDestination,
    onDestinationChanged: (NativeTopLevelDestination) -> Unit,
    nestedBackEnabled: Boolean,
    onNestedBack: () -> Unit,
    content: @Composable () -> Unit
) {
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    LaunchedEffect(destination) {
        val targetRoute = destination.route
        when {
            currentRoute == targetRoute -> Unit
            destination == NativeTopLevelDestination.Home -> {
                if (!navController.popBackStack(targetRoute, inclusive = false)) {
                    navController.navigate(targetRoute) {
                        popUpTo(navController.graph.startDestinationId) { inclusive = true }
                        launchSingleTop = true
                    }
                }
            }
            else -> navController.navigate(targetRoute) {
                launchSingleTop = true
            }
        }
    }

    LaunchedEffect(currentRoute) {
        if (currentRoute != null) {
            val restoredDestination = NativeTopLevelDestination.fromRoute(currentRoute)
            if (restoredDestination != destination) {
                onDestinationChanged(restoredDestination)
            }
        }
    }

    NavHost(
        navController = navController,
        startDestination = destination.route
    ) {
        NativeTopLevelDestination.values().forEach { route ->
            composable(route.route) { content() }
        }
    }

    // Registered after NavHost so an open conversation handles Back before the top-level stack.
    BackHandler(enabled = nestedBackEnabled, onBack = onNestedBack)
}
