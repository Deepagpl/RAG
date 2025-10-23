import { DocumentChunk } from '../types';

export type ChunkingStrategy = 'character' | 'sentence';

/**
 * Splits text by character count. Fast and simple, but can break sentences.
 */
function chunkByCharacter(
  text: string,
  source: string,
  chunkSize: number,
  overlap: number
): DocumentChunk[] {
  const chunks: DocumentChunk[] = [];
  let i = 0;
  let chunkIndex = 0;

  if (text.length <= chunkSize) {
    return [{ id: `${source}-char-0`, content: text, source }];
  }

  while (i < text.length) {
    const end = Math.min(i + chunkSize, text.length);
    const content = text.slice(i, end);
    if (content.trim()) {
        chunks.push({
            id: `${source}-char-${chunkIndex}`,
            content: content.trim(),
            source,
        });
    }
    i += chunkSize - overlap;
    chunkIndex++;
    if (i >= text.length || end === text.length) break;
  }
  return chunks;
}

/**
 * Splits text into sentences and groups them into chunks. Respects sentence boundaries.
 */
function chunkBySentence(text: string, source: string, chunkSize: number, overlap: number): DocumentChunk[] {
    // A simple regex to split sentences. It's not perfect but covers basic cases and paragraph breaks.
    const sentences = text.match(/[^.!?\n\r]+[.!?\n\r]*/g) || [];
    if (sentences.length === 0) {
        return text.trim() ? [{ id: `${source}-sent-0`, content: text, source }] : [];
    }

    const chunks: DocumentChunk[] = [];
    let chunkIndex = 0;
    let sentenceCursor = 0;

    while (sentenceCursor < sentences.length) {
        let currentChunkSentences: string[] = [];
        let currentChunkLength = 0;
        let chunkEndCursor = sentenceCursor;

        // Build a chunk until it's about the right size
        while (chunkEndCursor < sentences.length) {
            const sentence = sentences[chunkEndCursor];
            // Add sentence if it fits, but always add at least one sentence
            if (currentChunkLength + sentence.length > chunkSize && currentChunkSentences.length > 0) {
                break;
            }
            currentChunkSentences.push(sentence);
            currentChunkLength += sentence.length;
            chunkEndCursor++;
        }

        const chunkContent = currentChunkSentences.join(" ").trim();
        if (chunkContent) {
            chunks.push({
                id: `${source}-sent-${chunkIndex++}`,
                content: chunkContent,
                source,
            });
        }
        
        // Determine the start of the next chunk based on overlap in characters.
        let overlapLength = 0;
        let nextChunkStartCursor = chunkEndCursor;

        for (let i = chunkEndCursor - 1; i >= sentenceCursor; i--) {
            const sentence = sentences[i];
            if (overlapLength + sentence.length <= overlap && nextChunkStartCursor > i) {
                overlapLength += sentence.length;
                nextChunkStartCursor = i;
            } else {
                break;
            }
        }
        
        // Ensure we always make progress to avoid infinite loops.
        sentenceCursor = Math.max(nextChunkStartCursor, sentenceCursor + 1);
    }
    return chunks;
}

/**
 * Splits a long text into smaller, overlapping chunks using a specified strategy.
 * @param text The full text content.
 * @param source The name of the source document.
 * @param options Configuration for chunking.
 * @param options.strategy The chunking strategy ('character' or 'sentence'). Defaults to 'sentence'.
 * @param options.chunkSize The target size of each chunk in characters. Defaults to 1000.
 * @param options.overlap The number of characters to overlap between chunks. Defaults to 200.
 * @returns An array of document chunks.
 */
export function chunkText(
  text: string,
  source: string,
  options: {
    strategy?: ChunkingStrategy;
    chunkSize?: number;
    overlap?: number;
  } = {}
): DocumentChunk[] {
  const { strategy = 'sentence', chunkSize = 1000, overlap = 200 } = options;
  
  switch (strategy) {
    case 'character':
      return chunkByCharacter(text, source, chunkSize, overlap);
    case 'sentence':
      return chunkBySentence(text, source, chunkSize, overlap);
    default:
      console.warn(`Unknown chunking strategy: ${strategy}. Falling back to 'sentence'.`);
      return chunkBySentence(text, source, chunkSize, overlap);
  }
}


/**
 * Retrieves the most relevant chunks based on a simple keyword matching algorithm.
 * @param query The user's question.
 * @param chunks The array of all available document chunks.
 * @param topK The number of top chunks to retrieve.
 * @returns An array of the most relevant document chunks.
 */
export function retrieveRelevantChunks(
  query: string,
  chunks: DocumentChunk[],
  topK = 5
): DocumentChunk[] {
  const queryWords = new Set(query.toLowerCase().split(/\s+/).filter(w => w.length > 2));

  const scoredChunks = chunks.map(chunk => {
    let score = 0;
    const chunkWords = new Set(chunk.content.toLowerCase().split(/\s+/));
    for (const word of queryWords) {
      if (chunkWords.has(word)) {
        score++;
      }
    }
    return { chunk, score };
  });

  scoredChunks.sort((a, b) => b.score - a.score);
  
  const relevantChunks = scoredChunks.slice(0, topK).filter(item => item.score > 0).map(item => item.chunk);

  // Ensure unique chunks by id
  const uniqueChunks = Array.from(new Map(relevantChunks.map(chunk => [chunk.id, chunk])).values());

  return uniqueChunks;
}