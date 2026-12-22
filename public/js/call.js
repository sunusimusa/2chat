(() => {
    "use strict";

    // Capture synchronous initialization failures so the call button can report
    // the real cause instead of silently appearing inactive.
    window.twoChatCallInitError = "Voice call setup stopped before it finished. Please refresh and try again.";
    window.addEventListener("error", event => {
        const message = event && event.message ? event.message : "Unknown JavaScript error";
        window.twoChatCallInitError = "Voice call setup error: " + message;
        console.error("2Chat voice call initialization error:", event.error || message);
    });

    // Register the call-button tap handler before initializing sockets/UI.
    // This ensures the button never appears completely dead if later setup fails.
    document.addEventListener("click", event => {
        const target = event.target;
        const callButton = target && typeof target.closest === "function"
            ? target.closest("#twochat-call-button")
            : null;

        if (!callButton) return;

        event.preventDefault();
        event.stopPropagation();

        const receiver = getCallQueryParam("user");
        if (!receiver) {
            console.error("2Chat voice call: missing ?user= receiver in chat URL.");
            alert("The chat recipient could not be identified. Reopen this chat and try again.");
            return;
        }

        if (typeof window.start2ChatVoiceCall !== "function") {
            console.error("2Chat voice call module is not ready.", window.twoChatCallInitError || "");
            alert(window.twoChatCallInitError || "Voice calling did not initialize. Please refresh 2Chat.");
            return;
        }

        window.start2ChatVoiceCall(receiver);
    }, true);

    const token = localStorage.getItem("token");
    if (typeof io !== "function") {
        console.error("2Chat voice call: Socket.IO client is unavailable.");
        window.twoChatCallInitError = "The call service could not load. Socket.IO did not initialize.";

        // Never leave the visible call button silently inactive when the
        // Socket.IO client fails to load.
        const unavailableCallButton = document.getElementById("twochat-call-button");
        if (unavailableCallButton && unavailableCallButton.dataset.callInitFallback !== "true") {
            unavailableCallButton.dataset.callInitFallback = "true";
            unavailableCallButton.addEventListener("click", event => {
                event.preventDefault();
                alert(window.twoChatCallInitError + " Please refresh 2Chat and try again.");
            });
        }
        return;
    }

    const socket = window.twoChatCallSocket = io({
        auth: { token: token || "" },
        reconnection: true,
        reconnectionAttempts: 8,
        reconnectionDelay: 1000,
        timeout: 15000
    });

    socket.on("connect_error", error => {
        console.error("2Chat voice call socket connection failed:", error && error.message);
        window.twoChatCallInitError = "The call service could not authenticate. Please sign in again.";
    });

    socket.on("connect", () => {
        window.twoChatCallInitError = "";
    });

    let activeCallId = null;
    let peerConnection = null;
    let localStream = null;
    let ringtoneContext = null;
    let ringInterval = null;
    let callState = "idle";
    let pendingIceCandidates = [];
    let configuredIceServers = [{ urls: "stun:stun.l.google.com:19302" }];
    let iceConfigPromise = null;

    const style = document.createElement("style");
    style.textContent = `
      #twochat-call-layer{position:fixed;inset:0;z-index:2147483000;display:none;align-items:stretch;justify-content:center;overflow-y:auto;overflow-x:hidden;background:radial-gradient(ellipse at 50% 8%,#263d80 0%,#17275b 34%,#101936 70%,#0a1228 100%);color:#fff;font-family:Inter,Roboto,Arial,sans-serif;padding:0;box-sizing:border-box}
      #twochat-call-layer:before{content:"";position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at 12% 30%,rgba(0,224,255,.16),transparent 32%),radial-gradient(circle at 88% 58%,rgba(177,92,255,.18),transparent 34%),linear-gradient(145deg,rgba(255,255,255,.035),transparent 48%)}
      #twochat-call-card{position:relative;z-index:1;width:100%;max-width:520px;min-height:100vh;min-height:100dvh;margin:auto;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:0;padding:max(38px,env(safe-area-inset-top)) 22px max(26px,env(safe-area-inset-bottom));box-sizing:border-box;background:transparent;text-align:center}
      .twochat-call-top{width:100%;display:flex;justify-content:center;align-items:center;min-height:28px}
      .twochat-call-label{font-size:11px;font-weight:800;letter-spacing:3px;text-transform:uppercase;color:#7cecff;text-shadow:0 0 18px rgba(65,218,255,.4)}
      .twochat-call-profile{display:flex;flex-direction:column;align-items:center;gap:13px;width:100%;margin:auto 0 34px}
      #twochat-call-avatar{width:116px;height:116px;display:grid;place-items:center;border-radius:50%;background:linear-gradient(145deg,#21d4fd,#6a5cff 55%,#d65bff);color:#fff;font-size:38px;font-weight:700;overflow:hidden;box-shadow:0 0 0 5px rgba(115,229,255,.13),0 0 32px rgba(68,180,255,.38);background-position:center;background-size:cover;border:3px solid rgba(255,255,255,.9)}
      #twochat-call-title{font-size:clamp(26px,6.5vw,34px);font-weight:750;line-height:1.2;margin:8px 0 0;color:#fff;overflow-wrap:anywhere;text-shadow:0 3px 18px rgba(0,0,0,.25)}
      #twochat-call-status{font-size:16px;font-weight:550;color:#c9e8ff;margin:0;min-height:22px}
      #twochat-call-timer{font-size:16px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:1.5px;color:#7cecff;min-height:21px}
      .twochat-call-wave{height:20px;display:flex;align-items:center;justify-content:center;gap:4px;opacity:.95;margin-top:8px}
      .twochat-call-wave span{display:block;width:4px;height:6px;border-radius:5px;background:linear-gradient(180deg,#75f3ff,#a58bff);box-shadow:0 0 8px rgba(91,221,255,.35);animation:twochat-wave .85s ease-in-out infinite alternate}
      .twochat-call-wave span:nth-child(2n){animation-delay:.18s}.twochat-call-wave span:nth-child(3n){animation-delay:.34s}.twochat-call-wave span:nth-child(4n){animation-delay:.5s}
      #twochat-call-layer:not(.is-active) .twochat-call-wave span{animation-play-state:paused;opacity:.35}
      @keyframes twochat-wave{from{height:5px}to{height:19px}}
      .twochat-call-actions{width:min(100%,370px);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;justify-items:center;column-gap:14px;row-gap:24px;margin:0 auto 28px}
      .twochat-call-action{width:100%;min-width:0;display:flex!important;flex-direction:column;align-items:center;justify-content:flex-start;gap:9px;border:0!important;background:transparent!important;color:#fff!important;box-shadow:none!important;padding:0!important;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .twochat-call-action .twochat-call-icon{width:64px;height:64px;display:grid;place-items:center;border-radius:22px;background:linear-gradient(145deg,#19c7e8,#2875e8);color:#fff;font-size:22px;box-shadow:0 8px 20px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.35);transition:transform .16s ease,filter .16s ease}
      .twochat-call-action .twochat-call-action-label{font-size:12px;font-weight:650;color:#eaf4ff;line-height:1.2;text-shadow:0 1px 5px rgba(0,0,0,.3)}
      .twochat-call-action:nth-child(2) .twochat-call-icon{background:linear-gradient(145deg,#a66bff,#6945dc)}
      .twochat-call-action:nth-child(3) .twochat-call-icon{background:linear-gradient(145deg,#ffb64d,#f07828)}
      .twochat-call-action:nth-child(4) .twochat-call-icon{background:linear-gradient(145deg,#39d9a5,#079b83)}
      .twochat-call-action:nth-child(5) .twochat-call-icon{background:linear-gradient(145deg,#ff83c5,#e34b91)}
      .twochat-call-action:nth-child(6) .twochat-call-icon{background:linear-gradient(145deg,#5e9bff,#4164db)}
      .twochat-call-action:active .twochat-call-icon{transform:scale(.93);filter:brightness(1.12)}
      .twochat-call-action:disabled{opacity:.38;cursor:not-allowed;filter:saturate(.55)}
      .twochat-call-action.is-active .twochat-call-icon{outline:3px solid rgba(255,255,255,.9);outline-offset:3px;filter:brightness(1.14)}
      .twochat-call-action.end{grid-column:2;grid-row:auto;margin-top:4px}
      .twochat-call-action.end .twochat-call-icon{width:72px;height:72px;border-radius:50%;background:linear-gradient(145deg,#ff626e,#ed234c);color:#fff;font-size:27px;transform:rotate(135deg);box-shadow:0 10px 26px rgba(237,35,76,.38),inset 0 1px 0 rgba(255,255,255,.35)}
      .twochat-call-action.end:active .twochat-call-icon{background:linear-gradient(145deg,#f34c5e,#d71943);transform:rotate(135deg) scale(.94)}
      .twochat-call-action.end .twochat-call-action-label{color:#ffc2ce}
      .twochat-call-action.accept .twochat-call-icon{background:linear-gradient(145deg,#4be5a4,#0aa96d);color:#fff;box-shadow:0 10px 26px rgba(10,169,109,.3)}
      #twochat-call-audio{display:none}
      #twochat-call-keypad{width:min(100%,320px);display:none;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 auto 22px}
      #twochat-call-keypad.is-visible{display:grid}
      #twochat-call-keypad button{height:50px;border:1px solid rgba(147,207,255,.35);border-radius:16px;background:linear-gradient(145deg,rgba(57,99,177,.95),rgba(38,58,119,.95));color:#fff;font-size:19px;font-weight:750;box-shadow:0 5px 14px rgba(0,0,0,.18)}
      @media(max-height:700px){#twochat-call-card{padding:22px 18px max(18px,env(safe-area-inset-bottom))}.twochat-call-profile{margin:28px 0 22px;gap:9px}#twochat-call-avatar{width:88px;height:88px;font-size:30px}.twochat-call-actions{row-gap:15px;margin-bottom:18px}.twochat-call-action .twochat-call-icon{width:56px;height:56px;border-radius:18px}.twochat-call-action.end .twochat-call-icon{width:64px;height:64px}}
      @media(prefers-reduced-motion:reduce){.twochat-call-wave span{animation:none}.twochat-call-action .twochat-call-icon{transition:none}}
    `;

    document.head.appendChild(style);

    const layer = document.createElement("div");
    layer.id = "twochat-call-layer";
    layer.innerHTML = `
      <section id="twochat-call-card" role="dialog" aria-modal="true" aria-labelledby="twochat-call-title">
        <div class="twochat-call-top"><span class="twochat-call-label">2CHAT VOICE CALL</span></div>
        <div class="twochat-call-profile">
          <div id="twochat-call-avatar" aria-hidden="true">2C</div>
          <h2 id="twochat-call-title">Voice Call</h2>
          <p id="twochat-call-status">Connecting...</p>
          <div id="twochat-call-timer"> </div>
          <div class="twochat-call-wave" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
        </div>
        <div id="twochat-call-keypad" aria-label="Call keypad">
          <button type="button" data-tone="1">1</button><button type="button" data-tone="2">2</button><button type="button" data-tone="3">3</button>
          <button type="button" data-tone="4">4</button><button type="button" data-tone="5">5</button><button type="button" data-tone="6">6</button>
          <button type="button" data-tone="7">7</button><button type="button" data-tone="8">8</button><button type="button" data-tone="9">9</button>
          <button type="button" data-tone="*">*</button><button type="button" data-tone="0">0</button><button type="button" data-tone="#">#</button>
        </div>
        <div class="twochat-call-actions" id="twochat-call-actions"></div>
        <audio id="twochat-call-audio" autoplay playsinline></audio>
      </section>`;
    document.body.appendChild(layer);

    const title = layer.querySelector("#twochat-call-title");
    const status = layer.querySelector("#twochat-call-status");
    const actions = layer.querySelector("#twochat-call-actions");
    const remoteAudio = layer.querySelector("#twochat-call-audio");
    const avatar = layer.querySelector("#twochat-call-avatar");
    const timerDisplay = layer.querySelector("#twochat-call-timer");
    const keypad = layer.querySelector("#twochat-call-keypad");
    let callHeld = false;
    let callStartedAt = null;
    let callTimerInterval = null;
    let microphoneMuted = false;
    let currentProfileImage = "";

    async function loadCallAvatar(username) {
        try {
            const response = await fetch("/api/users/profile/" + encodeURIComponent(username), { headers: { Authorization: "Bearer " + token } });
            if (!response.ok) return "";
            const data = await response.json();
            const image = data && data.user && (data.user.avatar || data.user.profilePicture);
            return typeof image === "string" ? image : "";
        } catch (_) { return ""; }
    }
    function show(name, message, buttons, profileImage) {
        title.textContent = name || "Voice Call";
        status.textContent = message || "";
        const initials = String(name || "2Chat").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase();
        if (typeof profileImage === "string") currentProfileImage = profileImage;
        avatar.textContent = initials || "2C";
        avatar.style.backgroundImage = "";
        if (currentProfileImage && (/^https?:\/\//i.test(currentProfileImage) || currentProfileImage.startsWith("/"))) {
            avatar.style.backgroundImage = 'url("' + currentProfileImage.replace(/["\\]/g, "") + '")';
            avatar.textContent = "";
        }
        keypad.classList.remove("is-visible");
        actions.innerHTML = "";
        buttons.forEach(item => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "twochat-call-action" + (item.end ? " end" : "") + (item.accept ? " accept" : "") + (item.active ? " is-active" : "");
            button.disabled = item.disabled === true;
            button.setAttribute("aria-label", item.label || item.text || "Call control");
            const icon = document.createElement("span");
            icon.className = "twochat-call-icon";
            icon.innerHTML = item.icon || "";
            const label = document.createElement("span");
            label.className = "twochat-call-action-label";
            label.textContent = item.text || "";
            button.append(icon, label);
            if (typeof item.action === "function") button.addEventListener("click", item.action);
            actions.appendChild(button);
        });
        layer.style.display = "flex";
        layer.classList.toggle("is-active", /connected|connecting audio/i.test(message || ""));
    }

    keypad.addEventListener("click", event => {
        const button = event.target.closest("button[data-tone]");
        if (!button || !peerConnection || !localStream) return;
        const tone = button.getAttribute("data-tone");
        const sender = peerConnection.getSenders().find(item => item.track && item.track.kind === "audio");
        const dtmf = sender && sender.dtmf;
        if (dtmf && dtmf.canInsertDTMF) {
            try { dtmf.insertDTMF(tone); } catch (error) { console.warn("2Chat keypad tone failed:", error); }
        }
    });

    function stopCallTimer() {
        if (callTimerInterval) clearInterval(callTimerInterval);
        callTimerInterval = null;
        callStartedAt = null;
        timerDisplay.textContent = "";
    }

    function startCallTimer() {
        if (callTimerInterval) return;
        callStartedAt = Date.now();
        const tick = () => {
            const seconds = Math.floor((Date.now() - callStartedAt) / 1000);
            const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
            const ss = String(seconds % 60).padStart(2, "0");
            timerDisplay.textContent = mm + ":" + ss;
        };
        tick();
        callTimerInterval = setInterval(tick, 1000);
    }

    let speakerEnabled = false;

    function activeCallButtons() {
        return [
            { icon: '<i class="fa-solid fa-microphone-slash"></i>', text: microphoneMuted ? "Unmute" : "Mute", label: microphoneMuted ? "Unmute microphone" : "Mute microphone", active: microphoneMuted, action: () => {
                microphoneMuted = !microphoneMuted;
                if (localStream) localStream.getAudioTracks().forEach(track => { track.enabled = !microphoneMuted; });
                showActiveCall("Call connected");
            }},
            { icon: '<i class="fa-solid fa-grip"></i>', text: "Keypad", label: "Open call keypad", action: () => {
                keypad.classList.toggle("is-visible");
            }},
            { icon: speakerEnabled ? '<i class="fa-solid fa-volume-high"></i>' : '<i class="fa-solid fa-ear-listen"></i>', text: speakerEnabled ? "Speaker" : "Earpiece", label: speakerEnabled ? "Switch to earpiece" : "Switch to speaker", active: speakerEnabled, action: () => {
                speakerEnabled = !speakerEnabled;
                // Speaker routing is handled by the Android bridge. Do not set
                // remoteAudio.volume to zero: that would mute the call entirely.
                if (window.AndroidVoiceRecorder && typeof window.AndroidVoiceRecorder.setCallSpeakerphone === "function") {
                    window.AndroidVoiceRecorder.setCallSpeakerphone(speakerEnabled);
                }
                showActiveCall("Call connected");
            }},
            { icon: '<i class="fa-solid fa-user-plus"></i>', text: "Add call", label: "Add another call", disabled: true },
            { icon: '<i class="fa-solid fa-video"></i>', text: "Video call", label: "Video call is not available in this voice call", disabled: true },
            { icon: '<i class="fa-solid fa-pause"></i>', text: callHeld ? "Resume" : "Hold", label: callHeld ? "Resume call" : "Hold call", active: callHeld, action: () => {
                callHeld = !callHeld;
                if (localStream) localStream.getAudioTracks().forEach(track => { track.enabled = !callHeld && !microphoneMuted; });
                remoteAudio.volume = callHeld ? 0 : 1;
                showActiveCall(callHeld ? "Call on hold" : "Call connected");
            }},
            { icon: '<i class="fa-solid fa-phone"></i>', text: "End call", label: "End call", end: true, action: () => cleanup(true) }
        ];
    }

    function showActiveCall(message) {
        show(title.textContent, message || "Call connected", activeCallButtons());
    }

    function hide() {
        layer.style.display = "none";
        layer.classList.remove("is-active");
        actions.innerHTML = "";
        stopCallTimer();
        microphoneMuted = false;
    }

    function stopRingtone() {
        if (ringInterval) clearInterval(ringInterval);
        ringInterval = null;
        if (ringtoneContext) {
            ringtoneContext.close().catch(() => {});
            ringtoneContext = null;
        }
    }

    function ring(type) {
        stopRingtone();

        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;

        try {
            ringtoneContext = new AudioContextClass();

            const incomingPattern = [
                { frequency: 659.25, start: 0, duration: 0.22 },
                { frequency: 783.99, start: 0.27, duration: 0.22 },
                { frequency: 987.77, start: 0.54, duration: 0.38 },
                { frequency: 783.99, start: 1.02, duration: 0.22 },
                { frequency: 987.77, start: 1.29, duration: 0.38 }
            ];

            const outgoingPattern = [
                { frequency: 440, start: 0, duration: 0.42 },
                { frequency: 480, start: 0, duration: 0.42 }
            ];

            const pattern = type === "outgoing" ? outgoingPattern : incomingPattern;
            const cycleDuration = type === "outgoing" ? 2.8 : 2.5;

            const playPattern = () => {
                if (!ringtoneContext || ringtoneContext.state === "closed") return;

                const baseTime = ringtoneContext.currentTime + 0.04;

                pattern.forEach(note => {
                    const oscillator = ringtoneContext.createOscillator();
                    const gain = ringtoneContext.createGain();
                    const startAt = baseTime + note.start;
                    const endAt = startAt + note.duration;

                    oscillator.type = "sine";
                    oscillator.frequency.setValueAtTime(note.frequency, startAt);

                    gain.gain.setValueAtTime(0.0001, startAt);
                    gain.gain.linearRampToValueAtTime(0.075, startAt + 0.035);
                    gain.gain.setValueAtTime(0.075, Math.max(startAt + 0.04, endAt - 0.06));
                    gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

                    oscillator.connect(gain);
                    gain.connect(ringtoneContext.destination);
                    oscillator.start(startAt);
                    oscillator.stop(endAt + 0.02);
                });
            };

            playPattern();
            ringInterval = setInterval(playPattern, cycleDuration * 1000);

            if (ringtoneContext.state === "suspended") {
                ringtoneContext.resume().catch(error => {
                    console.warn("2Chat ringtone audio could not resume:", error);
                });
            }
        } catch (error) {
            console.warn("2Chat ringtone could not start:", error);
        }
    }

    function requestNativeCallMicrophonePermission() {
        if (!window.AndroidVoiceRecorder ||
                typeof window.AndroidVoiceRecorder.requestCallMicrophonePermission !== "function") {
            return Promise.resolve(true);
        }

        return new Promise(resolve => {
            let settled = false;
            const finish = granted => {
                if (settled) return;
                settled = true;
                clearTimeout(timeout);
                window.on2ChatMicrophonePermissionResult = null;
                resolve(granted === true);
            };
            const timeout = setTimeout(() => finish(false), 20000);
            window.on2ChatMicrophonePermissionResult = finish;

            try {
                window.AndroidVoiceRecorder.requestCallMicrophonePermission();
            } catch (_) {
                finish(false);
            }
        });
    }

    async function getMicrophoneStream() {
        const nativePermissionGranted = await requestNativeCallMicrophonePermission();
        if (!nativePermissionGranted) {
            throw new Error("Please allow microphone permission for 2Chat in Android Settings, then try again.");
        }

        // Enable browser/WebRTC voice processing to reduce echo, background noise,
        // and uneven microphone levels during calls. Unsupported options are ignored
        // by the browser rather than preventing microphone access.
        var constraints = {
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                channelCount: 1
            },
            video: false
        };

        if (navigator.mediaDevices &&
                typeof navigator.mediaDevices.getUserMedia === "function") {
            return navigator.mediaDevices.getUserMedia(constraints);
        }

        // Older Android System WebView versions expose the legacy callback API.
        var legacyGetUserMedia = navigator.getUserMedia ||
            navigator.webkitGetUserMedia ||
            navigator.mozGetUserMedia;

        if (typeof legacyGetUserMedia === "function") {
            return new Promise(function(resolve, reject) {
                legacyGetUserMedia.call(navigator, constraints, resolve, reject);
            });
        }

        return Promise.reject(new Error(
            "This Android WebView does not support microphone capture. Update Android System WebView or Chrome."
        ));
    }

    async function ensurePeer() {
        if (peerConnection) return peerConnection;

        if (iceConfigPromise) await iceConfigPromise;

        localStream = await getMicrophoneStream();
        speakerEnabled = false;
        if (window.AndroidVoiceRecorder && typeof window.AndroidVoiceRecorder.setCallSpeakerphone === "function") {
            window.AndroidVoiceRecorder.setCallSpeakerphone(false);
        }

        var PeerConnectionClass = window.RTCPeerConnection ||
            window.webkitRTCPeerConnection;

        if (typeof PeerConnectionClass !== "function") {
            localStream.getTracks().forEach(function(track) {
                track.stop();
            });
            localStream = null;
            throw new Error("This Android WebView does not support WebRTC voice calls.");
        }

        peerConnection = new PeerConnectionClass({
            iceServers: configuredIceServers
        });
        localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));
        peerConnection.ontrack = event => {
            // Keep one clean remote audio stream attached to the call output.
            const incomingStream = event.streams && event.streams[0]
                ? event.streams[0]
                : new MediaStream([event.track]);

            remoteAudio.autoplay = true;
            remoteAudio.playsInline = true;
            remoteAudio.muted = false;
            remoteAudio.volume = 1;

            if (remoteAudio.srcObject !== incomingStream) {
                remoteAudio.srcObject = incomingStream;
            }

            const playRemoteAudio = () => {
                remoteAudio.play().catch(error => {
                    console.warn("2Chat remote call audio could not start:", error);
                });
            };

            if (event.track && event.track.muted) {
                event.track.onunmute = playRemoteAudio;
            } else {
                playRemoteAudio();
            }
        };
        peerConnection.onicecandidate = event => {
            if (event.candidate && activeCallId) {
                socket.emit("call:signal", {
                    callId: activeCallId,
                    kind: "ice-candidate",
                    signal: event.candidate
                });
            }
        };
        peerConnection.onconnectionstatechange = () => {
            if (peerConnection && peerConnection.connectionState === "connected") {
                status.textContent = "Call connected";
                layer.classList.add("is-active");
                startCallTimer();
                showActiveCall("Call connected");
            }
        };
        return peerConnection;
    }

    async function cleanup(sendEnd) {
        stopRingtone();
        if (sendEnd && activeCallId) socket.emit("call:end", { callId: activeCallId });
        if (peerConnection) peerConnection.close();
        peerConnection = null;
        pendingIceCandidates = [];
        if (localStream) localStream.getTracks().forEach(track => track.stop());
        localStream = null;
        remoteAudio.srcObject = null;
        stopCallTimer();
        microphoneMuted = false;
        speakerEnabled = false;
        remoteAudio.volume = 1;
        if (window.AndroidVoiceRecorder && typeof window.AndroidVoiceRecorder.resetCallAudioMode === "function") {
            window.AndroidVoiceRecorder.resetCallAudioMode();
        }
        layer.style.backgroundImage = "none";
        activeCallId = null;
        callState = "idle";
        hide();
    }

    function endButton() {
        return [{
            icon: '<i class="fa-solid fa-phone"></i>',
            text: "End call",
            label: "End call",
            end: true,
            action: () => cleanup(true)
        }];
    }

    function waitForCallSocket(timeoutMs = 10000) {
        if (socket.connected) return Promise.resolve(true);
        return new Promise(resolve => {
            let settled = false;
            const finish = value => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                socket.off("connect", onConnect);
                resolve(value);
            };
            const onConnect = () => finish(true);
            const timer = setTimeout(() => finish(false), timeoutMs);
            socket.once("connect", onConnect);
            // If Socket.IO is disconnected, ask it to reconnect.
            if (!socket.active) socket.connect();
        });
    }

    window.twoChatCallInitError = "";
    window.start2ChatVoiceCall = async receiver => {
        if (!receiver || callState !== "idle") return;
        if (!token) {
            alert("Your session has expired. Please sign in again before making a call.");
            return;
        }
        callState = "connecting";
        const outgoingAvatar = document.getElementById("chatAvatar");
        const outgoingImage = outgoingAvatar && outgoingAvatar.getAttribute("src");
        show(receiver, "Connecting...", [{
            icon: '<i class="fa-solid fa-phone"></i>',
            text: "Cancel call",
            label: "Cancel call setup",
            end: true,
            action: () => {
                callState = "idle";
                cleanup(false);
            }
        }], outgoingImage);

        const connected = await waitForCallSocket();
        if (!connected || !socket.connected) {
            await cleanup(false);
            alert("2Chat call service could not connect. Check your internet and try again.");
            return;
        }

        callState = "outgoing";
        ring("outgoing");
        show(receiver, "Ringing...", [{
            icon: '<i class="fa-solid fa-phone"></i>',
            text: "Cancel call",
            label: "Cancel outgoing call",
            end: true,
            action: () => {
                if (activeCallId) socket.emit("call:cancel", { callId: activeCallId });
                cleanup(false);
            }
        }], outgoingImage);
        socket.emit("call:start", { receiver });
    };

    socket.on("call:ice-config", data => {
        if (data && Array.isArray(data.iceServers) && data.iceServers.length) {
            configuredIceServers = data.iceServers;
        }
    });

    socket.on("connect", () => {
        socket.emit("join");
        const foreground = document.visibilityState === "visible" && document.hasFocus();
        socket.emit("call:presence", foreground);
        if (foreground) socket.emit("call:resume-pending");
        iceConfigPromise = new Promise(resolve => {
            const fallback = setTimeout(resolve, 2500);
            socket.emit("call:ice-config");
            socket.once("call:ice-config", () => {
                clearTimeout(fallback);
                resolve();
            });
        });
    });

    const updatePresence = () => {
        const foreground = document.visibilityState === "visible" && document.hasFocus();
        socket.emit("call:presence", foreground);
        if (foreground && socket.connected) socket.emit("call:resume-pending");
    };

    window.twoChatSetForeground = active => {
        socket.emit("call:presence", active === true);
    };
    document.addEventListener("visibilitychange", updatePresence);
    window.addEventListener("focus", updatePresence);
    window.addEventListener("blur", updatePresence);

    socket.on("call:outgoing", data => {
        activeCallId = data.callId;
        if (callState !== "outgoing") {
            socket.emit("call:cancel", { callId: data.callId });
        }
    });

    socket.on("call:incoming", async data => {
        if (data && data.callId && activeCallId === data.callId) return;
        if (callState !== "idle" || document.visibilityState !== "visible" || !document.hasFocus()) {
            socket.emit("call:decline", { callId: data.callId });
            return;
        }
        activeCallId = data.callId;
        callState = "incoming";
        ring("incoming");
        const incomingAvatar = await loadCallAvatar(data.caller);
        if (callState !== "incoming" || activeCallId !== data.callId) return;
        show(data.caller, "Incoming voice call", [
            { icon: '<i class="fa-solid fa-phone"></i>', text: "Accept", label: "Accept call", accept: true, action: async () => {
                stopRingtone();
                try {
                    await ensurePeer();
                    callState = "connected";
                    socket.emit("call:accept", { callId: activeCallId });
                    showActiveCall("Connecting audio...");
                } catch (error) {
                    socket.emit("call:decline", { callId: activeCallId });
                    await cleanup(false);
                    var reason = error && error.message ? error.message : "Microphone permission was denied.";
                    alert("Could not access microphone: " + reason);
                }
            }},
            { icon: '<i class="fa-solid fa-phone"></i>', text: "Decline", label: "Decline call", end: true, action: async () => {
                socket.emit("call:decline", { callId: activeCallId });
                await cleanup(false);
            }}
        ], incomingAvatar);
    });

    socket.on("call:accepted", async data => {
        if (data.callId !== activeCallId) return;
        stopRingtone();
        try {
            const pc = await ensurePeer();
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit("call:signal", { callId: activeCallId, kind: "offer", signal: offer });
            callState = "connected";
            showActiveCall("Connecting audio...");
        } catch (error) {
            alert("Unable to access microphone. Check app permissions.");
            cleanup(true);
        }
    });

    socket.on("call:signal", async data => {
        if (data.callId !== activeCallId) return;
        try {
            const pc = await ensurePeer();
            if (data.kind === "offer") {
                await pc.setRemoteDescription(new RTCSessionDescription(data.signal));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                socket.emit("call:signal", { callId: activeCallId, kind: "answer", signal: answer });
            } else if (data.kind === "answer") {
                await pc.setRemoteDescription(new RTCSessionDescription(data.signal));
            } else if (data.kind === "ice-candidate") {
                const candidate = new RTCIceCandidate(data.signal);
                if (pc.remoteDescription && pc.remoteDescription.type) {
                    await pc.addIceCandidate(candidate);
                } else {
                    pendingIceCandidates.push(candidate);
                }
            }

            if (pc.remoteDescription && pc.remoteDescription.type && pendingIceCandidates.length) {
                const queued = pendingIceCandidates.splice(0);
                for (const candidate of queued) {
                    await pc.addIceCandidate(candidate);
                }
            }
        } catch (error) {
            console.error("2Chat call signaling error:", error);
        }
    });

    ["call:declined", "call:cancelled", "call:no-answer", "call:unavailable", "call:ended"].forEach(eventName => {
        socket.on(eventName, async data => {
            if (data && data.callId && activeCallId && data.callId !== activeCallId) return;
            const message = eventName === "call:declined" ? "Call declined" :
                eventName === "call:no-answer" ? "No answer" :
                eventName === "call:unavailable" ? "User is not active in 2Chat" :
                eventName === "call:cancelled" ? "Call cancelled" : "Call ended";
            status.textContent = message;
            setTimeout(() => cleanup(false), 900);
        });
    });

    socket.on("call:missed", data => {
        if (document.visibilityState === "visible") {
            console.info("Missed call from", data.caller);
        }
    });

    socket.on("call:error", data => {
        status.textContent = data.message || "Call error";
        setTimeout(() => cleanup(false), 1500);
    });

    // Read query parameters without requiring URLSearchParams (older Android WebView).
    function getCallQueryParam(name) {
        var query = (window.location.search || "").replace(/^\?/, "");
        var pairs = query ? query.split("&") : [];

        for (var i = 0; i < pairs.length; i++) {
            var parts = pairs[i].split("=");
            var key = parts.shift();

            try {
                key = decodeURIComponent(key.replace(/\+/g, " "));
            } catch (error) {
                continue;
            }

            if (key === name) {
                try {
                    return decodeURIComponent(parts.join("=").replace(/\+/g, " "));
                } catch (error) {
                    return parts.join("=");
                }
            }
        }

        return null;
    }

    // Add call history beside the call control when the chat header exists.
    const headerActions = document.querySelector(".chat-header .header-actions");
    const callButton = document.getElementById("twochat-call-button");
    if (headerActions && !document.getElementById("twochat-call-history-button")) {
        const historyLink = document.createElement("button");
        historyLink.type = "button";
        historyLink.title = "Call history";
        historyLink.setAttribute("aria-label", "Call history");
        historyLink.id = "twochat-call-history-button";
        historyLink.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i>';
        historyLink.className = "header-btn";
        headerActions.insertBefore(historyLink, callButton && callButton.parentNode === headerActions ? callButton.nextSibling : headerActions.firstChild);
        historyLink.addEventListener("click", () => {
            location.href = "/call-history.html";
        });
    }
})();
