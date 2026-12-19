// src/types/agentSubmission.ts

export type FieldInputType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'file_upload'
  | 'date';

export type ReviewStatus = 'pending' | 'auto_populated' | 'flagged' | 'approved';

export interface FieldValidationRules {
  required?: boolean;
  minChars?: number;
  maxChars?: number;
  minWords?: number;
  maxWords?: number;
  pattern?: string;
  options?: string[]; // For select/radio/checkbox
}

export interface SubmissionFormField {
  id: string;
  name: string;
  label: string;
  type: FieldInputType;
  category: 'administrative' | 'technical_narrative' | 'financial' | 'compliance' | 'impact';
  rules: FieldValidationRules;
  suggestedAnswer: string;
  originalAnswer?: string;
  vaultProvenanceKey?: string; // Links to exact document in NgoProfile
  confidenceScore: number;     // 0.0 to 1.0
  reviewStatus: ReviewStatus;
  needsHumanReview: boolean;
  reviewComments?: string;
  lastModified: string;
}

export interface StepPageSchema {
  stepId: string;
  stepNumber: number;
  title: string;
  description?: string;
  fingerprint: string; // Hash of field IDs to detect form version shifts
  isCompleted: boolean;
  isValidated: boolean;
  fields: SubmissionFormField[];
}

export interface WizardSubmissionSession {
  schemaVersion: number;
  sessionId: string;
  funderName: string;
  portalUrl: string;
  currentStepIndex: number;
  isPausedForAuth: boolean; // MFA/CAPTCHA checkpoint
  steps: StepPageSchema[];
  auditLog: SubmissionAuditRecord[];
  updatedAt: string;
}

export interface SubmissionAuditRecord {
  id: string;
  timestamp: string;
  stepNumber: number;
  fieldId: string;
  action: 'auto_fill' | 'human_edit' | 'copilot_refine' | 'approved';
  previousValue: string;
  newValue: string;
  source: 'gemini_agent' | 'applicant_vault' | 'manual_entry';
}