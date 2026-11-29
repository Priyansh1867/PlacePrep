import React, { useState } from 'react';
import { Search, ArrowRight, ChevronLeft, ChevronRight, BookOpen } from 'lucide-react';
import { QUESTION_SECTIONS, filterQuestionBank, getQuestionSection } from '../services/questionBankService';

const PAGE_SIZE = 12;
export default function QuestionBankBrowser({ questions, onSelectQuestion, onOpenPractice }) {
  const [section, setSection] = useState('all');
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState('all');
  const [priority, setPriority] = useState('all');
  const [page, setPage] = useState(1);
  const filtered = filterQuestionBank(questions, { section, search, difficulty, priority });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const activePage = Math.min(page, pageCount);
  const update = (setter, value) => { setter(value); setPage(1); };
  return (
    <section className="space-y-5" aria-label="Interview Question Bank">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600"><BookOpen size={16} />Interview preparation</div><h3 className="text-2xl font-bold text-slate-900">Question Bank</h3><p className="mt-1 text-sm text-slate-500">250 curated questions with answer guidance across five interview and assessment sections.</p></div>
          <button onClick={onOpenPractice} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Practice mode <ArrowRight size={16} /></button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {QUESTION_SECTIONS.map(name => <button key={name} onClick={() => update(setSection, section === name ? 'all' : name)} aria-pressed={section === name} className={`rounded-xl border p-3 text-left transition ${section === name ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 hover:border-indigo-300'}`}><span className="block text-xs font-semibold text-slate-600">{name}</span><span className="mt-1 block text-xl font-bold text-slate-900">{questions.filter(q => getQuestionSection(q) === name).length}</span><span className="text-[11px] text-slate-500">questions</span></button>)}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">Essential and High priority are editorial preparation priorities, not measured ask rates. Original practice content; no claim that a company asked these exact questions.</p>
      </header>
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Question section">
          {['all', ...QUESTION_SECTIONS].map(name => <button key={name} aria-pressed={section === name} onClick={() => update(setSection, name)} className={`rounded-lg px-3 py-2 text-xs font-bold ${section === name ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{name === 'all' ? 'All sections' : name}</button>)}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1"><Search size={17} className="pointer-events-none absolute left-3 top-3 text-slate-400" /><input aria-label="Search Question Bank" value={search} onChange={e => update(setSearch, e.target.value)} placeholder="Search questions, topics, or skills..." className="h-10 w-full rounded-xl border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-indigo-500" /></div>
          <select aria-label="Question difficulty" value={difficulty} onChange={e => update(setDifficulty, e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm"><option value="all">All difficulties</option>{['Easy','Medium','Hard'].map(value => <option key={value}>{value}</option>)}</select>
          <select aria-label="Preparation priority" value={priority} onChange={e => update(setPriority, e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm"><option value="all">All priorities</option><option>Essential</option><option>High priority</option></select>
        </div>
      </div>
      <p className="text-xs text-slate-500" aria-live="polite">{filtered.length} matching questions · {section === 'all' ? 'All sections' : section}</p>
      {filtered.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><p className="font-semibold text-slate-700">No questions match these filters.</p><button onClick={() => {setSection('all');setSearch('');setDifficulty('all');setPriority('all');setPage(1);}} className="mt-3 text-sm font-semibold text-indigo-600">Clear filters</button></div> : <div className="grid gap-4 md:grid-cols-2">{filtered.slice((activePage-1)*PAGE_SIZE, activePage*PAGE_SIZE).map(q => <button key={q.id} onClick={() => onSelectQuestion?.(q)} className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:border-indigo-400 hover:shadow-md focus-visible:outline-indigo-600"><div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold"><span className="rounded-md bg-indigo-50 px-2 py-1 text-indigo-700">{getQuestionSection(q)}</span><span className="rounded-md bg-slate-100 px-2 py-1 text-slate-600">{q.difficulty || 'Unrated'}</span><span className="ml-auto text-amber-700">{q.priority || 'Additional practice'}</span></div><span className="text-xs text-slate-500">{q.category}</span><h4 className="mt-1 flex-1 text-sm font-semibold leading-relaxed text-slate-900 group-hover:text-indigo-700">{q.question}</h4><span className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-semibold text-indigo-600">View question &amp; answer<ArrowRight size={15} /></span></button>)}</div>}
      {filtered.length > 0 && <nav aria-label="Question Bank pages" className="flex items-center justify-between gap-3"><button disabled={activePage===1} onClick={() => setPage(activePage-1)} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-40"><ChevronLeft size={16} />Previous</button><span className="text-xs text-slate-500">Page {activePage} of {pageCount}</span><button disabled={activePage===pageCount} onClick={() => setPage(activePage+1)} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm disabled:opacity-40">Next<ChevronRight size={16} /></button></nav>}
    </section>
  );
}
