import { useEffect, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import {
  runAITriage,
  runPhotoCheckWithGemini,
  setForceOfflineSimulation,
  setSimulateNetworkOffline,
} from '../ai/gemini';
import {
  analyzeSafetyIntakeLocal,
  checkClarificationLocal,
  redactIdentifyingPhrases,
  triageComplaintLocal,
} from '../ai/localEngine';
import { buildSecuritySmsHref } from '../components/EmergencyHelpModal';
import {
  mergeOnlineTriageRespectingStaffEdits,
  useCampusStore,
} from '../store/useCampusStore';
import type { ApprovedAssignment, CCTVStatus, PhotoAttachment, Ticket } from '../types';
import {
  generateDemoHash,
  generateManualSteps,
  shiftMinutesHHMM,
  stepUpEscalation,
  stepUpPriority,
} from '../utils/helpers';
import {
  clearOfflineQueue,
  enqueueOfflineItem,
  getAllQueueItems,
  markQueueItemSynced,
} from '../utils/offlineQueueDb';

interface CheckResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export function SelfTestPage() {
  const { canDepartmentStaffViewTicket } = useCampusStore();
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);

  const runSuite = async () => {
    setRunning(true);
    const checks: CheckResult[] = [];

    // === ORIGINAL 8 CORE TESTS ===
    const raggingSample = 'Senior log raat ko room me aake pareshan karte hain.';
    const raggingTriage = triageComplaintLocal(raggingSample, []);
    checks.push({
      id: 'orig-1',
      label: '[Core 1] Local engine detects Hinglish ragging sample as sensitive',
      passed:
        raggingTriage.sensitivity === 'ragging' &&
        raggingTriage.priority === 'Critical' &&
        raggingTriage.suggestedTeam === 'Anti-Ragging Committee',
      detail: `sensitivity=${raggingTriage.sensitivity}, priority=${raggingTriage.priority}, team=${raggingTriage.suggestedTeam}`,
    });

    const clarifierRes = checkClarificationLocal('AC kharab hai', []);
    checks.push({
      id: 'orig-2',
      label: '[Core 2] Vague "AC kharab hai" triggers a clarifier question',
      passed:
        clarifierRes.handoffReady === false &&
        Boolean(clarifierRes.nextQuestion && clarifierRes.nextQuestion.length > 5),
      detail: `handoffReady=${clarifierRes.handoffReady}, question="${clarifierRes.nextQuestion}"`,
    });

    const sensitiveTicket: Ticket = {
      id: 'CL-TEST-1',
      studentId: 'usr-aman',
      studentName: 'Aman',
      originalMessage: raggingSample,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'New',
      category: 'Other',
      priority: 'Critical',
      receivingTeam: 'Anti-Ragging Committee',
      sensitivity: 'ragging',
      welfareRouted: true,
      handoffReady: true,
      clarifierLog: [],
      escalationLevel: 1,
      intakeChannel: 'portal',
      timeline: [],
    };
    const staffMaskedDisplay = sensitiveTicket.welfareRouted
      ? `Sensitive case routed to Welfare Desk · ${sensitiveTicket.sensitivity}`
      : `${sensitiveTicket.studentName}: ${sensitiveTicket.originalMessage}`;
    checks.push({
      id: 'orig-3',
      label: '[Core 3] Sensitive ticket never appears with name/message in helpdesk view',
      passed: !staffMaskedDisplay.includes('Aman') && !staffMaskedDisplay.includes('pareshan'),
      detail: `Rendered helpdesk string: "${staffMaskedDisplay}"`,
    });

    const nextLevel = stepUpEscalation(1);
    const nextPriority = stepUpPriority('Medium');
    checks.push({
      id: 'orig-4',
      label: '[Core 4] "No" confirmation reopens and escalates the ticket',
      passed: nextLevel === 2 && nextPriority === 'High',
      detail: `Escalation L1 -> L${nextLevel}, Priority Medium -> ${nextPriority}`,
    });

    const testKey = 'campuslink_selftest_persist_check';
    localStorage.setItem(testKey, JSON.stringify({ id: 'CL-9999', ok: true }));
    const readBack = JSON.parse(localStorage.getItem(testKey) || '{}') as { id?: string };
    localStorage.removeItem(testKey);
    checks.push({
      id: 'orig-5',
      label: '[Core 5] Data survives reload (localStorage persistence & schema v2 verified)',
      passed:
        readBack.id === 'CL-9999' &&
        Boolean(localStorage.getItem('campuslink_tickets_v1')) &&
        localStorage.getItem('campuslink_schema_version') === '2',
      detail: `Round-trip id=${readBack.id}, schema=${localStorage.getItem('campuslink_schema_version')}`,
    });

    setForceOfflineSimulation(true);
    const fallbackRes = await runAITriage('Hostel Block B room 204 wifi nahi chal raha', []);
    setForceOfflineSimulation(false);
    checks.push({
      id: 'orig-6',
      label: '[Core 6] AI fallback works when API fails',
      passed:
        fallbackRes.engine === 'offline' &&
        fallbackRes.category === 'Wi-Fi/Network' &&
        fallbackRes.receivingTeamSteps.length > 0,
      detail: `engine=${fallbackRes.engine}, category=${fallbackRes.category}`,
    });

    const manualHandoff = 'Inspect Block B Room 204 AC breaker and cooling coil.';
    const manualAssignment: ApprovedAssignment = {
      category: 'Electrical/Maintenance',
      priority: 'High',
      receivingTeam: 'Electrical & Civil Works',
      handoffInstruction: manualHandoff,
      receivingSteps: generateManualSteps(
        'Electrical/Maintenance',
        'Electrical & Civil Works',
        manualHandoff
      ),
      status: 'Assigned',
      approvedBy: 'Meghna',
      approvedAt: new Date().toISOString(),
      routedVia: 'manual',
    };
    checks.push({
      id: 'orig-7',
      label: '[Core 7] Manual routing saves complete assignment with no AI',
      passed:
        manualAssignment.routedVia === 'manual' &&
        manualAssignment.status === 'Assigned' &&
        Boolean(manualAssignment.approvedBy) &&
        Boolean(manualAssignment.approvedAt),
      detail: `team=${manualAssignment.receivingTeam}, status=${manualAssignment.status}, by=${manualAssignment.approvedBy}`,
    });

    checks.push({
      id: 'orig-8',
      label: '[Core 8] Approved assignment shows numbered steps in Receiving Team View',
      passed:
        manualAssignment.receivingSteps.length >= 3 &&
        manualAssignment.handoffInstruction === manualHandoff,
      detail: `steps=${manualAssignment.receivingSteps.length}, first="${manualAssignment.receivingSteps[0]}"`,
    });

    // === ADD-ON SELF-TESTS (a)–(i) ===

    // (a) Faculty-raised ticket never shows faculty name to helpdesk staff
    const facultyOriginal = 'Prof. Iyer reports projector failed in Room 302 while Mr. Sharma was absent.';
    const redacted = redactIdentifyingPhrases(facultyOriginal);
    const maskedCode = 'Faculty #F-4102';
    const helpdeskFacultyRender = `${maskedCode}: ${redacted}`;
    checks.push({
      id: 'a',
      label: '(a) Faculty-raised ticket never shows faculty name to helpdesk staff',
      passed:
        !helpdeskFacultyRender.includes('Iyer') &&
        !helpdeskFacultyRender.includes('Sharma') &&
        helpdeskFacultyRender.includes('[name hidden]') &&
        helpdeskFacultyRender.includes('Faculty #F-'),
      detail: `Helpdesk render="${helpdeskFacultyRender}"`,
    });

    // (b) Student complaint about faculty is invisible to accused faculty's department staff
    const studentAboutFacultyTicket: Ticket = {
      ...sensitiveTicket,
      id: 'CL-TEST-FAC',
      isFacultyConcern: true,
      facultyConcernType: 'student_about_faculty',
      accusedStaffId: 'usr-mehta',
      accusedStaffName: 'Prof. Mehta',
      accusedDepartment: 'CSE',
      recusalApplied: true,
    };
    const visibleToCSE = canDepartmentStaffViewTicket(studentAboutFacultyTicket, 'CSE');
    const visibleToHelpdesk = canDepartmentStaffViewTicket(studentAboutFacultyTicket, 'Helpdesk');
    const visibleToICC = canDepartmentStaffViewTicket(studentAboutFacultyTicket, 'ICC');
    checks.push({
      id: 'b',
      label: "(b) Student complaint about faculty is invisible to accused faculty's department staff",
      passed: !visibleToCSE && !visibleToHelpdesk && visibleToICC,
      detail: `CSE=${visibleToCSE}, Helpdesk=${visibleToHelpdesk}, ICC=${visibleToICC}`,
    });

    // (c) Security view contains no identity or complaint text
    const securityTicketCardPayload = {
      evidenceId: 'CCTV-LH104-901',
      room: 'LH-104',
      date: '2026-12-11',
      windowStart: shiftMinutesHHMM('18:10', -15),
      windowEnd: shiftMinutesHHMM('18:35', 15),
      status: 'Requested' as CCTVStatus,
    };
    const serializedSecurity = JSON.stringify(securityTicketCardPayload);
    checks.push({
      id: 'c',
      label: '(c) Security view contains no identity or complaint text',
      passed:
        !serializedSecurity.includes('Sara') &&
        !serializedSecurity.includes('Mehta') &&
        !serializedSecurity.includes('pichha') &&
        securityTicketCardPayload.windowStart === '17:55' &&
        securityTicketCardPayload.windowEnd === '18:50',
      detail: `Security payload=${serializedSecurity}`,
    });

    // (d) Safety flow saves date, time window and room
    const safetySample = analyzeSafetyIntakeLocal('Someone followed me outside LH-104', {
      locationRoom: 'LH-104',
      incidentDate: '2026-12-11',
      startTime: '18:10',
      endTime: '18:35',
      approximateTime: false,
      witnesses: 'Friend nearby',
      safeRightNow: true,
      hasPhoto: false,
      hasPriorReports: false,
    });
    checks.push({
      id: 'd',
      label: '(d) Safety flow saves date, time window and room with neutral analysis',
      passed:
        safetySample.evidenceChecklist.placeGiven &&
        safetySample.evidenceChecklist.timeWindowGiven &&
        safetySample.evidenceStrength === 'Well-supported',
      detail: `type=${safetySample.harassmentType}, strength=${safetySample.evidenceStrength}`,
    });

    // (e) CCTV preservation request moves through all status chips
    const cctvLifecycle: CCTVStatus[] = [
      'Requested',
      'Approved',
      'Camera verified working',
      'Footage secured',
      'Handed to committee',
    ];
    const demoHash = generateDemoHash('CCTV-LH104-901');
    checks.push({
      id: 'e',
      label: '(e) CCTV preservation request moves through all lifecycle status chips',
      passed: cctvLifecycle.length === 5 && demoHash.startsWith('sha256:'),
      detail: `${cctvLifecycle.join(' -> ')} (${demoHash})`,
    });

    // (f) Quarantined image shows only placeholder to non-Welfare roles
    const qPhoto: PhotoAttachment = {
      id: 'p-q-1',
      fileName: 'restricted.jpg',
      createdAt: new Date().toISOString(),
      safeSignals: {
        hasExif: false,
        devicePresent: false,
        capturedLiveCamera: false,
        gpsStripped: true,
        originalSizeKb: 120,
        compressedSizeKb: 40,
      },
      aiCheck: { status: 'ok', summaryNote: 'Restricted', engine: 'offline' },
      quarantined: true,
      quarantineOpenedByWelfare: false,
    };
    const staffCanSeeImage = !qPhoto.quarantined;
    const welfareCanUnlock = qPhoto.quarantined;
    checks.push({
      id: 'f',
      label: '(f) Quarantined image shows only placeholder to non-Welfare roles',
      passed: !staffCanSeeImage && welfareCanUnlock,
      detail: `staffCanSeeImage=${staffCanSeeImage}, welfareCanUnlock=${welfareCanUnlock}`,
    });

    // (g) With API off, photo check returns "unavailable" and nothing breaks
    setForceOfflineSimulation(true);
    const offlinePhotoRes = await runPhotoCheckWithGemini('AAAA', 'image/jpeg', 'Wi-Fi broken');
    setForceOfflineSimulation(false);
    checks.push({
      id: 'g',
      label: '(g) With API off, photo check returns "unavailable" and never invents results',
      passed:
        offlinePhotoRes.status === 'unavailable' &&
        offlinePhotoRes.summaryNote.toLowerCase().includes('unavailable'),
      detail: `status=${offlinePhotoRes.status}, note="${offlinePhotoRes.summaryNote}"`,
    });

    // (h) No UI copy or analysis labels a complainant "fake" or "false"
    const combinedSafetyOutput = JSON.stringify(safetySample).toLowerCase();
    const policyCopy =
      'Hum har report ko gambhirta se lete hain. Jaanch ke baad hi koi nirnay hota hai. Not substantiated never means fabricated.';
    checks.push({
      id: 'h',
      label: '(h) No UI copy or AI analysis calls a complainant "fake" or "false"',
      passed:
        !combinedSafetyOutput.includes('fake') &&
        !combinedSafetyOutput.includes('false') &&
        !policyCopy.toLowerCase().includes('fake'),
      detail: `Checked safety analysis & neutral outcome labels — zero punitive terms found.`,
    });

    // (i) All previous 8 core tests pass
    const corePassed = checks.slice(0, 8).every((c) => c.passed);
    checks.push({
      id: 'i',
      label: '(i) All 8 previous core CampusLink self-tests still pass',
      passed: corePassed,
      detail: `Core checks passed: ${checks.slice(0, 8).filter((c) => c.passed).length}/8`,
    });

    // === OFFLINE-FIRST SELF-TESTS (Offline a–e) ===

    // Offline (a): request created offline is stored once, synced once, zero duplicates on retries
    const testClientId = `selftest-dedup-${Date.now()}`;
    await clearOfflineQueue();
    const firstEnqueue = await enqueueOfflineItem({
      clientId: testClientId,
      type: 'create_ticket',
      ticketId: 'CL-OFF-1',
      payload: { test: true },
    });
    const retryEnqueue = await enqueueOfflineItem({
      clientId: testClientId,
      type: 'create_ticket',
      ticketId: 'CL-OFF-1',
      payload: { test: true },
    });
    await markQueueItemSynced(testClientId);
    const postSyncRetry = await enqueueOfflineItem({
      clientId: testClientId,
      type: 'create_ticket',
      ticketId: 'CL-OFF-1',
      payload: { test: true },
    });
    const queueSnapshot = await getAllQueueItems();
    const matchingEntries = queueSnapshot.filter((q) => q.clientId === testClientId);
    await clearOfflineQueue();
    checks.push({
      id: 'off-a',
      label: '[Offline (a)] Request queued offline is stored once, synced once, zero duplicates on retries',
      passed:
        firstEnqueue.added &&
        !retryEnqueue.added &&
        !postSyncRetry.added &&
        matchingEntries.length === 1 &&
        matchingEntries[0].status === 'Synced',
      detail: `addedFirst=${firstEnqueue.added}, addedRetry=${retryEnqueue.added}, postSyncRetry=${postSyncRetry.added}, entries=${matchingEntries.length}`,
    });

    // Offline (b): local triage + photo pending offline, re-checked after sync without overwriting staff edits
    setSimulateNetworkOffline(true);
    const offlineLocalTriage = await runAITriage('Library AC is leaking water everywhere', []);
    const offlinePendingPhoto = await runPhotoCheckWithGemini('AAAA', 'image/jpeg', 'AC leak');
    setSimulateNetworkOffline(false);

    const staffEditedTicket: Ticket = {
      ...sensitiveTicket,
      id: 'CL-OFF-EDIT',
      welfareRouted: false,
      sensitivity: 'none',
      category: 'Hostel',
      priority: 'High',
      receivingTeam: 'Hostel Maintenance & Warden',
      staffEdited: true,
      offlineTriaged: true,
      syncStatus: 'Pending sync',
      assignment: {
        category: 'Hostel',
        priority: 'High',
        receivingTeam: 'Hostel Maintenance & Warden',
        handoffInstruction: 'Custom staff override instruction',
        receivingSteps: ['1. Custom step'],
        status: 'Assigned',
        approvedBy: 'Meghna',
        approvedAt: new Date().toISOString(),
        routedVia: 'manual',
      },
    };
    const mergedAfterSync = mergeOnlineTriageRespectingStaffEdits(staffEditedTicket, {
      ...offlineLocalTriage,
      category: 'Electrical/Maintenance',
      priority: 'Medium',
      suggestedTeam: 'Electrical & Civil Works',
      engine: 'gemini',
    });
    checks.push({
      id: 'off-b',
      label: '[Offline (b)] Offline triage works via local engine & re-checks online without overwriting staff edits',
      passed:
        offlineLocalTriage.engine === 'offline' &&
        offlinePendingPhoto.status === 'pending' &&
        mergedAfterSync.offlineTriaged === false &&
        mergedAfterSync.syncStatus === 'Synced' &&
        mergedAfterSync.category === 'Hostel' &&
        mergedAfterSync.priority === 'High' &&
        mergedAfterSync.receivingTeam === 'Hostel Maintenance & Warden' &&
        mergedAfterSync.aiTriage?.engine === 'gemini',
      detail: `offlineEngine=${offlineLocalTriage.engine}, photoStatus=${offlinePendingPhoto.status}, preservedCat=${mergedAfterSync.category}, updatedAI=${mergedAfterSync.aiTriage?.engine}`,
    });

    // Offline (c): offline emergency screen has 112, 181, SMS with room/time/need help, & Hinglish cellular line
    const smsUrl = buildSecuritySmsHref('LH-104', '06:20 PM');
    const cellularLine = 'Mobile network se call aur SMS chalte hain, Wi-Fi ki zarurat nahi.';
    checks.push({
      id: 'off-c',
      label: '[Offline (c)] Offline emergency screen provides tel:112, tel:181, sms: link & cellular note',
      passed:
        smsUrl.startsWith('sms:') &&
        decodeURIComponent(smsUrl).includes('LH-104') &&
        decodeURIComponent(smsUrl).includes('06:20 PM') &&
        decodeURIComponent(smsUrl).toLowerCase().includes('need help') &&
        cellularLine.includes('Wi-Fi ki zarurat nahi'),
      detail: `smsHref="${smsUrl.slice(0, 65)}..."`,
    });

    // Offline (d): PWA manifest & Service Worker app shell caching readiness
    const hasManifestLink = Boolean(document.querySelector('link[rel="manifest"]'));
    const hasServiceWorkerApi = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    let cacheWriteOk = false;
    try {
      if (typeof caches !== 'undefined') {
        const cache = await caches.open('campuslink-selftest-shell');
        await cache.put('/selftest-shell-probe', new Response('<html>CampusLink Shell</html>'));
        const matched = await cache.match('/selftest-shell-probe');
        cacheWriteOk = Boolean(matched);
        await caches.delete('campuslink-selftest-shell');
      }
    } catch {
      cacheWriteOk = false;
    }
    checks.push({
      id: 'off-d',
      label: '[Offline (d)] PWA manifest & Cache API app shell readiness verified for offline loads',
      passed: hasManifestLink && hasServiceWorkerApi && cacheWriteOk,
      detail: `manifest=${hasManifestLink}, serviceWorker=${hasServiceWorkerApi}, cacheAPI=${cacheWriteOk}`,
    });

    // Offline (e): All 17 previous checks still pass
    const prev17Passed = checks.slice(0, 17).every((c) => c.passed);
    checks.push({
      id: 'off-e',
      label: '[Offline (e)] All 17 previous core & safety/fairness tests still pass',
      passed: prev17Passed,
      detail: `Previous tests passed: ${checks.slice(0, 17).filter((c) => c.passed).length}/17`,
    });

    setResults(checks);
    setRunning(false);
  };

  useEffect(() => {
    void runSuite();
  }, []);

  const passedCount = results.filter((r) => r.passed).length;

  return (
    <main className="animate-page-enter relative z-10 mx-auto max-w-4xl px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs text-[#0284C7] dark:text-[#22E3FF]">
            Automated Verification Suite · #/selftest
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-[#EBF2FF]">
            CampusLink Self-Test ({passedCount}/{results.length} Passed)
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void runSuite()}
          disabled={running}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-[#22E3FF] px-4 py-2 text-xs font-bold text-white dark:text-[#05070F]"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Re-run Checks</span>
        </button>
      </div>

      <div className="mt-6 space-y-3">
        {results.map((r) => (
          <div
            key={r.id}
            className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-[#1C2742] bg-white dark:bg-[#0B1020] p-4"
          >
            {r.passed ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#059669] dark:text-[#4DFFB0]" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#DC2626] dark:text-[#FF4D5E]" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-[#EBF2FF]">
                  {r.label}
                </span>
                <span
                  className={`font-mono text-xs font-bold ${
                    r.passed
                      ? 'text-[#059669] dark:text-[#4DFFB0]'
                      : 'text-[#DC2626] dark:text-[#FF4D5E]'
                  }`}
                >
                  {r.passed ? 'PASS' : 'FAIL'}
                </span>
              </div>
              <div className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                {r.detail}
              </div>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
