"use strict";
(function(root,factory){const api=factory();if(typeof module==="object"&&module.exports)module.exports=api;if(root)root.HiddenMindRotation=api;})(typeof globalThis!=="undefined"?globalThis:null,function(){
 const IDENTITY={x:0,y:0,z:0,w:1},h=Math.SQRT1_2;
 function normalize(q){const n=Math.hypot(q.x,q.y,q.z,q.w)||1;return{x:q.x/n,y:q.y/n,z:q.z/n,w:q.w/n};}
 function raw(a,b){return{x:a.w*b.x+a.x*b.w+a.y*b.z-a.z*b.y,y:a.w*b.y-a.x*b.z+a.y*b.w+a.z*b.x,z:a.w*b.z+a.x*b.y-a.y*b.x+a.z*b.w,w:a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z};}
 function multiply(a,b){return normalize(raw(a,b));}
 const D={up:{x:-h,y:0,z:0,w:h},down:{x:h,y:0,z:0,w:h},left:{x:0,y:h,z:0,w:h},right:{x:0,y:-h,z:0,w:h}};
 function rotate(q,d){return D[d]?multiply(D[d],q):normalize(q);}
 function toMatrix3d(q){q=normalize(q);const{x,y,z,w}=q,m11=1-2*(y*y+z*z),m12=2*(x*y-z*w),m13=2*(x*z+y*w),m21=2*(x*y+z*w),m22=1-2*(x*x+z*z),m23=2*(y*z-x*w),m31=2*(x*z-y*w),m32=2*(y*z+x*w),m33=1-2*(x*x+y*y);return "matrix3d("+[m11,m21,m31,0,m12,m22,m32,0,m13,m23,m33,0,0,0,0,1].map(n=>Math.abs(n)<1e-10?0:Number(n.toFixed(10))).join(",")+")";}
 function transformVector(q,v){q=normalize(q);const r=raw(raw(q,{x:v.x,y:v.y,z:v.z,w:0}),{x:-q.x,y:-q.y,z:-q.z,w:q.w});return{x:r.x,y:r.y,z:r.z};}
 return{IDENTITY,rotate,toMatrix3d,transformVector};
});
