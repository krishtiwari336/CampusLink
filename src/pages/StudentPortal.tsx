import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldCheck,
  AlertTriangle,
  MessageSquarePlus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { runAITriage, runClarifierCheck } from '../ai/gemini';
import { detectWizardIntentSwitchLocal } from '../ai/localEngine';
import { OrbitalLoader } from '../components/OrbitalLoader';
import { PhotoEvidenceGallery } from '../components/PhotoEvidenceGallery';
import { PhotoEvidenceInput } from '../components/PhotoEvidenceInput';
import { RaiseConcernWizard } from '../components/RaiseConcernWizard';
import { RoleTooltip } from '../components/RoleTooltip';
import { StatusProgressLine, plainStatusExplanation } from '../components/StatusProgressLine';
import { useCampusStore } from '../store/useCampusStore';
import type {
  ClarifierCheckResult,
  ClarifierQA,
  PhotoAttachment,
  Ticket,
  WizardCategoryChoice,
} from '../types';
import {
  HELPLINES,
  PROTOTYPE_POLICY_NOTICE,
  formatRelativeTime,
  priorityColors,
} from '../utils/helpers';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function StudentPortal({
  demoTrigger,
}: {
  demoTrigger?: { id: number; text: string } | null;
}) {
  const {
    currentUser,
    tickets,
    createTicket,
    appendClarifierToTicket,
    verifyStudentConfirmation,
    flagRetaliationConcern,
    toggleSupportAccommodation,
    setAiEngineMode,
    addToast,
  } = useCampusStore();

  const [activeTab, setActiveTab] = useState<'new' | 'requests'>('new');
  const [wizardFlow, setWizardFlow] = useState<WizardCategoryChoice | null>('general');
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState<PhotoAttachment[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Clarifier state
  const [clarifierState, setClarifierState] = useState<{
    originalMessage: string;
    history: ClarifierQA[];
    latestCheck: ClarifierCheckResult;
  } | null>(null);
  const [clarifierInput, setClarifierInput] = useState('');

  // Confirmation / Sensitive screen state
  const [submittedTicket, setSubmittedTicket] = useState<Ticket | null>(null);
  const [optionalSensitiveNote, setOptionalSensitiveNote] = useState('');

  // Reopen & Retaliation state
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [retaliationId, setRetaliationId] = useState<string | null>(null);
  const [retaliationReason, setRetaliationReason] = useState('');

  // Web Speech API
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) {
      setSpeechSupported(true);
    }
  }, []);

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setMessage((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      addToast('warning', 'Voice capture stopped or mic permission denied.');
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const studentTickets = useMemo(() => {
    if (!currentUser) return [];
    return tickets.filter((t) => t.studentId === currentUser.id);
  }, [currentUser, tickets]);

  const awaitingCount = useMemo(
    () => studentTickets.filter((t) => t.status === 'Awaiting Student Confirmation').length,
    [studentTickets]
  );

  const finalizeTicketSubmission = async (
    origMsg: string,
    clarifierLog: ClarifierQA[],
    skippedIncomplete: boolean
  ) => {
    if (!currentUser) return;
    setIsAnalyzing(true);
    try {
      const triage = await runAITriage(origMsg, clarifierLog);
      setAiEngineMode(triage.engine);

      const created = createTicket({
        studentId: currentUser.id,
        studentName: currentUser.name,
        originalMessage: origMsg,
        category: triage.category,
        priority: triage.priority,
        sensitivity: triage.sensitivity,
        handoffReady: !skippedIncomplete,
        incompleteInfoSkipped: skippedIncomplete,
        clarifierLog,
        aiTriage: triage,
        intakeChannel: 'portal',
        raisedByRole: 'student',
        photos,
      });

      setClarifierState(null);
      setClarifierInput('');
      setMessage('');
      setPhotos([]);
      setSubmittedTicket(created);
      if (created.syncStatus !== 'Pending sync') {
        addToast(
          created.welfareRouted ? 'info' : 'success',
          created.welfareRouted
            ? 'Your confidential request has been sent safely to the Welfare & Grievance Desk.'
            : `Request ${created.id} submitted and queued for triage.`
        );
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const triggerInitialCheck = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isAnalyzing) return;

    setSubmittedTicket(null);
    setClarifierState(null);
    setActiveTab('new');
    setWizardFlow('general');
    setMessage(trimmed);
    setIsAnalyzing(true);

    try {
      const check = await runClarifierCheck(trimmed, []);
      setAiEngineMode(check.engine);

      // Sensitive cases MUST NEVER wait for clarification
      if (check.sensitivity !== 'none' || check.handoffReady || !check.nextQuestion) {
        await finalizeTicketSubmission(trimmed, [], false);
        return;
      }

      setClarifierState({
        originalMessage: trimmed,
        history: [],
        latestCheck: check,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  useEffect(() => {
    if (demoTrigger?.text) {
      void triggerInitialCheck(demoTrigger.text);
    }
  }, [demoTrigger?.id]);

  const handleInitialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await triggerInitialCheck(message);
  };

  const handleClarifierAnswer = async (answerText: string) => {
    if (!clarifierState || !answerText.trim() || isAnalyzing) return;
    const question = clarifierState.latestCheck.nextQuestion || 'Additional detail';
    const nextHistory: ClarifierQA[] = [
      ...clarifierState.history,
      {
        question,
        answer: answerText.trim(),
        quickReplies: clarifierState.latestCheck.quickReplies,
      },
    ];

    setClarifierInput('');

    // Max 3 questions
    if (nextHistory.length >= 3) {
      await finalizeTicketSubmission(clarifierState.originalMessage, nextHistory, false);
      return;
    }

    setIsAnalyzing(true);
    try {
      const nextCheck = await runClarifierCheck(clarifierState.originalMessage, nextHistory);
      setAiEngineMode(nextCheck.engine);

      if (nextCheck.sensitivity !== 'none' || nextCheck.handoffReady || !nextCheck.nextQuestion) {
        await finalizeTicketSubmission(clarifierState.originalMessage, nextHistory, false);
        return;
      }

      setClarifierState({
        originalMessage: clarifierState.originalMessage,
        history: nextHistory,
        latestCheck: nextCheck,
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSkipClarifier = async () => {
    if (!clarifierState || isAnalyzing) return;
    await finalizeTicketSubmission(
      clarifierState.originalMessage,
      clarifierState.history,
      true
    );
  };

  const handleSendOptionalSensitiveDetail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittedTicket || !optionalSensitiveNote.trim()) return;
    appendClarifierToTicket(submittedTicket.id, {
      question: 'Optional student context added safely',
      answer: optionalSensitiveNote.trim(),
    });
    setOptionalSensitiveNote('');
    addToast('success', 'Added privately to your Welfare Desk report.');
  };

  if (!currentUser) return null;

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-5xl px-4 sm:px-6 py-8">
      <RoleTooltip role="student" />

      {/* Top Welcome + Segmented Tab Bar */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
            Student Portal · {currentUser.departmentOrRoom}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            Namaste, {currentUser.name}
          </h1>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E2A47] bg-slate-100 dark:bg-[#0B1020] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('new')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'new'
                ? 'bg-white dark:bg-[#22E3FF] text-slate-900 dark:text-[#05070F] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            New Request
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'requests'
                ? 'bg-white dark:bg-[#22E3FF] text-slate-900 dark:text-[#05070F] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            My Requests ({studentTickets.length})
            {awaitingCount > 0 && (
              <span className="ml-1.5 font-mono text-[#D97706] dark:text-[#FFB020]">
                · {awaitingCount} verify
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: NEW REQUEST */}
      {activeTab === 'new' && (
        <>
          {!submittedTicket && !clarifierState && (
            <RaiseConcernWizard
              role="student"
              selectedFlow={wizardFlow}
              onSelectFlow={setWizardFlow}
              onCompletedTicket={(created) => {
                setSubmittedTicket(created);
                setWizardFlow('general');
              }}
            />
          )}

          {(submittedTicket || clarifierState || !wizardFlow || wizardFlow === 'general') && (
        <section className="rounded-xl border border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] p-5 sm:p-7">
          {submittedTicket ? (
            <div className="animate-page-enter">
              {submittedTicket.syncStatus === 'Pending sync' && (
                <div className="mb-4 rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 px-4 py-3 text-xs font-semibold text-[#D97706] dark:text-[#FFB020]">
                  Saved. Internet aate hi apne aap bhej denge. (Queued offline with ID {submittedTicket.id})
                </div>
              )}

              {submittedTicket.sensitivity === 'medical_emergency' && (
                <div className="mb-6 rounded-xl border border-[#FF4D5E] bg-[#FF4D5E]/15 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <PhoneCall className="mt-0.5 h-6 w-6 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" />
                      <div>
                        <h2 className="font-display text-lg font-bold text-[#DC2626] dark:text-[#FF4D5E]">
                          Call 112 / Campus Medical Now
                        </h2>
                        <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">
                          If someone is unconscious, dizzy, or injured, call Emergency 112 or Campus Medical Desk immediately while our Proctor team responds.
                        </p>
                      </div>
                    </div>
                    <a
                      href="tel:112"
                      className="rounded-lg bg-[#FF4D5E] px-4 py-2.5 font-mono text-sm font-bold text-white whitespace-nowrap shrink-0"
                    >
                      Call 112 Now
                    </a>
                  </div>
                </div>
              )}

              {submittedTicket.welfareRouted ? (
                <div className="space-y-5">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#059669] dark:text-[#4DFFB0]" />
                    <div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        Reference {submittedTicket.id} · Identity Protected
                      </div>
                      <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]">
                        You are safe. Your message went directly to the Welfare Desk.
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        To protect your privacy, general helpdesk staff cannot see your name or message. Only{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {submittedTicket.receivingTeam}
                        </strong>{' '}
                        at the Welfare Desk has received this safely.
                      </p>
                    </div>
                  </div>

                  {/* Relevant Helplines (181, 112, Tele-MANAS 14416, UGC 1800-180-5522, Cyber Crime 1930) */}
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                    Hum har report ko gambhirta se lete hain. Jaanch ke baad hi koi nirnay hota hai.
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 pt-1">
                    <div className="rounded-lg border border-slate-200 dark:border-[#1F2C4C] bg-slate-50 dark:bg-[#070B16] p-3">
                      <div className="font-mono text-xs font-semibold text-[#D97706] dark:text-[#FFB020]">
                        Women · {HELPLINES.womenHelpline.number}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        24/7 Women Helpline
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-[#1F2C4C] bg-slate-50 dark:bg-[#070B16] p-3">
                      <div className="font-mono text-xs font-semibold text-[#DC2626] dark:text-[#FF4D5E]">
                        Emergency · {HELPLINES.emergency.number}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        Immediate dispatch
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-[#1F2C4C] bg-slate-50 dark:bg-[#070B16] p-3">
                      <div className="font-mono text-xs font-semibold text-[#0284C7] dark:text-[#22E3FF]">
                        Tele-MANAS · {HELPLINES.teleManas.number}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        Mental health support
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-[#1F2C4C] bg-slate-50 dark:bg-[#070B16] p-3">
                      <div className="font-mono text-xs font-semibold text-[#D97706] dark:text-[#FFB020]">
                        Anti-Ragging · {HELPLINES.ugcAntiRagging.number}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        UGC Helpline
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-[#1F2C4C] bg-slate-50 dark:bg-[#070B16] p-3">
                      <div className="font-mono text-xs font-semibold text-[#0284C7] dark:text-[#22E3FF]">
                        Cyber Crime · {HELPLINES.cyberCrime.number}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                        Online harassment
                      </div>
                    </div>
                  </div>

                  {/* What happens next + Add Support Options */}
                  <div className="rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] p-4 space-y-3">
                    <div className="font-display text-xs font-bold text-slate-900 dark:text-[#EBF2FF]">
                      What happens next &amp; Optional Support
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <li>Your report is reviewed privately by Dr. Rao at the Welfare &amp; Grievance Desk (ICC).</li>
                      <li>If you shared a room and time window, CCTV preservation can be requested without exposing your name.</li>
                      <li>You can request confidential support options below anytime:</li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(['Counsellor session', 'Safe-escort on campus', 'Section or seat change'] as const).map(
                        (opt) => {
                          const liveTicket = tickets.find((tk) => tk.id === submittedTicket.id) ?? submittedTicket;
                          const selected = Boolean(
                            liveTicket.supportAccommodations?.some((s) => s.label === opt)
                          );
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                toggleSupportAccommodation(submittedTicket.id, opt, 'student')
                              }
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                selected
                                  ? 'border-[#059669] dark:border-[#4DFFB0] bg-emerald-500/15 text-[#059669] dark:text-[#4DFFB0]'
                                  : 'border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020]'
                              }`}
                            >
                              {selected ? `✓ ${opt}` : `+ Add ${opt}`}
                            </button>
                          );
                        }
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {PROTOTYPE_POLICY_NOTICE}
                    </div>
                  </div>

                  {/* Optional follow-up AFTER instant routing */}
                  <form
                    onSubmit={handleSendOptionalSensitiveDetail}
                    className="border-t border-slate-200 dark:border-[#1B2540] pt-4"
                  >
                    <label
                      htmlFor="optional-welfare-note"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Optional: Want to share a location or time privately with the Welfare Desk?
                    </label>
                    <div className="mt-2 flex gap-2">
                      <input
                        id="optional-welfare-note"
                        type="text"
                        value={optionalSensitiveNote}
                        onChange={(e) => setOptionalSensitiveNote(e.target.value)}
                        placeholder="e.g. Hostel Block B 2nd floor, around 11:30 PM..."
                        className="flex-1 rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-sm text-slate-900 dark:text-[#EBF2FF] focus:outline-none focus:ring-2 focus:ring-[#22E3FF]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-semibold text-white dark:text-[#05070F] whitespace-nowrap shrink-0"
                      >
                        Add Note
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#059669] dark:text-[#4DFFB0]" />
                    <div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        Ticket {submittedTicket.id} · {submittedTicket.category} ·{' '}
                        {submittedTicket.incompleteInfoSkipped ? 'Incomplete info' : 'Handoff-ready ✓'}
                      </div>
                      <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-[#EBF2FF]">
                        Request received by CampusLink Helpdesk
                      </h2>
                      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                        Your complaint is now in Meghna&apos;s triage queue. You can track every step under &ldquo;My Requests&rdquo;.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 dark:border-[#1B2540] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedTicket(null);
                    setActiveTab('requests');
                  }}
                  className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-semibold text-white dark:text-[#05070F] whitespace-nowrap"
                >
                  Track in My Requests
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="rounded-lg border border-slate-300 dark:border-[#243252] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                >
                  Submit another request
                </button>
              </div>
            </div>
          ) : clarifierState ? (
            /* MISSING-INFO AUTO-CLARIFIER CHAT */
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1B2540] pb-3">
                <div>
                  <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
                    Quick Detail Check · Question {clarifierState.history.length + 1} of 3
                  </div>
                  <h2 className="mt-0.5 font-display text-lg font-semibold text-slate-900 dark:text-[#EBF2FF]">
                    Just one quick detail so the team can fix it faster
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleSkipClarifier}
                  disabled={isAnalyzing}
                  className="rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Skip, send anyway
                </button>
              </div>

              {/* Conversation Thread */}
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 dark:border-[#1B2540] bg-slate-50 dark:bg-[#070B16] p-3.5 text-sm text-slate-800 dark:text-slate-200">
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Your message
                  </div>
                  <p className="mt-1">{clarifierState.originalMessage}</p>
                </div>

                {clarifierState.history.map((item, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="max-w-lg rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3.5 py-2.5 text-sm text-slate-800 dark:text-slate-100">
                      {item.question}
                    </div>
                    <div className="ml-auto max-w-md rounded-lg bg-slate-900 dark:bg-[#162244] px-3.5 py-2 text-right text-sm text-white">
                      {item.answer}
                    </div>
                  </div>
                ))}

                {isAnalyzing ? (
                  <OrbitalLoader compact label="Aligning orbits…" />
                ) : (
                  <div className="space-y-3 pt-1">
                    <div className="max-w-xl rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-sm font-medium text-slate-900 dark:text-[#EBF2FF]">
                      {clarifierState.latestCheck.nextQuestion}
                    </div>

                    {clarifierState.latestCheck.quickReplies.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {clarifierState.latestCheck.quickReplies.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => handleClarifierAnswer(chip)}
                            className="rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#101830] px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:border-[#0284C7] dark:hover:border-[#22E3FF] transition-colors"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleClarifierAnswer(clarifierInput);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={clarifierInput}
                        onChange={(e) => setClarifierInput(e.target.value)}
                        placeholder="Type your answer here..."
                        aria-label="Follow-up answer"
                        className="flex-1 rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3.5 py-2 text-sm text-slate-900 dark:text-[#EBF2FF] focus:outline-none focus:ring-2 focus:ring-[#22E3FF]"
                      />
                      <button
                        type="submit"
                        disabled={!clarifierInput.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-semibold text-white dark:text-[#05070F] disabled:opacity-40 whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        Send
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* MAIN SUBMISSION FORM */
            <form onSubmit={handleInitialSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="complaint-textarea"
                  className="font-display text-lg font-semibold text-slate-900 dark:text-[#EBF2FF]"
                >
                  What do you need help with today?
                </label>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Write naturally in Hindi, English, or Hinglish. Sensitive safety/health issues are automatically shielded and routed directly to the Welfare Desk.
                </p>
              </div>

              <textarea
                id="complaint-textarea"
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Batao kya problem hai, Hindi, English ya Hinglish, kuch bhi likho"
                className="w-full rounded-xl border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] p-4 text-base text-slate-900 dark:text-[#EBF2FF] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#22E3FF]"
              />

              {/* Gentle one-tap AI intent switch offer */}
              {(() => {
                const sw = detectWizardIntentSwitchLocal(message, 'student');
                if (!sw.suggestedFlow || !sw.promptMessage) return null;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs">
                    <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-[#EBF2FF]">
                      <Sparkles className="h-4 w-4 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
                      <span>{sw.promptMessage}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWizardFlow(sw.suggestedFlow)}
                      className="rounded-lg bg-[#FFB020] px-3 py-1.5 text-xs font-bold text-[#05070F] whitespace-nowrap"
                    >
                      Safe flow me chalein
                    </button>
                  </div>
                );
              })()}

              {/* Optional Photo Evidence (Module D) */}
              <PhotoEvidenceInput
                complaintText={message}
                photos={photos}
                onChange={setPhotos}
                compact
              />

              {isAnalyzing ? (
                <OrbitalLoader compact label="Aligning orbits…" />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {speechSupported && (
                      <button
                        type="button"
                        onClick={toggleVoiceInput}
                        aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          listening
                            ? 'border-[#FF4D5E] bg-[#FF4D5E]/15 text-[#DC2626] dark:text-[#FF4D5E]'
                            : 'border-slate-300 dark:border-[#243252] bg-white dark:bg-[#101830] text-slate-700 dark:text-slate-200 hover:border-[#22E3FF]'
                        }`}
                      >
                        {listening ? (
                          <>
                            <MicOff className="h-4 w-4" aria-hidden="true" />
                            <span>Listening… Tap to stop</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-4 w-4" aria-hidden="true" />
                            <span>Speak (en-IN)</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={!message.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#05070F] transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Submit Request</span>
                  </button>
                </div>
              )}
            </form>
          )}
        </section>
          )}
        </>
      )}

      {/* TAB 2: MY REQUESTS */}
      {activeTab === 'requests' && (
        <section className="space-y-4">
          {studentTickets.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] p-10 text-center">
              <MessageSquarePlus className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
              <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-[#EBF2FF]">
                No requests yet
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Submit a hostel, Wi-Fi, lab, mess, or fee issue anytime — we&apos;ll track it right here.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('new')}
                className="mt-4 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-semibold text-white dark:text-[#05070F]"
              >
                Create First Request
              </button>
            </div>
          ) : (
            studentTickets.map((t) => {
              const pCol = priorityColors(t.priority);
              const awaitingConfirm = t.status === 'Awaiting Student Confirmation';

              return (
                <article
                  key={t.id}
                  className="rounded-xl border border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] p-5"
                >
                  {/* Header Metadata Row (unboxed with middots) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-[#EBF2FF]">
                        {t.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{t.welfareRouted ? 'Welfare Confidential' : t.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-mono font-semibold ${pCol.text}`}>
                        {t.priority}
                      </span>
                      {t.escalationLevel > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#D97706] dark:text-[#FFB020]">
                            Escalated L{t.escalationLevel}
                          </span>
                        </>
                      )}
                      {t.autoClosedTag && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {t.autoClosedTag}
                          </span>
                        </>
                      )}
                      {t.syncStatus === 'Pending sync' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-[#D97706] dark:text-[#FFB020]">
                            Pending sync
                          </span>
                        </>
                      )}
                      {t.offlineTriaged && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            Triaged offline, re-check when online
                          </span>
                        </>
                      )}
                    </div>
                    <span className="font-mono">{formatRelativeTime(t.updatedAt)}</span>
                  </div>

                  {/* Message */}
                  <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-[#EBF2FF]">
                    {t.originalMessage}
                  </p>

                  {/* Progress Line */}
                  <div className="mt-3">
                    <StatusProgressLine status={t.status} />
                  </div>

                  {/* Plain-language status + Staff reply */}
                  <div className="mt-2 rounded-lg border border-slate-200/80 dark:border-[#18223C] bg-slate-50 dark:bg-[#070B16] px-3.5 py-2.5 text-xs">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {plainStatusExplanation(t.status, t.receivingTeam)}
                    </div>
                    {t.staffReply && (
                      <div className="mt-1.5 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">Team update:</span> {t.staffReply}
                      </div>
                    )}
                    {t.reopenReason && t.status === 'Reopened' && (
                      <div className="mt-1.5 text-[#DC2626] dark:text-[#FF4D5E]">
                        <span className="font-semibold">Reopen note:</span> {t.reopenReason}
                      </div>
                    )}
                    {t.outcome && (
                      <div className="mt-1.5 font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
                        Committee Outcome: <strong>{t.outcome}</strong>
                      </div>
                    )}
                  </div>

                  {/* Confidential Support & Accommodations Status */}
                  {t.supportAccommodations && t.supportAccommodations.length > 0 && (
                    <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3.5 py-2.5 text-xs">
                      <div className="font-mono text-[11px] font-semibold text-[#059669] dark:text-[#4DFFB0]">
                        SUPPORT &amp; ACCOMMODATIONS STATUS
                      </div>
                      <ul className="mt-1.5 space-y-1">
                        {t.supportAccommodations.map((s) => (
                          <li key={s.id} className="flex items-center justify-between gap-2">
                            <span>{s.label}</span>
                            <span className="font-mono text-[11px] font-semibold">{s.status}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Photo Evidence */}
                  {t.photos && t.photos.length > 0 && (
                    <div className="mt-3">
                      <PhotoEvidenceGallery ticketId={t.id} photos={t.photos} viewerRole="student" />
                    </div>
                  )}

                  {/* Retaliation Concern Button (Module B3) */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-[#18223C] pt-3">
                    {retaliationId === t.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!retaliationReason.trim()) return;
                          flagRetaliationConcern(t.id, retaliationReason.trim());
                          setRetaliationId(null);
                          setRetaliationReason('');
                        }}
                        className="flex w-full flex-wrap gap-2"
                      >
                        <input
                          type="text"
                          required
                          value={retaliationReason}
                          onChange={(e) => setRetaliationReason(e.target.value)}
                          placeholder="Describe any unfair follow-up or retaliation concern..."
                          className="flex-1 rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-[#FF4D5E] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Escalate Retaliation Concern
                        </button>
                        <button
                          type="button"
                          onClick={() => setRetaliationId(null)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRetaliationId(t.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#DC2626] dark:text-slate-400 dark:hover:text-[#FF4D5E]"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Retaliation concern</span>
                      </button>
                    )}
                  </div>

                  {/* CLOSE-THE-LOOP VERIFICATION CARD */}
                  {awaitingConfirm && (
                    <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle
                          className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706] dark:text-[#FFB020]"
                          aria-hidden="true"
                        />
                        <div className="w-full">
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#EBF2FF]">
                            Kya sach me theek hua?
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                            Staff marked this ticket resolved. Please confirm so we can close it — or reopen &amp; escalate if the problem still exists.
                          </p>

                          {reopeningId === t.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                verifyStudentConfirmation(t.id, false, reopenReason);
                                setReopeningId(null);
                                setReopenReason('');
                              }}
                              className="mt-3 space-y-2"
                            >
                              <input
                                type="text"
                                required
                                value={reopenReason}
                                onChange={(e) => setReopenReason(e.target.value)}
                                placeholder="Batao abhi kya problem baaki hai..."
                                className="w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#070B16] px-3 py-2 text-xs text-slate-900 dark:text-[#EBF2FF]"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF4D5E] px-3.5 py-2 text-xs font-semibold text-white"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                  Confirm Reopen &amp; Escalate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReopeningId(null);
                                    setReopenReason('');
                                  }}
                                  className="rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-2 text-xs text-slate-600 dark:text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="mt-3 flex flex-wrap gap-3">
                              <button
                                type="button"
                                onClick={() => verifyStudentConfirmation(t.id, true)}
                                className="rounded-lg bg-[#059669] dark:bg-[#4DFFB0] px-4 py-2.5 text-xs font-bold text-white dark:text-[#05070F] hover:opacity-95 whitespace-nowrap"
                              >
                                Haan, theek ho gaya
                              </button>
                              <button
                                type="button"
                                onClick={() => setReopeningId(t.id)}
                                className="rounded-lg border border-[#DC2626] dark:border-[#FF4D5E] bg-white dark:bg-[#190C14] px-4 py-2.5 text-xs font-bold text-[#DC2626] dark:text-[#FF4D5E] hover:bg-[#FF4D5E]/10 whitespace-nowrap"
                              >
                                Nahi, abhi bhi problem hai
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}
    </main>
  );
}
