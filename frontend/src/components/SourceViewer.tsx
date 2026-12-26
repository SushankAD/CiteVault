import { BarChart3, BookOpenCheck, FileSearch, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { getDocumentPage, visitorDemo } from "../api/client";
import type {
  Citation,
  DocumentPageResponse,
  EvalRunResponse,
} from "../types/api";

interface SourceViewerProps {
  activeCitation: Citation | null;
  activeMessageCitations: Citation[];
  lastLatencyMs: number | null;
  latestEval: EvalRunResponse | null;
}

export function SourceViewer({
  activeCitation,
  activeMessageCitations,
  lastLatencyMs,
  latestEval,
}: SourceViewerProps) {
  const [pagePreview, setPagePreview] = useState<DocumentPageResponse | null>(
    null,
  );
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const currentKey = activeCitation
    ? `${activeCitation.document_id}:${activeCitation.page_number}`
    : null;

  useEffect(() => {
    if (!activeCitation || !currentKey) {
      return;
    }

    let cancelled = false;
    void getDocumentPage(activeCitation.document_id, activeCitation.page_number)
      .then((data) => {
        if (!cancelled) {
          setPagePreview(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPagePreview(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedKey(currentKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeCitation, currentKey]);

  const activePreview =
    activeCitation &&
    pagePreview &&
    pagePreview.document_id === activeCitation.document_id &&
    pagePreview.page_number === activeCitation.page_number
      ? pagePreview
      : null;
  const isLoadingPage = Boolean(currentKey) && loadedKey !== currentKey;

  const pageCitations = activeCitation
    ? activeMessageCitations.filter(
        (c) =>
          c.document_id === activeCitation.document_id &&
          c.page_number === activeCitation.page_number,
      )
    : [];

  return (
    <aside className="flex h-full flex-col border-t border-zinc-800/80 bg-[#0d1117] lg:border-t-0 lg:border-l">
      <div className="border-b border-zinc-800/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-xs font-semibold tracking-wider text-zinc-200 uppercase">
            PDF Source Preview
          </h2>
        </div>
        <p className="mt-0.5 text-[11px] text-zinc-400">
          Source Citation Verification
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeCitation ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/35">
                RRF: {activeCitation.rrf_score.toFixed(5)}
              </span>
              {activeCitation.similarity !== null && (
                <span className="text-[11px] text-zinc-300">
                  Cosine Similarity:{" "}
                  <span className="font-mono font-semibold text-zinc-100">
                    {activeCitation.similarity.toFixed(3)}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px] text-zinc-400">
              {activeCitation.vector_rank !== null && (
                <span className="rounded bg-zinc-900 px-2 py-0.5 ring-1 ring-zinc-800">
                  Vector #{activeCitation.vector_rank}
                </span>
              )}
              {activeCitation.keyword_rank !== null && (
                <span className="rounded bg-zinc-900 px-2 py-0.5 ring-1 ring-zinc-800">
                  Keyword #{activeCitation.keyword_rank}
                </span>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-900 shadow-lg">
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-950/80 px-3 py-2 text-[11px] text-zinc-300">
                <span className="truncate font-medium">
                  {activeCitation.filename} · Page {activeCitation.page_number}{" "}
                  · Paragraph {activeCitation.paragraph_index}
                </span>
                {isLoadingPage && (
                  <Loader2 className="h-3 w-3 shrink-0 animate-spin text-zinc-400" />
                )}
              </div>

              <div className="space-y-2.5 bg-white p-4 text-xs leading-relaxed text-zinc-800">
                {activePreview && activePreview.paragraphs.length > 0 ? (
                  activePreview.paragraphs.map((para) => {
                    const matched = pageCitations.find(
                      (c) => c.paragraph_index === para.paragraph_index,
                    );
                    const isPrimary =
                      para.paragraph_index === activeCitation.paragraph_index;

                    if (isPrimary) {
                      return (
                        <div
                          key={para.paragraph_index}
                          className="rounded-md border-l-4 border-emerald-500 bg-emerald-100/85 px-3 py-2 text-zinc-900"
                        >
                          <span className="mr-1.5 font-semibold text-emerald-700">
                            [{activeCitation.index}]
                          </span>
                          {para.content}
                        </div>
                      );
                    }

                    if (matched) {
                      return (
                        <div
                          key={para.paragraph_index}
                          className="rounded-md border-l-4 border-violet-500 bg-violet-100/80 px-3 py-2 text-zinc-900"
                        >
                          <span className="mr-1.5 font-semibold text-violet-700">
                            [{matched.index}]
                          </span>
                          {para.content}
                        </div>
                      );
                    }

                    return (
                      <p key={para.paragraph_index} className="text-zinc-600">
                        {para.content}
                      </p>
                    );
                  })
                ) : (
                  <div className="rounded-md border-l-4 border-emerald-500 bg-emerald-100/85 px-3 py-2 text-zinc-900">
                    <span className="mr-1.5 font-semibold text-emerald-700">
                      [{activeCitation.index}]
                    </span>
                    {activeCitation.content}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center py-10 text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-zinc-500 ring-1 ring-zinc-800">
              <FileSearch className="h-5 w-5" />
            </div>
            <p className="text-xs font-medium text-zinc-300">
              No citation selected
            </p>
            <p className="mt-1 max-w-[230px] text-xs text-zinc-500">
              Click any <span className="text-violet-400">[1]</span> badge in an
              answer to inspect the full PDF page and highlighted paragraph.
            </p>
          </div>
        )}
      </div>

      {!visitorDemo && (
        <div className="border-t border-zinc-800/80 p-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
                <BarChart3 className="h-3.5 w-3.5 text-violet-400" />
                Retrieval Evaluation (pytest)
              </div>
              {latestEval && (
                <span className="text-[10px] text-zinc-500">
                  {latestEval.total_cases} cases
                </span>
              )}
            </div>

            {latestEval ? (
              <p className="mt-1.5 text-[11px] text-zinc-400">
                Evals:{" "}
                <span className="font-semibold text-emerald-400">
                  {(latestEval.recall_at_5 * 100).toFixed(1)}% Recall@5
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-violet-400">
                  {latestEval.mrr.toFixed(2)} MRR
                </span>
                {lastLatencyMs !== null && (
                  <span> · {lastLatencyMs}ms Latency</span>
                )}
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Run <code className="text-zinc-300">pytest</code> to record
                Recall@5 &amp; MRR metrics.
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
