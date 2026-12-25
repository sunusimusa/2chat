package com.sunusimusa.twochat.nativeapp

/** Mutually exclusive top-level destinations in the native shell. */
enum class NativeTopLevelDestination {
    Home,
    Feed,
    Explore,
    Stories,
    Friends,
    Pages,
    ChatList,
    GroupList,
    Shorts,
    Notifications,
    Profile;

    val route: String
        get() = when (this) {
            Home -> "home"
            Feed -> "feed"
            Explore -> "explore"
            Stories -> "stories"
            Friends -> "friends"
            Pages -> "pages"
            ChatList -> "chats"
            GroupList -> "groups"
            Shorts -> "shorts"
            Notifications -> "notifications"
            Profile -> "profile"
        }

    companion object {
        fun fromRoute(route: String?): NativeTopLevelDestination = when (route) {
            "feed" -> Feed
            "explore" -> Explore
            "stories" -> Stories
            "friends" -> Friends
            "pages" -> Pages
            "chats" -> ChatList
            "groups" -> GroupList
            "shorts" -> Shorts
            "notifications" -> Notifications
            "profile" -> Profile
            else -> Home
        }
    }
}
