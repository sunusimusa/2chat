package com.sunusimusa.twochat.nativeapp

/** Mutually exclusive top-level destinations in the native shell. */
enum class NativeTopLevelDestination {
    Home,
    Feed,
    Stories,
    ChatList,
    GroupList,
    Shorts,
    Notifications,
    Profile;

    val route: String
        get() = when (this) {
            Home -> "home"
            Feed -> "feed"
            Stories -> "stories"
            ChatList -> "chats"
            GroupList -> "groups"
            Shorts -> "shorts"
            Notifications -> "notifications"
            Profile -> "profile"
        }

    companion object {
        fun fromRoute(route: String?): NativeTopLevelDestination = when (route) {
            "feed" -> Feed
            "stories" -> Stories
            "chats" -> ChatList
            "groups" -> GroupList
            "shorts" -> Shorts
            "notifications" -> Notifications
            "profile" -> Profile
            else -> Home
        }
    }
}
