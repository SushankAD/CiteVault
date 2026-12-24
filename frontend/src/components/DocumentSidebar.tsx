import { FileText, Loader2, ShieldCheck, Upload } from "lucide-react";
import { useRef, type ChangeEvent } from "react";

import type { DocumentListItem } from "../types/api";

interface DocumentSidebarProps {
  documents: DocumentListItem[];
  isLoading: boolean;
  isUploading: boolean;
  onUpload: (file: File) => Promise<void>;
}

export function DocumentSidebar({
  documents,
  isLoading,
  isUploading,
  onUpload,
}: DocumentSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    await onUpload(file);
  };

  return (
    <aside className="flex h-full flex-col border-b border-zinc-800 bg-zinc-950 lg:border-r lg:border-b-0">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-100">
              CiteVault
            </h1>
            <p className="text-[11px] text-zinc-400">Hybrid RAG Engine</p>
          </div>
        </div>
      </div>

      <div className="p-3">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isUploading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Indexing PDF...
            </>
          ) : (
            <>
              <Upload className="h-4 w-4" />
              Upload PDF
            </>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
            Indexed Documents
          </span>
          <span className="rounded bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-400">
            {documents.length}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 px-2 py-4 text-xs text-zinc-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading documents...
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">
            No PDFs uploaded yet. Upload a document to start asking cited
            questions.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {documents.map((doc) => (
              <li
                key={doc.id}
                className="flex items-start gap-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/50 px-3 py-2.5"
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <div className="min-w-0 flex-1">
                  <p
                    className="truncate text-xs font-medium text-zinc-200"
                    title={doc.filename}
                  >
                    {doc.filename}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    {doc.page_count} {doc.page_count === 1 ? "page" : "pages"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
