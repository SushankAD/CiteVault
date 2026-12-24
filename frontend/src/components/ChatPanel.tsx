import { Loader2, MessageSquareText, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

import type { AskResponse, Citation } from "../types/api";

export interface ChatMessage extends AskResponse {
  id: string;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  activeCitation: Citation | null;
  isAsking: boolean;
  onAsk: (question: string) => Promise<void>;
  onSelectCitation: (citation: Citation) => void;
}

function formatAnswerWithCitationLinks(
  answer: string,
  citations: Citation[],
): string {
  const validIndices = new Set(citations.map((c) => c.index));
  return answer.replace(
    /\[(\d+(?:\s*,\s*\d+)*)\](?!\()/g,
    (fullMatch, group: string) => {
      const indices = group
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((num) => Number.isInteger(num) && num > 0);
      if (indices.length === 0 || !indices.every((n) => validIndices.has(n))) {
        return fullMatch;
      }
      return indices.map((n) => `[cite-${n}](#cite-${n})`).join(" ");
    },
  );
}

function AnswerWithBadges({
  answer,
  citations,
  activeCitation,
  onSelectCitation,
}: {
  answer: string;
  citations: Citation[];
  activeCitation: Citation | null;
  onSelectCitation: (citation: Citation) => void;
}) {
  const formattedAnswer = formatAnswerWithCitationLinks(answer, citations);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-zinc-200 [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) => <p className="leading-relaxed">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-5 text-zinc-200">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-5 text-zinc-200">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-zinc-100">{children}</strong>
          ),
          code: ({ children }) => (
            <code className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-violet-300">
              {children}
            </code>
          ),
          a: ({ href, children }) => {
            if (href?.startsWith("#cite-")) {
              const badgeIndex = Number(href.slice("#cite-".length));
              const citation = citations.find((c) => c.index === badgeIndex);
              if (!citation) {
                return <span>[{badgeIndex}]</span>;
              }
              const isActive =
                activeCitation?.chunk_id === citation.chunk_id &&
                activeCitation?.index === citation.index;

              return (
                <button
                  type="button"
                  onClick={() => onSelectCitation(citation)}
                  title={`${citation.filename} · Page ${citation.page_number}`}
                  className={`mx-0.5 inline-flex cursor-pointer items-center rounded px-1.5 py-0.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-emerald-500 text-zinc-950 ring-2 ring-emerald-300"
                      : "bg-violet-500/20 text-violet-300 ring-1 ring-violet-500/40 hover:bg-violet-500/35"
                  }`}
                >
                  [{badgeIndex}]
                </button>
              );
            }
            return (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-violet-400 underline hover:text-violet-300"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {formattedAnswer}
      </ReactMarkdown>
    </div>
  );
}

export function ChatPanel({
  messages,
  activeCitation,
  isAsking,
  onAsk,
  onSelectCitation,
}: ChatPanelProps) {
  const [question, setQuestion] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isAsking]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || isAsking) {
      return;
    }
    setQuestion("");
    await onAsk(trimmed);
  };

  return (
    <main className="flex h-full min-h-[420px] flex-col bg-zinc-950/60">
      <header className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">
            Grounded Q&amp;A
          </h2>
          <p className="text-xs text-zinc-400">
            Every claim is backed by hybrid search citations you can verify.
          </p>
        </div>
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-violet-400 ring-1 ring-zinc-800">
              <MessageSquareText className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-medium text-zinc-200">
              Ask a question across your PDFs
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              CiteVault runs semantic vector search + PostgreSQL full-text
              keyword search, merges rankings with RRF, and cites every source
              inline.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="space-y-3">
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-xl bg-violet-600/20 px-4 py-2.5 text-sm text-zinc-100 ring-1 ring-violet-500/30">
                  {msg.question}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                <AnswerWithBadges
                  answer={msg.answer}
                  citations={msg.citations}
                  activeCitation={activeCitation}
                  onSelectCitation={onSelectCitation}
                />

                {msg.citations.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-zinc-800/80 pt-3">
                    {msg.citations.map((citation) => {
                      const isActive =
                        activeCitation?.chunk_id === citation.chunk_id &&
                        activeCitation?.index === citation.index;
                      return (
                        <button
                          key={`${msg.id}-${citation.index}`}
                          type="button"
                          onClick={() => onSelectCitation(citation)}
                          className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition ${
                            isActive
                              ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50"
                              : "bg-zinc-800/80 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          }`}
                        >
                          [{citation.index}] {citation.filename} · p.{" "}
                          {citation.page_number}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {isAsking && (
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-xs text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
            Running hybrid RRF search &amp; generating cited answer...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-zinc-800 bg-zinc-950 p-4"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about your uploaded PDFs..."
            disabled={isAsking}
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-violet-500 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isAsking || !question.trim()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </div>
      </form>
    </main>
  );
}
