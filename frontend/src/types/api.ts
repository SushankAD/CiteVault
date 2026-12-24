export interface DocumentListItem {
  id: string;
  filename: string;
  page_count: number;
  chunk_count: number;
  created_at: string;
}

export interface DocumentUploadResponse extends DocumentListItem {
  chunk_count: number;
}

export interface PageParagraph {
  paragraph_index: number;
  content: string;
}

export interface DocumentPageResponse {
  document_id: string;
  filename: string;
  page_number: number;
  page_count: number;
  paragraphs: PageParagraph[];
}

export interface SearchRequest {
  query: string;
  top_k?: number;
  document_id?: string;
}

export interface SearchResultItem {
  chunk_id: string;
  document_id: string;
  filename: string;
  page_number: number;
  paragraph_index: number;
  content: string;
  rrf_score: number;
  vector_rank: number | null;
  keyword_rank: number | null;
  similarity: number | null;
}

export interface SearchResponse {
  query: string;
  results: SearchResultItem[];
}

export interface AskRequest {
  question: string;
  top_k?: number;
  document_id?: string;
}

export interface Citation {
  index: number;
  chunk_id: string;
  document_id: string;
  filename: string;
  page_number: number;
  paragraph_index: number;
  content: string;
  rrf_score: number;
  similarity: number | null;
  vector_rank: number | null;
  keyword_rank: number | null;
}

export interface AskResponse {
  question: string;
  answer: string;
  citations: Citation[];
  model: string | null;
  latency_ms: number | null;
}

export interface EvalRunResponse {
  id: string;
  run_name: string;
  recall_at_5: number;
  mrr: number;
  total_cases: number;
  created_at: string;
}
