const Message = require("../models/Message");
const cloudinary = require("../config/cloudinary");
const Notification = require("../models/Notification");
const User = require("../models/User");
const Status = require("../models/Status");
const { hashPhone } = require("../utils/phoneHash");

// =========================================
// CHECK BLOCK STATUS
// =========================================

const isBlockedBetweenUsers = async (user1, user2) => {

    const [firstUser, secondUser] = await Promise.all([

        User.findOne({ username: user1 })
            .select("blockedUsers"),

        User.findOne({ username: user2 })
            .select("blockedUsers")

    ]);

    if (!firstUser || !secondUser) {
        return true;
    }

    const firstBlockedSecond =
        (firstUser.blockedUsers || []).some(
            id => String(id) === String(secondUser._id)
        );

    const secondBlockedFirst =
        (secondUser.blockedUsers || []).some(
            id => String(id) === String(firstUser._id)
        );

    return firstBlockedSecond || secondBlockedFirst;

};

const streamifier = require("streamifier");
const { sendPushNotification } = require("../services/notificationService");

const isSameUsername = (first, second) =>
    String(first || "").trim().toLowerCase() ===
    String(second || "").trim().toLowerCase();

// A new private chat can start only when the receiver follows the sender.
// Once a conversation exists, both participants can reply even if the follow
// relationship later changes.
const canAccessPrivateChat = async (senderUsername, receiverUsername) => {
    const [receiverUser, senderUser] = await Promise.all([
        User.findOne({ username: receiverUsername }).select("following phoneNumber phoneNumberVerified"),
        User.findOne({ username: senderUsername }).select("+contactPhoneHashes")
    ]);

    if (!receiverUser) return false;

    const receiverFollowsSender = (receiverUser.following || []).some(username =>
        isSameUsername(username, senderUsername)
    );

    if (receiverFollowsSender) return true;

    // Contact-based access works for saved numbers before OTP verification.
    // The sender must have synced the receiver's exact phone number.
    const phoneHash = receiverUser.phoneNumber ? hashPhone(receiverUser.phoneNumber) : "";
    if (phoneHash && (senderUser?.contactPhoneHashes || []).includes(phoneHash)) return true;

    return Message.exists({
        $or: [
            { sender: senderUsername, receiver: receiverUsername },
            { sender: receiverUsername, receiver: senderUsername }
        ]
    });
};

// ================= SEND MESSAGE =================
exports.sendMessage = async (req, res) => {

try{

const {
receiver,
text,
replyTo,
replyText,
replyImage,
replyVoice,
replyUser,
replyType,
replyStatusId
} = req.body;

const sender = req.user.username;
  
if(!sender || !receiver){

return res.status(400).json({
success:false,
message:"Sender or receiver missing."
});

}

  const receiverUser = await User.findOne({
    username: receiver
});

if (!receiverUser) {
    return res.status(404).json({
        success: false,
        message: "Receiver account not found."
    });
}

const statusReply = replyType === "status";
let storedReplyText = replyText || "";
let storedReplyUser = replyUser || "";
let storedReplyStatusId = null;

if (statusReply) {
    if (String(sender).toLowerCase() === String(receiver).toLowerCase()) {
        return res.status(400).json({
            success: false,
            message: "You cannot reply to your own status."
        });
    }

    if (!replyStatusId || !/^[a-fA-F0-9]{24}$/.test(String(replyStatusId))) {
        return res.status(400).json({
            success: false,
            message: "Invalid status reply."
        });
    }

    const status = await Status.findById(replyStatusId);
    if (!status || status.username !== receiver || new Date(status.expiresAt) <= new Date()) {
        return res.status(404).json({
            success: false,
            message: "This status is no longer available."
        });
    }

    storedReplyUser = status.username;
    storedReplyText = "Status: " + (
        status.text || (status.mediaType === "video" ? "Video status" : "Photo status")
    );
    storedReplyStatusId = status._id;
}

// =========================================
// FOLLOW-BASED PRIVATE CHAT PERMISSION
// =========================================

const chatAllowed = statusReply || await canAccessPrivateChat(sender, receiver);
if (!chatAllowed) {
    return res.status(403).json({
        success: false,
        followRequired: true,
        message: "You can only message users who follow you."
    });
}

// =========================================
// BLOCK PROTECTION
// =========================================

const blocked = await isBlockedBetweenUsers(
    sender,
    receiver
);

if (blocked) {
    return res.status(403).json({
        success: false,
        blocked: true,
        message: "You cannot send messages to this user."
    });
}    

let image = "";

if(req.file){

const uploadStream = cloudinary.uploader.upload_stream(

{
resource_type:"image",
folder:"2chat-images"
},

async(error,result)=>{

if(error){

return res.status(500).json({
success:false,
message:"Image upload failed."
});

}

image = result.secure_url;

if((!text || text.trim()==="") && !image){

return res.json({
success:false,
message:"Message cannot be empty."
});

}

const message = await Message.create({

sender,
receiver,

text:text || "",
image,
type: image ? "image" : "text",
  
replyTo:replyTo || null,
replyText:storedReplyText,
replyImage:replyImage || "",
replyVoice:replyVoice || "",
replyUser:storedReplyUser,
replyType: statusReply ? "status" : "",
replyStatusId: storedReplyStatusId,

reactions:[],

delivered:true,
deliveredAt:new Date()

});

if (!isSameUsername(sender, receiver)) {

    await Notification.create({
        receiver,
        sender,
        type: "message",
        text: `${sender} sent you a message 📨`
    });

    sendPushNotification({
        recipientUsername: receiver,
        title: sender,
        body: `${sender} sent you a photo 📷`,
        data: { type: "message", sender, receiver }
    }).catch(err => console.error("Image push error:", err));

}

return res.json({

success:true,
message

});

}

);

streamifier
.createReadStream(req.file.buffer)
.pipe(uploadStream);

return;

}

if((!text || text.trim()==="") && !image){

return res.json({
success:false,
message:"Message cannot be empty."
});

}

const message = await Message.create({

sender,
receiver,

text:text || "",
image,
type: image ? "image" : "text",
  
replyTo:replyTo || null,
replyText:storedReplyText,
replyImage:replyImage || "",
replyVoice:replyVoice || "",
replyUser:storedReplyUser,
replyType: statusReply ? "status" : "",
replyStatusId: storedReplyStatusId,

reactions:[],

delivered:true,
deliveredAt:new Date()

});

if (!isSameUsername(sender, receiver)) {

    await Notification.create({
        receiver,
        sender,
        type: "message",
        text: `${sender} sent you a message 📨`
    });

    sendPushNotification({
        recipientUsername: receiver,
        title: sender,
        body: `${sender} sent you a message 📨`,
        data: { type: "message", sender, receiver }
    }).catch(err => console.error("Chat push error:", err));

}

return res.json({

success:true,
message

});

}catch(err){

console.error(err);

return res.status(500).json({

success:false,
message:err.message

});

}

};

// ================= SEND VOICE =================
exports.sendVoice = async (req, res) => {

try{

const { receiver, replyTo, replyText, replyImage, replyVoice, replyUser } = req.body;

const sender = req.user.username;
  
if(!sender || !receiver){

return res.status(400).json({
success:false,
message:"Sender or receiver missing."
});

}

  const receiverUser = await User.findOne({
    username: receiver
});

if (!receiverUser) {
    return res.status(404).json({
        success: false,
        message: "Receiver account not found."
    });
} 

// =========================================
// FOLLOW-BASED PRIVATE CHAT PERMISSION
// =========================================

const voiceChatAllowed = await canAccessPrivateChat(sender, receiver);
if (!voiceChatAllowed) {
    return res.status(403).json({
        success: false,
        followRequired: true,
        message: "You can only message users who follow you."
    });
}

// =========================================
// BLOCK PROTECTION
// =========================================

const blocked = await isBlockedBetweenUsers(
    sender,
    receiver
);

if (blocked) {
    return res.status(403).json({
        success: false,
        blocked: true,
        message: "You cannot send voice messages to this user."
    });
}    

if(!req.file){

return res.json({
success:false,
message:"No voice file uploaded."
});

}

const uploadStream = cloudinary.uploader.upload_stream(

{
resource_type:"video",
folder:"2chat-voice"
},

async(error, result)=>{

if(error){

return res.status(500).json({
success:false,
message:"Voice upload failed."
});

}

try{

const message = await Message.create({

sender,
receiver,

text:"",
image:"",
voice:result.secure_url,
type:"voice",

voiceDuration:Number(req.body.duration) || 0,

replyTo:replyTo || null,
replyText:replyText || "",
replyImage:replyImage || "",
replyVoice:replyVoice || "",
replyUser:replyUser || "",

delivered:true,
deliveredAt:new Date()

});

if (!isSameUsername(sender, receiver)) {

    await Notification.create({
        receiver,
        sender,
        type: "message",
        text: `${sender} sent you a voice message 🎤`
    });

    sendPushNotification({
        recipientUsername: receiver,
        title: sender,
        body: `${sender} sent you a voice message 🎤`,
        data: { type: "message", sender, receiver }
    }).catch(err => console.error("Voice push error:", err));

}

return res.json({

success:true,
message

});

}catch(err){

return res.status(500).json({

success:false,
message:err.message

});

}

}

);

streamifier
.createReadStream(req.file.buffer)
.pipe(uploadStream);

}catch(err){

console.log(err);

res.status(500).json({

success:false,
message:err.message

});

}

};


// ================= GET CHAT =================

exports.getMessages = async (req, res) => {

    try {

        const { receiver } = req.query;
        const sender = req.user.username;

        if (!receiver) {
            return res.status(400).json({
                success: false,
                message: "Receiver is required."
            });
        }

        if (sender === receiver) {
            return res.status(400).json({
                success: false,
                message: "Invalid receiver."
            });
        }

        // =========================================
// FOLLOW-BASED PRIVATE CHAT PERMISSION
// =========================================

const accessAllowed = await canAccessPrivateChat(sender, receiver);
if (!accessAllowed) {
    return res.status(403).json({
        success: false,
        followRequired: true,
        message: "You can only access chats with users who follow you."
    });
}

// =========================================
// BLOCK PROTECTION
// =========================================

const blocked = await isBlockedBetweenUsers(
    sender,
    receiver
);

if (blocked) {
    return res.status(403).json({
        success: false,
        blocked: true,
        message: "You cannot access this conversation."
    });
}

        // Load the newest page first. Older messages are fetched with a cursor
        // when the user scrolls to the top of the conversation.
        const pageSize = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 30, 1),
            50
        );

        const messageFilter = {
            $and: [
                {
                    $or: [
                        { sender, receiver },
                        { sender: receiver, receiver: sender }
                    ]
                },
                {
                    deletedForMe: { $ne: sender }
                }
            ]
        };

        if (req.query.before) {
            if (!/^[a-fA-F0-9]{24}$/.test(req.query.before)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid message cursor."
                });
            }

            messageFilter._id = { $lt: req.query.before };
        }

        const pageMessages = await Message.find(messageFilter)
            .sort({ _id: -1 })
            .limit(pageSize + 1)
            .lean();

        const hasMore = pageMessages.length > pageSize;
        const messages = pageMessages
            .slice(0, pageSize)
            .reverse();

        await Message.updateMany(
            {
                sender: receiver,
                receiver: sender,
                seen: false,
                deletedForMe: { $ne: sender }
            },
            {
                $set: {
                    seen: true,
                    seenAt: new Date()
                }
            }
        );

        return res.json({
            success: true,
            messages,
            hasMore,
            nextCursor: messages.length ? messages[0]._id : null
        });

    } catch (err) {

        console.error(err);

        return res.status(500).json({
            success: false,
            message: "Failed to load messages."
        });

    }

};
  
// ================= CHAT LIST =================
exports.getChats = async (req, res) => {

try {

const username = req.user.username;
  
// User
const me = await User.findOne({ username });

if (!me) {
return res.json({
success: false,
message: "User not found"
});
}

// =========================================
// GET USERS WHO BLOCKED ME
// =========================================

const blockedMe = await User.distinct(
    "_id",
    { blockedUsers: me._id }
);

const blockedIds = new Set([
    String(me._id),
    ...(me.blockedUsers || []).map(id => String(id)),
    ...blockedMe.map(id => String(id))
]);

// Convert blocked IDs to usernames
const blockedUsers = await User.find({
    _id: { $in: Array.from(blockedIds) }
}).select("username");

const blockedUsernames = new Set(
    blockedUsers.map(user => user.username)
);    

// Duk messages
const messages = await Message.find({
    $and: [
        {
            $or: [
                { sender: username },
                { receiver: username }
            ]
        },
        {
            deletedForMe: { $ne: username }
        }
    ]
}).sort({ createdAt: -1 });
  
const chats = {};

for (const friend of me.friends || []) {
    
if (blockedUsernames.has(friend)) continue;

const user = await User.findOne({ username: friend });

if (!user) continue;

chats[friend] = {
username: user.username,
avatar: user.avatar || "/images/default.png",
online: user.online || false,
lastSeen: user.lastSeen || null,
lastMessage: "",
time: null,
unread: 0
};

}

// Latest messages
for (const msg of messages) {

const otherUser =
msg.sender === username
? msg.receiver
: msg.sender;

if (blockedUsernames.has(otherUser)) continue;    

// Idan babu user a chats
if (!chats[otherUser]) {

const user = await User.findOne({
username: otherUser
});

if (!user) continue;

// Idan hidden chat ne kuma sabon message ya shigo
if (
Array.isArray(user.hiddenChats) &&
user.hiddenChats.includes(username)
) {

user.hiddenChats =
user.hiddenChats.filter(
u => u !== username
);

await user.save();

}

chats[otherUser] = {
username: user.username,
avatar: user.avatar || "/images/default.png",
online: user.online || false,
lastSeen: user.lastSeen || null,
lastMessage: "",
time: null,
unread: 0
};

}

// Count incoming unread messages for this conversation.
if (msg.receiver === username && !msg.seen && !msg.deletedForEveryone) {
    chats[otherUser].unread = (chats[otherUser].unread || 0) + 1;
}

// Kada a sake overwrite idan an riga an saka latest message
if (chats[otherUser].time) continue;

chats[otherUser].lastMessage =
msg.deletedForEveryone
? "🚫 Message deleted"
: msg.text
? msg.text
: msg.voice
? "🎤 Voice message"
: msg.image
? "📷 Photo"
: "Message";

chats[otherUser].time = msg.createdAt;

}

const chatList = Object.values(chats);
const unreadPeople = chatList.filter(chat => chat.unread > 0).length;

res.json({
success: true,
chats: chatList,
unreadPeople
});

} catch (err) {

console.error(err);

res.status(500).json({
success: false,
message: err.message
});

}

};


// ================= REACTION =================
exports.reactMessage = async (req, res) => {

    try {

        const { messageId, emoji } = req.body;
        const username = req.user.username;

        if (!messageId || !emoji) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields."
            });
        }

        const message = await Message.findById(messageId);

        if (!message) {
            return res.status(404).json({
                success: false,
                message: "Message not found."
            });
        }

      // Only chat participants can react
if (
    message.sender !== username &&
    message.receiver !== username
) {
    return res.status(403).json({
        success: false,
        message: "You are not allowed to react to this message."
    });
}

// =========================================
// BLOCK PROTECTION
// =========================================

const otherUser =
    message.sender === username
        ? message.receiver
        : message.sender;

const blocked = await isBlockedBetweenUsers(
    username,
    otherUser
);

if (blocked) {
    return res.status(403).json({
        success: false,
        blocked: true,
        message: "You cannot react to messages from this user."
    });
}        

// Do not allow reactions on deleted messages
if (
    message.deletedForEveryone ||
    message.deletedForMe.includes(username)
) {
    return res.status(403).json({
        success: false,
        message: "You cannot react to a deleted message."
    });
}


        if (!Array.isArray(message.reactions)) {
            message.reactions = [];
        }

        const oldReaction = message.reactions.find(
            r => r.username === username
        );

        if (oldReaction) {
            oldReaction.emoji = emoji;
        } else {
            message.reactions.push({
                username,
                emoji
            });
        }

        await message.save();

        res.json({
            success: true,
            message
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};

exports.deleteMessage = async (req, res) => {
    try {
        const username = req.user.username;
        const messageId = req.params.id;

        if (!messageId || !/^[a-fA-F0-9]{24}$/.test(String(messageId))) {
            return res.status(400).json({
                success: false,
                message: "Invalid message ID."
            });
        }

        // Atomic participant-scoped update prevents a read/check/save race and
        // guarantees that one user can only hide the message for themselves.
        const message = await Message.findOneAndUpdate(
            {
                _id: messageId,
                $or: [
                    { sender: username },
                    { receiver: username }
                ],
                deletedForMe: { $ne: username }
            },
            {
                $addToSet: { deletedForMe: username }
            },
            { new: true }
        );

        if (!message) {
            const existing = await Message.findById(messageId);

            if (!existing) {
                return res.status(404).json({
                    success: false,
                    message: "Message not found."
                });
            }

            if (
                existing.sender !== username &&
                existing.receiver !== username
            ) {
                return res.status(403).json({
                    success: false,
                    message: "Permission denied."
                });
            }
        }

        return res.json({
            success: true,
            message: "Message deleted for you."
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({
            success: false,
            message: "Failed to delete message."
        });
    }
};

exports.clearChat = async (req, res) => {

    try {

        const user1 = req.user.username;
        const { user2 } = req.params;

        if (!user1 || !user2) {
            return res.status(400).json({
                success: false,
                message: "Missing users."
            });
        }

        if (user1 === user2) {
            return res.status(400).json({
                success: false,
                message: "Invalid chat users."
            });
        }

        // =========================================
// VALIDATE CHAT PARTICIPANT
// =========================================

const otherUser = await User.findOne({
    username: user2
});

if (!otherUser) {
    return res.status(404).json({
        success: false,
        message: "Chat user not found."
    });
}

        const result = await Message.updateMany(
            {
                $or: [
                    { sender: user1, receiver: user2 },
                    { sender: user2, receiver: user1 }
                ],
                deletedForMe: { $ne: user1 }
            },
            {
                $addToSet: {
                    deletedForMe: user1
                }
            }
        );

        return res.json({
            success: true,
            deletedCount: result.modifiedCount,
            message: "Chat cleared successfully."
        });

    } catch (err) {

        console.error(err);

        return res.status(500).json({
            success: false,
            message: "Failed to clear chat."
        });

    }

};

exports.deleteForEveryone = async (req, res) => {
    try {
        const { id } = req.params;
        const username = req.user.username;

        if (!id || !/^[a-fA-F0-9]{24}$/.test(String(id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid message ID."
            });
        }

        // Ownership and undeleted state are part of the update filter, so a
        // concurrent request cannot overwrite an already-deleted message.
        const message = await Message.findOneAndUpdate(
            {
                _id: id,
                sender: username,
                deletedForEveryone: { $ne: true }
            },
            {
                $set: {
                    deletedForEveryone: true,
                    deletedBy: username,
                    text: "",
                    image: "",
                    voice: "",
                    file: "",
                    fileName: "",
                    fileSize: 0,
                    replyTo: null,
                    replyText: "",
                    replyImage: "",
                    replyVoice: "",
                    replyUser: "",
                    replyType: "",
                    replyStatusId: null,
                    reactions: []
                }
            },
            { new: true }
        );

        if (!message) {
            const existing = await Message.findById(id);

            if (!existing) {
                return res.status(404).json({
                    success: false,
                    message: "Message not found."
                });
            }

            if (existing.sender !== username) {
                return res.status(403).json({
                    success: false,
                    message: "Permission denied."
                });
            }

            return res.json({
                success: false,
                message: "Message already deleted."
            });
        }

        return res.json({
            success: true,
            message: "Message deleted for everyone."
        });
    } catch (err) {
        console.error("Delete For Everyone Error:", err);
        return res.status(500).json({
            success: false,
            message: "Internal Server Error"
        });
    }
};
