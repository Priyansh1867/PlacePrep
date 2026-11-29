import BackNavButton from '../components/ui/BackNavButton';
import React, { useEffect, useRef, useState } from 'react';
import { Bot, ArrowRight, ArrowLeft, Check, Clock, Mic, MicOff, Volume2, Video, VideoOff, ShieldCheck, Code2, Users, Briefcase, Send, RotateCcw, Download, CheckCircle2, Loader2 } from 'lucide-react';
import { getCompanies, getCurrentUser, saveMockSession } from '../services/storage';
import { CompanyApi, MockSessionApi, QuestionApi, getAuthToken } from '../services/api';
import { getQuestionBank } from '../services/questionBankService';
import { INTERVIEW_ROUNDS, interviewPool, selectInterviewQuestions, evaluateInterviewAnswer, summarizeInterview } from '../services/mockInterviewService';

const roundIcons = { technical: Code2, hr: Users, managerial: Briefcase };
const formatTime = seconds => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
const seenKey = 'placeprep_mock_seen_question_ids';
function readSeen() { try { const value = JSON.parse(localStorage.getItem(seenKey) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } }
const control = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

export default function MockInterviewPage({ initialCompany, initialRound, onFinish, onBack, onNavigate }) {
  const [bank, setBank] = useState(() => getQuestionBank());
  const [companies, setCompanies] = useState(() => getCompanies());
  const [companyId, setCompanyId] = useState(initialCompany?.id || 'general');
  const [round, setRound] = useState(INTERVIEW_ROUNDS.some(item => item.id === initialRound) ? initialRound : 'technical');
  const [difficulty, setDifficulty] = useState('all');
  const [count, setCount] = useState(5);
  const [answerTime, setAnswerTime] = useState(120);
  const [stage, setStage] = useState('setup');
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState('prepare');
  const [remaining, setRemaining] = useState(20);
  const [answer, setAnswer] = useState('');
  const [responses, setResponses] = useState([]);
  const [evaluation, setEvaluation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [syncStatus, setSyncStatus] = useState('');
  const [listening, setListening] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [camera, setCamera] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [exitPrompt, setExitPrompt] = useState(false);
  const [exitAction, setExitAction] = useState('report');
  const exitDialog = useRef(null);
  const recognitionRef = useRef(null);
  const streamRef = useRef(null);
  const mediaVersion = useRef(0);
  const videoRef = useRef(null);
  const startedAt = useRef(null);
  const requestVersion = useRef(0);
  const submitLock = useRef(false);
  const sessionSaved = useRef(false);
  const questionHeading = useRef(null);
  const currentQuestion = questions[index];
  const roundInfo = INTERVIEW_ROUNDS.find(item => item.id === round);
  const pool = interviewPool(bank, round, difficulty);
  const selectedCompany = companies.find(item => item.id === companyId) || (initialCompany?.id === companyId ? initialCompany : null);
  const companyName = selectedCompany?.name || 'General interview practice';
  const report = summarizeInterview(responses);
  const wordCount = answer.trim().split(/\s+/).filter(Boolean).length;
  const speechAvailable = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    let active = true;
    QuestionApi.getAll().then(rows => { if (active && Array.isArray(rows)) setBank(getQuestionBank(rows)); }).catch(() => {});
    CompanyApi.getAll().then(rows => { if (active && Array.isArray(rows)) setCompanies(rows); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (stage !== 'interview' || phase === 'review') return;
    const deadline = Date.now() + (phase === 'prepare' ? 20 : answerTime) * 1000;
    const tick = () => {
      const value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(value);
      if (!value && phase === 'prepare') setPhase('answer');
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [stage, phase, index, answerTime]);
  useEffect(() => {
    if (camera && videoRef.current) videoRef.current.srcObject = streamRef.current;
  }, [camera, stage]);
  useEffect(() => {
    if (stage === 'interview') questionHeading.current?.focus();
  }, [stage, index]);
  useEffect(() => () => {
    requestVersion.current++; mediaVersion.current++;
    recognitionRef.current?.abort();
    streamRef.current?.getTracks().forEach(track => track.stop());
    window.speechSynthesis?.cancel();
  }, []);
  useEffect(() => {
    if (stage !== 'interview') return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [stage]);

  useEffect(() => { if (exitPrompt) exitDialog.current?.showModal(); }, [exitPrompt]);

  const stopVoice = () => { recognitionRef.current?.abort(); recognitionRef.current = null; setListening(false); window.speechSynthesis?.cancel(); setSpeaking(false); };
  const stopCamera = () => { mediaVersion.current++; streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setCamera(false); };
  const startInterview = () => {
    const picked = selectInterviewQuestions(bank, { round, difficulty, count, seenIds: readSeen() });
    if (!picked.length) { setError('No questions match this round and difficulty. Choose another difficulty.'); return; }
    setQuestions(picked); setIndex(0); setAnswer(''); setResponses([]); setEvaluation(null); setError(''); setSyncStatus(''); setPhase('prepare'); setStage('interview');
    startedAt.current = Date.now(); sessionSaved.current = false;
  };
  const markSeen = id => { try { localStorage.setItem(seenKey, JSON.stringify([...new Set([...readSeen(), id])].slice(-500))); } catch { /* Practice still works without local storage. */ } };
  const submitAnswer = async () => {
    if (!answer.trim() || submitLock.current || phase !== 'answer') return;
    submitLock.current = true; setBusy(true); setError(''); stopVoice();
    const version = ++requestVersion.current;
    try {
      const result = await evaluateInterviewAnswer(currentQuestion, answer.trim());
      if (version !== requestVersion.current) return;
      setEvaluation(result); setPhase('review'); markSeen(currentQuestion.id);
      setResponses(previous => [...previous, { questionId: currentQuestion.id, question: currentQuestion.question, section: currentQuestion.section, answer: answer.trim(), evaluation: result, skipped: false }]);
    } catch (failure) {
      if (version === requestVersion.current) setError(failure.status === 401 ? 'Sign in to use AI review. Your answer is kept. You can continue with reference review below.' : (failure.message || 'AI review is unavailable. Retry or continue with reference review.'));
    } finally { if (version === requestVersion.current) { setBusy(false); submitLock.current = false; } }
  };
  const referenceReview = () => {
    stopVoice(); setEvaluation(null); setError(''); setPhase('review'); markSeen(currentQuestion.id);
    setResponses(previous => [...previous, { questionId: currentQuestion.id, question: currentQuestion.question, section: currentQuestion.section, answer: answer.trim(), evaluation: null, skipped: !answer.trim() }]);
  };
  const complete = async () => {
    requestVersion.current++; submitLock.current = false; setBusy(false);
    stopVoice(); stopCamera(); setStage('complete');
    if (sessionSaved.current) return;
    sessionSaved.current = true;
    const summary = summarizeInterview(responses);
    if (!summary.evaluated) { setSyncStatus('Reference review completed. No AI score was generated; download your practice report below.'); return; }
    const session = { companyId, companyName, round: `${round.toUpperCase()} Interview`, date: new Date().toLocaleDateString('en-CA'), score: summary.overall, correctness: summary.correctness, clarity: summary.clarity, structure: summary.structure, questionsAnswered: summary.answered, feedbackSummary: `AI reviewed ${summary.evaluated} of ${questions.length} questions. Score averages AI-reviewed answers only. ${summary.skipped} skipped.`, responses, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) };
    saveMockSession(session);
    if (!getCurrentUser() || !getAuthToken()) { setSyncStatus('AI-reviewed results saved on this device.'); return; }
    try { await MockSessionApi.saveSession(session); setSyncStatus('AI-reviewed results saved to your profile and this device.'); }
    catch { setSyncStatus('Results saved on this device. Profile sync was unavailable.'); }
  };
  const next = () => {
    if (index === questions.length - 1) { complete(); return; }
    stopVoice(); setIndex(value => value + 1); setAnswer(''); setEvaluation(null); setError(''); setPhase('prepare');
  };
  const toggleCamera = async () => {
    setMediaError('');
    if (camera) { stopCamera(); return; }
    const version = ++mediaVersion.current;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera preview is unavailable in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (version !== mediaVersion.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream; setCamera(true);
    } catch { setMediaError('Camera preview could not start. Check browser permission, or continue without it.'); }
  };
  const toggleMic = () => {
    setMediaError('');
    if (listening) { recognitionRef.current?.stop(); return; }
    if (!speechAvailable) { setMediaError('Voice typing is unavailable in this browser. Please type your answer.'); return; }
    window.speechSynthesis?.cancel(); setSpeaking(false);
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new Recognition(); recognitionRef.current = recognition;
    recognition.continuous = true; recognition.interimResults = false; recognition.lang = 'en-IN';
    recognition.onresult = event => { if (recognitionRef.current !== recognition) return; let text = ''; for (let i = event.resultIndex; i < event.results.length; i++) if (event.results[i].isFinal) text += event.results[i][0].transcript + ' '; setAnswer(previous => `${previous} ${text}`.trim().slice(0,12000)); };
    recognition.onerror = () => { setListening(false); setMediaError('Voice input stopped. Check microphone permission or type your answer.'); };
    recognition.onend = () => { setListening(false); recognitionRef.current = null; };
    try { recognition.start(); setListening(true); } catch { setMediaError('Unable to start microphone. You can type your answer.'); }
  };
  const readQuestion = () => {
    if (!window.speechSynthesis) { setMediaError('Read aloud is unavailable in this browser.'); return; }
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    recognitionRef.current?.stop();
    const speech = new SpeechSynthesisUtterance(currentQuestion.question); speech.lang = 'en-IN'; speech.rate = 0.95;
    speech.onend = () => setSpeaking(false); speech.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(speech); setSpeaking(true);
  };
  const goBack = () => {
    if (onBack) onBack('institute-portal');
    else if (onFinish) onFinish();
    else if (onNavigate) onNavigate('institute-portal');
    else window.location.hash = '#institute-portal';
  };
  const requestBack = () => {
    if (stage === 'interview') { setExitAction('back'); setExitPrompt(true); }
    else { stopVoice(); stopCamera(); goBack(); }
  };
  const downloadReport = () => {
    const lines = ['PlacePrep Interview Studio', `${companyName} · ${roundInfo.title}`, `AI-reviewed: ${report.evaluated}/${questions.length}. Overall: ${report.overall ?? 'Not scored'}`, '', ...responses.flatMap((row, i) => [`${i+1}. ${row.question}`, `Your answer: ${row.answer || '(Skipped)'}`, row.evaluation ? `AI feedback (${row.evaluation.overall}/100): ${row.evaluation.feedback}\nImprove: ${row.evaluation.improvements.join('; ')}` : 'Reference review only; no AI score.', ''])];
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href=url; link.download='placeprep-interview-report.txt'; link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <BackNavButton onBack={requestBack} label="Back to previous page" showHomeFallback={false} className="!mb-0" />
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-indigo-600"><Bot size={16} />PlacePrep AI</p><h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Interview studio</h1><p className="mt-1 text-sm text-slate-500">A focused space to prepare, respond, and improve.</p></div>
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Question Bank connected · {bank.filter(q => ['Technical','HR','Managerial'].includes(q.section)).length} questions</span>
      </header>
      {stage === 'setup' && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-sm font-bold text-indigo-600">01</span><div><h2 className="font-bold text-slate-900">Set up your interview</h2><p className="text-xs text-slate-500">Choose a round and make this session yours.</p></div></div>
          <fieldset><legend className="mb-3 text-sm font-semibold text-slate-800">Interview round</legend><div className="grid gap-3 sm:grid-cols-3">{INTERVIEW_ROUNDS.map(item => { const Icon = roundIcons[item.id]; return <label key={item.id} className="cursor-pointer"><input type="radio" name="mock-round" checked={round===item.id} onChange={() => {setRound(item.id);setError('');}} className="peer sr-only" /><span className={`block h-full rounded-xl border p-4 transition peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 ${round===item.id ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500' : 'border-slate-200 hover:border-indigo-300'}`}><span className="flex items-center justify-between text-indigo-600"><Icon size={21}/>{round===item.id && <CheckCircle2 size={16}/>}</span><span className="mt-3 block text-sm font-bold text-slate-900">{item.title}</span><span className="mt-1 block text-xs leading-relaxed text-slate-500">{item.description}</span><span className="mt-3 block text-[11px] font-semibold text-indigo-600">{interviewPool(bank,item.id).length} bank questions</span></span></label>; })}</div></fieldset>
          <div className="grid gap-4 sm:grid-cols-2"><label className="space-y-2 text-xs font-semibold text-slate-600">Company context<select className={control} value={companyId} onChange={e=>setCompanyId(e.target.value)}><option value="general">General interview practice</option>{initialCompany && !companies.some(c=>c.id===initialCompany.id) && <option value={initialCompany.id}>{initialCompany.name}</option>}{companies.map(company=><option key={company.id} value={company.id}>{company.name}</option>)}</select></label><label className="space-y-2 text-xs font-semibold text-slate-600">Difficulty<select className={control} value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option value="all">Mixed difficulty</option>{['Easy','Medium','Hard'].map(value=><option key={value}>{value}</option>)}</select></label><label className="space-y-2 text-xs font-semibold text-slate-600">Session length<select className={control} value={count} onChange={e=>setCount(Number(e.target.value))}>{[3,5,10].map(value=><option key={value} value={value}>{value} questions</option>)}</select></label><label className="space-y-2 text-xs font-semibold text-slate-600">Response target<select className={control} value={answerTime} onChange={e=>setAnswerTime(Number(e.target.value))}><option value={120}>2 minutes per answer</option><option value={180}>3 minutes per answer</option><option value={300}>5 minutes per answer</option></select></label></div>
          <p className="text-xs leading-relaxed text-slate-500">Questions come from the selected Question Bank section. Company selection sets practice context; these are not claimed company-specific interview questions.</p>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5"><span className="flex items-center gap-2 text-xs text-slate-500"><Clock size={15}/>{Math.min(count,pool.length)} questions · about {Math.ceil(Math.min(count,pool.length)*(answerTime+20)/60)} minutes</span><button disabled={!pool.length} onClick={startInterview} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-40">Enter interview room<ArrowRight size={17}/></button></div>
        </section>
        <aside className="space-y-4"><div className="rounded-2xl bg-slate-900 p-6 text-white"><div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300"><Bot size={27}/></div><p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-300">Meet your practice coach</p><h2 className="mt-2 text-xl font-semibold">Your next interview,<br/>with more confidence.</h2><p className="mt-3 text-sm leading-relaxed text-slate-400">One question at a time. Space to think. Feedback that helps you prepare your next attempt.</p><ol className="mt-6 space-y-4">{['20 seconds to prepare','Type or dictate your answer','Get AI feedback or review references'].map((text,i)=><li key={text} className="flex gap-3 text-xs text-slate-300"><span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700 text-[10px]">{i+1}</span>{text}</li>)}</ol></div><div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><ShieldCheck size={18} className="text-emerald-600"/>You're in control</p><p className="mt-2 text-xs leading-relaxed text-slate-500">Camera is optional and used only for local preview. Nothing is recorded. Microphone starts only when you choose voice typing.</p><p className="mt-3 text-xs leading-relaxed text-slate-500">AI feedback requires sign-in and a working AI connection. Reference practice is always available.</p></div></aside>
      </div>}
      {stage === 'interview' && currentQuestion && <>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3"><div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Bot size={18}/></span><div><p className="text-sm font-semibold text-slate-900">{roundInfo.title} interview</p><p className="text-xs text-slate-500">{companyName}</p></div></div><div className="flex items-center gap-4"><span className="text-xs font-semibold text-slate-500">Question {index+1} / {questions.length}</span><button onClick={()=>{setExitAction('report');setExitPrompt(true);}} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">End session</button></div></div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_290px]">
          <main className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 bg-slate-50/60 p-5 sm:p-7"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><span className="flex items-center gap-2 text-xs font-semibold text-indigo-600"><span className="h-2 w-2 rounded-full bg-indigo-500"/>Your interviewer</span><button onClick={readQuestion} className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Volume2 size={16}/>{speaking?'Stop reading':'Read aloud'}</button></div><h2 ref={questionHeading} tabIndex={-1} className="text-xl font-semibold leading-relaxed tracking-tight text-slate-900 outline-none sm:text-2xl">{currentQuestion.question}</h2><div className="mt-4 flex flex-wrap gap-2 text-[11px] font-medium text-slate-500">{[currentQuestion.category,currentQuestion.difficulty,'From your Question Bank'].map(value=><span key={value} className="rounded-md border border-slate-200 bg-white px-2 py-1">{value}</span>)}</div></div>
            <div className="space-y-4 p-5 sm:p-7">
              {phase==='prepare' && <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4"><div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-indigo-900">Take a moment to organize your thoughts.</p><span className="font-mono text-xl font-bold text-indigo-600">{formatTime(remaining)}</span></div><p className="mt-2 text-xs leading-relaxed text-indigo-700">{round==='technical'?'Start with the concept, then explain a practical example and trade-offs.':'Answer directly. For experience-based questions, explain the situation, your action, and the result.'}</p><button onClick={()=>setPhase('answer')} className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-indigo-700">I'm ready to answer<ArrowRight size={14}/></button></div>}
              {phase!=='prepare' && <><div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor="interview-answer" className="text-sm font-semibold text-slate-800">Your response</label><span className={`flex items-center gap-1.5 font-mono text-xs ${remaining===0?'text-amber-600':'text-slate-500'}`}><Clock size={14}/>{phase==='review'?'Response submitted':remaining===0?'Target time reached':formatTime(remaining)}</span></div><textarea id="interview-answer" rows={7} maxLength={12000} disabled={phase==='review'||busy} value={answer} onChange={e=>setAnswer(e.target.value)} placeholder={round==='technical'?'Explain your reasoning, give an example, and discuss trade-offs...':'Share a specific example and your own contribution...'} className={`${control} resize-y leading-relaxed disabled:bg-slate-50`}/><div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-slate-400">{wordCount} words · {answer.length} / 12000 characters</span>{phase==='answer' && <button disabled={busy} onClick={toggleMic} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${listening?'border-rose-200 bg-rose-50 text-rose-600':'border-slate-200 text-slate-600'}`}>{listening?<MicOff size={15}/>:<Mic size={15}/>} {listening?'Stop dictation':'Voice typing'}</button>}</div></>}
              {mediaError && <p role="status" className="text-xs text-amber-700">{mediaError}</p>}
              {error && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">{error}</p>}
              {phase==='answer' && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4"><button disabled={busy} onClick={referenceReview} className="text-xs font-semibold text-slate-500 hover:text-indigo-600 disabled:opacity-40">{answer.trim()?'Use reference review':'Skip question'}</button><button disabled={busy||!answer.trim()} onClick={submitAnswer} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">{busy?<Loader2 size={16} className="animate-spin"/>:<Send size={16}/>} {busy?'Reviewing your response...':'Submit for AI review'}</button></div>}
              {phase==='review' && <section aria-label="Answer review" className="space-y-4 border-t border-slate-200 pt-5"><div className="flex items-center justify-between gap-3"><h3 className="flex items-center gap-2 font-semibold text-slate-900"><CheckCircle2 size={18} className="text-emerald-600"/>{evaluation?'AI coaching feedback':'Reference review'}</h3>{evaluation && <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-bold text-indigo-700">{evaluation.overall}/100</span>}</div>{evaluation?<><p className="text-sm leading-relaxed text-slate-600">{evaluation.feedback}</p><div className="grid grid-cols-3 gap-2">{[['Relevance','correctness'],['Clarity','clarity'],['Structure','structure']].map(([label,key])=><div key={key} className="rounded-xl border border-slate-200 p-3"><p className="text-[11px] text-slate-500">{label}</p><p className="mt-1 text-lg font-semibold text-slate-900">{evaluation[key]}<span className="text-xs text-slate-400"> /100</span></p></div>)}</div><div className="grid gap-4 sm:grid-cols-2">{[['Strengths',evaluation.strengths],['Improve next time',evaluation.improvements]].map(([title,items])=><div key={title}><h4 className="text-xs font-bold text-slate-700">{title}</h4><ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-500">{items.map((item,i)=><li key={i}>{item}</li>)}</ul></div>)}</div></>:<p className="text-sm text-slate-500">{answer.trim()?'Your response is saved for this session. Compare it with the guidance below.':'This question was skipped. Review the guidance before moving on.'} No AI score was generated.</p>}<details className="rounded-xl border border-slate-200 bg-slate-50 p-4"><summary className="cursor-pointer text-sm font-semibold text-slate-700">Question Bank answer guidance</summary><p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">{currentQuestion.suggestedAnswer || currentQuestion.approach}</p>{currentQuestion.followUps?.map(text=><p key={text} className="mt-3 text-xs text-indigo-600">Follow-up practice: {text}</p>)}</details><div className="flex justify-end"><button onClick={next} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white">{index===questions.length-1?'View session report':'Next question'}<ArrowRight size={16}/></button></div></section>}
            </div>
          </main>
          <aside className="space-y-4"><div className="overflow-hidden rounded-2xl bg-slate-900"><div className="flex aspect-[4/3] items-center justify-center">{camera?<video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover"/>:<div className="text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-800 text-slate-400"><VideoOff size={27}/></div><p className="mt-3 text-xs text-slate-400">Your space. Your pace.</p></div>}</div><div className="flex items-center justify-between border-t border-slate-800 px-4 py-3"><span className="text-xs text-slate-400">Local preview only</span><button onClick={toggleCamera} aria-label={camera?'Turn camera off':'Turn camera on'} className="rounded-lg bg-slate-800 p-2 text-slate-300">{camera?<Video size={16}/>:<VideoOff size={16}/>}</button></div></div><div className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="text-sm font-semibold text-slate-900">Session progress</h3><div className="my-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500 transition-all" style={{width:`${responses.length/questions.length*100}%`}}/></div><p className="text-xs text-slate-500">{responses.length} of {questions.length} reviewed</p><ol className="mt-4 space-y-3">{questions.map((q,i)=><li key={q.id} className={`flex items-center gap-2 text-xs ${i===index?'font-semibold text-indigo-600':'text-slate-400'}`}><span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${i<responses.length?'bg-emerald-50 text-emerald-600':i===index?'bg-indigo-50':'bg-slate-50'}`}>{i<responses.length?<Check size={12}/>:i+1}</span><span className="truncate">{q.category}</span></li>)}</ol></div><p className="px-1 text-[11px] leading-relaxed text-slate-400">The timer is a practice target. Your answer stays editable after it reaches zero. AI coaching is a learning aid, not a hiring assessment.</p></aside>
        </div>
      </>}
      {stage==='complete' && <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 size={26}/></span><p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Session report</p><h2 className="mt-1 text-2xl font-bold text-slate-900">One practice closer.</h2><p className="mt-2 text-sm text-slate-500">{companyName} · {roundInfo.title} · {report.answered} answered, {report.skipped} skipped</p></div><button onClick={downloadReport} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600"><Download size={16}/>Download report</button></div><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['AI coaching score',report.overall===null?'Not scored':`${report.overall}/100`],['AI-reviewed',`${report.evaluated}/${questions.length}`],['Answered',report.answered],['Skipped',report.skipped]].map(([label,value])=><div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-[11px] text-slate-500">{label}</p><p className="mt-2 text-xl font-bold text-slate-900">{value}</p></div>)}</div><p className="text-xs leading-relaxed text-slate-500" role="status">{syncStatus || 'Preparing your report...'} {report.evaluated>0 && 'Scores average only AI-reviewed answers.'}</p><div className="space-y-3">{responses.map((row,i)=><details key={row.questionId} className="rounded-xl border border-slate-200 p-4"><summary className="cursor-pointer text-sm font-semibold leading-relaxed text-slate-800">{i+1}. {row.question}<span className="ml-2 text-xs text-indigo-600">{row.skipped?'Skipped':row.evaluation?`${row.evaluation.overall}/100`:'Reference review'}</span></summary><p className="mt-3 text-xs font-bold text-slate-500">Your response</p><p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">{row.answer || 'No answer submitted.'}</p>{row.evaluation && <><p className="mt-3 text-sm text-slate-700">{row.evaluation.feedback}</p><ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-500">{row.evaluation.improvements.map((text,j)=><li key={j}>{text}</li>)}</ul></>}</details>)}</div><div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5"><button onClick={()=>{setStage('setup');setMediaError('');}} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white"><RotateCcw size={16}/>Practice another round</button>{onFinish && <button onClick={onFinish} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600"><ArrowLeft size={16}/>Back to workspace</button>}</div></section>}
      {exitPrompt && <dialog ref={exitDialog} onCancel={event=>{event.preventDefault();setExitPrompt(false);}} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 p-6 shadow-2xl backdrop:bg-slate-900/60" aria-labelledby="end-interview-title"><h2 id="end-interview-title" className="text-lg font-bold text-slate-900">{exitAction === 'back' ? 'Leave this interview?' : 'End this practice session?'}</h2><p className="mt-2 text-sm leading-relaxed text-slate-500">{exitAction === 'back' ? 'Your reviewed answers will be saved if AI-scored. Any unsubmitted answer will be left out when you go back.' : 'Your reviewed responses will appear in the report. Any unsubmitted answer will be left out.'}</p><div className="mt-5 flex justify-end gap-3"><button autoFocus onClick={()=>setExitPrompt(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Keep practicing</button><button onClick={async ()=>{setExitPrompt(false);await complete();if(exitAction === 'back') goBack();}} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">{exitAction === 'back' ? 'End & go back' : 'End & view report'}</button></div></dialog>}
    </div>
  );
}
