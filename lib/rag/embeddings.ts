import { OpenAIEmbeddings } from "@langchain/openai";

export class EmbeddingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingError";
  }
}

export const QUERY_INSTRUCTION_PREFIX =
  "Instruct: Given a student question about a university course, retrieve relevant passages\nQuery: ";

export function getEmbeddingModel(): OpenAIEmbeddings {
  return new OpenAIEmbeddings({
    modelName: "qwen/qwen3-embedding-8b",
    dimensions: 1536,
    configuration: {
      baseURL: "https://openrouter.ai/api/v1",
    },
    openAIApiKey: process.env.OPENROUTER_API_KEY,
  });
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  try {
    return await getEmbeddingModel().embedDocuments(texts);
  } catch (error) {
    throw new EmbeddingError(
      `Failed to embed texts: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function embedQuery(query: string): Promise<number[]> {
  try {
    return await getEmbeddingModel().embedQuery(
      QUERY_INSTRUCTION_PREFIX + query,
    );
  } catch (error) {
    throw new EmbeddingError(
      `Failed to embed query: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
