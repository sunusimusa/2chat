package com.sunusimusa.twochat.nativeapp

/** Pure feed insertion rule, kept separate so it can be tested on the JVM. */
internal object NativeShortsFeedPolicy {
    fun shouldPrepend(existingIds: Collection<String>, candidateId: String): Boolean =
        candidateId.isNotBlank() && candidateId !in existingIds
}
