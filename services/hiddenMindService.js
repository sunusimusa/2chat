"use strict";
const crypto=require("node:crypto");
const MAX_VAULTS=30;
function randomInt(min,max){return crypto.randomInt(min,max+1);}
function shuffle(items){const result=[...items];for(let i=result.length-1;i>0;i--){const j=randomInt(0,i);[result[i],result[j]]=[result[j],result[i]];}return result;}
function makePuzzle(box){
 let a,b,c,d,e,answer,expression;
 if(box<=2){a=randomInt(7,18);b=randomInt(3,12);expression=a+" + "+b;answer=a+b;}
 else if(box<=6){a=randomInt(12,35);b=randomInt(3,12);if(box%2){expression=a+" × "+b;answer=a*b;}else{a=b*randomInt(4,15);expression=a+" ÷ "+b;answer=a/b;}}
 else if(box<=12){a=randomInt(12,45);b=randomInt(6,24);c=randomInt(8,60);if(box%2){expression="("+a+" × "+b+") + "+c;answer=a*b+c;}else{expression="("+a+" × "+b+") − "+c;answer=a*b-c;}}
 else if(box<=18){a=randomInt(15,55);b=randomInt(8,35);c=randomInt(3,12);d=randomInt(5,40);if(box%2){expression="("+a+" + "+b+") × "+c+" − "+d;answer=(a+b)*c-d;}else{expression="("+a+" × "+b+") ÷ "+c+" + "+d; a=c*randomInt(5,24);expression="("+a+" × "+b+") ÷ "+c+" + "+d;answer=(a*b)/c+d;}}
 else if(box<=24){a=randomInt(12,45);b=randomInt(8,30);c=randomInt(6,24);d=randomInt(5,20);e=randomInt(4,35);expression="("+a+" × "+b+") + ("+c+" × "+d+") − "+e;answer=a*b+c*d-e;}
 else{c=randomInt(3,12);const quotient=randomInt(12,35);a=c*quotient;b=randomInt(9,30);d=randomInt(4,15);e=randomInt(5,40);expression="(("+a+" × "+b+") ÷ "+c+") + "+d+" − "+e;answer=quotient*b+d-e;}
 return{a,b,expression,answer};
}
function makeChoices(answer){const candidates=new Set();for(const offset of [2,5,9,13,17,23,29]){candidates.add(answer+offset);candidates.add(Math.max(0,answer-offset));}return shuffle([answer,...shuffle([...candidates]).slice(0,3)]);}
function createChallenge(box){const puzzle=makePuzzle(box);return{id:crypto.randomUUID(),box,faceNumber:puzzle.a,lockNumber:puzzle.b,expression:puzzle.expression,answer:puzzle.answer,choices:box<=6?makeChoices(puzzle.answer):[],requiresTypedAnswer:box>6,rotationSequence:[],clues:[],issuedAt:new Date()};}
function publicChallenge(challenge){return{id:challenge.id,box:challenge.box,expression:challenge.expression,choices:challenge.box<=6?[...(challenge.choices||[])]:[],requiresTypedAnswer:challenge.box>6};}
module.exports={MAX_VAULTS,createChallenge,publicChallenge,makeChoices};