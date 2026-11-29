import { getQuestionBank, getQuestionSection, filterQuestionBank, QUESTION_SECTIONS } from '../services/questionBankService';
import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Star,
  CheckCircle2,
  RotateCcw,
  Eye,
  EyeOff,
  Sparkles,
  Code2,
  HelpCircle,
  Flame,
  Lightbulb,
  Check,
  Copy,
} from 'lucide-react';
import {
  getPracticedQuestions,
  togglePracticedQuestion,
  getSavedQuestions,
  toggleSavedQuestion,
  getRevisionList,
  toggleRevisionQuestion,
  getCompanies,
  getCurrentUser
} from '../services/storage';
import { UserApi, QuestionApi } from '../services/api';

export default function QuestionPrepPage({
  initialQuestion,
  roundType,
  companyId,
  onBack,
  onNavigateToMock
}) {
  const [allQuestions, setAllQuestions] = useState(() => getQuestionBank(initialQuestion ? [initialQuestion] : []));
  const [filterCompany, setFilterCompany] = useState(initialQuestion ? 'all' : (companyId || 'all'));
  const [filterCategory, setFilterCategory] = useState(initialQuestion ? getQuestionSection(initialQuestion) : (QUESTION_SECTIONS.find(section => section.toLowerCase() === roundType) || 'all'));
  const [search, setSearch] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [currentIndex, setCurrentIndex] = useState(() => initialQuestion ? Math.max(0, allQuestions.filter(q => getQuestionSection(q) === getQuestionSection(initialQuestion)).findIndex(q => q.id === initialQuestion.id)) : 0);

  useEffect(() => {
    let active = true;
    QuestionApi.getAll().then(live => {
      if (active && Array.isArray(live)) setAllQuestions(getQuestionBank([...live, ...(initialQuestion ? [initialQuestion] : [])]));
    }).catch(() => {});
    return () => { active = false; };
  }, [initialQuestion]);

  const activePool = filterQuestionBank(allQuestions, { section: filterCategory, company: filterCompany, search, difficulty: filterDifficulty, priority: filterPriority });
  const [revealedQuestionId, setRevealedQuestionId] = useState(null);
  const [copiedQuestionId, setCopiedQuestionId] = useState(null);

  const currentQ = activePool[currentIndex] || activePool[0];

  const [, refreshActivity] = useState(0);
  const isPracticed = getPracticedQuestions().includes(currentQ?.id);
  const isSaved = getSavedQuestions().includes(currentQ?.id);
  const isRevision = getRevisionList().includes(currentQ?.id);
  const showAnswer = !!currentQ && revealedQuestionId === currentQ.id;
  const copiedCode = !!currentQ && copiedQuestionId === currentQ.id;

  const handleNext = () => {
    if (currentIndex < activePool.length - 1) {
      setCurrentIndex(currentIndex + 1);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    }
  };

  const handleTogglePractice = () => {
    togglePracticedQuestion(currentQ.id);
    refreshActivity(value => value + 1);
    const user = getCurrentUser();
    if (user && currentQ?.id) {
      UserApi.togglePracticedQuestion(currentQ.id).catch(() => {});
    }
  };

  const handleToggleSave = () => {
    toggleSavedQuestion(currentQ.id);
    refreshActivity(value => value + 1);
    const user = getCurrentUser();
    if (user && currentQ?.id) {
      UserApi.toggleSavedQuestion(currentQ.id).catch(() => {});
    }
  };

  const handleToggleRevision = () => {
    toggleRevisionQuestion(currentQ.id);
    refreshActivity(value => value + 1);
    const user = getCurrentUser();
    if (user && currentQ?.id) {
      UserApi.toggleRevisionQuestion(currentQ.id).catch(() => {});
    }
  };

  const handleCopyAnswer = () => {
    navigator.clipboard.writeText(currentQ.suggestedAnswer || '');
    setCopiedQuestionId(currentQ.id);
    setTimeout(() => setCopiedQuestionId(null), 2000);
  };

  const companies = getCompanies();
  const currentCompany = companies.find(c => c.id === currentQ?.companyId);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-in fade-in duration-150">

      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-indigo-600 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back to Hub</span>
        </button>

        {/* Question Counter & Controls */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <span className="text-xs font-semibold text-slate-500">
            Question <span className="text-slate-900 font-semibold">{currentQ ? currentIndex + 1 : 0}</span> of <span className="font-bold">{activePool.length}</span>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handlePrev}
              disabled={!currentQ || currentIndex === 0}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Previous Question"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleNext}
              disabled={!currentQ || currentIndex >= activePool.length - 1}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Next Question"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Question Card */}
      {/* COMPANY & CATEGORY FILTER HUBS */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <h1 className="text-xl font-bold text-slate-900">Interview Question Bank</h1>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input aria-label="Search practice questions" value={search} onChange={e => {setSearch(e.target.value);setCurrentIndex(0);}} placeholder="Search questions, topics, or skills..." className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-sm" />
          <select aria-label="Difficulty" value={filterDifficulty} onChange={e => {setFilterDifficulty(e.target.value);setCurrentIndex(0);}} className="rounded-xl border border-slate-200 px-3 py-2 text-sm"><option value="all">All difficulties</option>{['Easy','Medium','Hard'].map(value => <option key={value}>{value}</option>)}</select>
          <select aria-label="Priority" value={filterPriority} onChange={e => {setFilterPriority(e.target.value);setCurrentIndex(0);}} className="rounded-xl border border-slate-200 px-3 py-2 text-sm"><option value="all">All priorities</option><option>Essential</option><option>High priority</option></select>
        </div>
        {/* Company Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1.5 shrink-0">Company:</span>
          {[{ id: 'all', name: 'All companies' }, { id: 'general', name: 'General interview practice' }, ...getCompanies()].map(c => (
            <button
              key={c.id}
              onClick={() => {
                setFilterCompany(c.id);
                setCurrentIndex(0);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterCompany === c.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs border-t border-slate-100 pt-2.5">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1.5 shrink-0">Topic:</span>
          {['all', ...QUESTION_SECTIONS].map(cat => (
            <button
              key={cat}
              onClick={() => {
                setFilterCategory(cat);
                setCurrentIndex(0);
              }}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                filterCategory === cat
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              {cat === 'all' ? 'All sections' : `${cat} (${allQuestions.filter(q => getQuestionSection(q) === cat).length})`}
            </button>
          ))}
          <span className="text-[11px] text-slate-400 font-medium ml-auto hidden sm:inline shrink-0">
            {activePool.length} Questions Available
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-slate-500">Original practice questions selected around common interview topics. Essential and High priority indicate editorial preparation value, not measured ask rates.</p>
      {currentQ ? (
      <div className="bg-white surface-card overflow-hidden">

        {/* Card Header */}
        <div className="p-6 sm:p-8 bg-slate-50/70 border-b border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">

            {/* Badges */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-lg bg-indigo-100 text-indigo-800 font-semibold uppercase tracking-wide">
                {currentCompany?.name || (currentQ.companyId === 'general' ? 'General interview practice' : currentQ.companyId)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-800 font-bold uppercase">
                {currentQ.round} Round
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold">
                {currentQ.category}
              </span>
              <span className={`px-2.5 py-1 rounded-lg font-bold ${
                currentQ.difficulty === 'Easy' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                currentQ.difficulty === 'Medium' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                'bg-rose-50 text-rose-700 border border-rose-200'
              }`}>
                {currentQ.difficulty} Difficulty
              </span>
            </div>

            {/* Historical Frequency */}
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                {currentQ.priority || 'Additional practice'}
              </span>
            </div>
          </div>

          {/* Question Text */}
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight leading-snug">
            {currentQ.question}
          </h1>

          {/* Skills / Topics */}
          {currentQ.skills && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 font-semibold mr-1">Skills:</span>
              {currentQ.skills.map((skill, i) => (
                <span
                  key={i}
                  className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 text-[11px] font-medium"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Controls Bar */}
        <div className="px-6 sm:px-8 py-3.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">

          <div className="flex flex-wrap items-center gap-2">
            {/* Mark as Practiced */}
            <button
              onClick={handleTogglePractice}
              className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                isPracticed
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isPracticed ? 'Practiced ✓' : 'Mark as Practiced'}</span>
            </button>

            {/* Star / Bookmark */}
            <button
              onClick={handleToggleSave}
              className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                isSaved
                  ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-xs'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-amber-300'
              }`}
              title="Star and bookmark this question"
            >
              <Star className={`w-4 h-4 ${isSaved ? 'fill-amber-500 text-amber-500' : 'text-slate-400'}`} />
              <span>{isSaved ? 'Starred ★' : 'Star / Bookmark'}</span>
            </button>

            {/* Save for Revision */}
            <button
              onClick={handleToggleRevision}
              className={`px-3.5 py-2 rounded-lg font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                isRevision
                  ? 'bg-purple-50 border-purple-200 text-purple-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isRevision ? 'In Revision Queue ✓' : 'Save for Revision'}</span>
            </button>
          </div>

          {/* Show / Hide Answer Button */}
          <button
            onClick={() => setRevealedQuestionId(showAnswer ? null : currentQ.id)}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-bold flex items-center gap-1.5 hover:bg-indigo-700 shadow-xs transition-all ml-auto"
          >
            {showAnswer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>{showAnswer ? 'Hide Solution & Answer' : 'Show Suggested Answer'}</span>
          </button>
        </div>

        {/* Approach / Framework Section */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="p-4 sm:p-5 rounded-lg bg-amber-50/70 border border-amber-200">
            <h3 className="font-bold text-sm text-amber-900 mb-1.5 flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4 text-amber-600" />
              Recommended answering approach
            </h3>
            <p className="text-xs sm:text-sm text-amber-800 leading-relaxed font-medium">
              {currentQ.approach}
            </p>
          </div>

          {/* Suggested Answer & Explanation */}
          {showAnswer ? (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="p-6 rounded-lg bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-base text-slate-900 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    Answer guidance & explanation
                  </h3>
                  <button
                    onClick={handleCopyAnswer}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-white text-xs flex items-center gap-1"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed font-normal">
                  {currentQ.suggestedAnswer}
                </div>

                {currentQ.example && <div className="rounded-xl border border-slate-200 bg-white p-4"><h4 className="mb-2 text-xs font-bold uppercase text-slate-500">Example</h4><pre className="whitespace-pre-wrap text-sm text-slate-700">{currentQ.example}</pre></div>}
                {currentQ.complexity && <p className="text-sm text-slate-700"><strong>Complexity: </strong>{currentQ.complexity}</p>}
                {currentQ.edgeCases && <div><h4 className="text-sm font-semibold text-slate-800">Edge cases to test</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">{currentQ.edgeCases.map(value => <li key={value}>{value}</li>)}</ul></div>}

                {/* Sample Code for technical questions */}
                {currentQ.sampleCode && (
                  <div className="mt-4 pt-4 border-t border-slate-200">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-indigo-600" /> Example implementation:
                    </p>
                    <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                      <code>{currentQ.sampleCode}</code>
                    </pre>
                  </div>
                )}
              </div>

              {/* Follow-up Questions */}
              {currentQ.followUps && currentQ.followUps.length > 0 && (
                <div className="p-5 rounded-lg bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                  <h4 className="font-medium text-xs sm:text-sm text-indigo-950 flex items-center gap-1.5">
                    <HelpCircle className="w-4 h-4 text-indigo-600" />
                    Probable Panel Follow-Up Questions:
                  </h4>
                  <ul className="space-y-1.5 pl-1">
                    {currentQ.followUps.map((f, i) => (
                      <li key={i} className="text-xs text-indigo-900 flex items-start gap-2 font-medium">
                        <span className="text-indigo-600 font-semibold">•</span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-500">
                <p>{currentQ.sourceNote || 'Additional Question Bank content. Source history has not been independently verified.'}</p>
                {currentQ.sourceReferences?.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="mr-4 inline-block font-semibold text-indigo-600 hover:underline">{source.title} ↗</a>)}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center bg-slate-50 rounded-lg border border-dashed border-slate-200">
              <Eye className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">Answer Hidden for Active Recall</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Try structuring your response mentally or out loud using the recommended approach above, then reveal the answer.
              </p>
              <button
                onClick={() => setRevealedQuestionId(currentQ.id)}
                className="mt-4 px-5 py-2 rounded-lg bg-indigo-600 text-white font-medium text-xs hover:bg-indigo-700 transition-colors shadow-xs"
              >
                Reveal answer
              </button>
            </div>
          )}
        </div>

        {/* Card Footer Navigation */}
        <div className="p-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            onClick={handlePrev}
            disabled={!currentQ || currentIndex === 0}
            className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium text-xs hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1.5"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous Question</span>
          </button>

          <button
            onClick={() => onNavigateToMock?.(currentCompany, currentQ.round)}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 font-medium text-xs hover:bg-purple-100 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Simulate in AI Mock</span>
          </button>

          <button
            onClick={handleNext}
            disabled={!currentQ || currentIndex >= activePool.length - 1}
            className="px-5 py-2.5 rounded-lg bg-indigo-600 text-white font-medium text-xs hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1.5 shadow-xs"
          >
            <span>Next Question</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

      </div>
      ) : <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><p className="font-semibold text-slate-700">No questions match these filters.</p><button onClick={() => { setFilterCompany('all'); setFilterCategory('all'); setSearch(''); setFilterDifficulty('all'); setFilterPriority('all'); setCurrentIndex(0); }} className="mt-3 text-sm font-semibold text-indigo-600">Clear filters</button></div>}
    </div>
  );
}
