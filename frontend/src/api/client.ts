import type {
  AskRequest,
  AskResponse,
  DocumentListItem,
  DocumentPageResponse,
  DocumentUploadResponse,
  EvalRunResponse,
} from "../types/api";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        message = body.detail;
      }
    } catch {
      // Ignore non-JSON error bodies and keep default message.
    }
    throw new Error(message);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function checkHealth(): Promise<{ status: string }> {
  return request<{ status: string }>("/health");
}

export function listDocuments(): Promise<DocumentListItem[]> {
  return request<DocumentListItem[]>("/api/documents");
}

export function uploadDocument(file: File): Promise<DocumentUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  return request<DocumentUploadResponse>("/api/documents/upload", {
    method: "POST",
    body: formData,
  });
}

export function deleteDocument(documentId: string): Promise<void> {
  return request<void>(`/api/documents/${documentId}`, {
    method: "DELETE",
  });
}

export function getDocumentPage(
  documentId: string,
  pageNumber: number,
): Promise<DocumentPageResponse> {
  return request<DocumentPageResponse>(
    `/api/documents/${documentId}/pages/${pageNumber}`,
  );
}

export function askQuestion(payload: AskRequest): Promise<AskResponse> {
  return request<AskResponse>("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getLatestEval(): Promise<EvalRunResponse | null> {
  return request<EvalRunResponse | null>("/api/evals/latest");
}
