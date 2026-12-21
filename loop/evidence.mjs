// Verify only the explicitly labelled original passages. Dialogues and costume
// notes are authored interpretations and deliberately outside this comparison.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {stories,homeScenes,poemGuests} from '../web/src/stories.js';

const digit='零一二三四五六七八九';
const chapterName=n=>'第'+(n<20?'':digit[Math.floor(n/10)])+'十'+(n%10?digit[n%10]:'')+'回';
const cache=new Map();
const sources={};
for (const [section,group] of Object.entries({stories,homeScenes,poemGuests})){
  for(const [id,data] of Object.entries(group)){
    const name=data.chapter ?? (section==='homeScenes'?'第十七回':null);
    const number=Array.from({length:90},(_,i)=>10+i).find(n=>chapterName(n)===name);
    const label=section+'.'+id;
    assert(number,label+' 缺少章节');
    const chapter='ch'+String(number).padStart(3,'0')+'.txt';
    if(!cache.has(chapter))cache.set(chapter,await readFile(new URL('../research/yuanwen/'+chapter,import.meta.url),'utf8'));
    const text=cache.get(chapter),index=text.indexOf(data.quote);
    assert(data.quote && index>=0,label+' 引文在 '+chapter+' 中未找到');
    sources[label]=chapter+'#L'+text.slice(0,index).split('\n').length;
  }
}
assert(Object.keys(stories).length>=10);
console.log('原文核验通过',Object.keys(sources).length,'处',sources);
