
export interface DocumentChunk {
  id: string;
  content: string;
  source: string;
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: DocumentChunk[];
}
