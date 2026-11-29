import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getQuestionBank, filterQuestionBank, QUESTION_SECTIONS } from '../services/questionBankService.js';
import { addInterviewQuestion } from '../services/storage.js';
const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };

test('curated library has 50 unique, answered questions in every requested section', () => {
  const bank = getQuestionBank();
  assert.equal(bank.length, 250);
  assert.equal(new Set(bank.map(q => q.id)).size, 250);
  assert.equal(new Set(bank.map(q => q.question.toLowerCase())).size, 250);
  for (const section of QUESTION_SECTIONS) assert.equal(filterQuestionBank(bank, { section }).length, 50, section);
  for (const q of bank) {
    assert.ok(q.suggestedAnswer.trim().length > 30, q.id);
    assert.ok(q.approach && q.followUps.length && q.sourceReferences[0].url.startsWith('https://'), q.id);
    assert.ok(['Essential', 'High priority'].includes(q.priority));
    assert.equal(q.frequencyScore, undefined);
    assert.equal(q.timesReported, undefined);
  }
});

test('all coding problems include examples, complexity, and at least three edge cases', () => {
  for (const q of filterQuestionBank(getQuestionBank(), { section: 'Coding' })) {
    assert.ok(q.example.includes('→'), q.id);
    assert.match(q.complexity, /O\(/, q.id);
    assert.ok(q.edgeCases.length >= 3, q.id);
  }
});

test('section, difficulty, priority, company, and multi-word search combine without leaking unrelated results', () => {
  const result = filterQuestionBank(getQuestionBank(), { section: 'Technical', difficulty: 'Easy', priority: 'Essential', company: 'general', search: 'primary keys' });
  assert.equal(result.length, 1);
  assert.match(result[0].question, /primary keys/);
  assert.deepEqual(filterQuestionBank(getQuestionBank(), { section: 'HR', search: 'Dijkstra' }), []);
  assert.deepEqual(filterQuestionBank(getQuestionBank(), { company: 'not-a-real-company' }), []);
});

test('a backend refresh preserves curated content and custom questions without duplicate ids', () => {
  values.clear();
  const local = { id: 'custom-test', question: 'Local question', category: 'Behavioral', round: 'hr' };
  addInterviewQuestion(local);
  const bank = getQuestionBank([{ ...local, question: 'Updated server question' }, { id: 'server-test', question: 'Server question', category: 'SQL', round: 'technical' }]);
  assert.equal(bank.length, 252);
  assert.equal(bank.find(q => q.id === 'custom-test').question, 'Updated server question');
  assert.equal(bank.find(q => q.id === 'custom-test').section, 'HR');
  assert.equal(bank.find(q => q.id === 'server-test').section, 'Technical');
  assert.equal(getQuestionBank([]).filter(q => q.contentType === 'Curated practice').length, 250);
  values.clear();
});

test('aptitude worked examples agree with representative independent calculations', () => {
  const aptitude = filterQuestionBank(getQuestionBank(), { section: 'Aptitude' });
  const find = text => aptitude.find(q => q.question.includes(text)).suggestedAnswer;
  assert.match(find('salary'), new RegExp((40000 * 1.15).toLocaleString('en-US')));
  assert.match(find('successive discounts'), new RegExp((2000 * 0.9 * 0.95).toLocaleString('en-US')));
  assert.equal(52 * 51 / (4 * 3), 221);
  assert.match(find('both are aces'), /1\/221/);
  assert.match(find('3:30'), /75 degrees/);
});


test('merged practice normalization preserves curated category and solution metadata', async () => {
  const { normalizeQuestionBankItem } = await import('../services/questionBankService.js');
  const bank = getQuestionBank();
  for (const section of ['HR', 'Managerial', 'Aptitude', 'Coding']) {
    const original = bank.find(q => q.section === section);
    const normalized = normalizeQuestionBankItem(original);
    assert.equal(normalized.section, section);
    assert.equal(normalized.explanation, original.suggestedAnswer);
    assert.equal(normalized.frequencyScore, null);
    assert.equal(normalized.type, { HR: 'HR', Managerial: 'MANAGERIAL', Aptitude: 'APTITUDE', Coding: 'CODING' }[section]);
    if (section === 'Aptitude') assert.equal(normalized.options, null);
    if (section === 'Coding') assert.equal(normalized.example, original.example);
  }
});
