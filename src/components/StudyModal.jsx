import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2, X } from 'lucide-react';

const emptySettings = { initialEase: 2.5, minEase: 1.3, graduatingIntervalDays: 1, easyBonus: 1.3 };

export default function StudyModal({ filePath, paperTitle, page, onClose, onToast }) {
  const [tab, setTab] = useState('cards');
  const [data, setData] = useState({ cards: [], settings: emptySettings });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const [difficulty, setDifficulty] = useState('intermediate');
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [draft, setDraft] = useState({ format: 'qa', category: 'concept', front: '', back: '', clozeText: '' });
  const [savedExplanation, setSavedExplanation] = useState('');
  const refresh = async () => setData(await window.smartReader.loadFlashcards());
  useEffect(() => { refresh().catch((e) => setError(e.message)); }, []);

  const dueCards = useMemo(() => data.cards.filter((c) => !c.nextReviewDate || new Date(c.nextReviewDate) <= new Date()), [data.cards]);
  const activeCard = dueCards[0] || data.cards[0];
  const makeCards = async (sourceText = '') => {
    setBusy(true); setError('');
    try {
      const res = await window.smartReader.askAI({ filePath: sourceText ? null : filePath, page: sourceText ? null : page, prompt: `Create 6 high-quality study flashcards from ${sourceText ? `this saved explanation:\n${sourceText}` : 'the current academic paper'}. Cover definitions, mathematical identities, theorems, proof techniques, and important concepts where supported. Return ONLY a JSON array; each object has format ("qa" or "cloze"), category, front, back, clozeText. Cloze text must use Anki syntax {{c1::answer}}. Include only claims grounded in the supplied source; do not invent. Difficulty is ${difficulty}.` });
      const match = res.answer.match(/\[[\s\S]*\]/);
      if (!match) throw new Error('The model did not return a card list. Try again.');
      const cards = JSON.parse(match[0]).map((c) => ({ ...c, sourceDoc: sourceText ? 'Saved explanation' : paperTitle, sourcePath: sourceText ? '' : filePath, page: sourceText ? null : page, difficulty, tags: ['smart-reader', 'generated', ...(sourceText ? ['explanation'] : [])] }));
      await window.smartReader.addFlashcards(cards); await refresh(); onToast(`Added ${cards.length} cards`);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const makeQuestion = async () => {
    setBusy(true); setError(''); setFeedback(''); setAnswer('');
    try {
      const res = await window.smartReader.askAI({ filePath, page, prompt: `Create one original self-assessment exercise at ${difficulty} difficulty based on this paper. Return JSON with question, expectedAnswer, hint, and source (paper page/section evidence if available). Do not reveal expectedAnswer in question.` });
      const txt = res.answer.match(/\{[\s\S]*\}/)?.[0];
      if (!txt) throw new Error('Could not parse exercise. Try again.');
      setQuestion(JSON.parse(txt));
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const checkAnswer = async () => {
    if (!question || !answer.trim()) return;
    setBusy(true);
    try {
      const res = await window.smartReader.askAI({ filePath, page, prompt: `Assess this learner response to the exercise. Explain correct parts and mistakes, give a useful hint, and do not claim correctness unless warranted. Exercise: ${question.question}\nReference answer: ${question.expectedAnswer}\nLearner answer: ${answer}` });
      setFeedback(res.answer);
      await window.smartReader.recordAssessment({ question: question.question, learnerAnswer: answer, feedback: res.answer, difficulty, sourceDoc: paperTitle, sourcePath: filePath, page });
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const saveDraft = async () => {
    const card = { ...draft, sourceDoc: paperTitle, sourcePath: filePath, page, tags: ['smart-reader', 'manual'] };
    if ((card.format === 'qa' && (!card.front.trim() || !card.back.trim())) || (card.format === 'cloze' && !card.clozeText.includes('{{c1::'))) { setError('Complete the question and answer, or add a {{c1::cloze}} deletion.'); return; }
    await window.smartReader.addFlashcards([card]); setDraft({ ...draft, front: '', back: '', clozeText: '' }); await refresh(); setError('');
  };
  const review = async (quality) => { await window.smartReader.reviewFlashcard({ id: activeCard.id, quality }); setShowAnswer(false); await refresh(); };
  const saveSettings = async (settings) => { setData(await window.smartReader.saveFlashcardSettings(settings)); };

  return <div className="modal-backdrop" onMouseDown={onClose}><section className="study-modal" onMouseDown={(e) => e.stopPropagation()}>
    <header className="wide-modal-header"><div><h3>Study & Assessment</h3><small>{data.cards.length} cards · {dueCards.length} due</small></div><button className="btn btn-icon" onClick={onClose}><X size={15}/></button></header>
    <nav className="study-tabs">{[['cards','Flashcards'],['assessment','Self-assessment'],['settings','Review settings']].map(([id,label])=><button key={id} className={`btn ${tab===id?'btn-active':''}`} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {error && <div className="study-error">{error}</div>}
    {tab==='cards' && <div className="study-content"><div className="study-actions"><button className="btn btn-primary" disabled={!filePath||busy} onClick={()=>makeCards()}><Plus size={14}/> Generate from open paper</button><button className="btn" onClick={async()=>{const r=await window.smartReader.exportFlashcards(); if(r) onToast(`Exported to ${r.filePath}`);}}><Download size={14}/> Export Anki</button><button className="btn" onClick={async()=>{const r=await window.smartReader.exportStudyData(); if(r) onToast(`Exported to ${r.filePath}`);}}><Download size={14}/> Export all study data</button></div><details><summary>Generate from a saved explanation</summary><textarea placeholder="Paste an explanation to turn it into cards" value={savedExplanation} onChange={e=>setSavedExplanation(e.target.value)}/><button className="btn" disabled={!savedExplanation.trim()||busy} onClick={()=>makeCards(savedExplanation)}>Generate explanation cards</button></details>
      {activeCard ? <article className="study-card"><small>{activeCard.category} · {activeCard.sourceDoc || 'Personal card'} · mastery {activeCard.mastery || 0}%</small><div>{activeCard.format==='cloze' ? activeCard.clozeText.replace(/\{\{c\d+::(.*?)(?:::[^}]*)?\}\}/g, showAnswer?'$1':'[…]') : activeCard.front}</div>{showAnswer && <p>{activeCard.back}</p>}<button className="btn" onClick={()=>setShowAnswer(!showAnswer)}>{showAnswer?'Hide answer':'Show answer'}</button>{showAnswer && <div className="study-actions">{[['Again',0],['Hard',3],['Good',4],['Easy',5]].map(([l,q])=><button key={l} className="btn" onClick={()=>review(q)}>{l}</button>)}</div>}</article> : <p>No cards yet. Generate cards from an open paper or add your own below.</p>}
      <details><summary>Add a card manually</summary><div className="study-form"><select value={draft.format} onChange={e=>setDraft({...draft,format:e.target.value})}><option value="qa">Question & answer</option><option value="cloze">Cloze</option></select><select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}>{['definition','identity','theorem','proof_technique','concept','explanation'].map(x=><option key={x}>{x}</option>)}</select>{draft.format==='qa'?<><input placeholder="Question" value={draft.front} onChange={e=>setDraft({...draft,front:e.target.value})}/><textarea placeholder="Answer" value={draft.back} onChange={e=>setDraft({...draft,back:e.target.value})}/></>:<textarea placeholder="Use {{c1::text to hide}}" value={draft.clozeText} onChange={e=>setDraft({...draft,clozeText:e.target.value})}/>}<button className="btn btn-primary" onClick={saveDraft}>Save card</button></div></details>
      <div className="study-list">{data.cards.map(c=><div key={c.id}><span>{c.format==='cloze'?c.clozeText:c.front}</span><small>Next: {new Date(c.nextReviewDate).toLocaleDateString()} · {c.difficulty}</small><button className="btn btn-icon" onClick={async()=>{await window.smartReader.deleteFlashcard(c.id); await refresh();}} title="Delete"><Trash2 size={14}/></button></div>)}</div>
    </div>}
    {tab==='assessment' && <div className="study-content"><label>Difficulty <select value={difficulty} onChange={e=>setDifficulty(e.target.value)}><option>beginner</option><option>intermediate</option><option>advanced</option></select></label><button className="btn btn-primary" disabled={!filePath||busy} onClick={makeQuestion}>Generate exercise</button>{question&&<article className="study-card"><small>{question.source || 'Based on current paper'}</small><h4>{question.question}</h4><textarea placeholder="Your answer" value={answer} onChange={e=>setAnswer(e.target.value)}/><button className="btn btn-primary" disabled={busy} onClick={checkAnswer}>Get feedback</button>{feedback&&<p>{feedback}</p>}<details><summary>Hint</summary><p>{question.hint || 'Review the relevant definition and work through the assumptions.'}</p></details></article>}</div>}
    {tab==='settings' && <div className="study-content">{[['initialEase','Initial ease factor'],['minEase','Minimum ease factor'],['graduatingIntervalDays','First successful interval (days)'],['easyBonus','Easy bonus multiplier']].map(([key,label])=><label className="study-setting" key={key}>{label}<input type="number" step="0.1" min="0.1" value={data.settings[key] ?? emptySettings[key]} onChange={e=>saveSettings({...data.settings,[key]:Number(e.target.value)})}/></label>)}<p>Reviews use the SM-2 schedule. Mastery is an estimate from your own review accuracy and successful streak; AI generation never increases mastery.</p></div>}
  </section></div>;
}
