import { test } from 'node:test';
import assert from 'node:assert/strict';
import {codePointLength,setCodePointLimit} from '../../apps/gym-web/src/app/text-length.ts';

function feedback(value:string,max:number,min=0){
 let message='';
 setCodePointLimit({value,setCustomValidity:(text:string)=>{message=text;}} as HTMLInputElement,max,min);
 return message;
}
test('ordinary Unicode name counts characters consistently',()=>{
 assert.equal(codePointLength('A😀'.repeat(60)),120);
 assert.equal(feedback('😀'.repeat(120),120),'');
 assert.notEqual(feedback('😀'.repeat(121),120),'');
 assert.equal(feedback('A'.repeat(120),120),'');
});
test('ordinary password input length matches 15–128 code points',()=>{
 assert.equal(feedback('😀'.repeat(15),128,15),'');
 assert.equal(feedback('😀'.repeat(128),128,15),'');
 assert.notEqual(feedback('😀'.repeat(14),128,15),'');
 assert.notEqual(feedback('😀'.repeat(129),128,15),'');
 assert.equal(feedback('A'.repeat(15),128,15),'');
});
