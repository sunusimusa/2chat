"use strict";
const crypto=require("node:crypto");
const MAX_VAULTS=30;
function randomInt(min,max){return crypto.randomInt(min,max+1);}
function shuffle(items){const result=[...items];for(let i=result.length-1;i>0;i--){const j=randomInt(0,i);[result[i],result[j]]=[result[j],result[i]];}return result;}
function makePuzzle(box){
 let a,b,c,d,answer,expression;
 if(box<=2){a=randomInt(2,9+box);b=randomInt(1,8+box);if(box===2&&a<b)[a,b]=[b,a];expression=box===1?a+" + "+b:a+" − "+b;answer=box===1?a+b:a-b;}
 else if(box<=6){a=randomInt(10,35+box*3);b=randomInt(2,12+box);const subtract=box>=5;if(subtract&&a<b)[a,b]=[b,a];expression=a+(subtract?" − ":" + ")+b;answer=subtract?a-b:a+b;}
 else if(box<=12){a=randomInt(11,39);b=randomInt(12,28);const op=box%2?"×":"+";expression=a+" "+op+" "+b;answer=op==="×"?a*b:a+b;}
 else if(box<=18){a=randomInt(12,35);b=randomInt(3,12);c=randomInt(8,45);expression="("+a+" × "+b+") + "+c;answer=a*b+c;}
 else if(box<=24){a=randomInt(14,45);b=randomInt(4,15);c=randomInt(3,12);expression="("+a+" × "+b+") − "+c;answer=a*b-c;}
 else{b=randomInt(3,12);c=randomInt(4,18);a=b*randomInt(8,24);d=randomInt(5,25);expression="("+a+" ÷ "+b+") × "+c+" − "+d;answer=(a/b)*c-d;}
 return{a,b,expression,answer};
}
function makeChoices(answer,box){const offsets=box<=6?[1,2,3,4]:box<=18?[2,5,7,9]:[3,7,11,13];const candidates=new Set([answer]);for(const offset of offsets){candidates.add(answer+offset);candidates.add(Math.max(0,answer-offset));}while(candidates.size<4)candidates.add(answer+randomInt(1,25));return shuffle([...candidates].slice(0,4));}
function createChallenge(box){const puzzle=makePuzzle(box);return{id:crypto.randomUUID(),box,faceNumber:puzzle.a,lockNumber:puzzle.b,expression:puzzle.expression,answer:puzzle.answer,choices:makeChoices(puzzle.answer,box),rotationSequence:[],clues:[],issuedAt:new Date()};}
function publicChallenge(challenge){return{id:challenge.id,box:challenge.box,expression:challenge.expression,choices:[...(challenge.choices||[]) ]};}
module.exports={MAX_VAULTS,createChallenge,publicChallenge,makeChoices};