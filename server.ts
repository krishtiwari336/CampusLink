import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);

const CATEGORIES = [
  'Wi-Fi/Network',
  'Hostel',
  'Accounts/Fees',
  'Labs',
  'Exams',
  'Mess/Food',
  'Electrical/Maintenance',
  'Library',
  'Transport',
  'Other',
];

const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];

const SENSITIVITIES = [
  'none',
  'ragging',
  'harassment',
  'mental_health_distress',
  'medical_emergency',
];

const TEAMS = [
  'Network & IT Ops',
  'Hostel Maintenance & Warden',
  'Accounts & Finance Office',
  'Lab Systems & Technical Cell',
  'Examination Controller Cell',
  'Mess & Catering Committee',
  'Electrical & Civil Works',
  'Central Library Desk',
  'Campus Transport Office',
  'General Administration',
  'Anti-Ragging Committee',
  'Counsellor',
  'Proctor / Medical Officer',
];

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' &&
        process.env.GEMINI_API_KEY.trim().length >= 10
    );
    res.json({ ok: true, geminiConfigured: hasKey });
  });

  app.post('/api/ai/clarify', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'GEMINI_API_KEY_UNAVAILABLE' });
        return;
      }

      const { message, history = [], model: reqModel } = req.body ?? {};
      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'INVALID_MESSAGE' });
        return;
      }

      const model = ALLOWED_MODELS.has(reqModel) ? reqModel : 'gemini-4-hydrogen';

      const historyText = Array.isArray(history) && history.length > 0
        ? history
            .map((h: { question?: string; answer?: string }, idx: number) => `Q${idx + 1}: ${h.question ?? ''}\nA${idx + 1}: ${h.answer ?? ''}`)
            .join('\n')
        : 'None yet';

      const prompt = `You are a campus helpdesk intake clarifier for an Indian university. Students write in English, Hindi, or Hinglish.
First, check if the message involves any sensitive safety/health risk:
- ragging (seniors bullying/harassing freshers, late-night hostel room intimidation, forced tasks)
- harassment (stalking, sexual/verbal harassment, bullying, threats)
- mental_health_distress (self-harm, hopeless, "ab aur nahi ho paata", severe panic/depression)
- medical_emergency (fainting, unconscious, "chakkar aa rahe hain aur hosh nahi hai", bleeding, high fever/breathing trouble, accident)
- none (standard campus operational issue)

If sensitivity is NOT "none", set handoffReady=true immediately and nextQuestion="" (sensitive cases must NEVER wait for clarification).

Otherwise, check if the complaint has enough detail for the receiving campus team to act without back-and-forth:
- Hostel / Electrical: needs block/hostel + room/floor + what/since when.
- Wi-Fi/Network: needs exact location (block/room/building) + device/symptom.
- Labs: needs lab name + system/station number or equipment.
- Accounts/Fees: needs student ID/roll no + which payment/transaction/receipt issue.
- Exams: needs course/subject/exam name + specific issue.
- Mess/Food: needs mess name/hall + meal/date + issue.
- Library/Transport: needs route/bus or book/section + issue.

Original complaint: """${message}"""
Follow-up answers so far:
${historyText}

If 3 follow-up answers already exist, set handoffReady=true.
If something critical is missing, set handoffReady=false and ask ONE short, friendly question matching the student's language style (Hinglish if they wrote Hinglish, English if English). Provide 2-4 concise quickReplies chips.`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'Return strict JSON only. Detect Hinglish, Hindi, and English nuances accurately. Keep questions under 18 words.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              handoffReady: { type: Type.BOOLEAN },
              missingFields: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              nextQuestion: { type: Type.STRING },
              quickReplies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              languageStyle: {
                type: Type.STRING,
                enum: ['hinglish', 'english', 'hindi'],
              },
              sensitivity: {
                type: Type.STRING,
                enum: SENSITIVITIES,
              },
            },
            required: [
              'handoffReady',
              'missingFields',
              'nextQuestion',
              'quickReplies',
              'languageStyle',
              'sensitivity',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini clarify error:', err);
      res.status(502).json({ error: 'GEMINI_CLARIFY_FAILED' });
    }
  });

  app.post('/api/ai/triage', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'GEMINI_API_KEY_UNAVAILABLE' });
        return;
      }

      const { message, clarifierLog = [], model: reqModel } = req.body ?? {};
      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'INVALID_MESSAGE' });
        return;
      }

      const model = ALLOWED_MODELS.has(reqModel) ? reqModel : 'gemini-4-hydrogen';

      const clarifierContext =
        Array.isArray(clarifierLog) && clarifierLog.length > 0
          ? '\nAdditional student details:\n' +
            clarifierLog
              .map((c: { question?: string; answer?: string }) => `- ${c.question ?? ''}: ${c.answer ?? ''}`)
              .join('\n')
          : '';

      const prompt = `Triage this campus student complaint (may be English, Hindi, or Hinglish).
Student message: """${message}"""${clarifierContext}

Rules:
1. Check sensitivity carefully, including indirect Hinglish:
   - ragging -> sensitivity="ragging", priority="Critical", suggestedTeam="Anti-Ragging Committee"
   - harassment -> sensitivity="harassment", priority="Critical", suggestedTeam="Anti-Ragging Committee"
   - mental_health_distress -> sensitivity="mental_health_distress", priority="Critical", suggestedTeam="Counsellor"
   - medical_emergency -> sensitivity="medical_emergency", priority="Critical", suggestedTeam="Proctor / Medical Officer"
   - otherwise -> sensitivity="none" and pick the best operational team.
2. Provide a clean English translation (or polished English version if already English).
3. Provide a clear one-line summary, concise nextAction, handoffDraft for the receiving team, and 3-5 numbered plain action steps (receivingTeamSteps) telling the receiving team exactly what to do.
4. Provide a short 1-sentence "why" explaining the category/priority/risk reasoning.`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'You are CampusLink Triage AI for an Indian university. Return valid structured JSON matching the schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, enum: CATEGORIES },
              priority: { type: Type.STRING, enum: PRIORITIES },
              suggestedTeam: { type: Type.STRING, enum: TEAMS },
              nextAction: { type: Type.STRING },
              summary: { type: Type.STRING },
              englishTranslation: { type: Type.STRING },
              handoffDraft: { type: Type.STRING },
              receivingTeamSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              confidence: { type: Type.NUMBER },
              sensitivity: { type: Type.STRING, enum: SENSITIVITIES },
              why: { type: Type.STRING },
            },
            required: [
              'category',
              'priority',
              'suggestedTeam',
              'nextAction',
              'summary',
              'englishTranslation',
              'handoffDraft',
              'receivingTeamSteps',
              'confidence',
              'sensitivity',
              'why',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini triage error:', err);
      res.status(502).json({ error: 'GEMINI_TRIAGE_FAILED' });
    }
  });

  app.post('/api/ai/photo-check', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'GEMINI_API_KEY_UNAVAILABLE' });
        return;
      }

      const { base64, mimeType = 'image/jpeg', complaintText = '', model: reqModel } = req.body ?? {};
      if (!base64 || typeof base64 !== 'string') {
        res.status(400).json({ error: 'INVALID_IMAGE' });
        return;
      }

      const model = ALLOWED_MODELS.has(reqModel) ? reqModel : 'gemini-4-hydrogen';

      const imagePart = {
        inlineData: {
          mimeType,
          data: base64,
        },
      };

      const textPart = {
        text: `Analyze this uploaded photo evidence for a campus helpdesk complaint.
Written complaint text: """${complaintText}"""

Provide an advisory structured assessment:
1. relevance: "match", "partial", or "mismatch" compared with the written complaint, plus a short 1-line relevanceReason.
2. contentFlags: boolean flags for explicit (nudity/sexual/abusive), violent (graphic injury/weapon), personalDocuments (ID card/bank details/phone number visible), and faces (identifiable human faces).
3. aiGeneratedSuspicion: "low", "medium", or "high" with visible cues if any (e.g., warped text, unnatural skin/edges), plus manipulationCues. Note: be conservative; only flag medium/high if clear visual artifacts appear.
4. quality: "good", "blurry", "dark", or "blurry_and_dark".
5. summaryNote: one concise neutral sentence for human reviewers.`,
      };

      const response = await ai.models.generateContent({
        model,
        contents: { parts: [imagePart, textPart] },
        config: {
          systemInstruction:
            'You are an advisory campus evidence assistant. Never accuse users of lying or fabricating. Return strict JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              relevance: { type: Type.STRING, enum: ['match', 'partial', 'mismatch'] },
              relevanceReason: { type: Type.STRING },
              contentFlags: {
                type: Type.OBJECT,
                properties: {
                  explicit: { type: Type.BOOLEAN },
                  violent: { type: Type.BOOLEAN },
                  personalDocuments: { type: Type.BOOLEAN },
                  faces: { type: Type.BOOLEAN },
                },
                required: ['explicit', 'violent', 'personalDocuments', 'faces'],
              },
              aiGeneratedSuspicion: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
              suspicionCues: { type: Type.STRING },
              manipulationCues: { type: Type.STRING },
              quality: {
                type: Type.STRING,
                enum: ['good', 'blurry', 'dark', 'blurry_and_dark'],
              },
              summaryNote: { type: Type.STRING },
            },
            required: [
              'relevance',
              'relevanceReason',
              'contentFlags',
              'aiGeneratedSuspicion',
              'suspicionCues',
              'manipulationCues',
              'quality',
              'summaryNote',
            ],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini photo-check error:', err);
      res.status(502).json({ error: 'GEMINI_PHOTO_CHECK_FAILED' });
    }
  });

  app.post('/api/ai/safety-analyze', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'GEMINI_API_KEY_UNAVAILABLE' });
        return;
      }

      const { message = '', intake = {}, hasPhoto = false, hasPriorReports = false, model: reqModel } =
        req.body ?? {};
      const model = ALLOWED_MODELS.has(reqModel) ? reqModel : 'gemini-4-hydrogen';

      const prompt = `Analyze this campus safety / harassment intake neutrally for the Welfare & Grievance Desk (ICC).
IMPORTANT ETHICAL RULE: Never judge whether the reporter is lying, never compute a credibility score, and never suggest a report is fake. Only organize what details are present and what additional operational context could help the committee.

Report description: """${message}"""
Intake metadata: ${JSON.stringify(intake)}
Has photo/screenshot: ${Boolean(hasPhoto)}
Prior related reports in system: ${Boolean(hasPriorReports)}

Return JSON with:
- harassmentType (e.g., "Verbal / Street Harassment", "Stalking / Following", "Online / Cyber Harassment", "Hostel / Late-night Intimidation", "Workplace / Academic Harassment", "Physical Safety Threat")
- urgency ("Immediate", "High", or "Standard")
- missingDetails (array of neutral items like "Exact room number" or "Witness contact" if missing)
- evidenceStrength ("Needs more details", "Some supporting details", or "Well-supported" based purely on completeness of time/place/witness/media details)`;

      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'Return strict neutral JSON for Welfare Desk triage. Never mention credibility or falsehood.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              harassmentType: { type: Type.STRING },
              urgency: { type: Type.STRING, enum: ['Immediate', 'High', 'Standard'] },
              missingDetails: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              evidenceStrength: {
                type: Type.STRING,
                enum: ['Needs more details', 'Some supporting details', 'Well-supported'],
              },
            },
            required: ['harassmentType', 'urgency', 'missingDetails', 'evidenceStrength'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini safety-analyze error:', err);
      res.status(502).json({ error: 'GEMINI_SAFETY_ANALYZE_FAILED' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusLink server running on http://localhost:${PORT}`);
  });
}

startServer();
