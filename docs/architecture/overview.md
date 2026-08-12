# AI Support Copilot - Architecture Documentation

## Overview

This document describes the architecture of the AI Support Copilot platform.

## Monorepo Structure

The project uses Turborepo with pnpm workspaces for monorepo management.

### Apps

- **`apps/web`**: React + TypeScript + Vite frontend application
- **`apps/api`**: Node.js + Express + TypeScript REST API
- **`apps/rag-worker`**: Standalone worker for async document ingestion

### Packages

- **`packages/shared`**: Shared types, constants, and utilities used across apps
- **`packages/database`**: Prisma schema, migrations, and database client
- **`packages/auth`**: Authentication, authorization, and tenant resolution
- **`packages/ai`**: AI provider abstractions (LLM and embeddings interfaces)

### Infrastructure

- **`docs/`**: Project documentation
- **`tests/e2e/`**: Playwright end-to-end tests
- **`tests/integration/`**: Integration tests
- **`docker/`**: Docker configurations for deployment

## Tenant Isolation Strategy

### Database Level

1. Every tenant-scoped model includes a `tenantId` field
2. All queries must filter by `tenantId`
3. Indexes on `tenantId` ensure query performance
4. Foreign keys reference the `Tenant` table

### Application Level

1. Authentication middleware extracts user identity from JWT
2. Tenant context is resolved from user's associated tenants
3. Service-layer methods receive `tenantId` as required parameter
4. Controllers never trust client-supplied `tenantId` values

### Vector Store Level

1. Embeddings stored in pgvector include `tenantId` metadata
2. Similarity searches filter by `tenantId` before retrieval
3. No cross-tenant vector queries are possible

## AI Provider Abstraction

### LLM Provider Interface

```typescript
interface LLMProvider {
  generate(prompt: string, options?: LLMOptions): Promise<LLMResponse>;
}
```

This abstraction allows plugging in different providers:
- OpenAI
- Qwen
- Ollama (local models)
- Other providers

### Embeddings Provider Interface

```typescript
interface EmbeddingsProvider {
  generateEmbeddings(texts: string[]): Promise<number[][]>;
}
```

Supports multiple embedding backends without changing RAG logic.

## RAG Pipeline Architecture

### Document Ingestion Flow

```
┌──────────┐     ┌─────┐     ┌──────────┐     ┌────────────┐     ┌───────────┐
│  Client  │ ──▶ │ API │ ──▶ │  BullMQ  │ ──▶ │ RAG Worker │ ──▶ │  pgvector │
└──────────┘     └─────┘     └──────────┘     └────────────┘     └───────────┘
                                    │
                                    ▼
                              ┌──────────┐
                              │  Redis   │
                              └──────────┘
```

1. Client uploads document to API
2. API validates and stores document metadata (status: `pending`)
3. API publishes job to BullMQ queue
4. API returns acknowledgment immediately
5. RAG Worker consumes job from queue
6. Worker extracts text, chunks content, generates embeddings
7. Worker stores chunks + embeddings in pgvector
8. Worker updates document status (`completed` or `failed`)

### Chat Query Flow

```
┌──────────┐     ┌─────┐     ┌───────────┐     ┌───────────┐     ┌──────────┐
│  Client  │ ──▶ │ API │ ──▶ │   Auth    │ ──▶ │ Retrieval │ ──▶ │   LLM    │
└──────────┘     └─────┘     └───────────┘     └───────────┘     └──────────┘
                                   │                 │
                                   ▼                 ▼
                            ┌─────────────┐   ┌─────────────┐
                            │ Tenant Check│   │ pgvector    │
                            └─────────────┘   └─────────────┘
```

1. Client sends chat message with workspace/context ID
2. API authenticates request and resolves tenant context
3. API retrieves relevant chunks from pgvector (filtered by `tenantId`)
4. API constructs prompt with retrieved context
5. LLM generates response with source citations
6. API returns response to client

## Technology Decisions

| Decision | Rationale |
|----------|-----------|
| Turborepo | Fast builds, caching, simple configuration |
| pnpm | Efficient disk usage, strict dependency isolation |
| PostgreSQL + pgvector | Single database for relational + vector data |
| BullMQ + Redis | Reliable job queue with retry logic |
| Provider abstractions | Flexibility to swap AI providers |
| Row-level tenant isolation | Simple, performant, compatible with RLS |

## Future Considerations

- PostgreSQL Row-Level Security (RLS) for additional isolation
- Multi-region deployment for latency optimization
- Caching layer for frequently accessed documents
- Rate limiting per tenant
- Audit logging for compliance
