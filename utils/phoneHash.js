const crypto = require("crypto");
function normalizePhone(value) {
 const raw=String(value||"").trim(); if(!raw)return "";
 const hasPlus=raw.startsWith("+"); const digits=raw.replace(/\\D/g,"");
 if(digits.length<7||digits.length>15)return "";
 return (hasPlus?"+":"")+digits;
}
function hashPhone(value) { const n=normalizePhone(value); return n?crypto.createHash("sha256").update(n).digest("hex"):""; }
module.exports={normalizePhone,hashPhone};
