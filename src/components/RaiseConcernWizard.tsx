import { useEffect, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Building2,
  ShieldAlert,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { runAITriage, runSafetyAnalysis } from '../ai/gemini';
import { FACULTY_STAFF_DIRECTORY } from '../data/seedData';
import { EmergencyHelpModal } from './EmergencyHelpModal';
import { OrbitalLoader } from './OrbitalLoader';
import { PhotoEvidenceInput } from './PhotoEvidenceInput';
import { useCampusStore } from '../store/useCampusStore';
import type {
  PhotoAttachment,
  SafetyFrequency,
  SafetyIntakeData,
  Ticket,
  UserRole,
  WizardCategoryChoice,
} from '../types';
import { PROTOTYPE_POLICY_NOTICE } from '../utils/helpers';

interface RaiseConcernWizardProps {
  role: Extract<UserRole, 'student' | 'faculty'>;
  selectedFlow: WizardCategoryChoice | null;
  onSelectFlow: (flow: WizardCategoryChoice | null) => void;
  onCompletedTicket: (ticket: Ticket) => void;
}

export function RaiseConcernWizard({
  role,
  selectedFlow,
  onSelectFlow,
  onCompletedTicket,
}: RaiseConcernWizardProps) {
  const {
    currentUser,
    tickets,
    drafts,
    saveDraft,
    clearDraft,
    createTicket,
    setAiEngineMode,
    addToast,
  } = useCampusStore();

  // "I need help now" calm emergency overlay
  const [helpNowOpen, setHelpNowOpen] = useState(false);

  // Wizard state (max 4 steps)
  const [step, setStep] = useState(1);
  const [message, setMessage] = useState('');
  const [locationRoom, setLocationRoom] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('18:30');
  const [approximateTime, setApproximateTime] = useState(false);
  const [frequency, setFrequency] = useState<SafetyFrequency>('once');
  const [witnesses, setWitnesses] = useState('');
  const [safeRightNow, setSafeRightNow] = useState(true);
  const [anonymousReport, setAnonymousReport] = useState(true);

  // Faculty concern target (Module B2)
  const [accusedStaffId, setAccusedStaffId] = useState<string>(FACULTY_STAFF_DIRECTORY[0].id);
  const [wantPhoto, setWantPhoto] = useState<boolean>(false);
  const [photos, setPhotos] = useState<PhotoAttachment[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Load saved draft if user has one
  useEffect(() => {
    if (!currentUser) return;
    const saved = drafts[currentUser.id];
    if (saved && saved.flow !== 'general' && selectedFlow === saved.flow) {
      setStep(saved.step);
      setMessage(saved.message);
      setLocationRoom(saved.locationRoom ?? '');
      setIncidentDate(saved.incidentDate ?? new Date().toISOString().slice(0, 10));
      setStartTime(saved.startTime ?? '18:00');
      setEndTime(saved.endTime ?? '18:30');
      setFrequency(saved.frequency ?? 'once');
      setWitnesses(saved.witnesses ?? '');
      setSafeRightNow(saved.safeRightNow ?? true);
      if (saved.accusedStaffId) setAccusedStaffId(saved.accusedStaffId);
      setWantPhoto(Boolean(saved.wantPhoto));
    }
  }, [currentUser?.id, selectedFlow]);

  const handleSaveDraft = () => {
    if (!currentUser || !selectedFlow) return;
    const staffObj = FACULTY_STAFF_DIRECTORY.find((f) => f.id === accusedStaffId);
    saveDraft({
      userId: currentUser.id,
      flow: selectedFlow,
      step,
      message,
      locationRoom,
      incidentDate,
      startTime,
      endTime,
      frequency,
      witnesses,
      safeRightNow,
      accusedStaffId,
      accusedStaffName: staffObj?.name,
      accusedDepartment: staffObj?.department,
      wantPhoto,
      updatedAt: new Date().toISOString(),
    });
  };

  const resetWizard = () => {
    setStep(1);
    setMessage('');
    setLocationRoom('');
    setWitnesses('');
    setPhotos([]);
    setWantPhoto(false);
    onSelectFlow(null);
  };

  const handleSubmitWizard = async () => {
    if (!currentUser || !selectedFlow || !message.trim() || submitting) return;
    setSubmitting(true);
    try {
      const cleanMsg = message.trim();

      if (selectedFlow === 'safety_harassment') {
        const roomVal = locationRoom.trim() || 'Not sure';
        const hasPriorReports = tickets.some(
          (t) =>
            t.safetyIntake &&
            t.safetyIntake.locationRoom.toLowerCase() === roomVal.toLowerCase() &&
            roomVal !== 'Not sure'
        );

        const safetyAnalysis = await runSafetyAnalysis(cleanMsg, {
          locationRoom: roomVal,
          incidentDate,
          startTime,
          endTime,
          approximateTime,
          witnesses: witnesses.trim() || 'Not sure',
          safeRightNow,
          hasPhoto: photos.length > 0,
          hasPriorReports,
        });
        setAiEngineMode(safetyAnalysis.engine);

        const safetyIntake: SafetyIntakeData = {
          locationRoom: roomVal,
          incidentDate,
          startTime,
          endTime,
          approximateTime,
          frequency,
          witnesses: witnesses.trim() || 'Not sure',
          safeRightNow,
          anonymousToAllExceptWelfare: anonymousReport,
          harassmentType: safetyAnalysis.harassmentType,
          urgency: safetyAnalysis.urgency,
          evidenceChecklist: safetyAnalysis.evidenceChecklist,
          evidenceStrength: safetyAnalysis.evidenceStrength,
          missingDetails: safetyAnalysis.missingDetails,
        };

        const triage = await runAITriage(cleanMsg, [
          { question: 'Location / Room', answer: roomVal },
          { question: 'Date & Time', answer: `${incidentDate} ${startTime}-${endTime}` },
        ]);

        const created = createTicket({
          studentId: currentUser.id,
          studentName: currentUser.name,
          originalMessage: cleanMsg,
          category: 'Other',
          priority: 'Critical',
          sensitivity: 'harassment',
          handoffReady: true,
          clarifierLog: [],
          aiTriage: {
            ...triage,
            priority: 'Critical',
            sensitivity: 'harassment',
            suggestedTeam: 'Welfare & Grievance Desk (ICC)',
          },
          receivingTeam: 'Welfare & Grievance Desk (ICC)',
          raisedByRole: role,
          safetyIntake,
          photos,
        });

        clearDraft(currentUser.id);
        resetWizard();
        onCompletedTicket(created);
        return;
      }

      if (selectedFlow === 'faculty_staff_concern') {
        const target = FACULTY_STAFF_DIRECTORY.find((f) => f.id === accusedStaffId);
        const triage = await runAITriage(cleanMsg, []);
        setAiEngineMode(triage.engine);

        const created = createTicket({
          studentId: currentUser.id,
          studentName: currentUser.name,
          originalMessage: cleanMsg,
          category: 'Other',
          priority: 'High',
          sensitivity: 'harassment',
          handoffReady: true,
          clarifierLog: [],
          aiTriage: {
            ...triage,
            suggestedTeam: 'Welfare & Grievance Desk (ICC)',
          },
          receivingTeam: 'Welfare & Grievance Desk (ICC)',
          raisedByRole: 'student',
          isFacultyConcern: true,
          facultyConcernType: 'student_about_faculty',
          accusedStaffId: target?.id,
          accusedStaffName: target?.name,
          accusedDepartment: target?.department,
          photos,
        });

        clearDraft(currentUser.id);
        resetWizard();
        onCompletedTicket(created);
        addToast('info', 'Sent confidentially to Welfare & Grievance Desk (ICC).');
        return;
      }

      // Faculty-raised flows: student misconduct or harassment toward faculty
      const triage = await runAITriage(cleanMsg, []);
      setAiEngineMode(triage.engine);
      const isHarassment = selectedFlow === 'faculty_harassment_unfair';
      const created = createTicket({
        studentId: currentUser.id,
        studentName: currentUser.name,
        originalMessage: cleanMsg,
        category: triage.category,
        priority: isHarassment ? 'High' : triage.priority,
        sensitivity: isHarassment ? 'harassment' : 'none',
        handoffReady: true,
        clarifierLog: [],
        aiTriage: triage,
        raisedByRole: 'faculty',
        facultyConcernType:
          selectedFlow === 'faculty_student_misconduct'
            ? 'faculty_student_misconduct'
            : 'faculty_harassment_unfair',
        photos,
      });

      clearDraft(currentUser.id);
      resetWizard();
      onCompletedTicket(created);
      addToast('success', `Concern ${created.id} submitted with masked faculty identity.`);
    } finally {
      setSubmitting(false);
    }
  };

  const existingDraft = currentUser ? drafts[currentUser.id] : undefined;

  return (
    <div className="mb-6 space-y-4">
      {/* Permanent "I need help now" Banner + Tile Entry Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] px-4 py-3">
        <div>
          <div className="font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
            Raise a Concern — Choose the right path
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Simple guided flow · Drafts save automatically if you pause
          </div>
        </div>
        <button
          type="button"
          onClick={() => setHelpNowOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#FF4D5E] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 whitespace-nowrap shrink-0"
        >
          <AlertOctagon className="h-4 w-4" aria-hidden="true" />
          <span>I need help now</span>
        </button>
      </div>

      {/* Offline-ready Emergency Modal (112, 181, SMS, Campus Security) */}
      <EmergencyHelpModal
        open={helpNowOpen}
        onClose={() => setHelpNowOpen(false)}
        defaultLocationHint={locationRoom}
      />

      {/* TILE SELECTOR */}
      {!selectedFlow || selectedFlow === 'general' || selectedFlow === 'faculty_facility' ? (
        <div className="space-y-3">
          {existingDraft && existingDraft.flow !== 'general' && (
            <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-500/5 px-3.5 py-2 text-xs">
              <span>
                You have a saved draft for <strong>{existingDraft.flow.replace(/_/g, ' ')}</strong>.
              </span>
              <button
                type="button"
                onClick={() => onSelectFlow(existingDraft.flow)}
                className="font-semibold text-[#0284C7] dark:text-[#22E3FF] hover:underline"
              >
                Resume Draft
              </button>
            </div>
          )}

          {role === 'student' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onSelectFlow('general')}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  selectedFlow === 'general' || !selectedFlow
                    ? 'border-[#0284C7] dark:border-[#22E3FF] bg-cyan-500/10'
                    : 'border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] hover:border-[#22E3FF]'
                }`}
              >
                <Wrench className="h-5 w-5 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
                  General problem
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Wi-Fi, hostel, AC, labs, mess, fees &amp; exams
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  onSelectFlow('safety_harassment');
                }}
                className="rounded-xl border border-[#FF4D5E]/40 bg-white dark:bg-[#0B1020] p-4 text-left transition-colors hover:border-[#FF4D5E]"
              >
                <ShieldAlert className="h-5 w-5 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
                  Safety / Harassment
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Guided private intake · ICC &amp; CCTV preservation
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  onSelectFlow('faculty_staff_concern');
                }}
                className="rounded-xl border border-amber-500/40 bg-white dark:bg-[#0B1020] p-4 text-left transition-colors hover:border-[#FFB020]"
              >
                <UserCheck className="h-5 w-5 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold text-slate-900 dark:text-[#EBF2FF]">
                  Concern about a faculty or staff member
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Confidential ICC routing with department recusal
                </div>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => onSelectFlow('faculty_facility')}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  selectedFlow === 'faculty_facility' || !selectedFlow
                    ? 'border-[#0284C7] dark:border-[#22E3FF] bg-cyan-500/10'
                    : 'border-slate-200 dark:border-[#1E2A47] bg-white dark:bg-[#0B1020] hover:border-[#22E3FF]'
                }`}
              >
                <Building2 className="h-5 w-5 text-[#0284C7] dark:text-[#22E3FF]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold">Facility problem</div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Classroom AV, lab systems, AC (masked ID)
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  onSelectFlow('faculty_student_misconduct');
                }}
                className="rounded-xl border border-amber-500/40 bg-white dark:bg-[#0B1020] p-4 text-left hover:border-[#FFB020]"
              >
                <Users className="h-5 w-5 text-[#D97706] dark:text-[#FFB020]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold">Student misconduct</div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Academic / classroom incident with fair review
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  onSelectFlow('faculty_harassment_unfair');
                }}
                className="rounded-xl border border-[#FF4D5E]/40 bg-white dark:bg-[#0B1020] p-4 text-left hover:border-[#FF4D5E]"
              >
                <ShieldAlert className="h-5 w-5 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold">
                  Harassment or unfair treatment toward me
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Confidential Welfare &amp; ICC support
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  onSelectFlow('safety_harassment');
                }}
                className="rounded-xl border border-[#FF4D5E]/40 bg-white dark:bg-[#0B1020] p-4 text-left hover:border-[#FF4D5E]"
              >
                <AlertOctagon className="h-5 w-5 text-[#DC2626] dark:text-[#FF4D5E]" aria-hidden="true" />
                <div className="mt-2 font-display text-sm font-bold">Safety</div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Campus safety &amp; CCTV preservation request
                </div>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* GUIDED 4-STEP WIZARD FOR MODULE B / C */
        <section className="animate-page-enter rounded-xl border border-slate-200 dark:border-[#243252] bg-white dark:bg-[#0B1020] p-5 sm:p-6 space-y-5">
          {/* Progress Dots + Save Draft */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1B2540] pb-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={resetWizard}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
              <div className="flex items-center gap-1.5" aria-label={`Step ${step} of 4`}>
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={`h-2.5 w-2.5 rounded-full ${
                      n === step
                        ? 'bg-[#0284C7] dark:bg-[#22E3FF]'
                        : n < step
                        ? 'bg-[#059669] dark:bg-[#4DFFB0]'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  />
                ))}
                <span className="ml-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                  Step {step} / 4
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#243252] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#22E3FF]"
            >
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Save draft
            </button>
          </div>

          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-4">
              {selectedFlow === 'faculty_staff_concern' ? (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Kis faculty ya staff member ke baare mein concern hai?
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Yeh report unke department ya general helpdesk ko kabhi nahi jayegi — sirf Welfare &amp; Grievance Desk (ICC) dekhega.
                  </p>
                  <select
                    aria-label="Select faculty or staff member"
                    value={accusedStaffId}
                    onChange={(e) => setAccusedStaffId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3.5 py-2.5 text-sm"
                  >
                    {FACULTY_STAFF_DIRECTORY.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} — {f.roleLabel}
                      </option>
                    ))}
                  </select>
                </>
              ) : selectedFlow === 'safety_harassment' ? (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Kya aap abhi safe jagah par hain?
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setSafeRightNow(true)}
                      className={`rounded-xl border p-4 text-left text-sm font-semibold ${
                        safeRightNow
                          ? 'border-[#059669] dark:border-[#4DFFB0] bg-emerald-500/10'
                          : 'border-slate-300 dark:border-[#243252]'
                      }`}
                    >
                      Haan, main abhi safe hoon
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSafeRightNow(false);
                        setHelpNowOpen(true);
                      }}
                      className={`rounded-xl border p-4 text-left text-sm font-semibold ${
                        !safeRightNow
                          ? 'border-[#FF4D5E] bg-[#FF4D5E]/15 text-[#DC2626] dark:text-[#FF4D5E]'
                          : 'border-slate-300 dark:border-[#243252]'
                      }`}
                    >
                      Nahi, mujhe turant help chahiye (112 / 181)
                    </button>
                  </div>

                  <div className="pt-2">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Kahan hua? (Building / Room number — ya &ldquo;Not sure&rdquo; choose karein)
                    </label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {['LH-104', 'CSE Lab 2', 'Academic Block Corridor B', 'Hostel Block G', 'Not sure'].map(
                        (loc) => (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => setLocationRoom(loc)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                              locationRoom === loc
                                ? 'border-[#22E3FF] bg-[#22E3FF]/15 font-semibold'
                                : 'border-slate-300 dark:border-[#243252]'
                            }`}
                          >
                            {loc}
                          </button>
                        )
                      )}
                    </div>
                    <input
                      type="text"
                      value={locationRoom}
                      onChange={(e) => setLocationRoom(e.target.value)}
                      placeholder="Ya exact building/room likhein..."
                      className="mt-2 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Batayein kya hua — aapki pehchaan masked rahegi
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Helpdesk ko sirf &ldquo;Faculty #F-xxxx&rdquo; aur redacted text dikhega.
                  </p>
                </>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-5 py-2.5 text-xs font-bold text-white dark:text-[#05070F]"
                >
                  <span>Aage badhein</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-4">
              {selectedFlow === 'safety_harassment' ? (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Kab hua aur kitni baar hua? (Skip kar sakte hain)
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-semibold">Date</label>
                      <input
                        type="date"
                        value={incidentDate}
                        onChange={(e) => setIncidentDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold">Start Time</label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold">End Time</label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={approximateTime}
                        onChange={(e) => setApproximateTime(e.target.checked)}
                      />
                      Approximate time window
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setStartTime('Not sure');
                        setEndTime('Not sure');
                      }}
                      className="rounded border border-slate-300 dark:border-[#243252] px-2.5 py-1 text-xs"
                    >
                      Not sure (Skip time)
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold">Kitni baar hua?</label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(
                        [
                          ['once', 'Ek baar (Once)'],
                          ['repeated', 'Baar-baar (Repeated)'],
                          ['ongoing', 'Abhi bhi chal raha hai (Ongoing)'],
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setFrequency(val)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                            frequency === val
                              ? 'border-[#22E3FF] bg-[#22E3FF]/15 font-semibold'
                              : 'border-slate-300 dark:border-[#243252]'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Poori baat likhein (Hindi, English ya Hinglish)
                  </h2>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Kya hua, kab hua, aur kis tarah ki madad chahiye..."
                    className="w-full rounded-xl border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] p-3.5 text-sm"
                  />
                </>
              )}

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rounded-lg border border-slate-300 dark:border-[#243252] px-4 py-2 text-xs font-semibold"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-5 py-2.5 text-xs font-bold text-white dark:text-[#05070F]"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-4">
              {selectedFlow === 'safety_harassment' ? (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Kya hua aur kya kisi ne dekha?
                  </h2>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Apne shabdon mein batayein kya hua..."
                    className="w-full rounded-xl border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] p-3.5 text-sm"
                  />
                  <div>
                    <label className="block text-xs font-semibold">
                      Koi witness tha? (Optional — &ldquo;Not sure&rdquo; ya naam likh sakte hain)
                    </label>
                    <input
                      type="text"
                      value={witnesses}
                      onChange={(e) => setWitnesses(e.target.value)}
                      placeholder="e.g. Friend walking nearby / Corridor guard / No one"
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-[#243252] bg-slate-50 dark:bg-[#070B16] px-3 py-2 text-xs"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={anonymousReport}
                      onChange={(e) => setAnonymousReport(e.target.checked)}
                    />
                    Keep my name anonymous from everyone except Welfare Desk
                  </label>
                </>
              ) : (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Photo ke saath bhejna hai ya bina photo ke?
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setWantPhoto(false)}
                      className={`rounded-xl border p-4 text-left text-sm font-semibold ${
                        !wantPhoto
                          ? 'border-[#059669] dark:border-[#4DFFB0] bg-emerald-500/10'
                          : 'border-slate-300 dark:border-[#243252]'
                      }`}
                    >
                      Bina photo ke bhejein
                    </button>
                    <button
                      type="button"
                      onClick={() => setWantPhoto(true)}
                      className={`rounded-xl border p-4 text-left text-sm font-semibold ${
                        wantPhoto
                          ? 'border-[#22E3FF] bg-[#22E3FF]/10'
                          : 'border-slate-300 dark:border-[#243252]'
                      }`}
                    >
                      Photo ke saath bhejein (Optional)
                    </button>
                  </div>
                  {wantPhoto && (
                    <PhotoEvidenceInput
                      complaintText={message}
                      photos={photos}
                      onChange={setPhotos}
                    />
                  )}
                </>
              )}

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded-lg border border-slate-300 dark:border-[#243252] px-4 py-2 text-xs font-semibold"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(4)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-5 py-2.5 text-xs font-bold text-white dark:text-[#05070F]"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-4">
              {selectedFlow === 'safety_harassment' && (
                <>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#EBF2FF]">
                    Photo ke saath ya Bina photo ke? (Optional)
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setWantPhoto(false)}
                      className={`rounded-xl border p-3.5 text-left text-xs font-semibold ${
                        !wantPhoto
                          ? 'border-[#059669] dark:border-[#4DFFB0] bg-emerald-500/10'
                          : 'border-slate-300 dark:border-[#243252]'
                      }`}
                    >
                      Bina photo ke bhejein
                    </button>
                    <button
                      type="button"
                      onClick={() => setWantPhoto(true)}
                      className={`rounded-xl border p-3.5 text-left text-xs font-semibold ${
                        wantPhoto
                          ? 'border-[#22E3FF] bg-[#22E3FF]/10'
                          : 'border-slate-300 dark:border-[#243252]'
                      }`}
                    >
                      Photo / Screenshot ke saath
                    </button>
                  </div>
                  {wantPhoto && (
                    <PhotoEvidenceInput
                      complaintText={message}
                      photos={photos}
                      onChange={setPhotos}
                    />
                  )}
                </>
              )}

              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3.5 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-[#0284C7] dark:text-[#22E3FF]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hum har report ko gambhirta se lete hain. Jaanch ke baad hi koi nirnay hota hai.</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {PROTOTYPE_POLICY_NOTICE}
                </div>
              </div>

              {submitting ? (
                <OrbitalLoader compact label="Aligning orbits…" />
              ) : (
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="rounded-lg border border-slate-300 dark:border-[#243252] px-4 py-2 text-xs font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={!message.trim()}
                    onClick={() => void handleSubmitWizard()}
                    className="rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-5 py-2.5 text-xs font-bold text-white dark:text-[#05070F] disabled:opacity-40"
                  >
                    Submit Confidential Report
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
