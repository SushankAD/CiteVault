import {
  AlertCircle,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { version } from "../package.json";

import {
  API_BASE_URL,
  askQuestion,
  checkHealth,
  deleteDocument,
  getLatestEval,
  listDocuments,
  signIn,
  uploadDocument,
  visitorDemo,
} from "./api/client";
import { ChatPanel, type ChatMessage } from "./components/ChatPanel";
import { DocumentSidebar } from "./components/DocumentSidebar";
import { SourceViewer } from "./components/SourceViewer";
import type { Citation, DocumentListItem, EvalRunResponse } from "./types/api";

const privateLibrary = import.meta.env.VITE_PRIVATE_LIBRARY === "true";

export function App() {
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [activeMessageCitations, setActiveMessageCitations] = useState<
    Citation[]
  >([]);
  const [latestEval, setLatestEval] = useState<EvalRunResponse | null>(null);
  const [isConnected, setIsConnected] = useState<boolean | null>(null);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [owner, setOwner] = useState(false);
  const [signingIn, setSigningIn] = useState(privateLibrary);
  const [checkingKey, setCheckingKey] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const libraryRevision = useRef(0);

  const removeDocuments = useCallback((ids: string[]) => {
    setDocuments((prev) => prev.filter((doc) => !ids.includes(doc.id)));
    setSelectedDocumentId((id) => (id && ids.includes(id) ? null : id));
    if (visitorDemo) {
      libraryRevision.current++;
      setMessages((prev) =>
        prev.filter(
          (message) =>
            !message.citations.some((c) => ids.includes(c.document_id)),
        ),
      );
    }
    setActiveCitation((citation) =>
      citation && ids.includes(citation.document_id) ? null : citation,
    );
    setActiveMessageCitations((prev) =>
      prev.filter((c) => !ids.includes(c.document_id)),
    );
  }, []);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [health, docs, evalRun] = await Promise.all([
          checkHealth().catch(() => null),
          privateLibrary ? [] : listDocuments(),
          privateLibrary || visitorDemo ? null : getLatestEval(),
        ]);
        setIsConnected(health?.status === "ok");
        setDocuments(docs);
        setLatestEval(evalRun);
      } catch (err) {
        setIsConnected(false);
        setError(
          err instanceof Error ? err.message : "Failed to load initial data.",
        );
      } finally {
        setIsLoadingDocs(false);
      }
    };
    void loadInitial();
  }, []);

  const handleSignIn = async (form: HTMLFormElement) => {
    const key = String(new FormData(form).get("ownerKey"));
    setCheckingKey(true);
    setError(null);
    try {
      await signIn(key);
      const [docs, evalRun] = await Promise.all([
        listDocuments(),
        getLatestEval(),
      ]);
      setDocuments(docs);
      setLatestEval(evalRun);
      setOwner(true);
      setSigningIn(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setCheckingKey(false);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length || uploadProgress) {
      return;
    }
    setError(null);
    const failures: string[] = [];
    for (const [index, file] of files.entries()) {
      setUploadProgress(
        `Indexing ${index + 1} of ${files.length} · ${file.name}`,
      );
      try {
        const uploaded = await uploadDocument(file);
        setDocuments((prev) => [uploaded, ...prev]);
      } catch (err) {
        const reason = err instanceof Error ? err.message : "Upload failed.";
        failures.push(`${file.name} — ${reason}`);
      }
    }
    setUploadProgress(null);
    if (failures.length) {
      setError(failures.join("\n"));
    }
  };

  const handleDeleteDocument = async (doc: DocumentListItem) => {
    setError(null);
    setDeletingId(doc.id);
    try {
      await deleteDocument(doc.id);
      removeDocuments([doc.id]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete document.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleAsk = async (question: string) => {
    const revision = libraryRevision.current;
    setError(null);
    setIsAsking(true);
    try {
      const response = await askQuestion({
        question,
        top_k: 5,
        document_id: selectedDocumentId ?? undefined,
      });
      if (revision !== libraryRevision.current) return;
      const newMessage: ChatMessage = {
        ...response,
        id: crypto.randomUUID(),
      };
      setMessages((prev) => [...prev, newMessage]);
      if (response.citations.length > 0) {
        setActiveCitation(response.citations[0]);
        setActiveMessageCitations(response.citations);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to answer query.");
    } finally {
      setIsAsking(false);
    }
  };

  const handleSelectCitation = (
    citation: Citation,
    messageCitations: Citation[],
  ) => {
    setActiveCitation(citation);
    setActiveMessageCitations(messageCitations);
  };

  const selectedDocument =
    documents.find((d) => d.id === selectedDocumentId) ?? null;

  return (
    <div className="flex h-screen flex-col bg-[#0b0f17] text-zinc-100">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-[#0d1117] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
              CiteVault
              <span className="ml-2 text-xs font-normal text-zinc-400">
                v{version}
              </span>
            </h1>
            <p className="text-[11px] text-zinc-400">
              Hybrid-Search Document Q&amp;A Engine
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 sm:inline-flex ${
              isConnected
                ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
                : "bg-zinc-900 text-zinc-400 ring-zinc-800"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isConnected ? "bg-emerald-400" : "bg-zinc-500"
              }`}
            />
            {isConnected ? "pgvector: Connected" : "Checking DB..."}
          </span>

          {!privateLibrary && !visitorDemo && (
            <a
              href={`${API_BASE_URL}/docs`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
            >
              API Docs
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {visitorDemo ? (
            <a
              href="https://citevault-pi.vercel.app/"
              className="text-xs text-zinc-300 hover:text-white"
            >
              Owner sign in
            </a>
          ) : owner ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cursor-pointer text-xs text-zinc-300 hover:text-white"
            >
              Sign out
            </button>
          ) : signingIn ? (
            <form
              method="post"
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSignIn(event.currentTarget);
              }}
            >
              <input
                name="ownerKey"
                type="password"
                placeholder="Owner key"
                aria-label="Owner key"
                autoComplete="current-password"
                required
                autoFocus
                className="w-36 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={checkingKey}
                className="cursor-pointer text-xs text-violet-300"
              >
                {checkingKey ? "Checking…" : "Sign in"}
              </button>
              {!privateLibrary && (
                <button
                  type="button"
                  onClick={() => setSigningIn(false)}
                  aria-label="Cancel sign-in"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSigningIn(true)}
              className="cursor-pointer rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
            >
              Owner sign in
            </button>
          )}
          {(owner || visitorDemo) && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={!!uploadProgress}
                aria-live="polite"
                title={uploadProgress ?? "Select one or more PDFs"}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploadProgress ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span className="max-w-64 truncate">{uploadProgress}</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-3.5 w-3.5" />
                    Upload PDFs
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </header>

      {error && (
        <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="max-h-32 overflow-y-auto whitespace-pre-line break-all">
              {error}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="cursor-pointer rounded p-0.5 hover:bg-red-500/20"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {privateLibrary && !owner ? (
        <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <ShieldCheck className="h-9 w-9 text-violet-400" />
          <h2 className="text-lg font-semibold">Private library</h2>
          <p className="text-sm text-zinc-400">
            Sign in with your owner key to read and search your PDFs.
          </p>
        </main>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)_380px]">
          <DocumentSidebar
            documents={documents}
            onExpire={removeDocuments}
            selectedDocumentId={selectedDocumentId}
            isLoading={isLoadingDocs}
            deletingId={deletingId}
            onSelectDocument={setSelectedDocumentId}
            onDeleteDocument={
              owner || visitorDemo ? handleDeleteDocument : undefined
            }
          />
          <ChatPanel
            messages={messages}
            activeCitation={activeCitation}
            selectedDocument={selectedDocument}
            isAsking={isAsking}
            onAsk={handleAsk}
            onUpload={
              visitorDemo && documents.length === 0 && !uploadProgress
                ? () => fileInputRef.current?.click()
                : undefined
            }
            onSelectCitation={handleSelectCitation}
            onClearDocumentScope={() => setSelectedDocumentId(null)}
          />
          <SourceViewer
            activeCitation={activeCitation}
            activeMessageCitations={activeMessageCitations}
            lastLatencyMs={messages.at(-1)?.latency_ms ?? null}
            latestEval={latestEval}
          />
        </div>
      )}
    </div>
  );
}

export default App;
