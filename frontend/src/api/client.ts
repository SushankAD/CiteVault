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

let ownerKey = "";
export const visitorDemo = import.meta.env.VITE_VISITOR_DEMO === "true";

function demoSession(): string {
  const key = "citevault-demo-session";
  const session = sessionStorage.getItem(key) ?? crypto.randomUUID();
  sessionStorage.setItem(key, session);
  return session;
}

export async function signIn(key: string): Promise<void> {
  const token = key.trim();
  await request<void>("/api/owner", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  ownerKey = token;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (visitorDemo) headers.set("X-Demo-Session", demoSession());
  if (ownerKey) headers.set("Authorization", `Bearer ${ownerKey}`);
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
    redirect: "error",
  });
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

export async function uploadDocument(
  file: File,
): Promise<DocumentUploadResponse> {
  const partSize = 4 * 1024 * 1024;
  if (file.size > 5 * partSize)
    throw new Error("File exceeds the 20 MiB upload limit.");
  const formData = new FormData();
  if (file.size > partSize) {
    const uploadId = crypto.randomUUID();
    const partCount = Math.ceil(file.size / partSize) - 1;
    for (let part = 0; part < partCount; part++) {
      const body = new FormData();
      body.append("file", file.slice(part * partSize, (part + 1) * partSize));
      await request<void>(`/api/documents/upload/${uploadId}/${part}`, {
        method: "POST",
        body,
      });
    }
    formData.append("upload_id", uploadId);
    formData.append("part_count", String(partCount));
    formData.append("file", file.slice(partCount * partSize), file.name);
  } else {
    formData.append("file", file);
  }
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
