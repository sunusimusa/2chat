package com.sunusimusa.twochat.nativeapp

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.concurrent.Executors

/**
 * Native sign-in foundation for the gradual 2Chat migration.
 *
 * This Activity is deliberately not the launcher yet. The production WebView
 * flow remains the app entry point until native feature parity and release
 * validation are complete.
 */
class NativeShellActivity : ComponentActivity() {
    private val networkExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    // Kept in memory only for this foundation step. Secure persistent token
    // storage and authenticated native navigation are implemented separately.
    private var sessionToken: String? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    NativeLoginScreen(
                        onLogin = { identifier, password, onResult ->
                            networkExecutor.execute {
                                val result = NativeAuthApi.login(identifier, password)
                                mainHandler.post {
                                    if (!isFinishing && !isDestroyed) {
                                        if (result.success) sessionToken = result.token
                                        onResult(result)
                                    }
                                }
                            }
                        }
                    )
                }
            }
        }
    }

    override fun onDestroy() {
        networkExecutor.shutdownNow()
        sessionToken = null
        super.onDestroy()
    }
}

@Composable
private fun NativeLoginScreen(
    onLogin: (String, String, (NativeLoginResult) -> Unit) -> Unit
) {
    var identifier by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("") }
    var loginSucceeded by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 28.dp, vertical = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text(
            text = "2Chat",
            fontSize = 36.sp,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.primary
        )
        Text(
            text = "Welcome back",
            modifier = Modifier.padding(top = 8.dp),
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.SemiBold
        )
        Text(
            text = "Sign in to continue to your account.",
            modifier = Modifier.padding(top = 6.dp, bottom = 28.dp),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        OutlinedTextField(
            value = identifier,
            onValueChange = {
                identifier = it
                statusMessage = ""
                loginSucceeded = false
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Email, username or phone") },
            singleLine = true,
            enabled = !isLoading
        )

        Spacer(modifier = Modifier.height(14.dp))

        OutlinedTextField(
            value = password,
            onValueChange = {
                password = it
                statusMessage = ""
                loginSucceeded = false
            },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Password") },
            singleLine = true,
            visualTransformation = PasswordVisualTransformation(),
            enabled = !isLoading
        )

        Spacer(modifier = Modifier.height(20.dp))

        Button(
            onClick = {
                if (identifier.isBlank() || password.isEmpty()) {
                    statusMessage = "Enter your email, username or phone and password."
                    loginSucceeded = false
                } else {
                    isLoading = true
                    statusMessage = ""
                    onLogin(identifier, password) { result ->
                        isLoading = false
                        statusMessage = if (result.success && result.username != null) {
                            "Signed in as @${result.username}. Native home screen is the next migration step."
                        } else {
                            result.message
                        }
                        loginSucceeded = result.success
                    }
                }
            },
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp),
            enabled = !isLoading
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.height(22.dp),
                    color = MaterialTheme.colorScheme.onPrimary,
                    strokeWidth = 2.dp
                )
            } else {
                Text("Sign in")
            }
        }

        if (statusMessage.isNotBlank()) {
            Text(
                text = statusMessage,
                modifier = Modifier.padding(top = 18.dp),
                color = if (loginSucceeded) MaterialTheme.colorScheme.primary
                else MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium
            )
        }
    }
}
