import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getQuestionBank } from '../services/questionBankService.js';
import { interviewPool, selectInterviewQuestions, validateInterviewEvaluation, summarizeInterview } from '../services/mockInterviewService.js';
const values = new Map();
globalThis.localStorage = { getItem:key=>values.get(key)??null, setItem:(key,value)=>values.set(key,String(value)) };
const bank = getQuestionBank();

test('each mock round uses only its own 50 Question Bank questions', () => {
  for (const [round,section] of [['technical','Technical'],['hr','HR'],['managerial','Managerial']]) {
    assert.equal(interviewPool(bank,round).length,50);
    const picked=selectInterviewQuestions(bank,{round,count:10,random:()=>0.5});
    assert.equal(picked.length,10);
    assert.equal(new Set(picked.map(q=>q.id)).size,10);
    assert.ok(picked.every(q=>q.section===section && bank.some(source=>source.id===q.id)));
  }
  assert.deepEqual(interviewPool(bank,'coding'),[]);
});
test('unseen questions are selected before repeats and small pools do not leak other rounds', () => {
  const pool=interviewPool(bank,'technical');
  const seenIds=pool.slice(0,45).map(q=>q.id);
  const picked=selectInterviewQuestions(bank,{round:'technical',count:5,seenIds,random:()=>0.3});
  assert.ok(picked.every(q=>!seenIds.includes(q.id)));
  const hard=selectInterviewQuestions(bank,{round:'hr',difficulty:'Hard',count:10,random:()=>0.5});
  assert.equal(hard.length,7);
  assert.ok(hard.every(q=>q.section==='HR' && q.difficulty==='Hard'));
});
test('invalid model feedback is rejected instead of turning into a score', () => {
  const valid={correctness:30,clarity:60,structure:60,feedback:'Add supporting evidence.',strengths:[],improvements:['Give an example.']};
  assert.equal(validateInterviewEvaluation(valid).overall,50);
  for (const value of [null,{}, {...valid,correctness:101},{...valid,clarity:'80'},{...valid,structure:3.5},{...valid,feedback:''},{...valid,improvements:[7]}]) assert.throws(()=>validateInterviewEvaluation(value));
});
test('unscored and skipped responses do not become fake zero scores', () => {
  assert.equal(summarizeInterview([]).overall,null);
  const review={questionId:'a',answer:'A response',evaluation:null,skipped:false};
  const skip={questionId:'b',answer:'',evaluation:null,skipped:true};
  assert.deepEqual(summarizeInterview([review,skip]),{answered:1,skipped:1,evaluated:0,overall:null,correctness:null,clarity:null,structure:null});
  const evaluated={...review,evaluation:{overall:75,correctness:80,clarity:70,structure:75}};
  assert.equal(summarizeInterview([review,skip,evaluated]).overall,75);
  assert.equal(summarizeInterview([review,skip,evaluated]).evaluated,1);
});
