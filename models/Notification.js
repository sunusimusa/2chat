const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema({

receiver:{
type:String,
required:true
},

sender:{
type:String,
required:true
},

type:{
type:String,
enum:[
"like",
"comment",
"reply",
"follow",
"message",
"missed_call",
"page_post",
"page_follow",
"page_like",
"page_comment"
],
required:true
},

postId:{
type:mongoose.Schema.Types.ObjectId,
ref:"Post",
default:null
},

pageId:{ type:mongoose.Schema.Types.ObjectId, ref:"Page", default:null },
pageUsername:{ type:String, default:"", trim:true, maxlength:30 },
pagePostId:{ type:mongoose.Schema.Types.ObjectId, ref:"PagePost", default:null },

commentId:{
type:mongoose.Schema.Types.ObjectId,
default:null
},

text:{
type:String,
default:""
},

read:{
type:Boolean,
default:false
}

},{
timestamps:true
});

module.exports =
mongoose.model(
"Notification",
notificationSchema
);
