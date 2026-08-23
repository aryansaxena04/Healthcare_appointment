import Groq from 'groq-sdk';
import { config } from '../../config';
import { AppError } from '../../utils/errors';

const groq = new Groq({ apiKey: config.groq.apiKey });

export interface PreVisitSummary {
  urgencyLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  chiefComplaint: string;
  suggestedQuestions: string[];
}

export interface PostVisitSummary {
  patientFriendlySummary: string;
  medicationSchedule: Array<{
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
  }>;
  followUpSteps: string[];
}

const PRE_VISIT_PROMPT = `Analyze these symptoms and return a JSON object with:
- urgencyLevel: "LOW" | "MEDIUM" | "HIGH"
- chiefComplaint: string (primary concern in 1-2 sentences)
- suggestedQuestions: string[] (exactly 3 questions for the doctor)

Symptoms: {symptoms}

Return ONLY valid JSON. No markdown, no explanation.`;

const POST_VISIT_PROMPT = `Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps.

Return a JSON object with:
- patientFriendlySummary: string (clear, empathetic language, avoid medical jargon)
- medicationSchedule: array of {name, dosage, frequency, duration, instructions?}
- followUpSteps: string[] (actionable next steps for patient)

Clinical Notes: {notes}

Return ONLY valid JSON. No markdown, no explanation.`;

export async function generatePreVisitSummary(symptoms: string): Promise<PreVisitSummary> {
  const prompt = PRE_VISIT_PROMPT.replace('{symptoms}', symptoms);

  try {
    const completion = await groq.chat.completions.create({
      model: config.groq.model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 500,
      response_format: { type: 'json_object' },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new AppError('LLM returned empty response', 500, 'LLM_EMPTY_RESPONSE');
    }

    const parsed = JSON.parse(content);
    return {
      urgencyLevel: parsed.urgencyLevel?.toUpperCase() || 'MEDIUM',
      chiefComplaint: parsed.chiefComplaint || 'Symptoms provided by patient',
      suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
        ? parsed.suggestedQuestions.slice(0, 3)
        : [],
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof SyntaxError) {
      throw new AppError('LLM returned invalid JSON', 500, 'LLM_INVALID_JSON');
    }
    console.error('Pre-visit summary generation failed:', error);
    throw new AppError('Failed to generate pre-visit summary', 500, 'LLM_GENERATION_FAILED');
  }
}

export async function generatePostVisitSummary(notes: string): Promise<PostVisitSummary> {
  const prompt = POST_VISIT_PROMPT.replace('{notes}', notes);

  try {
    const completion = await groq.chat.completions.create({
      model: config.groq.model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.3,
      max_tokens: 800,
      response_format: { type: 'json_object' },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new AppError('LLM returned empty response', 500, 'LLM_EMPTY_RESPONSE');
    }

    const parsed = JSON.parse(content);
    return {
      patientFriendlySummary: parsed.patientFriendlySummary || 'Summary generated from doctor notes.',
      medicationSchedule: Array.isArray(parsed.medicationSchedule) ? parsed.medicationSchedule : [],
      followUpSteps: Array.isArray(parsed.followUpSteps) ? parsed.followUpSteps : [],
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof SyntaxError) {
      throw new AppError('LLM returned invalid JSON', 500, 'LLM_INVALID_JSON');
    }
    console.error('Post-visit summary generation failed:', error);
    throw new AppError('Failed to generate post-visit summary', 500, 'LLM_GENERATION_FAILED');
  }
}

export function getPreVisitPrompt(symptoms: string): string {
  return PRE_VISIT_PROMPT.replace('{symptoms}', symptoms);
}

export function getPostVisitPrompt(notes: string): string {
  return POST_VISIT_PROMPT.replace('{notes}', notes);
}