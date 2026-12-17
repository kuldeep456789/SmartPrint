export interface SelectedDocument {
  file: File | null;
  fileName: string | null;
  pageCount: number;
  fileSize: number;
  mimeType: string | null;
  parsedAt: string | null;
}

export type DocumentValidationErrorCode =
  | "INVALID_EXTENSION"
  | "INVALID_MIME_TYPE"
  | "INVALID_PDF_HEADER"
  | "FILE_TOO_LARGE"
  | "EMPTY_FILE"
  | "PASSWORD_PROTECTED"
  | "CORRUPT_OR_UNREADABLE"
  | "NO_PAGES";

export interface DocumentValidationResult {
  valid: boolean;
  errorCode?: DocumentValidationErrorCode;
  errorMessage?: string;
  pageCount?: number;
}
