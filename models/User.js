const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {

    // =========================================
    // BASIC USER INFORMATION
    // =========================================

    // One-time eligibility marker for the post-rollout welcome coin bonus.
    // Existing accounts remain ineligible; registration sets this to true.
    welcomeBonusEligible: { type: Boolean, default: false, select: false },

    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      index: true
    },

    firstName: {
      type: String,
      trim: true,
      maxlength: 50,
      default: ""
    },

    lastName: {
      type: String,
      trim: true,
      maxlength: 50,
      default: ""
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      index: true
    },

    // User-selected interface language. Existing accounts default to English.
    preferredLanguage: {
      type: String,
      enum: ["en", "ha", "fr", "es", "ar"],
      default: null,
      trim: true
    },

    
    // =========================================
    // EMAIL VERIFICATION / OTP
    // =========================================

    emailVerified: {
      type: Boolean,
      default: true
    },

    emailOtpHash: {
      type: String,
      default: null,
      select: false
    },

    emailOtpExpires: {
      type: Date,
      default: null,
      select: false
    },

    emailOtpAttempts: {
      type: Number,
      default: 0,
      select: false
    },

    emailOtpLastSentAt: {
      type: Date,
      default: null,
      select: false
    },
    

    // =========================================
// PHONE NUMBER
// =========================================

phoneNumber: {
  type: String,
  trim: true,
  unique: true,
  sparse: true
},

phoneNumberVerified: {
  type: Boolean,
  default: false,
  index: true
},

contactPhoneHashes: { type: [String], default: [], select: false },

// =========================================
// DATE OF BIRTH
// =========================================

dateOfBirth: {
  type: Date,
  default: null
},

// =========================================
// ACCOUNT AGE CATEGORY
// =========================================

accountType: {
  type: String,
  enum: ["teen", "adult"],
  default: null
},

      password: {
      type: String,
      required: true,
      select: false
    },

    // Optional recovery fields; legacy accounts remain unchanged.
    recoveryKeyHash: { type:String, default:null, select:false },
    recoveryBackupCodeHashes: { type:[String], default:[], select:false },
    recoveryCredentialsCreatedAt: { type:Date, default:null, select:false },
    tokenVersion: { type:Number, default:0, min:0, select:false },

    // =========================================
    // ACCOUNT DELETION
    // =========================================

    deletionRequestedAt: {
      type: Date,
      default: null,
      index: true
    },

    deletionScheduledFor: {
      type: Date,
      default: null,
      index: true
    },

    deletionAttempts: {
      type: Number,
      default: 0,
      min: 0
    },

    deletionLastAttemptAt: {
      type: Date,
      default: null
    },

    // =========================================
    // OWNED 2CHAT PAGES
    // =========================================
    // Atomic counter used by Page creation to enforce the five-Page cap.
    pagesOwnedCount: {
      type: Number,
      min: 0,
      default: 0,
      select: true
    },

    // =========================================
    // ACCOUNT ROLE
    // =========================================

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      index: true
    },


    
// =========================================
// ACCOUNT SUSPENSION / MODERATION
// =========================================

isSuspended: {
    type: Boolean,
    default: false,
    index: true
},

suspensionReason: {
    type: String,
    default: "",
    maxlength: 1000
},

suspendedUntil: {
    type: Date,
    default: null
},

suspendedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
},

moderationWarnings: [{
    reason: {
        type: String,
        required: true,
        maxlength: 1000
    },
    reportId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Report",
        default: null
    },
    issuedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    acknowledgedAt: {
        type: Date,
        default: null
    }
}],
    
    // =========================================
    // VERIFIED BADGE (SEPARATE FROM CREATOR BADGE)
    // =========================================

    verifiedBadgeStatus: {
      type: String,
      enum: ["not_applied", "pending", "approved", "rejected"],
      default: "not_applied",
      index: true
    },

    verifiedBadgeExpiresAt: {
      type: Date,
      default: null,
      index: true
    },


    // =========================================
    // CREATOR SYSTEM
    // =========================================

    isCreator: {
      type: Boolean,
      default: false,
      index: true
    },

    creatorBadge: {
      type: String,
      default: "🥉 Bronze Creator"
    },

    favoriteCategories: {
      type: [String],
      default: []
    },


    // =========================================
    // PROFILE
    // =========================================

    avatar: {
      type: String,
      default: "/images/default.png"
    },

    cover: {
      type: String,
      default: "/images/default-cover.jpg"
    },

    bio: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    },


    // =========================================
    // REFERRAL ATTRIBUTION
    // =========================================

    referralCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
      index: true
    },

    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },

    // =========================================
    // ONLINE STATUS
    // =========================================

    online: {
      type: Boolean,
      default: false
    },

    lastSeen: {
      type: Date,
      default: Date.now
    },


    // =========================================
    // FRIENDS
    // =========================================

    friends: {
      type: [String],
      default: []
    },


    // =========================================
    // FOLLOW SYSTEM
    // =========================================

    followers: {
      type: [String],
      default: []
    },

    following: {
      type: [String],
      default: []
    },

    fcmTokens: {
    type: [String],
    default: [],
    select: false
  },

    notificationsEnabled: {
    type: Boolean,
    default: true
  },

    // =========================================
    // SAVED SHORT VIDEOS
    // =========================================

    savedVideos: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ShortVideo"
      }
    ],


    // =========================================
    // BLOCKED USERS
    // =========================================

blockedUsers: {
    type: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    }],
    default: []
      }

  },

  {
    timestamps: true
  }
);


// =========================================
// INDEXES
// =========================================

userSchema.index({
  isCreator: 1
});


// =========================================
// EXPORT
// =========================================

module.exports = mongoose.model(
  "User",
  userSchema
);
