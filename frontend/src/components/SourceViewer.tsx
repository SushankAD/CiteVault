import { BarChart3, BookOpenCheck, FileSearch } from "lucide-react";

import type { Citation, EvalRunResponse } from "../types/api";

interface SourceViewerProps {
  activeCitation: Citation | null;
  latestEval: EvalRunResponse | null;
}

export function SourceViewer({
  activeCitation,
  latestEval,
}: SourceViewerProps) {
  return (
    <aside className="flex h-full flex-col border-t border-zinc-800 bg-zinc-950 lg:border-t-0 lg:border-l">
      <div className="border-b border-zinc-800 px-4 py-4">
        <div className="flex items-center gap-2">
          <BookOpenCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Source Verification
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-zinc-400">
          Inspect the exact retrieved paragraph behind any citation badge.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {activeCitation ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                  Citation [{activeCitation.index}]
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                  RRF {activeCitation.rrf_score.toFixed(5)}
                </span>
              </div>

              <p className="mt-3 text-xs font-semibold text-zinc-100">
                {activeCitation.filename}
              </p>
              <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-zinc-400">
                <span className="rounded bg-zinc-900 px-2 py-0.5 ring-1 ring-zinc-800">
                  Page {activeCitation.page_number}
                </span>
                <span className="rounded bg-zinc-900 px-2 py-0.5 ring-1 ring-zinc-800">
                  Paragraph {activeCitation.paragraph_index}
                </span>
              </div>

              <div className="mt-4 rounded-lg border border-emerald-500/25 bg-zinc-950/90 p-3.5 text-sm leading-relaxed text-zinc-100">
                {activeCitation.content}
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
              Click any <span className="text-violet-400">[1]</span> badge in
              an answer to inspect the exact source paragraph and score.
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-zinc-800 p-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-200">
              <BarChart3 className="h-3.5 w-3.5 text-violet-400" />
              Retrieval Eval Metrics
            </div>
            {latestEval && (
              <span className="text-[11px] text-zinc-500">
                {latestEval.total_cases} cases
              </span>
            )}
          </div>

          {latestEval ? (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-zinc-950 p-2.5 ring-1 ring-zinc-800">
                <p className="text-[10px] tracking-wider text-zinc-500 uppercase">
                  Recall@5
                </p>
                <p className="mt-0.5 text-base font-semibold text-emerald-400">
                  {(latestEval.recall_at_5 * 100).toFixed(1)}%
                </p>
              </div>
              <div className="rounded-lg bg-zinc-950 p-2.5 ring-1 ring-zinc-800">
                <p className="text-[10px] tracking-wider text-zinc-500 uppercase">
                  MRR
                </p>
                <p className="mt-0.5 text-base font-semibold text-violet-400">
                  {latestEval.mrr.toFixed(3)}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              Run <code className="text-zinc-300">pytest</code> to record
              Recall@5 &amp; MRR metrics.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
