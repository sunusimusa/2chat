const FriendRequest = require("../models/FriendRequest");
const User = require("../models/User");

const currentUsername = req => String(req.user?.username || "").trim();
const validUsername = value => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 50;

// SEND FRIEND REQUEST
exports.sendRequest = async (req, res) => {
    try {
        const sender = currentUsername(req);
        const receiver = typeof req.body?.receiver === "string" ? req.body.receiver.trim() : "";

        if (!sender) return res.status(401).json({ success: false, message: "Authentication required." });
        if (!validUsername(receiver)) return res.status(400).json({ success: false, message: "A valid receiver is required." });
        if (sender.toLowerCase() === receiver.toLowerCase()) {
            return res.status(400).json({ success: false, message: "You cannot add yourself." });
        }

        const target = await User.findOne({ username: receiver }).select("username");
        if (!target) return res.status(404).json({ success: false, message: "User not found." });

        const exists = await FriendRequest.findOne({
            sender,
            receiver: target.username,
            status: "pending"
        });
        if (exists) return res.status(409).json({ success: false, message: "Friend request already sent." });

        const incoming = await FriendRequest.findOne({
            sender: target.username,
            receiver: sender,
            status: "pending"
        });
        if (incoming) {
            return res.status(409).json({
                success: false,
                code: "INCOMING_REQUEST_EXISTS",
                message: "This user has already sent you a friend request. Accept or reject it from your requests."
            });
        }

        const request = await FriendRequest.create({ sender, receiver: target.username });
        return res.status(201).json({ success: true, request });
    } catch (err) {
        if (err.code === 11000) return res.status(409).json({ success: false, message: "Friend request already exists." });
        console.error("SEND FRIEND REQUEST ERROR:", err);
        return res.status(500).json({ success: false, message: "Unable to send friend request." });
    }
};

// ACCEPT FRIEND REQUEST: only the authenticated recipient can accept it.
exports.acceptRequest = async (req, res) => {
    try {
        const receiver = currentUsername(req);
        const requestId = req.body?.requestId;
        if (!receiver) return res.status(401).json({ success: false, message: "Authentication required." });
        if (typeof requestId !== "string" || !/^[a-f0-9]{24}$/i.test(requestId)) {
            return res.status(400).json({ success: false, message: "Invalid friend request ID." });
        }

        const request = await FriendRequest.findOne({ _id: requestId, receiver, status: "pending" });
        if (!request) return res.status(404).json({ success: false, message: "Pending friend request not found." });

        const [senderUpdate, receiverUpdate] = await Promise.all([
            User.updateOne({ username: request.sender }, { $addToSet: { friends: receiver } }),
            User.updateOne({ username: receiver }, { $addToSet: { friends: request.sender } })
        ]);
        if (senderUpdate.matchedCount === 0 || receiverUpdate.matchedCount === 0) {
            return res.status(404).json({ success: false, message: "One of the accounts no longer exists." });
        }

        request.status = "accepted";
        await request.save();
        return res.json({ success: true, message: "Friend request accepted." });
    } catch (err) {
        console.error("ACCEPT FRIEND REQUEST ERROR:", err);
        return res.status(500).json({ success: false, message: "Unable to accept friend request." });
    }
};

// REJECT FRIEND REQUEST: only the authenticated recipient can reject it.
exports.rejectRequest = async (req, res) => {
    try {
        const receiver = currentUsername(req);
        const requestId = req.body?.requestId;
        if (!receiver) return res.status(401).json({ success: false, message: "Authentication required." });
        if (typeof requestId !== "string" || !/^[a-f0-9]{24}$/i.test(requestId)) {
            return res.status(400).json({ success: false, message: "Invalid friend request ID." });
        }

        const deleted = await FriendRequest.findOneAndDelete({ _id: requestId, receiver, status: "pending" });
        if (!deleted) return res.status(404).json({ success: false, message: "Pending friend request not found." });
        return res.json({ success: true, message: "Friend request rejected." });
    } catch (err) {
        console.error("REJECT FRIEND REQUEST ERROR:", err);
        return res.status(500).json({ success: false, message: "Unable to reject friend request." });
    }
};

// GET REQUESTS: the path username must match the authenticated account.
exports.getRequests = async (req, res) => {
    try {
        const username = currentUsername(req);
        if (!username) return res.status(401).json({ success: false, message: "Authentication required." });
        if (String(req.params.username || "").toLowerCase() !== username.toLowerCase()) {
            return res.status(403).json({ success: false, message: "You can only view your own friend requests." });
        }

        const requests = await FriendRequest.find({ receiver: username, status: "pending" }).sort({ createdAt: -1 });
        return res.json({ success: true, requests });
    } catch (err) {
        console.error("GET FRIEND REQUESTS ERROR:", err);
        return res.status(500).json({ success: false, message: "Unable to load friend requests." });
    }
};

// GET FRIENDS: authenticated users may view a user's public friends list.
exports.getFriends = async (req, res) => {
    try {
        const username = String(req.params.username || "").trim();
        if (!validUsername(username)) return res.status(400).json({ success: false, message: "A valid username is required." });
        const user = await User.findOne({ username }).select("friends");
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        return res.json({ success: true, friends: Array.isArray(user.friends) ? user.friends : [] });
    } catch (err) {
        console.error("GET FRIENDS ERROR:", err);
        return res.status(500).json({ success: false, message: "Unable to load friends." });
    }
};
