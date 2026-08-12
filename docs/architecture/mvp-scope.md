# MVP Scope - Multi-Tenant AI Support Copilot

## Project Goal

Build a **focused, internship-ready portfolio project** that demonstrates practical AI engineering skills through a multi-tenant AI support chatbot. The platform allows different companies/workspaces to upload their business documents and receive AI-powered answers grounded in their own knowledge base.

## What This Project Demonstrates

### Core AI Concepts
- **RAG (Retrieval-Augmented Generation)** - The central AI pattern
- **Document ingestion pipeline** - Upload → extract → clean → chunk → embed
- **Text extraction** - Processing PDFs, TXT files
- **Chunking strategies** - Splitting documents for retrieval
- **Embeddings** - Converting text to vectors
- **Vector similarity search** - Finding relevant chunks using pgvector
- **Prompt construction** - Building grounded prompts with retrieved context
- **LLM generation** - Using Qwen/OpenAI for responses
- **Source citations** - Showing which documents informed the answer
- **Hallucination protection** - Strong prompts + retrieval thresholds
- **Tenant isolation** - Company A's data never leaks to Company B

### Full-Stack Engineering
- TypeScript across frontend and backend
- PostgreSQL with pgvector extension
- Prisma ORM for type-safe database access
- React + Vite for modern frontend
- Express API with JWT authentication
- Monorepo structure with shared packages

---

## What Is INCLUDED in MVP

### 1. Multi-Tenancy Foundation
- Tenant/Workspace model
- User authentication (JWT + bcrypt)
- Membership system (user belongs to tenant)
- Every resource has `tenantId` for isolation

### 2. Document Management
- File upload (PDF, TXT supported initially)
- Document processing status tracking
- Text extraction from uploaded files
- Document list view with status

### 3. RAG Pipeline
- Document chunking (fixed-size chunks with overlap)
- Embedding generation using single provider (OpenAI or Qwen)
- Vector storage in PostgreSQL with pgvector
- Similarity search filtered by tenantId
- Retrieval of top-K relevant chunks

### 4. Chat System
- Conversation creation and listing
- User messages and AI assistant responses
- Message history display
- Source citation display (which chunks were used)
- Grounded responses (AI must use retrieved context)

### 5. Basic Frontend
- Login/Register pages
- Dashboard showing documents and conversations
- Document upload interface
- Chat interface with conversation history
- Citation display in AI responses

### 6. Simple Authentication
- Email/password registration
- JWT-based session management
- Protected API routes
- Tenant context from authenticated user

---

## What Is INTENTIONALLY EXCLUDED

### Infrastructure Complexity
- ❌ No Redis/BullMQ (synchronous processing for MVP)
- ❌ No Kafka or event-driven architecture
- ❌ No microservices (single API app)
- ❌ No WebSockets (polling for chat if needed)
- ❌ No read replicas or database partitioning

### Enterprise Features
- ❌ No billing/subscriptions/Stripe integration
- ❌ No complex RBAC (simple owner/admin/member roles)
- ❌ No audit logging system
- ❌ No usage tracking/analytics
- ❌ No enterprise SSO or OAuth
- ❌ No MFA or advanced identity features
- ❌ No Row Level Security policies

### Advanced AI Features
- ❌ No multiple AI providers (start with one)
- ❌ No sophisticated hallucination detection models
- ❌ No re-ranking models (simple vector similarity)
- ❌ No query expansion or hybrid search

### UI Complexity
- ❌ No billing pages
- ❌ No advanced admin dashboards
- ❌ No analytics charts
- ❌ No team management UI beyond basic membership

---

## AI Architecture

### Provider Abstraction

```typescript
// packages/ai/src/types.ts
interface LLMProvider {
  generate(prompt: string, options?: LLMOptions): Promise<string>;
}

interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;
}
```

**Why:** Keeps the application flexible to switch providers later without rewriting core logic.

**First Implementation:** OpenAI API (or Qwen if preferred for cost/demo reasons).

### RAG Flow

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Upload    │────▶│   Extract    │────▶│   Clean     │
│  Document   │     │    Text      │     │    Text     │
└─────────────┘     └──────────────┘     └─────────────┘
                                              │
                                              ▼
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Query     │◀────│   Similarity │◀────│   Embed     │
│   Results   │     │    Search    │     │   Chunks    │
└─────────────┘     └──────────────┘     └─────────────┘
       │
       ▼
┌─────────────┐     ┌──────────────┐
│   Answer    │◀────│   Build      │
│  + Sources  │     │   Prompt     │
└─────────────┘     └──────────────┘
```

### Grounding Strategy

The AI is instructed via prompt to:
1. Use ONLY the retrieved context to answer
2. State clearly if the information is not found in the knowledge base
3. Cite which documents/chunks informed the response

**No complex hallucination detection** - strong prompting + source display is sufficient for MVP.

---

## Tenant Architecture

### Data Isolation Model

Every queryable resource includes `tenantId`:

```prisma
model Document {
  id       String @id @default(cuid())
  tenantId String  // ← Every document belongs to a tenant
  // ...
}

model Chunk {
  id         String @id @default(cuid())
  tenantId   String  // ← Denormalized for efficient vector search
  documentId String
  embedding  Unsupported("vector(1536)")?
  // ...
}

model Conversation {
  id       String @id @default(cuid())
  tenantId String  // ← All conversations are tenant-scoped
  // ...
}
```

### How Tenant Context Works

1. User authenticates → receives JWT with userId
2. API looks up user's memberships → determines accessible tenants
3. All queries include `WHERE tenantId = ?` from authenticated context
4. **Never trust client-provided tenantId** - always derive from session

### Demonstration Scenario

```
Company A uploads: employee-handbook.pdf, product-specs.docx
Company B uploads: return-policy.txt, faq.pdf

When Company A asks "What is the return policy?"
→ Embedding search filters: WHERE tenantId = 'company-a'
→ Only Company A's chunks are considered
→ If Company A has no return policy document, AI says so

When Company B asks the same question
→ Embedding search filters: WHERE tenantId = 'company-b'
→ Only Company B's chunks are considered
→ Returns answer based on Company B's return-policy.txt
```

---

## Frontend/Backend Responsibilities

### Frontend (apps/web)
- User authentication UI (login/register)
- Document upload interface
- Document list with status indicators
- Chat interface with message history
- Citation display (clickable sources)
- Tenant/workspace switching (if user belongs to multiple)

**Technology:** React + TypeScript + Vite + TailwindCSS

### Backend (apps/api)
- JWT authentication middleware
- Document upload and storage
- Text extraction pipeline
- Chunking and embedding generation
- Vector similarity search
- LLM prompt construction and generation
- Conversation/message persistence
- Tenant isolation enforcement

**Technology:** Express + TypeScript + Prisma + pgvector

### Shared (packages/shared)
- TypeScript types/interfaces
- Zod schemas for validation
- Utility functions

### AI Package (packages/ai)
- LLM provider abstraction
- Embedding provider abstraction
- RAG utilities (chunking, prompt templates)
- Retrieval logic

---

## Database Models (MVP)

| Model | Purpose | Tenant-Scoped |
|-------|---------|---------------|
| Tenant | Organization/workspace | N/A (is the tenant) |
| User | Human identity | No (global) |
| Membership | User ↔ Tenant link | Yes |
| Document | Uploaded file | Yes |
| Chunk | Text segment with embedding | Yes |
| Conversation | Chat session | Yes |
| Message | Individual message | Yes (via conversation) |
| MessageChunk | Citation link | Yes (derived) |
| ApiKey | Optional programmatic access | Yes |

**Excluded from MVP:** UsageRecord, TenantSettings, AuditLog

---

## Technology Choices

| Component | Choice | Why |
|-----------|--------|-----|
| Database | PostgreSQL + pgvector | Single database for relational + vector |
| ORM | Prisma | Type-safe, excellent DX, migrations |
| Backend | Express + TypeScript | Simple, widely understood |
| Frontend | React + Vite | Fast, modern, interview-friendly |
| Auth | JWT + bcrypt | Simple, no external dependencies |
| Embeddings | OpenAI/Qwen API | Easy to start, good quality |
| LLM | OpenAI/Qwen API | Reliable, well-documented |
| Storage | Local/filesystem (MVP) | Can add S3 later |

---

## Entry Points (Where Implementation Starts)

### Authentication
- **Entry:** `apps/api/src/routes/auth.ts`
- **Functions:** `register()`, `login()`, `authenticate()`
- **Flow:** POST /auth/register → create User + Membership → return JWT

### Document Upload
- **Entry:** `apps/api/src/routes/documents.ts`
- **Functions:** `uploadDocument()`, `processDocument()`
- **Flow:** POST /documents → store file → extract text → chunk → embed → save

### RAG Chat
- **Entry:** `apps/api/src/routes/chat.ts`
- **Functions:** `sendMessage()`, `retrieveChunks()`, `generateResponse()`
- **Flow:** POST /chat → embed question → search chunks → build prompt → LLM → response + citations

### Frontend Pages
- **Entry:** `apps/web/src/pages/`
- **Components:** `Login.tsx`, `Dashboard.tsx`, `Chat.tsx`, `Documents.tsx`

---

## How to Extend Later

### Add Another AI Provider
1. Implement provider interface in `packages/ai/src/providers/`
2. Add configuration option
3. Update prompt construction if needed

### Add Async Processing
1. Install BullMQ + Redis
2. Move chunking/embedding to worker
3. Add job status polling to frontend

### Add Billing
1. Create UsageRecord model
2. Track tokens/documents per tenant
3. Integrate Stripe for payments

### Add Advanced Search
1. Implement hybrid search (keyword + vector)
2. Add re-ranking model
3. Implement query expansion

---

## Success Criteria for MVP

✅ User can register and create a workspace
✅ User can upload a document (PDF/TXT)
✅ Document gets chunked and embedded
✅ User can start a chat conversation
✅ AI responds using only the tenant's documents
✅ Citations show which chunks were used
✅ Company A cannot see Company B's data
✅ Codebase is understandable and explainable in interview

---

## What Makes This Internship-Ready

1. **Focused scope** - Complete, not ambitious-but-incomplete
2. **Clear AI demonstration** - RAG is well-understood and impressive
3. **Full-stack showcase** - Frontend, backend, database, AI
4. **Type-safe throughout** - TypeScript everywhere
5. **Clean architecture** - Separated concerns, testable
6. **Documented decisions** - ADRs explain why choices were made
7. **Deployable** - Can run locally and deploy to cloud
8. **Explainable** - You can walk through every line of code

This project demonstrates you can:
- Design a multi-tenant system
- Implement RAG end-to-end
- Work with vector databases
- Build production-ready TypeScript
- Make thoughtful architectural tradeoffs
