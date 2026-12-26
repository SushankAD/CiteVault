import {
  Clock3,
  Database,
  FileText,
  Loader2,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";

import { visitorDemo } from "../api/client";
import { formatRemaining, secondsLeft } from "../demoExpiry";
import type { DocumentListItem } from "../types/api";

interface DocumentSidebarProps {
  documents: DocumentListItem[];
  selectedDocumentId: string | null;
  isLoading: boolean;
  deletingId: string | null;
  onSelectDocument: (id: string | null) => void;
  onDeleteDocument?: (doc: DocumentListItem) => Promise<void>;
  onExpire: (ids: string[]) => void;
}

export function DocumentSidebar({
  documents,
  selectedDocumentId,
  isLoading,
  deletingId,
  onSelectDocument,
  onDeleteDocument,
  onExpire,
}: DocumentSidebarProps) {
  const [filterQuery, setFilterQuery] = useState("");
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!visitorDemo || !documents.length) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      const expired = documents.filter(
        (doc) => secondsLeft(doc.created_at, current) === 0,
      );
      if (expired.length) onExpire(expired.map((doc) => doc.id));
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [documents, onExpire]);

  const totalPages = documents.reduce((sum, d) => sum + d.page_count, 0);
  const totalChunks = documents.reduce((sum, d) => sum + d.chunk_count, 0);
  const filteredDocs = documents.filter((doc) =>
    doc.filename.toLowerCase().includes(filterQuery.trim().toLowerCase()),
  );

  return (
    <aside className="flex h-full flex-col border-b border-zinc-800/80 bg-[#0d1117] lg:border-r lg:border-b-0">
      <div className="border-b border-zinc-800/80 px-4 py-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-zinc-200 uppercase">
            {onDeleteDocument ? "Your documents" : "Sample documents"}
          </h2>
          <span className="text-[11px] text-zinc-400">
            {documents.length} {documents.length === 1 ? "File" : "Files"} ·{" "}
            {totalPages} Pages
          </span>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Search documents..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pr-3 pl-8 text-xs text-zinc-200 placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="flex items-center gap-2 px-2 py-4 text-xs text-zinc-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading documents...
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
            {documents.length === 0
              ? "No documents available."
              : "No documents match your filter."}
          </div>
        ) : (
          <ul className="space-y-2">
            {filteredDocs.map((doc) => {
              const isSelected = selectedDocumentId === doc.id;
              const isDeleting = deletingId === doc.id;
              const remaining = visitorDemo
                ? secondsLeft(doc.created_at, now)
                : null;
              return (
                <li
                  key={doc.id}
                  onClick={() => onSelectDocument(isSelected ? null : doc.id)}
                  className={`group cursor-pointer rounded-xl border p-3 transition ${
                    isSelected
                      ? "border-violet-500/70 bg-violet-500/10"
                      : "border-zinc-800/90 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <FileText
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          isSelected ? "text-violet-400" : "text-zinc-400"
                        }`}
                      />
                      <div className="min-w-0">
                        <p
                          className="truncate text-xs font-medium text-zinc-100"
                          title={doc.filename}
                        >
                          {doc.filename}
                        </p>
                        <p className="mt-0.5 text-[11px] text-zinc-400">
                          {doc.page_count} {doc.page_count === 1 ? "pg" : "pgs"}{" "}
                          · {doc.chunk_count} chunks
                        </p>
                      </div>
                    </div>

                    {onDeleteDocument && (
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteDocument(doc);
                        }}
                        title="Delete document"
                        className="cursor-pointer rounded p-1 text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-400 disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <span className="inline-flex items-center rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400 ring-1 ring-emerald-500/25">
                      Indexed
                    </span>
                    {remaining !== null && (
                      <span
                        role="timer"
                        aria-label={`Time left for ${doc.filename}`}
                        className={`inline-flex items-center gap-1 text-[11px] tabular-nums ${
                          remaining <= 300 ? "text-amber-300" : "text-zinc-300"
                        }`}
                      >
                        <Clock3 className="h-3 w-3" aria-hidden="true" />
                        {formatRemaining(remaining)} left
                      </span>
                    )}
                    {isSelected && (
                      <span className="text-[10px] font-medium text-violet-300">
                        Scoped to Q&amp;A
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-zinc-800/80 p-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
            <Database className="h-3.5 w-3.5 text-emerald-400" />
            Vector DB: pgvector (PostgreSQL)
          </div>
          <p className="mt-1 text-[11px] text-zinc-400">
            {totalChunks} Chunks · HNSW + GIN Hybrid enabled
          </p>
        </div>
      </div>
    </aside>
  );
}
