const { hashPhone } = require("../utils/phoneHash");
const User = require("../models/User");

const mongoose = require("mongoose");

const Notification =
    require("../models/Notification");


// =====================================================
// FOLLOW / UNFOLLOW USER
// =====================================================

exports.followUser = async (req, res) => {

    try {

        // =================================================
        // CURRENT USER
        // =================================================

        const myUserId =
            req.user._id;


        const targetUsername =
            String(
                req.body.targetUsername || ""
            ).trim();


        // =================================================
        // VALIDATE TARGET
        // =================================================

        if (!targetUsername) {

            return res.status(400).json({

                success: false,

                message:
                    "Target username is required."

            });

        }


        // =================================================
        // FIND CURRENT USER
        // =================================================

        const me =
            await User.findById(
                myUserId
            );


        if (!me) {

            return res.status(404).json({

                success: false,

                message:
                    "Your account was not found."

            });

        }


        // =================================================
        // FIND TARGET USER
        // =================================================

        const target =
            await User.findOne({
                username: targetUsername
            });


        if (!target) {

            return res.status(404).json({

                success: false,

                message:
                    "User not found."

            });

        }


        // =================================================
        // PREVENT SELF FOLLOW
        // =================================================

        if (
            String(me._id) ===
            String(target._id)
        ) {

            return res.status(400).json({

                success: false,

                message:
                    "You cannot follow yourself."

            });

        }

        // =================================================
// BLOCK PROTECTION
// =================================================

const iBlockedTarget = (me.blockedUsers || []).some(
    id => String(id) === String(target._id)
);

const targetBlockedMe = (target.blockedUsers || []).some(
    id => String(id) === String(me._id)
);

if (iBlockedTarget || targetBlockedMe) {
    return res.status(403).json({
        success: false,
        blocked: true,
        message: "You cannot follow this user because a block is active."
    });
}

        // =================================================
        // NORMALIZE ARRAYS
        // =================================================

        if (!Array.isArray(me.following)) {

            me.following = [];

        }


        if (!Array.isArray(target.followers)) {

            target.followers = [];

        }


        // =================================================
        // CHECK CURRENT FOLLOW STATUS
        // =================================================

        const isFollowing =
            me.following.some(
                username =>
                    String(username).toLowerCase() ===
                    String(target.username).toLowerCase()
            );


        // =================================================
        // UNFOLLOW
        // =================================================

        if (isFollowing) {

            me.following =
                me.following.filter(
                    username =>
                        String(username).toLowerCase() !==
                        String(target.username).toLowerCase()
                );


            target.followers =
                target.followers.filter(
                    username =>
                        String(username).toLowerCase() !==
                        String(me.username).toLowerCase()
                );


            await me.save();

            await target.save();


            return res.json({

                success: true,

                action: "unfollow",

                following:
                    me.following.length,

                followers:
                    target.followers.length

            });

        }


        // =================================================
        // FOLLOW
        // =================================================

        me.following.push(
            target.username
        );


        target.followers.push(
            me.username
        );


        await me.save();

        await target.save();


        // =================================================
        // NOTIFICATION
        // =================================================

        try {

            await Notification.create({

                receiver:
                    target.username,

                sender:
                    me.username,

                type:
                    "follow",

                text:
                    me.username +
                    " started following you 👤"

            });

        } catch (notificationError) {

            console.error(
                "FOLLOW NOTIFICATION ERROR:",
                notificationError
            );

            // Follow operation ya riga ya yi nasara.
            // Notification error ba zai karya Follow ba.
        }


        // =================================================
        // RESPONSE
        // =================================================

        return res.json({

            success: true,

            action: "follow",

            following:
                me.following.length,

            followers:
                target.followers.length

        });


    } catch (err) {

        console.error(
            "FOLLOW USER ERROR:",
            err
        );


        return res.status(500).json({

            success: false,

            message:
                "Failed to update follow status."

        });

    }

};


// =====================================================
// GET USER PROFILE
// =====================================================

exports.getUserProfile = async (req, res) => {
    try {
        const username = String(
            req.params.username || ""
        ).trim();

        if (!username) {
            return res.status(400).json({
                success: false,
                message: "Username is required."
            });
        }

        const user = await User.findOne({
            username: {
                $regex: `^${username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
                $options: "i"
            }
        }).select(
            "username firstName lastName email phoneNumber phoneNumberVerified dateOfBirth avatar cover bio online lastSeen followers following isCreator creatorBadge accountType verifiedBadgeStatus verifiedBadgeExpiresAt createdAt"
        );

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        const isOwner =
            req.user._id.toString() === user._id.toString();

        const { toUserProfileResponse } = require("../utils/userProfileResponse");

        // Determine Verified Badge visibility on the server. A newly approved
        // account must not receive a public badge until its first payment is
        // confirmed; eligible legacy accounts remain free forever.
        const legacyCutoffRaw = process.env.VERIFIED_BADGE_LEGACY_CUTOFF_AT;
        const legacyCutoff = legacyCutoffRaw ? new Date(legacyCutoffRaw) : null;
        const hasValidLegacyCutoff = legacyCutoff && !Number.isNaN(legacyCutoff.getTime());
        const isLegacyVerifiedBadgeAccount = Boolean(
            hasValidLegacyCutoff &&
            user.createdAt &&
            user.createdAt < legacyCutoff
        );
        const hasActivePaidVerifiedBadge = Boolean(
            user.verifiedBadgeExpiresAt &&
            user.verifiedBadgeExpiresAt > new Date()
        );
        const verifiedBadgeActive = Boolean(
            user.verifiedBadgeStatus === "approved" &&
            (isLegacyVerifiedBadgeAccount || hasActivePaidVerifiedBadge)
        );
        const profileData = toUserProfileResponse(user, isOwner, {
            verifiedBadgeActive
        });

        return res.json({
            success: true,
            user: profileData,
            isOwner
        });

    } catch (err) {
        console.error("GET USER PROFILE ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to load user profile."
        });
    }
};


// =====================================================
// GET ALL USERS
// =====================================================

exports.getAllUsers = async (req, res) => {
    try {
        const myId = req.user._id;

        const page = Math.max(
            1,
            parseInt(req.query.page, 10) || 1
        );

        const limit = Math.min(
            50,
            Math.max(1, parseInt(req.query.limit, 10) || 20)
        );

        const skip = (page - 1) * limit;

        // Find users who blocked me
        const blockedMe = await User.distinct(
            "_id",
            { blockedUsers: myId }
        );

        const me = await User.findById(myId)
            .select("blockedUsers");

        if (!me) {
            return res.status(404).json({
                success: false,
                message: "Account not found."
            });
        }

        const excludedIds = [
            myId,
            ...(me.blockedUsers || []),
            ...blockedMe
        ];

        const filter = {
            _id: { $nin: excludedIds }
        };

        const [users, totalUsers] = await Promise.all([
            User.find(
                filter,
                "username avatar online lastSeen"
            )
            .sort({ username: 1 })
            .skip(skip)
            .limit(limit)
            .lean(),

            User.countDocuments(filter)
        ]);

        return res.json({
            success: true,
            users,
            pagination: {
                currentPage: page,
                totalPages: Math.ceil(totalUsers / limit),
                totalUsers,
                hasNextPage: page * limit < totalUsers,
                hasPreviousPage: page > 1
            }
        });

    } catch (err) {
        console.error("GET ALL USERS ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to load users."
        });
    }
};

// =====================================================
// SEARCH USERS
// =====================================================

exports.searchUsers = async (req, res) => {
    try {
        const myId = req.user._id;

        const keyword = String(
            req.params.keyword || ""
        ).trim();

        if (
            keyword.length < 2 ||
            keyword.length > 50
        ) {
            return res.status(400).json({
                success: false,
                message: "Search keyword must be between 2 and 50 characters."
            });
        }

        const safeKeyword = keyword.replace(
            /[.*+?^${}()|[\]\\]/g,
            "\\$&"
        );

        const [me, blockedMe] = await Promise.all([
            User.findById(myId).select("blockedUsers +contactPhoneHashes"),

            User.distinct(
                "_id",
                { blockedUsers: myId }
            )
        ]);

        if (!me) {
            return res.status(404).json({
                success: false,
                message: "Account not found."
            });
        }

        const excludedIds = [
            myId,
            ...(me.blockedUsers || []),
            ...blockedMe
        ];

        const page = Math.max(1, Math.min(10000, parseInt(req.query.page, 10) || 1));
        const limit = Math.min(30, Math.max(1, parseInt(req.query.limit, 10) || 20));
        const filter = {
            {
                _id: { $nin: excludedIds },

                username: {
                    $regex: safeKeyword,
                    $options: "i"
                }
            };
        const [users, totalUsers] = await Promise.all([
            User.find(filter, "username avatar bio following phoneNumber phoneNumberVerified")
                .sort({ username: 1 }).skip((page - 1) * limit).limit(limit).lean(),
            User.countDocuments(filter)
        ]);

        const searchableUsers = users.map(foundUser => ({
            _id: foundUser._id,
            username: foundUser.username,
            avatar: foundUser.avatar,
            bio: foundUser.bio,
            isFollowing: (me.following || []).some(
                name => String(name).toLowerCase() === String(foundUser.username).toLowerCase()
            ),
            canMessage: (foundUser.following || []).some(
                name => String(name).toLowerCase() === String(req.user.username).toLowerCase()
            ) || (!!foundUser.phoneNumber && foundUser.phoneNumberVerified === true && (me.contactPhoneHashes || []).includes(hashPhone(foundUser.phoneNumber))),
            accessReason: (!!foundUser.phoneNumber && foundUser.phoneNumberVerified === true && (me.contactPhoneHashes || []).includes(hashPhone(foundUser.phoneNumber)))
                ? "contact"
                : "follow"
        }));

        return res.json({
            success: true,
            users: searchableUsers,
            pagination: { currentPage: page, totalPages: Math.ceil(totalUsers / limit), totalUsers, hasNextPage: page * limit < totalUsers, hasPreviousPage: page > 1 }
        });

    } catch (err) {
        console.error("SEARCH USERS ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to search users."
        });
    }
};

// =====================================================
// BLOCK USER
// =====================================================

exports.blockUser = async (req, res) => {
    try {
        const targetId = req.params.userId;
        const myId = req.user._id;

        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        if (String(myId) === String(targetId)) {
            return res.status(400).json({
                success: false,
                message: "You cannot block yourself."
            });
        }

        const [me, target] = await Promise.all([
            User.findById(myId),
            User.findById(targetId)
        ]);

        if (!me || !target) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        if (target.role === "admin") {
            return res.status(403).json({
                success: false,
                message: "You cannot block an admin account."
            });
        }

        const alreadyBlocked = me.blockedUsers.some(
            id => String(id) === String(target._id)
        );

        if (alreadyBlocked) {
            return res.json({
                success: true,
                message: "User is already blocked."
            });
        }

        me.blockedUsers.push(target._id);

        // Remove both follow relationships
        me.following = me.following.filter(
            username => username !== target.username
        );

        target.followers = target.followers.filter(
            username => username !== me.username
        );

        target.following = target.following.filter(
            username => username !== me.username
        );

        me.followers = me.followers.filter(
            username => username !== target.username
        );

        await Promise.all([
            me.save(),
            target.save()
        ]);

        return res.json({
            success: true,
            message: "User blocked successfully."
        });

    } catch (err) {
        console.error("BLOCK USER ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to block user."
        });
    }
};


// =====================================================
// UNBLOCK USER
// =====================================================

exports.unblockUser = async (req, res) => {
    try {
        const targetId = req.params.userId;

        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid user ID."
            });
        }

        const me = await User.findById(req.user._id);

        if (!me) {
            return res.status(404).json({
                success: false,
                message: "Account not found."
            });
        }

        me.blockedUsers = me.blockedUsers.filter(
            id => String(id) !== String(targetId)
        );

        await me.save();

        return res.json({
            success: true,
            message: "User unblocked successfully."
        });

    } catch (err) {
        console.error("UNBLOCK USER ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to unblock user."
        });
    }
};


// =====================================================
// GET BLOCKED USERS
// =====================================================

exports.getBlockedUsers = async (req, res) => {
    try {
        const me = await User.findById(req.user._id)
            .populate(
                "blockedUsers",
                "username avatar bio"
            );

        if (!me) {
            return res.status(404).json({
                success: false,
                message: "Account not found."
            });
        }

        return res.json({
            success: true,
            users: me.blockedUsers
        });

    } catch (err) {
        console.error("GET BLOCKED USERS ERROR:", err);

        return res.status(500).json({
            success: false,
            message: "Failed to load blocked users."
        });
    }
};



exports.syncContacts = async (req,res) => {
 try {
  const list=req.body && req.body.phoneNumbers;
  if(!Array.isArray(list)||list.length>1000)return res.status(400).json({success:false,message:"Send up to 1,000 phone numbers."});
  const hashes=[...new Set(list.map(hashPhone).filter(Boolean))];
  const me=await User.findById(req.user._id);
  if(!me)return res.status(404).json({success:false,message:"Account not found."});
  me.contactPhoneHashes=hashes; await me.save();
  return res.json({success:true,synced:hashes.length});
 } catch(err){console.error("SYNC CONTACTS ERROR:",err);return res.status(500).json({success:false,message:"Could not sync contacts."});}
};

exports.getContactMatches = async (req,res) => {
 try {
  const me=await User.findById(req.user._id).select("+contactPhoneHashes blockedUsers");
  if(!me)return res.status(404).json({success:false,message:"Account not found."});
  const blockedMe=await User.distinct("_id",{blockedUsers:me._id});
  if(!me.contactPhoneHashes?.length)return res.json({success:true,users:[],synced:false});
  const excluded=[me._id,...(me.blockedUsers||[]),...blockedMe];
  // Match saved contacts even before phone verification is available.
  // Do not expose phone numbers in the response.
  const users=await User.find({_id:{$nin:excluded},phoneNumber:{$exists:true,$ne:""}}).select("username avatar online lastSeen phoneNumber phoneNumberVerified").lean();
  const matches=users.filter(x=>me.contactPhoneHashes.includes(hashPhone(x.phoneNumber))).map(x=>({
   username:x.username,
   avatar:x.avatar,
   online:x.online,
   lastSeen:x.lastSeen,
   phoneNumberVerified:x.phoneNumberVerified===true
  }));
  return res.json({success:true,users:matches,synced:true});
 } catch(err){console.error("CONTACT MATCH ERROR:",err);return res.status(500).json({success:false,message:"Could not find contacts."});}
};


// =====================================================
// ADD / UPDATE PHONE NUMBER (OTP VERIFICATION LATER)
// =====================================================
exports.updatePhoneNumber = async (req, res) => {
    try {
        const rawPhone = typeof req.body.phoneNumber === "string"
            ? req.body.phoneNumber.trim()
            : "";

        // Empty value removes the number from this account.
        if (rawPhone && !/^\+[1-9]\d{7,14}$/.test(rawPhone)) {
            return res.status(400).json({
                success: false,
                message: "Use international format, e.g. +2348012345678."
            });
        }

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ success: false, message: "Account not found." });
        }

        if (rawPhone) {
            const existing = await User.findOne({
                phoneNumber: rawPhone,
                _id: { $ne: user._id }
            }).select("_id");

            if (existing) {
                return res.status(409).json({
                    success: false,
                    message: "This phone number is already linked to another 2Chat account."
                });
            }

            user.phoneNumber = rawPhone;
        } else {
            user.phoneNumber = undefined;
        }

        // Adding or changing a number always resets its verification state.
        user.phoneNumberVerified = false;
        await user.save();

        return res.json({
            success: true,
            message: rawPhone
                ? "Phone number saved. Verification will be available later."
                : "Phone number removed from your account.",
            phoneNumber: user.phoneNumber || "",
            phoneNumberVerified: false
        });
    } catch (error) {
        console.error("UPDATE PHONE NUMBER ERROR:", error);
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This phone number is already in use."
            });
        }
        return res.status(500).json({
            success: false,
            message: "Unable to update phone number."
        });
    }
};


// =====================================================
// ACCOUNT INTERFACE LANGUAGE
// =====================================================
const SUPPORTED_INTERFACE_LANGUAGES = new Set(["en", "ha", "fr", "es", "ar"]);

exports.getInterfaceLanguage = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select("preferredLanguage").lean();
        if (!user) return res.status(404).json({ success: false, message: "Account not found." });
        return res.json({
            success: true,
            language: SUPPORTED_INTERFACE_LANGUAGES.has(user.preferredLanguage)
                ? user.preferredLanguage
                : null
        });
    } catch (error) {
        console.error("GET INTERFACE LANGUAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to load language preference." });
    }
};

exports.updateInterfaceLanguage = async (req, res) => {
    try {
        const language = typeof req.body.language === "string"
            ? req.body.language.trim().toLowerCase()
            : "";

        if (!SUPPORTED_INTERFACE_LANGUAGES.has(language)) {
            return res.status(400).json({
                success: false,
                message: "Choose a supported language: English, Hausa, French, Spanish or Arabic."
            });
        }

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { $set: { preferredLanguage: language } },
            { new: true, runValidators: true }
        ).select("preferredLanguage").lean();

        if (!user) return res.status(404).json({ success: false, message: "Account not found." });

        return res.json({ success: true, language: user.preferredLanguage });
    } catch (error) {
        console.error("UPDATE INTERFACE LANGUAGE ERROR:", error);
        return res.status(500).json({ success: false, message: "Unable to save language preference." });
    }
};
