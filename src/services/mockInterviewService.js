import { getQuestionSection } from './questionBankService.js';
import { request } from './api.js';

export const INTERVIEW_ROUNDS = [
  { id: 'technical', section: 'Technical', title: 'Technical', description: 'Core CS, databases, networks & engineering decisions' },
  { id: 'hr', section: 'HR', title: 'HR & Behavioral', description: 'Your story, motivation, teamwork & communication' },
  { id: 'managerial', section: 'Managerial', title: 'Managerial', description: 'Priorities, leadership, delivery & situational judgment' }
];
export function interviewPool(bank, round, difficulty = 'all') {
  const section = INTERVIEW_ROUNDS.find(item => item.id === round)?.section;
  if (!section) return [];
  return bank.filter(q => getQuestionSection(q) === section && (difficulty === 'all' || q.difficulty === difficulty));
}
export function selectInterviewQuestions(bank, { round, difficulty = 'all', count = 5, seenIds = [], random = Math.random }) {
  const pool = interviewPool(bank, round, difficulty);
  const shuffle = list => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const seen = new Set(seenIds);
  return [...shuffle(pool.filter(q => !seen.has(q.id))), ...shuffle(pool.filter(q => seen.has(q.id)))].slice(0, Math.max(0, count));
}
export function validateInterviewEvaluation(value) {
  if (!value || typeof value !== 'object') throw new Error('AI feedback was not in the expected format.');
  for (const key of ['correctness', 'clarity', 'structure']) {
    if (!Number.isInteger(value[key]) || value[key] < 0 || value[key] > 100) throw new Error('AI returned an invalid rubric score.');
  }
  if (typeof value.feedback !== 'string' || !value.feedback.trim() || !['strengths','improvements'].every(key => Array.isArray(value[key]) && value[key].every(item => typeof item === 'string'))) throw new Error('AI feedback was incomplete.');
  return { ...value, overall: Math.round((value.correctness + value.clarity + value.structure) / 3) };
}
export async function evaluateInterviewAnswer(question, answer) {
  const result = await request('/ai/interview/evaluate', {
    method: 'POST', timeout: 60000,
    body: JSON.stringify({ question: question.question, referenceAnswer: question.suggestedAnswer || question.approach || '', round: getQuestionSection(question).toLowerCase(), answer })
  });
  return validateInterviewEvaluation(result);
}
export function summarizeInterview(responses) {
  const assessed = responses.filter(response => response.evaluation);
  const average = key => assessed.length ? Math.round(assessed.reduce((sum, row) => sum + row.evaluation[key], 0) / assessed.length) : null;
  return { answered: responses.filter(row => !row.skipped).length, skipped: responses.filter(row => row.skipped).length, evaluated: assessed.length, overall: average('overall'), correctness: average('correctness'), clarity: average('clarity'), structure: average('structure') };
}
