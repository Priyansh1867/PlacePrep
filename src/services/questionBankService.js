import curated from '../data/curatedQuestionBank.json' with { type: 'json' };
import { getInterviewQuestions } from './storage.js';

export const QUESTION_SECTIONS = ['Technical', 'HR', 'Managerial', 'Aptitude', 'Coding'];

export function getQuestionSection(question) {
  if (QUESTION_SECTIONS.includes(question.section)) return question.section;
  const value = `${question.round || ''} ${question.category || ''}`.toLowerCase();
  if (/manager|leadership/.test(value)) return 'Managerial';
  if (/\bhr\b|behavior|behaviour/.test(value)) return 'HR';
  if (/aptitude|reasoning|quantitative/.test(value)) return 'Aptitude';
  if (/coding|programming|algorithm|data structure|\bdsa\b/.test(value)) return 'Coding';
  return 'Technical';
}

export function getQuestionBank(liveQuestions = []) {
  const merged = new Map();
  for (const question of [...curated, ...getInterviewQuestions(), ...liveQuestions]) {
    if (!question?.id || !question.question) continue;
    merged.set(question.id, { ...question, section: getQuestionSection(question) });
  }
  return [...merged.values()].sort((a, b) => (a.priorityRank ?? 2) - (b.priorityRank ?? 2) || String(a.id).localeCompare(String(b.id)));
}

export function filterQuestionBank(questions, { section = 'all', search = '', difficulty = 'all', priority = 'all', company = 'all' } = {}) {
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return questions.filter(question => {
    const searchable = [question.question, question.category, question.section, ...(question.skills || [])].join(' ').toLowerCase();
    return (section === 'all' || getQuestionSection(question) === section)
      && (difficulty === 'all' || question.difficulty === difficulty)
      && (priority === 'all' || question.priority === priority)
      && (company === 'all' || question.companyId === company)
      && terms.every(term => searchable.includes(term));
  });
}
