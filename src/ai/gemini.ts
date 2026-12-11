export const GEMINI_MODEL = 'gemini-4-hydrogen';

import type {
  AITriageResult,
  ClarifierCheckResult,
  ClarifierQA,
  PhotoAICheckResult,
} from '../types';
import {
  analyzeSafetyIntakeLocal,
  checkClarificationLocal,
  localPhotoCheckPending,
  localPhotoCheckUnavailable,
  triageComplaintLocal,
} from './localEngine';

const AI_TIMEOUT_MS = 8000;

let forceOfflineSimulation = false;
let simulateNetworkOffline = false;

export function setForceOfflineSimulation(enabled: boolean): void {
  forceOfflineSimulation = enabled;
}

export function getForceOfflineSimulation(): boolean {
  return forceOfflineSimulation;
}

export function setSimulateNetworkOffline(enabled: boolean): void {
  simulateNetworkOffline = enabled;
}

export function getSimulateNetworkOffline(): boolean {
  return simulateNetworkOffline;
}

export function isAppOffline(): boolean {
  if (simulateNetworkOffline) return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return false;
}

async function fetchWithTimeout<T>(url: string, body: unknown): Promise<T> {
  if (forceOfflineSimulation || isAppOffline()) {
    throw new Error('SIMULATED_OR_NETWORK_OFFLINE');
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }

    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function runClarifierCheck(
  message: string,
  history: ClarifierQA[] = []
): Promise<ClarifierCheckResult> {
  try {
    const remote = await fetchWithTimeout<Omit<ClarifierCheckResult, 'engine'>>(
      '/api/ai/clarify',
      {
        model: GEMINI_MODEL,
        message,
        history,
      }
    );

    if (
      typeof remote?.handoffReady === 'boolean' &&
      typeof remote?.sensitivity === 'string'
    ) {
      return {
        handoffReady: remote.handoffReady,
        missingFields: Array.isArray(remote.missingFields) ? remote.missingFields : [],
        nextQuestion: remote.nextQuestion ? remote.nextQuestion : null,
        quickReplies: Array.isArray(remote.quickReplies) ? remote.quickReplies : [],
        languageStyle: remote.languageStyle ?? 'english',
        sensitivity: remote.sensitivity,
        engine: 'gemini',
      };
    }

    throw new Error('INVALID_GEMINI_CLARIFY_SHAPE');
  } catch {
    return checkClarificationLocal(message, history);
  }
}

export async function runAITriage(
  message: string,
  clarifierLog: ClarifierQA[] = []
): Promise<AITriageResult> {
  try {
    const remote = await fetchWithTimeout<Omit<AITriageResult, 'engine'>>(
      '/api/ai/triage',
      {
        model: GEMINI_MODEL,
        message,
        clarifierLog,
      }
    );

    if (remote && remote.category && remote.priority && remote.suggestedTeam) {
      return {
        ...remote,
        receivingTeamSteps:
          Array.isArray(remote.receivingTeamSteps) && remote.receivingTeamSteps.length > 0
            ? remote.receivingTeamSteps
            : [remote.nextAction || 'Inspect issue and confirm resolution with student.'],
        confidence:
          typeof remote.confidence === 'number'
            ? Math.min(1, Math.max(0.1, remote.confidence))
            : 0.88,
        engine: 'gemini',
      };
    }

    throw new Error('INVALID_GEMINI_TRIAGE_SHAPE');
  } catch {
    return triageComplaintLocal(message, clarifierLog);
  }
}

export async function runPhotoCheckWithGemini(
  base64: string,
  mimeType: string,
  complaintText: string
): Promise<PhotoAICheckResult> {
  if (isAppOffline()) {
    return localPhotoCheckPending();
  }
  try {
    const remote = await fetchWithTimeout<{
      relevance: 'match' | 'partial' | 'mismatch';
      relevanceReason: string;
      contentFlags: {
        explicit: boolean;
        violent: boolean;
        personalDocuments: boolean;
        faces: boolean;
      };
      aiGeneratedSuspicion: 'low' | 'medium' | 'high';
      suspicionCues: string;
      manipulationCues: string;
      quality: 'good' | 'blurry' | 'dark' | 'blurry_and_dark';
      summaryNote: string;
    }>('/api/ai/photo-check', {
      model: GEMINI_MODEL,
      base64,
      mimeType,
      complaintText,
    });

    if (remote && remote.relevance && remote.contentFlags) {
      return {
        status: 'ok',
        relevance: remote.relevance,
        relevanceReason: remote.relevanceReason || 'Assessed against complaint description.',
        contentFlags: remote.contentFlags,
        aiGeneratedSuspicion: remote.aiGeneratedSuspicion ?? 'low',
        suspicionCues: remote.suspicionCues ?? '',
        manipulationCues: remote.manipulationCues ?? '',
        quality: remote.quality ?? 'good',
        summaryNote: remote.summaryNote || 'Advisory AI vision check completed.',
        engine: 'gemini',
      };
    }

    return localPhotoCheckUnavailable();
  } catch {
    // Module D3: If API is unavailable, NEVER invent results
    return isAppOffline() ? localPhotoCheckPending() : localPhotoCheckUnavailable();
  }
}

export async function runSafetyAnalysis(
  message: string,
  params: {
    locationRoom: string;
    incidentDate: string;
    startTime: string;
    endTime: string;
    approximateTime: boolean;
    witnesses: string;
    safeRightNow: boolean;
    hasPhoto: boolean;
    hasPriorReports: boolean;
  }
) {
  const local = analyzeSafetyIntakeLocal(message, params);
  try {
    const remote = await fetchWithTimeout<{
      harassmentType: string;
      urgency: 'Immediate' | 'High' | 'Standard';
      missingDetails: string[];
      evidenceStrength: 'Needs more details' | 'Some supporting details' | 'Well-supported';
    }>('/api/ai/safety-analyze', {
      model: GEMINI_MODEL,
      message,
      intake: params,
      hasPhoto: params.hasPhoto,
      hasPriorReports: params.hasPriorReports,
    });

    if (remote && remote.harassmentType && remote.evidenceStrength) {
      return {
        harassmentType: remote.harassmentType,
        urgency: remote.urgency ?? local.urgency,
        missingDetails: Array.isArray(remote.missingDetails)
          ? remote.missingDetails
          : local.missingDetails,
        evidenceChecklist: local.evidenceChecklist,
        evidenceStrength: remote.evidenceStrength,
        engine: 'gemini' as const,
      };
    }
    return local;
  } catch {
    return local;
  }
}

