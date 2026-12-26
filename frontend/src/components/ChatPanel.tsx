import { Loader2, MessageSquareText, Send, Sparkles, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

import type { AskResponse, Citation, DocumentListItem } from "../types/api";

export interface ChatMessage extends AskResponse {
  id: string;
}

interface ChatPanelProps {
  messages: ChatMessage[];
  activeCitation: Citation | null;
  selectedDocument: DocumentListItem | null;
  isAsking: boolean;
  onAsk: (question: string) => Promise<void>;
  onUpload?: () => void;
  onSelectCitation: (citation: Citation, messageCitations: Citation[]) => void;
  onClearDocumentScope: () => void;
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
  onSelectCitation: (citation: Citation, messageCitations: Citation[]) => void;
}) {
  const formattedAnswer = formatAnswerWithCitationLinks(answer, citations);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-zinc-200 [&_.katex-display]:my-3 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-1">
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          img: ({ alt }) => <span>{alt}</span>,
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
          pre: ({ children }) => (
            <pre className="my-2 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-xs text-zinc-200">
              {children}
            </pre>
          ),
          code: ({ children, className }) => {
            const isBlock = Boolean(className);
            return isBlock ? (
              <code className="font-mono text-xs text-emerald-300">
                {children}
              </code>
            ) : (
              <code className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-violet-300">
                {children}
              </code>
            );
          },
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
                  onClick={() => onSelectCitation(citation, citations)}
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
            return <span>{children}</span>;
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
  selectedDocument,
  isAsking,
  onAsk,
  onUpload,
  onSelectCitation,
  onClearDocumentScope,
}: ChatPanelProps) {
  const [question, setQuestion] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isAsking]);

  const submitQuestion = async () => {
    const trimmed = question.trim();
    if (!trimmed || isAsking) {
      return;
    }
    setQuestion("");
    await onAsk(trimmed);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await submitQuestion();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitQuestion();
    }
  };

  return (
    <main className="flex h-full min-h-[420px] flex-col bg-[#0b0f17]">
      <header className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-3">
        <div>
          <h2 className="text-xs font-semibold tracking-wider text-zinc-200 uppercase">
            Hybrid-Search Q&amp;A
          </h2>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            pgvector Cosine + PostgreSQL tsvector merged via Reciprocal Rank
            Fusion
          </p>
        </div>
        {messages.at(-1)?.model && (
          <span className="hidden items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 ring-1 ring-zinc-800 sm:inline-flex">
            <Sparkles className="h-3 w-3 text-violet-400" />
            {messages.at(-1)?.model}
          </span>
        )}
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-12 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-violet-400 ring-1 ring-zinc-800">
              <MessageSquareText className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-medium text-zinc-200">
              {onUpload
                ? "Start with your own PDF"
                : "Ask a question across your PDFs"}
            </h3>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              {onUpload
                ? "Upload up to five PDFs, 20 MiB each. Your files are available in this tab for one hour. Questions and relevant passages go to the AI provider."
                : "Click any inline citation badge to preview the full PDF page and highlighted source paragraph on the right."}
            </p>
            {onUpload && (
              <button
                type="button"
                onClick={onUpload}
                className="mt-4 cursor-pointer rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
              >
                Choose PDFs
              </button>
            )}
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="space-y-3">
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-xl bg-violet-600/20 px-4 py-2.5 text-sm text-zinc-100 ring-1 ring-violet-500/35">
                  {msg.question}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-800/90 bg-[#111622] p-4 shadow-sm">
                <AnswerWithBadges
                  answer={msg.answer}
                  citations={msg.citations}
                  activeCitation={activeCitation}
                  onSelectCitation={onSelectCitation}
                />

                {msg.citations.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((citation) => {
                        const isActive =
                          activeCitation?.chunk_id === citation.chunk_id &&
                          activeCitation?.index === citation.index;
                        return (
                          <button
                            key={`${msg.id}-${citation.index}`}
                            type="button"
                            onClick={() =>
                              onSelectCitation(citation, msg.citations)
                            }
                            className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition ${
                              isActive
                                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50"
                                : "bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 hover:bg-zinc-800 hover:text-zinc-200"
                            }`}
                          >
                            [{citation.index}] {citation.filename} (p.{" "}
                            {citation.page_number}, para{" "}
                            {citation.paragraph_index})
                          </button>
                        );
                      })}
                    </div>
                    {msg.latency_ms !== null && (
                      <span className="font-mono text-[10px] text-zinc-500">
                        {msg.latency_ms}ms
                      </span>
                    )}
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
        className="border-t border-zinc-800/80 bg-[#0d1117] p-4"
      >
        <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-2.5 focus-within:border-violet-500/70">
          <textarea
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your documents... (Shift+Enter for newline)"
            disabled={isAsking}
            className="w-full resize-none bg-transparent px-1.5 py-1 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none disabled:opacity-60"
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-900 pt-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded bg-zinc-900 px-2 py-0.5 text-zinc-400 ring-1 ring-zinc-800">
                RRF Hybrid
              </span>
              {selectedDocument ? (
                <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-2 py-0.5 text-violet-300 ring-1 ring-violet-500/30">
                  Context: {selectedDocument.filename}
                  <button
                    type="button"
                    onClick={onClearDocumentScope}
                    className="cursor-pointer rounded hover:text-white"
                    aria-label="Clear document filter"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ) : (
                <span className="rounded bg-zinc-900 px-2 py-0.5 text-zinc-400 ring-1 ring-zinc-800">
                  Context: All Documents
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={isAsking || !!onUpload || !question.trim()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
