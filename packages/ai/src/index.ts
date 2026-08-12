/**
 * AI Support Copilot - AI Package
 * 
 * This package provides provider-agnostic abstractions for AI services.
 * It defines interfaces that allow swapping AI providers without changing
 * the RAG pipeline or application logic.
 * 
 * Contents:
 * - LLMProvider interface for text generation
 * - EmbeddingsProvider interface for vector embeddings
 * - Provider factory functions for creating configured instances
 * - Type definitions for AI requests and responses
 */

// ============== LLM Provider Abstraction ==============

/**
 * Options for LLM generation requests.
 * These are common options supported by most LLM providers.
 */
export interface LLMOptions {
  /** Maximum tokens to generate */
  maxTokens?: number;
  /** Temperature for sampling (0.0 - 2.0) */
  temperature?: number;
  /** Top-p sampling threshold */
  topP?: number;
  /** Stop sequences to end generation */
  stopSequences?: string[];
  /** System prompt to set behavior */
  systemPrompt?: string;
}

/**
 * Response from an LLM generation request.
 */
export interface LLMResponse {
  /** Generated text content */
  content: string;
  /** Number of tokens used in the prompt */
  promptTokens: number;
  /** Number of tokens generated in the response */
  completionTokens: number;
  /** Name of the model used */
  model: string;
  /** Optional citations or source references */
  citations?: Array<{ text: string; source: string }>;
}

/**
 * LLM Provider Interface
 * 
 * This abstraction allows plugging in different LLM backends:
 * - OpenAI (GPT-4, GPT-3.5)
 * - Qwen (Alibaba's models)
 * - Ollama (local models)
 * - Anthropic (Claude)
 * - Any other provider
 * 
 * The RAG system depends only on this interface, not concrete implementations.
 */
export interface LLMProvider {
  /**
   * Generate a response for the given prompt.
   * @param prompt - The user's input prompt
   * @param options - Optional generation settings
   * @returns Promise resolving to LLMResponse
   */
  generate(prompt: string, options?: LLMOptions): Promise<LLMResponse>;
  
  /**
   * Get the model name used by this provider.
   */
  getModelName(): string;
}

// ============== Embeddings Provider Abstraction ==============

/**
 * Options for embedding generation requests.
 */
export interface EmbeddingsOptions {
  /** Batch size for processing multiple texts */
  batchSize?: number;
  /** Specific model variant to use */
  model?: string;
}

/**
 * Response from an embeddings generation request.
 */
export interface EmbeddingsResponse {
  /** Array of embedding vectors, one per input text */
  embeddings: number[][];
  /** Number of texts processed */
  count: number;
  /** Name of the model used */
  model: string;
  /** Total dimensions of each embedding vector */
  dimensions: number;
}

/**
 * Embeddings Provider Interface
 * 
 * This abstraction allows plugging in different embedding backends:
 * - OpenAI (text-embedding-3-small, text-embedding-3-large)
 * - Qwen Embedding
 * - Ollama (local embedding models)
 * - Hugging Face models
 * - Any other provider
 * 
 * The RAG ingestion pipeline depends only on this interface.
 */
export interface EmbeddingsProvider {
  /**
   * Generate embeddings for an array of texts.
   * @param texts - Array of text strings to embed
   * @param options - Optional embedding settings
   * @returns Promise resolving to EmbeddingsResponse
   */
  generateEmbeddings(texts: string[], options?: EmbeddingsOptions): Promise<EmbeddingsResponse>;
  
  /**
   * Get the embedding dimensions for this provider's model.
   */
  getDimensions(): number;
  
  /**
   * Get the model name used by this provider.
   */
  getModelName(): string;
}

// ============== Provider Registry (Future Extension Point) ==============

/**
 * Available AI provider types.
 * Add new providers here as they are implemented.
 */
export type ProviderType = 'openai' | 'qwen' | 'ollama' | 'anthropic';

/**
 * Configuration for creating an LLM provider.
 */
export interface LLMProviderConfig {
  type: ProviderType;
  apiKey?: string;
  baseUrl?: string; // For local/self-hosted providers
  modelName?: string;
}

/**
 * Configuration for creating an embeddings provider.
 */
export interface EmbeddingsProviderConfig {
  type: ProviderType;
  apiKey?: string;
  baseUrl?: string; // For local/self-hosted providers
  modelName?: string;
}

// Placeholder factory functions (to be implemented)
export function createLLMProvider(_config: LLMProviderConfig): LLMProvider {
  throw new Error('LLM provider factory not yet implemented');
}

export function createEmbeddingsProvider(_config: EmbeddingsProviderConfig): EmbeddingsProvider {
  throw new Error('Embeddings provider factory not yet implemented');
}

console.log('AI package loaded - provider abstractions initialized');
