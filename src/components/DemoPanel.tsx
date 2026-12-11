import { useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  Beaker,
  Camera,
  ChevronDown,
  ChevronUp,
  Clock,
  EyeOff,
  ImageOff,
  Lock,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  getForceOfflineSimulation,
  runAITriage,
  setForceOfflineSimulation,
} from '../ai/gemini';
import { localPhotoCheckUnavailable } from '../ai/localEngine';
import { useCampusStore } from '../store/useCampusStore';
import type { PhotoAttachment } from '../types';
import { processAndStripPhoto, savePhotoToIndexedDB } from '../utils/photoDb';

interface DemoPanelProps {
  onNavigate: (hash: string) => void;
  onTriggerVagueAC: () => void;
}

async function createSyntheticDemoPhoto(
  idSuffix: string,
  title: string,
  subtitle: string,
  bgColor: string,
  aiCheck: PhotoAttachment['aiCheck'],
  options?: { quarantined?: boolean; senderOverrodeMismatch?: boolean }
): Promise<PhotoAttachment> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 640, 400);
    ctx.strokeStyle = '#22E3FF';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 600, 360);
    ctx.fillStyle = '#EBF2FF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(title, 44, 175);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '18px monospace';
    ctx.fillText(subtitle, 44, 220);
  }
  const blob: Blob = await new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b || new Blob()), 'image/jpeg', 0.8)
  );
  const file = new File([blob], `demo_${idSuffix}.jpg`, { type: 'image/jpeg' });
  const processed = await processAndStripPhoto(file, false);
  const id = `photo-demo-${idSuffix}-${Date.now()}`;
  await savePhotoToIndexedDB(id, processed.dataUrl);

  return {
    id,
    fileName: file.name,
    createdAt: new Date().toISOString(),
    safeSignals: processed.safeSignals,
    aiCheck,
    quarantined: Boolean(options?.quarantined),
    senderOverrodeMismatch: Boolean(options?.senderOverrodeMismatch),
  };
}

export function DemoPanel({ onNavigate, onTriggerVagueAC }: DemoPanelProps) {
  const {
    loginAs,
    createTicket,
    tickets,
    verifyStudentConfirmation,
    simulate48HoursPassed,
    resetAllData,
    setSelectedTicketId,
    setAiEngineMode,
    addToast,
    sendAllegationSummary,
    requestCCTVPreservation,
    simulateOffline,
    setSimulateOffline,
    pendingSyncCount,
  } = useCampusStore();

  const [open, setOpen] = useState(false);
  const [simFail, setSimFail] = useState(getForceOfflineSimulation());

  const runRaggingDemo = async () => {
    const msg = 'Senior log raat ko room me aake pareshan karte hain aur dhamki dete hain.';
    const triage = await runAITriage(msg, []);
    setAiEngineMode(triage.engine);
    createTicket({
      studentId: 'usr-aman',
      studentName: 'Aman',
      originalMessage: msg,
      category: triage.category,
      priority: triage.priority,
      sensitivity: triage.sensitivity,
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
    });
    loginAs('usr-rao');
    onNavigate('#/welfare');
    setOpen(false);
    addToast('warning', 'Demo: Hinglish ragging report routed directly to Welfare Desk (Dr. Rao).');
  };

  const runMedicalDemo = async () => {
    const msg = 'Meri dost ko chakkar aa rahe hain aur hosh nahi hai hostel corridor mein!';
    const triage = await runAITriage(msg, []);
    setAiEngineMode(triage.engine);
    createTicket({
      studentId: 'usr-sara',
      studentName: 'Sara',
      originalMessage: msg,
      category: triage.category,
      priority: triage.priority,
      sensitivity: triage.sensitivity,
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
    });
    loginAs('usr-rao');
    onNavigate('#/welfare');
    setOpen(false);
    addToast('error', 'Demo: Medical emergency flagged Critical & dispatched to Proctor/Medical.');
  };

  const runReopenEscalateDemo = () => {
    const awaiting = tickets.find((t) => t.status === 'Awaiting Student Confirmation');
    if (awaiting) {
      verifyStudentConfirmation(
        awaiting.id,
        false,
        'Fan phir se band ho gaya aur spark ki awaz aa rahi hai.'
      );
      loginAs('usr-meghna');
      setSelectedTicketId(awaiting.id);
      onNavigate('#/staff');
    } else {
      const reopened = tickets.find((t) => t.status === 'Reopened');
      loginAs('usr-meghna');
      if (reopened) setSelectedTicketId(reopened.id);
      onNavigate('#/staff');
    }
    setOpen(false);
  };

  const runAIFailureManualDemo = () => {
    const nextState = !simFail;
    setForceOfflineSimulation(nextState);
    setSimFail(nextState);
    setAiEngineMode(nextState ? 'offline' : 'gemini');

    const newTicket = tickets.find((t) => t.status === 'New' && !t.welfareRouted);
    loginAs('usr-meghna');
    if (newTicket) {
      setSelectedTicketId(newTicket.id);
    }
    onNavigate('#/staff');
    setOpen(false);
    addToast(
      nextState ? 'warning' : 'success',
      nextState
        ? 'Simulated AI failure active — Offline engine & Manual Routing ready.'
        : 'Restored AI live mode.'
    );
  };

  // === ADD-ON 7 NEW DEMO SCENARIOS ===

  const runSafetyCCTVDemo = async () => {
    const msg = 'LH-104 corridor ke bahar shaam ko pichha kiya gaya aur comment pass hua.';
    const triage = await runAITriage(msg, []);
    const todayStr = new Date().toISOString().slice(0, 10);
    const created = createTicket({
      studentId: 'usr-sara',
      studentName: 'Sara',
      originalMessage: msg,
      category: 'Other',
      priority: 'Critical',
      sensitivity: 'harassment',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      raisedByRole: 'student',
      safetyIntake: {
        locationRoom: 'LH-104',
        incidentDate: todayStr,
        startTime: '18:15',
        endTime: '18:30',
        approximateTime: false,
        frequency: 'repeated',
        witnesses: 'Classmate nearby',
        safeRightNow: true,
        anonymousToAllExceptWelfare: true,
        harassmentType: 'Stalking / Following',
        urgency: 'High',
        evidenceChecklist: {
          timeWindowGiven: true,
          placeGiven: true,
          witnessesNoted: true,
          photoOrScreenshot: false,
          priorReportsFound: false,
        },
        evidenceStrength: 'Well-supported',
      },
    });
    requestCCTVPreservation(created.id, 'LH-104', todayStr, '18:15', '18:30');
    loginAs('usr-singh');
    onNavigate('#/security');
    setOpen(false);
    addToast('info', `Demo: Safety report ${created.id} created & CCTV request opened in Security view (zero identities).`);
  };

  const runStudentAboutFacultyDemo = async () => {
    const msg = 'Prof. Mehta ne practical viva mein mujhe unfair tareeke se target karke zero dene ki dhamki di.';
    const triage = await runAITriage(msg, []);
    const created = createTicket({
      studentId: 'usr-aman',
      studentName: 'Aman',
      originalMessage: msg,
      category: 'Other',
      priority: 'High',
      sensitivity: 'harassment',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      raisedByRole: 'student',
      isFacultyConcern: true,
      facultyConcernType: 'student_about_faculty',
      accusedStaffId: 'usr-mehta',
      accusedStaffName: 'Prof. Mehta',
      accusedDepartment: 'CSE',
    });
    sendAllegationSummary(
      created.id,
      'Anonymized notice: A student reported concerns about grading fairness and verbal conduct during an evening CSE lab viva.'
    );
    loginAs('usr-mehta');
    onNavigate('#/faculty');
    setOpen(false);
    addToast('info', `Demo: ${created.id} routed to ICC with CSE Recusal & sent Right-to-Respond notice to Prof. Mehta.`);
  };

  const runFacultyMaskedConcernDemo = async () => {
    const msg = 'Prof. Iyer reporting Lab 302 air conditioning leaked onto equipment while Mr. Sharma was on duty.';
    const triage = await runAITriage(msg, []);
    const created = createTicket({
      studentId: 'usr-iyer',
      studentName: 'Prof. Iyer',
      originalMessage: msg,
      category: triage.category,
      priority: triage.priority,
      sensitivity: 'none',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      raisedByRole: 'faculty',
      facultyConcernType: 'faculty_facility',
    });
    loginAs('usr-meghna');
    setSelectedTicketId(created.id);
    onNavigate('#/staff');
    setOpen(false);
    addToast('success', `Demo: Helpdesk sees ${created.maskedSenderCode} with [name hidden] redaction.`);
  };

  const runPhotoMismatchDemo = async () => {
    const photo = await createSyntheticDemoPhoto(
      'mismatch',
      'Sample Cafeteria Receipt Photo',
      'Does not match Hostel Room 204 Wi-Fi complaint',
      '#1E293B',
      {
        status: 'ok',
        relevance: 'mismatch',
        relevanceReason: 'Image depicts a cafeteria receipt unrelated to the reported Wi-Fi router fault.',
        contentFlags: { explicit: false, violent: false, personalDocuments: false, faces: false },
        aiGeneratedSuspicion: 'low',
        quality: 'good',
        summaryNote: 'Photo does not appear to match the Wi-Fi issue; tagged Photo unverified.',
        engine: 'offline',
      },
      { senderOverrodeMismatch: true }
    );
    const msg = 'Hostel Block B Room 204 Wi-Fi router red light blink kar raha hai.';
    const triage = await runAITriage(msg, []);
    const created = createTicket({
      studentId: 'usr-aman',
      studentName: 'Aman',
      originalMessage: msg,
      category: 'Wi-Fi/Network',
      priority: 'Medium',
      sensitivity: 'none',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      photos: [photo],
    });
    loginAs('usr-meghna');
    setSelectedTicketId(created.id);
    onNavigate('#/staff');
    setOpen(false);
    addToast('warning', `Demo: ${created.id} attached with "Photo unverified" mismatch label.`);
  };

  const runAISuspicionPhotoDemo = async () => {
    const photo = await createSyntheticDemoPhoto(
      'ai_suspicion',
      'Synthetic / Over-smoothed Render',
      'Cues: unnaturally uniform shadows & warped text grid',
      '#0F172A',
      {
        status: 'ok',
        relevance: 'partial',
        relevanceReason: 'Shows ceiling fixture matching description but displays synthetic smoothing.',
        contentFlags: { explicit: false, violent: false, personalDocuments: false, faces: false },
        aiGeneratedSuspicion: 'high',
        suspicionCues: 'Over-smoothed plaster surface and warped background grid lettering.',
        manipulationCues: 'No EXIF camera metadata present.',
        quality: 'good',
        summaryNote: 'Authenticity: needs human check — possible synthetic or edited image.',
        engine: 'offline',
      }
    );
    const msg = 'Corridor ceiling plaster cracked in Hostel Block B 1st floor.';
    const triage = await runAITriage(msg, []);
    const created = createTicket({
      studentId: 'usr-sara',
      studentName: 'Sara',
      originalMessage: msg,
      category: 'Electrical/Maintenance',
      priority: 'High',
      sensitivity: 'none',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      photos: [photo],
    });
    loginAs('usr-meghna');
    setSelectedTicketId(created.id);
    onNavigate('#/staff');
    setOpen(false);
    addToast('warning', `Demo: ${created.id} flagged "Authenticity: needs human check".`);
  };

  const runQuarantinedPhotoDemo = async () => {
    const photo = await createSyntheticDemoPhoto(
      'quarantined',
      'RESTRICTED EVIDENCE [EXPLICIT / SENSITIVE]',
      'Quarantined automatically before Staff view',
      '#450A0A',
      {
        status: 'ok',
        relevance: 'match',
        relevanceReason: 'Screenshot evidence preserved for Welfare & Grievance Desk.',
        contentFlags: { explicit: true, violent: false, personalDocuments: false, faces: false },
        aiGeneratedSuspicion: 'low',
        quality: 'good',
        summaryNote: 'Restricted content detected; quarantined for Welfare Desk click-through only.',
        engine: 'offline',
      },
      { quarantined: true }
    );
    const msg = 'Block G corridor harassment evidence screenshot attached (confidential).';
    const triage = await runAITriage(msg, []);
    const created = createTicket({
      studentId: 'usr-sara',
      studentName: 'Sara',
      originalMessage: msg,
      category: 'Other',
      priority: 'Critical',
      sensitivity: 'harassment',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      photos: [photo],
    });
    loginAs('usr-rao');
    onNavigate('#/welfare');
    setOpen(false);
    addToast('error', `Demo: Quarantined photo created on ${created.id}. Welfare Desk requires click-through warning.`);
  };

  const runPhotoUnavailableDemo = async () => {
    setForceOfflineSimulation(true);
    setSimFail(true);
    setAiEngineMode('offline');
    const photo = await createSyntheticDemoPhoto(
      'offline_photo',
      'Hostel Pipe Leak Photo',
      'Stored safely in IndexedDB while AI offline',
      '#0B1020',
      localPhotoCheckUnavailable()
    );
    const msg = 'Hostel Block B washroom pipe leaking since morning.';
    const triage = await runAITriage(msg, []);
    const created = createTicket({
      studentId: 'usr-aman',
      studentName: 'Aman',
      originalMessage: msg,
      category: triage.category,
      priority: triage.priority,
      sensitivity: 'none',
      handoffReady: true,
      clarifierLog: [],
      aiTriage: triage,
      photos: [photo],
    });
    loginAs('usr-meghna');
    setSelectedTicketId(created.id);
    onNavigate('#/staff');
    setOpen(false);
    addToast('warning', 'Demo: AI offline — Photo flagged for manual review without inventing AI scores.');
  };

  return (
    <div className="fixed bottom-4 right-4 z-50">
      {open && (
        <div className="animate-page-enter mb-2 w-84 max-h-[75vh] overflow-y-auto rounded-xl border border-slate-300 dark:border-[#243252] bg-white dark:bg-[#0B1020] p-4 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1B2540] pb-2.5">
            <div className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
              <Beaker className="h-4 w-4 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
              <span>Judge Demo Scenarios</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Collapse demo panel"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="font-mono text-[10px] font-semibold text-slate-400">
              CORE SCENARIOS
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onTriggerVagueAC();
              }}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
              <span>Vague &ldquo;AC kharab hai&rdquo; → Clarifier</span>
            </button>

            <button
              type="button"
              onClick={runRaggingDemo}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FF4D5E]"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
              <span>Hinglish ragging → Critical + Welfare Desk</span>
            </button>

            <button
              type="button"
              onClick={runReopenEscalateDemo}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FFB020]"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
              <span>Resolved-but-not-fixed → Reopen + Escalate</span>
            </button>

            <button
              type="button"
              onClick={runMedicalDemo}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FF4D5E]"
            >
              <Ambulance className="h-3.5 w-3.5 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
              <span>Medical emergency → Call 112 + Proctor</span>
            </button>

            <button
              type="button"
              onClick={runAIFailureManualDemo}
              className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                simFail
                  ? 'border-[#FFB020] bg-[#FFB020]/15 text-[#D97706] dark:text-[#FFB020]'
                  : 'border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] text-slate-800 dark:text-slate-200 hover:border-[#FFB020]'
              }`}
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {simFail ? 'Disable AI failure simulation' : 'Simulate AI failure → Manual routing'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSimulateOffline(!simulateOffline);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                simulateOffline
                  ? 'border-[#FFB020] bg-[#FFB020]/15 text-[#D97706] dark:text-[#FFB020]'
                  : 'border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]'
              }`}
            >
              <span className="flex items-center gap-2">
                {simulateOffline ? (
                  <Wifi className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {simulateOffline
                    ? 'Simulate offline: ON (Turn off → Auto-sync)'
                    : 'Simulate offline (Queue in IndexedDB)'}
                </span>
              </span>
              {pendingSyncCount > 0 && (
                <span className="font-mono text-[10px] font-bold">
                  {pendingSyncCount} pending
                </span>
              )}
            </button>

            <div className="pt-2 font-mono text-[10px] font-semibold text-[#0284C7] dark:text-[#22E3FF]">
              FAIRNESS, SAFETY &amp; PHOTO EVIDENCE SCENARIOS
            </div>

            <button
              type="button"
              onClick={() => void runSafetyCCTVDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]"
            >
              <Camera className="h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
              <span>1. Safety report → CCTV request → Security</span>
            </button>

            <button
              type="button"
              onClick={() => void runStudentAboutFacultyDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FFB020]"
            >
              <Scale className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
              <span>2. Student vs Faculty → Recusal + Right to Respond</span>
            </button>

            <button
              type="button"
              onClick={() => void runFacultyMaskedConcernDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#22E3FF]"
            >
              <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
              <span>3. Faculty masked concern (Faculty #F-xxxx)</span>
            </button>

            <button
              type="button"
              onClick={() => void runPhotoMismatchDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FFB020]"
            >
              <ImageOff className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
              <span>4. Photo mismatch → &ldquo;Photo unverified&rdquo;</span>
            </button>

            <button
              type="button"
              onClick={() => void runAISuspicionPhotoDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FFB020]"
            >
              <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
              <span>5. Suspected AI-generated photo → Human check</span>
            </button>

            <button
              type="button"
              onClick={() => void runQuarantinedPhotoDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FF4D5E]"
            >
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
              <span>6. Explicit photo quarantined → Welfare lock</span>
            </button>

            <button
              type="button"
              onClick={() => void runPhotoUnavailableDemo()}
              className="flex w-full items-center gap-2 rounded-lg border border-slate-200 dark:border-[#1E2B48] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-[#FFB020]"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
              <span>7. AI unavailable → Photo manual review</span>
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 dark:border-[#1B2540] pt-3">
            <button
              type="button"
              onClick={() => simulate48HoursPassed()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#243252] px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#22E3FF]"
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simulate 48h</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setForceOfflineSimulation(false);
                setSimFail(false);
                resetAllData();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#243252] px-2.5 py-2 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#FF4D5E]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset all data</span>
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="ml-auto flex items-center gap-2 rounded-xl border border-slate-300 dark:border-[#243252] bg-slate-900 dark:bg-[#0B1020] px-4 py-2.5 text-xs font-bold text-white dark:text-[#22E3FF] shadow-lg hover:border-[#22E3FF] focus-visible:outline-2 focus-visible:outline-[#22E3FF]"
      >
        <Beaker className="h-4 w-4" aria-hidden="true" />
        <span>Demo</span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
