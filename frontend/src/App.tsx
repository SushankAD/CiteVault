import { AlertCircle, X } from "lucide-react";
import { useEffect, useState } from "react";

import {
  askQuestion,
  getLatestEval,
  listDocuments,
  uploadDocument,
} from "./api/client";
import { ChatPanel, type ChatMessage } from "./components/ChatPanel";
import { DocumentSidebar } from "./components/DocumentSidebar";
import { SourceViewer } from "./components/SourceViewer";
import type {
  Citation,
  DocumentListItem,
  EvalRunResponse,
} from "./types/api";

export function App() {
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [latestEval, setLatestEval] = useState<EvalRunResponse | null>(null);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const [docs, evalRun] = await Promise.all([
          listDocuments(),
          getLatestEval(),
        ]);
        setDocuments(docs);
        setLatestEval(evalRun);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load initial data.",
        );
      } finally {
        setIsLoadingDocs(false);
      }
    };
    void loadInitial();
  }, []);

  const handleUpload = async (file: File) => {
    setError(null);
    setIsUploading(true);
    try {
      const uploaded = await uploadDocument(file);
      setDocuments((prev) => [uploaded, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload PDF.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleAsk = async (question: string) => {
    setError(null);
    setIsAsking(true);
    try {
      const response = await askQuestion({ question, top_k: 5 });
      const newMessage: ChatMessage = {
        ...response,
        id: crypto.randomUUID(),
      };
      setMessages((prev) => [...prev, newMessage]);
      if (response.citations.length > 0) {
        setActiveCitation(response.citations[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to answer query.");
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      {error && (
        <div className="flex items-center justify-between border-b border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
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

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)_340px]">
        <DocumentSidebar
          documents={documents}
          isLoading={isLoadingDocs}
          isUploading={isUploading}
          onUpload={handleUpload}
        />
        <ChatPanel
          messages={messages}
          activeCitation={activeCitation}
          isAsking={isAsking}
          onAsk={handleAsk}
          onSelectCitation={setActiveCitation}
        />
        <SourceViewer activeCitation={activeCitation} latestEval={latestEval} />
      </div>
    </div>
  );
}

export default App;
