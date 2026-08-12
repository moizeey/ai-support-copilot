# AI Support Copilot - Architecture Overview

## Purpose

This document provides a comprehensive overview of the AI Support Copilot platform architecture. It explains how components fit together, how data flows through the system, and the rationale behind key architectural decisions.

## System Overview

AI Support Copilot is a multi-tenant SaaS platform that enables companies to create workspaces, upload business documents, and use an AI-powered customer support copilot that answers questions using only their organization's knowledge base.

### Core Capabilities

1. **Multi-tenancy** - Complete isolation between organizations
2. **Document Ingestion** - Async processing of uploaded documents
3. **RAG Pipeline** - Retrieval-Augmented Generation for accurate responses
4. **Provider Agnostic** - Swappable AI/LLM providers
5. **Type Safety** - End-to-end TypeScript with shared types

## Monorepo Structure

```
ai-support-copilot/
├── apps/                        # Independently runnable applications
│   ├── api/                     # Express REST API server
│   ├── web/                     # React + Vite frontend
│   └── rag-worker/              # Async document ingestion worker
├── packages/                    # Shared libraries
│   ├── shared/                  # Types, constants, utilities
│   └── ai/                      # AI provider abstractions
├── docs/                        # Documentation
├── tests/                       # E2E and integration tests
├── docker/                      # Container configurations
└── (configuration files)
```

### Apps vs Packages Convention

| Directory | Purpose | Examples |
|-----------|---------|----------|
| `apps/` | Independently runnable/deployable services | API server, Web app, Worker |
| `packages/` | Reusable libraries imported by apps | Shared types, AI abstractions |

**Rule**: If it has an entry point and can run independently, it goes in `apps/`. If it's a library imported by other code, it goes in `packages/`.

---

## Component Documentation

### 1. API Application (`apps/api`)

**Purpose**: Central REST API server handling all client requests.

**Responsibilities**:
- Authentication and authorization
- Tenant resolution from user sessions
- Document upload and metadata management
- Chat query handling with RAG
- Workspace and user CRUD operations

**Entry Point**: `apps/api/src/index.ts`

**Communicates With**:
- Web application (HTTP/HTTPS)
- PostgreSQL database (via Prisma)
- Redis/BullMQ (job queue)
- RAG Worker (via queue, indirect)

**Data Flow**:
```
Client Request → Auth Middleware → Tenant Resolution → Controller → Service → Database
                                                              ↓
                                                        Queue Job (for async ops)
```

**Key Files** (to be implemented):
- `src/server.ts` - Express app configuration
- `src/middleware/auth.ts` - JWT validation
- `src/middleware/tenant-resolver.ts` - Extract tenant from request
- `src/routes/` - API route definitions
- `src/services/` - Business logic layer

---

### 2. Web Application (`apps/web`)

**Purpose**: React-based frontend for user interaction.

**Responsibilities**:
- User authentication UI
- Workspace management interface
- Document upload interface
- Chat interface for AI support
- Settings and administration

**Entry Point**: `apps/web/src/index.tsx`

**Communicates With**:
- API server (HTTP requests)
- Browser localStorage (session tokens)

**Data Flow**:
```
User Action → React Component → API Client → API Server
                ↓
           UI State Update ← Response ←
```

**Key Files** (to be implemented):
- `src/main.tsx` - React app bootstrap
- `src/App.tsx` - Root component with routing
- `src/features/` - Feature-sliced modules
- `src/components/` - Reusable UI components
- `src/lib/api.ts` - API client configuration

---

### 3. RAG Worker (`apps/rag-worker`)

**Purpose**: Asynchronous document ingestion and embedding generation.

**Responsibilities**:
- Consume document ingestion jobs from BullMQ
- Extract text from various formats (PDF, DOCX, TXT)
- Chunk text using configurable strategies
- Generate embeddings via AI provider
- Store chunks and embeddings in pgvector
- Update document processing status

**Entry Point**: `apps/rag-worker/src/index.ts`

**Communicates With**:
- Redis/BullMQ (job consumption)
- PostgreSQL (document status updates)
- pgvector (embedding storage)
- AI Package (embeddings provider)

**Data Flow**:
```
Job Queue → Fetch Job → Download Document → Extract Text
    ↓                                          ↓
Update Status                              Chunk Text
    ↓                                          ↓
Store Embeddings ← Generate Embeddings ←
```

**Key Files** (to be implemented):
- `src/worker.ts` - BullMQ worker setup
- `src/jobs/document-ingest.ts` - Ingestion job handler
- `src/extractors/` - Document format extractors
- `src/chunking/` - Text chunking strategies
- `src/vector-store.ts` - pgvector operations

---

### 4. Shared Package (`packages/shared`)

**Purpose**: Common types, constants, and utilities used across all apps.

**Contents**:
- Domain type definitions (Tenant, User, Document, etc.)
- Zod schemas for runtime validation
- Shared constants and configuration
- Utility functions

**Entry Point**: `packages/shared/src/index.ts`

**Used By**: All apps and other packages

**Key Exports**:
```typescript
// Domain types
interface Tenant { id: string; name: string; ... }
interface User { id: string; email: string; tenantId: string; ... }
interface Document { id: string; tenantId: string; status: ... }

// Utilities
function generateId(): string
```

---

### 5. AI Package (`packages/ai`)

**Purpose**: Provider-agnostic abstractions for AI services.

**Contents**:
- `LLMProvider` interface for text generation
- `EmbeddingsProvider` interface for vector embeddings
- Provider factory functions
- Type definitions for AI requests/responses

**Entry Point**: `packages/ai/src/index.ts`

**Used By**: API (chat), RAG Worker (embeddings)

**Key Interfaces**:
```typescript
interface LLMProvider {
  generate(prompt: string, options?: LLMOptions): Promise<LLMResponse>;
  getModelName(): string;
}

interface EmbeddingsProvider {
  generateEmbeddings(texts: string[]): Promise<EmbeddingsResponse>;
  getDimensions(): number;
  getModelName(): string;
}
```

**Extension Points**: Add new provider implementations without modifying RAG logic.

---

## System Communication Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                            CLIENT LAYER                             │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    Web Application                          │   │
│  │              (React + Vite, Port 3000)                      │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                              │ HTTP/REST                           │
└──────────────────────────────┼──────────────────────────────────────┘
                               │
┌──────────────────────────────┼──────────────────────────────────────┐
│                         API LAYER                                   │
│  ┌──────────────────────────▼──────────────────────────────────┐   │
│  │                   API Application                           │   │
│  │            (Express + TypeScript, Port 4000)                │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │   │
│  │  │    Auth     │  │   Tenant    │  │      Services       │ │   │
│  │  │  Middleware │  │  Resolver   │  │  (Business Logic)   │ │   │
│  │  └─────────────┘  └─────────────┘  └─────────────────────┘ │   │
│  └─────────────────────────────────────────────────────────────┘   │
│         │                    │                    │                │
│         │ Prisma             │ BullMQ             │ LLM Provider   │
│         ▼                    ▼                    ▼                │
└──────────────────────────────┼──────────────────────────────────────┘
                               │
        ┌──────────────────────┼──────────────────────┐
        │                      │                      │
        ▼                      ▼                      ▼
┌───────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  PostgreSQL   │    │      Redis      │    │  AI Providers   │
│  + pgvector   │    │    + BullMQ     │    │ (OpenAI/Qwen/..)│
│  (Database)   │    │   (Job Queue)   │    │   (External)    │
└───────────────┘    └─────────────────┘    └─────────────────┘
        ▲                      │
        │                      │ Jobs
        │                      ▼
        │           ┌─────────────────────┐
        │           │    RAG Worker       │
        │           │   (Async Process)   │
        │           │  ┌───────────────┐  │
        │           │  │   Embeddings  │  │
        │           │  │   Generation  │  │
        │           │  └───────────────┘  │
        │           └─────────────────────┘
        │                      │
        └──────────────────────┘
              Chunks + Embeddings
```

---

## Data Flows

### Document Ingestion Flow

1. **Upload** (Sync, API)
   - Client uploads document file to `/api/documents`
   - API validates file, stores metadata with status `pending`
   - API publishes job to BullMQ queue
   - API returns acknowledgment with document ID

2. **Processing** (Async, RAG Worker)
   - RAG Worker consumes job from queue
   - Downloads/fetches document content
   - Extracts text (format-specific extractor)
   - Chunks text (configurable strategy)
   - Generates embeddings (via AI provider)
   - Stores chunks + embeddings in pgvector (filtered by tenantId)
   - Updates document status to `completed` or `failed`

3. **Status Polling** (Client)
   - Client polls `/api/documents/:id/status` or uses WebSocket
   - Receives status updates until `completed`

### Chat Query Flow

1. **Request** (Sync, API)
   - Client sends message to `/api/chat`
   - API authenticates request (JWT validation)
   - API resolves tenant context from user session

2. **Retrieval** (Sync, API)
   - API queries pgvector for similar chunks
   - Query includes `WHERE tenantId = ?` filter
   - Returns top-K relevant chunks with source metadata

3. **Generation** (Sync, API)
   - API constructs prompt with retrieved context
   - Calls LLM provider with prompt
   - LLM generates response with citations

4. **Response** (Sync, API)
   - API returns response to client
   - Includes answer, source citations, confidence score

---

## Tenant Isolation Strategy

### Database Level

- Every tenant-scoped model includes `tenantId` field
- All queries must include `where: { tenantId }`
- Indexes on `tenantId` ensure query performance
- Foreign keys reference the `Tenant` table

### Application Level

- Authentication middleware extracts user identity from JWT
- Tenant context resolved from user's associated tenants
- Service-layer methods receive `tenantId` as required parameter
- Controllers never trust client-supplied `tenantId` values

### Vector Store Level

- Embeddings stored in pgvector include `tenantId` column
- Similarity searches filter by `tenantId` before retrieval
- No cross-tenant vector queries are possible

---

## Future Infrastructure Components

### PostgreSQL + pgvector

- Single database for relational data and vector embeddings
- pgvector extension for efficient similarity search
- Connection pooling via Prisma

### Redis + BullMQ

- Redis as backing store for BullMQ job queues
- Separate queues for different job types (ingest, reprocess, cleanup)
- Retry logic with exponential backoff
- Job progress tracking

### Object Storage

- S3-compatible storage for uploaded document files
- Presigned URLs for secure upload/download
- Lifecycle policies for retention

### AI/RAG Pipeline Evolution

- Multiple embedding models for different use cases
- Hybrid search (keyword + semantic)
- Query rewriting and expansion
- Response caching for common queries

---

## Technology Summary

| Layer | Technology | Rationale |
|-------|------------|-----------|
| Monorepo | Turborepo | Fast builds, caching, simple config |
| Package Manager | pnpm | Efficient disk usage, strict isolation |
| Frontend | React 18 + Vite | Modern DX, fast dev server |
| Backend | Node.js 20 + Express | Mature, flexible, large ecosystem |
| Database ORM | Prisma | Type-safe, excellent DX |
| Database | PostgreSQL + pgvector | Relational + vector in one |
| Queue | BullMQ + Redis | Reliable, feature-rich |
| Validation | Zod | Runtime validation, type inference |
| Testing | Vitest + Playwright | Fast unit tests, reliable E2E |
| AI Abstraction | Custom interfaces | Provider flexibility |

---

## Extension Guide

### Adding a New App

1. Create directory under `apps/`
2. Add `package.json` with name `@ai-support-copilot/{app-name}`
3. Add `tsconfig.json` extending `../../tsconfig.base.json`
4. Add scripts to root `package.json` if needed
5. Update documentation

### Adding a New Package

1. Create directory under `packages/`
2. Add `package.json` with name `@ai-support-copilot/{package-name}`
3. Export types/utilities from `src/index.ts`
4. Apps can import via `@ai-support-copilot/{package-name}`

### Adding a New AI Provider

1. Implement `LLMProvider` or `EmbeddingsProvider` interface
2. Add provider type to `ProviderType` union
3. Implement factory function in `packages/ai`
4. Configure via environment variables

---

## Related Documentation

- [ADR 0001: Monorepo Structure](../decisions/0001-monorepo-structure.md)
- [Documentation Index](../README.md)
