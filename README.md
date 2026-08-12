# AI Support Copilot

A multi-tenant SaaS platform for AI-powered customer support using Retrieval-Augmented Generation (RAG).

## Overview

This project enables companies to create workspaces, upload their business documents, and use an AI-powered customer support copilot that answers questions using only their organization's knowledge base.

## Repository Structure

```
ai-support-copilot/
├── apps/                    # Applications
│   ├── web/                 # React + TypeScript + Vite frontend
│   ├── api/                 # Node.js + Express + TypeScript backend
│   └── rag-worker/          # RAG ingestion worker (async document processing)
├── packages/                # Shared packages
│   ├── shared/              # Shared types, constants, utilities
│   ├── database/            # Prisma schema and client
│   ├── auth/                # Authentication & authorization module
│   └── ai/                  # AI provider abstractions (LLM, embeddings)
├── docs/                    # Documentation
├── tests/                   # Test suites
│   ├── e2e/                 # Playwright E2E tests
│   └── integration/         # Integration tests
├── docker/                  # Docker configurations
├── .github/workflows/       # CI/CD workflows
└── .vscode/                 # Editor settings
```

## Technology Stack

| Layer | Technology |
|-------|------------|
| **Monorepo** | Turborepo + pnpm |
| **Frontend** | React 18 + TypeScript + Vite |
| **Backend** | Node.js 20 + Express + TypeScript |
| **Database** | PostgreSQL + Prisma + pgvector |
| **Validation** | Zod |
| **Queue** | BullMQ + Redis |
| **Testing** | Vitest (unit/integration), Playwright (E2E) |
| **Linting** | ESLint + Prettier |

## Architecture Principles

### Tenant Isolation

- Every tenant-scoped database record contains a `tenantId` field
- Tenant context is established from authenticated user/session information
- Service-layer methods require tenant context where appropriate
- All tenant-scoped queries enforce `tenantId` filtering
- Client-supplied `tenantId` values are never trusted directly
- Database indexes and foreign keys support tenant isolation
- Architecture is compatible with future PostgreSQL Row-Level Security (RLS)

### AI Provider Abstraction

The architecture uses provider interfaces for:
- **LLM Generation**: Abstract interface allowing pluggable providers (OpenAI, Qwen, Ollama, etc.)
- **Embeddings**: Abstract interface for embedding generation

This allows swapping AI providers without rewriting the RAG system.

### RAG Pipeline

```
Document Ingestion:
Client → API → BullMQ → RAG Worker → extraction → chunking → embeddings → pgvector

Chat Query:
Client → API → auth/tenant check → retrieval (filtered by tenantId) → LLM → response with citations
```

## Getting Started

### Prerequisites

- Node.js >= 20.0.0 < 21.0.0
- pnpm >= 8.0.0
- PostgreSQL 15+ (with pgvector extension)
- Redis (for BullMQ queue)

### Installation

```bash
# Install dependencies
pnpm install

# Run development servers
pnpm dev

# Build all packages
pnpm build

# Run linting
pnpm lint

# Run tests
pnpm test
pnpm test:e2e

# Format code
pnpm format
```

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm build` | Build all packages and apps |
| `pnpm dev` | Start development servers |
| `pnpm lint` | Run ESLint on all packages |
| `pnpm test` | Run unit/integration tests |
| `pnpm test:e2e` | Run E2E tests |
| `pnpm typecheck` | Run TypeScript type checking |
| `pnpm clean` | Clean build artifacts |
| `pnpm format` | Format code with Prettier |
| `pnpm format:check` | Check code formatting |

## License

ISC
