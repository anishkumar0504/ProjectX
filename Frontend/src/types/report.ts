export interface ReportSection {
  id: string;
  type?: string;
  title: string; // ✅ MUST be here
  description: string;
  enabled: boolean;
  screenshotRequired?: boolean; // ✅ Made optional to avoid conflict with 'proof'
  proof?: "required" | "optional";
  isCustom?: boolean;
  content?: string;
  prompt?: string;
}

export interface ReportTemplate {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  subject?: string;
  previewImageUrl?: string;
  screenshots?: string[];

  defaultTitle: string;
  fields: {
    id: string;
    label: string;
    type: string;
    required: boolean;
    defaultValue?: string;
  }[];
  defaultSections: ReportSection[];
  headerConfig: {
    institutionName: string;
    logoUrl?: string;
    departmentName?: string;
    subHeader?: string;
    reportTypeBadge?: string;
  };
  backendContent?: any;
  icon?: string;
  badge?: string;
}

export interface ScreenshotFile {
  id: string;
  file?: File;
  name: string;
  size: number;
  dataUrl: string;
  caption?: string;
}

export interface GenerateReportPayload {
  templateSlug: string;
  meta: {
    studentName: string;
    prn: string;
    facultyName: string;
    title: string;
    subject?: string;
    program?: string;
    school?: string;
    namePrefix?: string;
  };
  sections: string; // ✅ Changed to string (JSON.stringify)
  imageLayout: "perStep" | "architectureOnly" | "combineAll" | "none";
  useGemini: boolean;
  allowMissingProof?: boolean;
}

export interface ReportState {
  templateId: string;
  formData: Record<string, string>;
  title: string;
  sections: ReportSection[];
  screenshots: Record<string, ScreenshotFile[]>;
  currentStep: number;
  customHeaderConfig?: Partial<TemplateHeaderConfig>;
}

export interface TemplateHeaderConfig {
  institutionName: string;
  logoUrl?: string;
  departmentName?: string;
  subHeader?: string;
  reportTypeBadge?: string;
}

export interface GeneratedDocumentResponse {
  id: string;
  status: string;
  meta: any;
  hasOutput: boolean;
  pdfUrl?: string;
  docxUrl?: string;
  reportId?: string;
  filename?: string;
}

// If DynamicFormProps is defined in this file, add this:
export interface DynamicFormProps {
  template: ReportTemplate;
  formData: Record<string, string>;
  title: string;
  onTitleChange: (title: string) => void;
  onFieldChange: (fieldId: string, value: string) => void;
  onHeaderConfigChange?: (updates: Partial<TemplateHeaderConfig>) => void;
  validationErrors: string[];
}

// ✅ Type Aliases for backward compatibility with your imports
export type BackendTemplate = ReportTemplate;
export type Template = ReportTemplate;
export type GeneratedReportResponse = GeneratedDocumentResponse;
