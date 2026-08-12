# Database Architecture - Multi-Tenant SaaS Platform

## Overview

This document describes the database architecture for the AI Support Copilot platform, a multi-tenant SaaS application that enables organizations to upload documents and use an AI-powered support copilot trained on their knowledge base.

### Technology Stack

- **Database**: PostgreSQL 15+
- **ORM**: Prisma
- **Vector Storage**: pgvector extension
- **Runtime**: Node.js + TypeScript

---

## Core Principles

### 1. Tenant Isolation

Every tenant-owned resource **must** have a `tenantId` field. This is the foundation of our multi-tenancy strategy:

- All queries must filter by `tenantId`
- Indexes include `tenantId` for efficient filtering
- Foreign keys enforce referential integrity to the `Tenant` table
- No cross-tenant data access is possible at the schema level

### 2. Security by Design

- API keys store only cryptographic hashes, never raw values
- User passwords are bcrypt-hashed
- Soft deletion preserves data for compliance and recovery
- Audit logs cannot be cascade-deleted (Restrict constraint)

### 3. Scalability Considerations

- Composite indexes optimize common query patterns
- Time-series data (UsageRecord, AuditLog) indexed for date-range queries
- Vector embeddings include tenantId for filtered similarity search
- JSON fields allow flexible configuration without schema changes

---

## Entity Relationship Diagram

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│    Tenant    │       │     User     │       │  Membership  │
├──────────────┤       ├──────────────┤       ├──────────────┤
│ id           │◄──────│ id           │       │ id           │
│ name         │       │ email        │◄──────│ userId       │
│ slug         │       │ passwordHash │       │ tenantId     │
│ plan         │       │ firstName    │       │ role         │
│ deletedAt    │       │ lastName     │       │ invitedBy    │
└──────────────┘       └──────────────┘       │ acceptedAt   │
       │                      │               └──────────────┘
       │                      │                        │
       │                      │                        │
       ▼                      ▼                        │
┌──────────────┐       ┌──────────────┐                │
│   Document   │       │ Conversation │                │
├──────────────┤       ├──────────────┤                │
│ id           │       │ id           │                │
│ tenantId     │──────►│ tenantId     │                │
│ name         │       │ userId       │────────────────┘
│ status       │       │ title        │
│ storageKey   │       └──────────────┘
└──────────────┘                │
       │                        │
       ▼                        ▼
┌──────────────┐       ┌──────────────┐
│    Chunk     │       │   Message    │
├──────────────┤       ├──────────────┤
│ id           │       │ id           │
│ tenantId     │       │ conversationId
│ documentId   │       │ role         │
│ content      │       │ content      │
│ embedding    │       │ tokenCount   │
└──────────────┘       └──────────────┘
       │                        │
       └───────────┬────────────┘
                   │
             ┌─────────────┐
             │MessageChunk │
             ├─────────────┤
             │ messageId   │
             │ chunkId     │
             │ score       │
             └─────────────┘

Additional Models:
- ApiKey (tenantId → Tenant)
- TenantSettings (tenantId → Tenant)
- UsageRecord (tenantId → Tenant)
- AuditLog (tenantId → Tenant, userId → User)
```

---

## Model Reference

### Core Multi-Tenancy Models

#### Tenant

**What it represents**: A customer organization using the SaaS platform.

**Why it exists**: Foundation of multi-tenancy. Every piece of data in the system belongs to exactly one tenant, enabling complete isolation between customers.

**Who owns it**: The organization itself, managed by users with OWNER role.

**Tenant scope**: This IS the tenant boundary - all other models reference this.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `name` | String | Human-readable organization name |
| `slug` | String | Unique URL-safe identifier for routing |
| `plan` | String | Subscription tier (free/pro/enterprise) |
| `deletedAt` | DateTime? | Soft deletion timestamp |

**Important relationships**:
- `memberships`: All user memberships in this tenant
- `documents`: All documents uploaded by this tenant
- `conversations`: All chat conversations
- `apiKeys`: All API credentials

**Where it will be used**: 
- Tenant resolution middleware extracts tenant from JWT/session
- Every database query includes `where: { tenantId }`
- Billing and quota enforcement

**Future code entry points**:
- `apps/api/src/services/tenant.service.ts` - CRUD operations
- `apps/api/src/middleware/tenant-resolver.ts` - Extract tenant context

---

#### User

**What it represents**: A human user with global identity across the platform.

**Why it exists**: Separates user identity from tenant membership, enabling users to belong to multiple tenants with different roles.

**Who owns it**: The individual user (global, not tenant-scoped).

**Tenant scope**: NONE - users exist independently of tenants. Authentication happens at the user level, authorization happens via Membership.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `email` | String | Unique global identifier |
| `passwordHash` | String | Bcrypt hash (never plaintext) |
| `lastActiveTenantId` | String? | Most recently accessed tenant for UX |

**Important relationships**:
- `memberships`: All tenant memberships for this user
- `conversations`: Optional link to customer conversations
- `auditLogs`: Actions performed by this user

**Where it will be used**:
- Authentication middleware validates user credentials
- Authorization checks verify membership and role
- Audit logging tracks user actions

**Future code entry points**:
- `apps/api/src/services/auth.service.ts` - Authentication logic
- `apps/api/src/services/user.service.ts` - User management

---

#### Membership

**What it represents**: A user's membership and role within a specific tenant.

**Why it exists**: Enables many-to-many relationship between users and tenants. A single user can be OWNER of one tenant, MEMBER of another, and VIEWER of a third.

**Who owns it**: Jointly owned by User and Tenant.

**Tenant scope**: YES - each membership is scoped to exactly one tenant.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `userId` | String | Foreign key to User |
| `tenantId` | String | Foreign key to Tenant |
| `role` | Role enum | Permission level (OWNER/ADMIN/MEMBER/VIEWER/API_SERVICE) |
| `invitationToken` | String? | Unique token for accepting invites |

**Important relationships**:
- `user`: The User who is a member
- `tenant`: The Tenant they belong to
- `inviter`: Optional User who sent the invitation

**Constraints**:
- `@@unique([userId, tenantId])` - One membership per user-tenant pair

**Where it will be used**:
- Tenant resolution: "Which tenants can this user access?"
- Authorization: "Does this user have permission to X?"
- Invitation flow: Accepting email invites

**Future code entry points**:
- `apps/api/src/services/membership.service.ts` - Membership management
- `apps/api/src/middleware/authorization.ts` - Role-based access control

---

### Document Management Models

#### Document

**What it represents**: An uploaded file (PDF, DOCX, TXT, etc.) awaiting or undergoing processing.

**Why it exists**: Source material for the RAG knowledge base. Documents are uploaded by users and processed asynchronously into chunks.

**Who owns it**: The tenant that uploaded it.

**Tenant scope**: YES - every document belongs to exactly one tenant.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | Foreign key to Tenant |
| `name` | String | Original filename |
| `mimeType` | String | File type (application/pdf, etc.) |
| `sizeBytes` | Int | For quota tracking |
| `storageKey` | String | S3/object storage reference |
| `status` | DocumentStatus | Processing state machine |
| `chunkCount` | Int | Number of chunks created |

**Status states**:
- `PENDING`: Uploaded, waiting in queue
- `PROCESSING`: Being processed by RAG worker
- `COMPLETED`: Chunks and embeddings ready
- `FAILED`: Processing failed (check errorMessage)
- `ARCHIVED`: Soft-deleted

**Important relationships**:
- `tenant`: Owning tenant
- `chunks`: All text chunks extracted from this document

**Where it will be used**:
- `apps/api/src/routes/documents.ts` - Upload/list endpoints
- `apps/rag-worker/src/jobs/document-ingest.ts` - Processing job
- Quota enforcement: count documents per tenant

---

#### Chunk

**What it represents**: A text segment extracted from a document during processing.

**Why it exists**: Documents are split into chunks for embedding generation and retrieval. Each chunk becomes a searchable unit in the vector index.

**Who owns it**: The tenant (via document ownership).

**Tenant scope**: YES - CRITICAL for vector search isolation. The `tenantId` field enables tenant-filtered similarity searches.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | **CRITICAL**: Filter for vector search |
| `documentId` | String | Source document |
| `content` | String | The actual text content |
| `position` | Int | Order within document |
| `embedding` | vector(1536) | pgvector embedding |
| `startOffset` | Int | Character offset in original |
| `endOffset` | Int | End character offset |

**Important relationships**:
- `document`: Source document
- `tenant`: Owning tenant (denormalized for query performance)
- `citations`: Messages that cited this chunk as a source

**Indexes**:
- `@@index([tenantId])` - Required for tenant filtering
- `@@index([tenantId, documentId])` - Common query pattern
- Vector index (GIN) - Created via SQL migration for similarity search

**Where it will be used**:
- `apps/rag-worker/src/vector-store.ts` - Embedding storage
- `apps/api/src/services/retrieval.service.ts` - Vector similarity search
- Citation display in chat responses

**pgvector Integration**:
```sql
-- Migration will add:
CREATE EXTENSION IF NOT EXISTS vector;
CREATE INDEX ON "Chunk" USING GIN (embedding vector_cosine_ops);

-- Query pattern (MUST include tenantId):
SELECT * FROM "Chunk"
WHERE tenantId = $1
ORDER BY embedding <-> $2::vector
LIMIT 5;
```

---

### Conversation & Messaging Models

#### Conversation

**What it represents**: A chat session between a user/customer and the AI copilot.

**Why it exists**: Groups related messages together for conversation history and context.

**Who owns it**: The tenant - all conversations are tenant-scoped.

**Tenant scope**: YES - conversations cannot cross tenant boundaries.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | Foreign key to Tenant |
| `userId` | String? | Optional: linked registered user |
| `title` | String? | Auto-generated or user-provided |
| `source` | String? | web_widget, api, internal |
| `externalId` | String? | CRM ticket ID reference |

**Important relationships**:
- `tenant`: Owning tenant
- `user`: Optional link to registered user (null for anonymous customers)
- `messages`: All messages in this conversation

**Where it will be used**:
- `apps/api/src/routes/chat.ts` - Chat endpoints
- Conversation list UI
- Analytics on conversation volume

---

#### Message

**What it represents**: A single message within a conversation.

**Why it exists**: Stores conversation history, including user inputs and AI responses with metadata.

**Who owns it**: The tenant (inherited from parent conversation).

**Tenant scope**: YES - inherited via conversation.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `conversationId` | String | Parent conversation |
| `role` | MessageRole | SYSTEM/USER/ASSISTANT |
| `content` | String | Message text |
| `tokenCount` | Int? | Tokens used (for billing) |
| `modelUsed` | String? | LLM model name |
| `latencyMs` | Int? | Response time |

**Important relationships**:
- `conversation`: Parent conversation
- `chunks`: Source chunks cited (via MessageChunk junction)

**Where it will be used**:
- Chat interface display
- AI response generation
- Token usage tracking for billing

---

#### MessageChunk (Citation)

**What it represents**: A many-to-many junction linking messages to source chunks.

**Why it exists**: Enables citation tracking - shows which document chunks informed an AI response.

**Who owns it**: Derived from parent message/conversation/tenant.

**Tenant scope**: YES - both message and chunk are tenant-scoped.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `messageId` | String | The message that cited |
| `chunkId` | String | The chunk that was cited |
| `score` | Float | Relevance score (0.0-1.0) |

**Constraints**:
- `@@unique([messageId, chunkId])` - Prevent duplicate citations

**Where it will be used**:
- Displaying "Sources" in chat UI
- Analytics on most-used chunks
- Feedback loops for improving retrieval

---

### API Key Model

#### ApiKey

**What it represents**: A programmatic access credential for API consumers.

**Why it exists**: Allows automated systems to access tenant resources without user credentials.

**Who owns it**: The tenant.

**Tenant scope**: YES - keys are scoped to a single tenant.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | Foreign key to Tenant |
| `name` | String | Human-readable label |
| `keyPrefix` | String | First 8 chars for identification |
| `keyHash` | String | **bcrypt hash only - NEVER raw key** |
| `scope` | ApiKeyScope | READ_ONLY/FULL_ACCESS/ADMIN |
| `isActive` | Boolean | Enabled/disabled state |
| `expiresAt` | DateTime? | Optional expiration |

**Security considerations**:
- Raw API key is shown ONCE at creation, then discarded
- Only `keyHash` is stored (bcrypt)
- `keyPrefix` allows users to identify keys without exposing them
- Rate limiting via `rateLimitPerMinute`

**Where it will be used**:
- `apps/api/src/middleware/api-key-auth.ts` - API authentication
- API key management UI
- Rate limiting middleware

**Future code entry points**:
```typescript
// Pseudo-code for API key validation
async function validateApiKey(key: string): Promise<Tenant | null> {
  const candidates = await db.apiKey.findMany({
    where: { keyPrefix: key.substring(0, 8), isActive: true }
  });
  
  for (const candidate of candidates) {
    if (await bcrypt.compare(key, candidate.keyHash)) {
      // Update lastUsedAt
      return candidate.tenant;
    }
  }
  return null;
}
```

---

### Usage Tracking Models

#### TenantSettings

**What it represents**: Configurable settings for a tenant.

**Why it exists**: Allows customization without code changes or schema migrations.

**Who owns it**: The tenant.

**Tenant scope**: YES - one settings record per tenant.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | Unique foreign key to Tenant |
| `settings` | Json | Flexible configuration blob |

**Example settings structure**:
```json
{
  "aiProvider": "openai",
  "embeddingModel": "text-embedding-3-small",
  "chunkSize": 512,
  "maxChunksPerQuery": 5,
  "branding": {
    "logoUrl": "https://...",
    "primaryColor": "#3B82F6"
  },
  "features": {
    "enableAnalytics": true,
    "customPrompts": false
  }
}
```

**Where it will be used**:
- Feature flag evaluation
- AI provider selection
- Custom branding in embedded widgets

---

#### UsageRecord

**What it represents**: A granular usage event for billing and analytics.

**Why it exists**: Track consumption for billing calculations, quota enforcement, and usage dashboards.

**Who owns it**: The tenant.

**Tenant scope**: YES - all usage is attributed to a tenant.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | Foreign key to Tenant |
| `metricType` | String | What was consumed |
| `quantity` | Int | Amount consumed |
| `resourceId` | String? | Related resource ID |
| `metadata` | Json? | Additional context |

**Metric types**:
- `ai_requests` - Number of LLM calls
- `tokens_input` - Input tokens to LLM
- `tokens_output` - Output tokens from LLM
- `documents` - Document count
- `storage_bytes` - Storage used
- `messages` - Chat messages
- `embeddings_generated` - Embedding operations

**Where it will be used**:
- `apps/api/src/services/billing.service.ts` - Invoice generation
- Quota enforcement middleware
- Usage dashboards and alerts

**Query patterns**:
```typescript
// Get total tokens used this month
const usage = await db.usageRecord.aggregate({
  where: {
    tenantId,
    metricType: 'tokens_input',
    createdAt: { gte: startOfMonth, lt: endOfMonth }
  },
  _sum: { quantity: true }
});
```

---

### Audit Log Model

#### AuditLog

**What it represents**: An immutable record of significant system events.

**Why it exists**: Compliance requirements, security monitoring, debugging, and incident response.

**Who owns it**: System-wide, but scoped to tenant for access control.

**Tenant scope**: YES - most events are tenant-specific.

**Important fields**:
| Field | Type | Description |
|-------|------|-------------|
| `id` | String | Primary key (cuid) |
| `tenantId` | String | Foreign key to Tenant |
| `userId` | String? | Actor (null for system actions) |
| `action` | AuditAction | What happened |
| `resourceType` | AuditResourceType | Type of affected resource |
| `resourceId` | String? | ID of affected resource |
| `ipAddress` | String? | For security analysis |
| `userAgent` | String? | Client identification |
| `metadata` | Json? | Before/after values, context |

**Actions tracked**:
- Authentication events (LOGIN, LOGOUT, PASSWORD_CHANGE)
- Tenant management (TENANT_CREATE, TENANT_UPDATE, TENANT_DELETE)
- User management (USER_INVITE, USER_ADD, USER_REMOVE, USER_ROLE_CHANGE)
- Document operations (DOCUMENT_UPLOAD, DOCUMENT_DELETE, etc.)
- Conversation operations (CONVERSATION_CREATE, MESSAGE_CREATE, etc.)
- API key operations (API_KEY_CREATE, API_KEY_REVOKE, API_KEY_USE)

**Cascade behavior**:
- `onDelete: Restrict` on tenant relation - Audit logs are NEVER automatically deleted
- `onDelete: SetNull` on user relation - Preserve audit trail even if user is deleted

**Where it will be used**:
- Admin audit log viewer
- Security incident investigation
- Compliance reporting (SOC2, GDPR)
- Debugging user-reported issues

**Future code entry points**:
```typescript
// Pseudo-code for audit logging
async function logAuditEvent(data: {
  tenantId: string;
  userId?: string;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId?: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
}) {
  await db.auditLog.create({
    data: {
      ...data,
      userAgent: ctx.userAgent,
    }
  });
}
```

---

## Relationships Deep Dive

### User → Membership → Tenant

This is the core multi-tenancy relationship:

```
User (1) ←── (N) Membership (N) ──→ (1) Tenant
```

**How it works**:
1. A User exists globally with a unique email
2. A Membership links one User to one Tenant with a specific Role
3. A User can have multiple Memberships (belong to multiple Tenants)
4. Each Membership has exactly one Role within its Tenant

**Query patterns**:
```typescript
// Find all tenants a user can access
const memberships = await db.membership.findMany({
  where: { userId },
  include: { tenant: true }
});

// Check if user has specific role in tenant
const membership = await db.membership.findUnique({
  where: {
    userId_tenantId: { userId, tenantId }
  }
});
const hasPermission = membership?.role === 'ADMIN' || membership?.role === 'OWNER';
```

**Authorization flow**:
1. User authenticates → get userId from JWT
2. Extract target tenantId from request (URL param, subdomain, or header)
3. Query Membership to verify user belongs to this tenant
4. Check Role for permission level
5. Proceed with tenant-scoped operations

---

### Document → Chunk → Embedding → Citation

This is the RAG pipeline data flow:

```
Document (1) ←── (N) Chunk (N) ──→ (1) MessageChunk (N) ──→ (1) Message
          │              │                                    │
          │              │ (embedding)                        │
          │              ▼                                    │
          │         [pgvector]                                │
          │                                                   │
          └───────────────────────────────────────────────────┘
                    (citation chain)
```

**How it works**:
1. Document is uploaded with status PENDING
2. RAG Worker processes document, creates Chunks
3. Each Chunk gets an embedding stored in pgvector
4. When user asks a question, vector search finds relevant Chunks
5. LLM generates response citing the source Chunks
6. MessageChunk records link the Message to cited Chunks

**Query patterns**:
```typescript
// Vector search with tenant isolation
const results = await prisma.$queryRawUnsafe<Chunk[]>(`
  SELECT *, embedding <-> $2::vector AS similarity
  FROM "Chunk"
  WHERE "tenantId" = $1
  ORDER BY similarity
  LIMIT 5
`, tenantId, embeddingVector);

// Get citations for a message
const citations = await db.messageChunk.findMany({
  where: { messageId },
  include: {
    chunk: {
      include: {
        document: true
      }
    }
  }
});
```

---

## Indexing Strategy

### Primary Indexes

Every model has a primary key index (implicit in Prisma):
- All use `cuid()` for distributed ID generation
- Prevents ID enumeration attacks better than sequential integers

### Secondary Indexes

| Model | Index Fields | Purpose |
|-------|-------------|---------|
| Tenant | slug | URL routing lookup |
| Tenant | plan | Plan-based feature flags |
| User | email | Login lookup |
| Membership | userId, tenantId | Authorization checks |
| Membership | role | Role-based queries |
| Document | tenantId, status | Find pending documents |
| Document | tags[] | Tag-based filtering (GIN) |
| Chunk | tenantId | **CRITICAL**: Vector search filter |
| Chunk | tenantId, documentId | List chunks per document |
| Conversation | tenantId, userId | Customer conversation history |
| Message | conversationId | Load conversation thread |
| ApiKey | keyPrefix | Fast API key lookup |
| UsageRecord | tenantId, createdAt | Usage reports by date range |
| AuditLog | tenantId, createdAt | Audit timeline |

### Vector Index (pgvector)

Created via SQL migration (not Prisma):

```sql
-- HNSW index for fast approximate nearest neighbor search
CREATE INDEX chunk_embedding_idx ON "Chunk"
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
```

**Important**: Vector searches MUST include `WHERE tenantId = ?` to prevent cross-tenant leakage.

---

## Tenant Isolation Strategy

### Database-Level Isolation

1. **Every tenant-scoped model has tenantId**:
   - Document, Chunk, Conversation, Message, ApiKey, UsageRecord, AuditLog
   - User does NOT have tenantId (global identity)
   - Membership has both userId AND tenantId (junction)

2. **Foreign key constraints**:
   - All tenantId fields reference Tenant(id)
   - Cascade delete ensures cleanup (except AuditLog)

3. **Indexes include tenantId**:
   - All queries filter by tenantId first
   - Composite indexes start with tenantId

### Application-Level Enforcement

```typescript
// Middleware pattern (to be implemented)
async function requireTenantAccess(req: Request, res: Response, next: NextFunction) {
  const userId = req.user.id; // From JWT
  const tenantId = req.params.tenantId; // From URL
  
  // Verify membership
  const membership = await db.membership.findUnique({
    where: { userId_tenantId: { userId, tenantId } }
  });
  
  if (!membership) {
    return res.status(403).json({ error: 'Access denied' });
  }
  
  // Attach to request context
  req.tenantContext = { tenantId, role: membership.role };
  next();
}

// Service layer pattern (to be implemented)
class DocumentService {
  async listDocuments(tenantId: string) {
    // tenantId is REQUIRED parameter, never from client
    return db.document.findMany({
      where: { tenantId, deletedAt: null }
    });
  }
}
```

### Vector Search Isolation

```sql
-- CORRECT: Tenant-isolated vector search
SELECT * FROM "Chunk"
WHERE "tenantId" = 'tenant_abc123'
ORDER BY embedding <-> '[...]'::vector
LIMIT 5;

-- WRONG: Would leak cross-tenant data (never do this)
SELECT * FROM "Chunk"
ORDER BY embedding <-> '[...]'::vector
LIMIT 5;
```

---

## Deletion Strategy

### Soft Deletion

Models with `deletedAt` field:
- Tenant
- User
- Document
- Conversation
- Message
- Chunk (via Document cascade)

**Behavior**:
- `deletedAt` is set to current timestamp
- Record remains in database
- Queries filter `where: { deletedAt: null }`
- Allows recovery within retention period
- Maintains referential integrity

### Hard Deletion

When soft-deleted records are permanently removed:
- Scheduled job runs periodically (e.g., after 90 days)
- Cascades to child records
- Creates final audit log entry

### Restrict Deletion

AuditLog uses `onDelete: Restrict`:
- Cannot accidentally delete audit trail
- Must explicitly handle before deletion
- Compliance requirement

### Cascade Behavior Summary

| Parent | Child | On Delete |
|--------|-------|-----------|
| Tenant | Membership | Cascade |
| Tenant | Document | Cascade |
| Tenant | Conversation | Cascade |
| Tenant | ApiKey | Cascade |
| Tenant | UsageRecord | Cascade |
| Tenant | AuditLog | **Restrict** |
| User | Membership | Cascade |
| User | Conversation | SetNull |
| User | AuditLog | SetNull |
| Document | Chunk | Cascade |
| Conversation | Message | Cascade |
| Message | MessageChunk | Cascade |
| Chunk | MessageChunk | Cascade |

---

## Security Considerations

### IDOR Prevention

**Problem**: Insecure Direct Object Reference - accessing resources by guessing IDs.

**Solution**:
1. All queries include `where: { tenantId }`
2. TenantId comes from authenticated session, NOT client input
3. Even with valid resource ID, wrong tenant = no access

```typescript
// VULNERABLE (never do this)
const doc = await db.document.findUnique({
  where: { id: req.params.id } // Client controls ID, no tenant check!
});

// SECURE
const doc = await db.document.findFirst({
  where: { 
    id: req.params.id,
    tenantId: req.tenantContext.tenantId // From auth session
  }
});
```

### API Key Security

**Problem**: Storing raw API keys exposes them if database is compromised.

**Solution**:
1. Generate cryptographically secure random key
2. Show key to user ONCE at creation
3. Store only bcrypt hash
4. Store prefix for identification
5. Compare using constant-time comparison

```typescript
// Key generation (to be implemented)
const rawKey = `sk_live_${randomBytes(32).toString('hex')}`;
const keyHash = await bcrypt.hash(rawKey, 12);
const keyPrefix = rawKey.substring(0, 12);

// Validation uses bcrypt.compare (constant-time)
const isValid = await bcrypt.compare(providedKey, storedHash);
```

### Cross-Tenant Vector Retrieval

**Problem**: Vector similarity search could return chunks from other tenants.

**Solution**:
1. Chunk table includes tenantId column
2. All vector queries include `WHERE tenantId = ?`
3. Database index enforces filter before similarity calculation
4. Row Level Security (future): Add PostgreSQL RLS policies

```sql
-- Future: Row Level Security policy
ALTER TABLE "Chunk" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Chunk"
  FOR ALL
  USING (tenantId = current_setting('app.current_tenant_id')::uuid);
```

### Internal ID Exposure

**Problem**: Exposing internal IDs (cuid) in APIs could enable enumeration.

**Solution**:
1. Use cuid() which is less predictable than auto-increment
2. Consider additional obfuscation layer (e.g., ULID, hashids)
3. Never expose internal IDs in URLs where possible
4. Use opaque cursors for pagination

### Password Hash Protection

**Problem**: User.passwordHash should never appear in API responses.

**Solution**:
1. Explicit select in queries (avoid `include: { user: true }`)
2. DTO transformation layer before sending responses
3. Prisma select:
```typescript
const safeUser = await db.user.findUnique({
  where: { id },
  select: {
    id: true,
    email: true,
    firstName: true,
    lastName: true,
    avatarUrl: true
    // passwordHash is NOT selected
  }
});
```

---

## pgvector Integration

### Schema Definition

Prisma doesn't natively support pgvector types, so we use:

```prisma
embedding Unsupported("vector(1536)")?
```

This tells Prisma to ignore this field during migrations while preserving it in the schema.

### Migration Requirements

The actual pgvector setup requires raw SQL migration:

```sql
-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Add vector column (if not already present)
ALTER TABLE "Chunk" 
ADD COLUMN IF NOT EXISTS embedding vector(1536);

-- Create HNSW index for fast similarity search
CREATE INDEX IF NOT EXISTS chunk_embedding_idx ON "Chunk"
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- Alternative: IVFFlat index for larger datasets
-- CREATE INDEX chunk_embedding_idx ON "Chunk"
-- USING ivfflat (embedding vector_cosine_ops)
-- WITH (lists = 100);
```

### Query Patterns

```typescript
// Using Prisma's raw query for vector search
const similarChunks = await prisma.$queryRawUnsafe<
  Array<Chunk & { similarity: number }>
>(`
  SELECT 
    c.*,
    c.embedding <-> $2::vector AS similarity
  FROM "Chunk" c
  WHERE c."tenantId" = $1
    AND c.status = 'COMPLETED'
  ORDER BY similarity
  LIMIT $3
`, tenantId, embeddingVector, limit);
```

### Dimension Configuration

The vector dimension (1536) must match your embedding model:
- OpenAI text-embedding-3-small: 1536
- OpenAI text-embedding-3-large: 3072
- Cohere embed-english-v3.0: 1024
- Custom models: varies

Update schema and migration if changing models.

---

## Future Considerations

### Deferred Implementations

The following are intentionally deferred:

1. **Row Level Security (RLS)**: Will be added in SQL migration for defense-in-depth
2. **Database Partitioning**: For high-volume tables (UsageRecord, AuditLog) when scale requires
3. **Materialized Views**: For analytics dashboards
4. **Read Replicas**: Schema supports read/write splitting via Prisma Data Proxy
5. **Connection Pooling**: Will configure PgBouncer in production

### Scaling Strategies

When the platform grows:

1. **Horizontal Sharding**: Shard by tenantId for extreme scale
2. **Archive Tables**: Move old conversations/messages to archive tables
3. **Time-Series Optimization**: Consider TimescaleDB for UsageRecord/AuditLog
4. **Caching Layer**: Redis cache for frequently accessed data

### Migration Path

Current schema → Production:

1. Run `prisma migrate dev` to generate initial migration
2. Add pgvector SQL to migration file
3. Review generated SQL
4. Run `prisma migrate deploy` in production
5. Seed initial data (default plans, etc.)

---

## Appendix: Complete Model List

| Model | Tenant-Scoped | Soft-Delete | Cascade Parent | Purpose |
|-------|--------------|-------------|----------------|---------|
| Tenant | N/A | Yes | N/A | Organization boundary |
| User | No | Yes | N/A | Global identity |
| Membership | Yes | No | User, Tenant | User↔Tenant link |
| Document | Yes | Yes | Tenant | Uploaded files |
| Chunk | Yes | No | Document | Text segments + embeddings |
| Conversation | Yes | Yes | Tenant | Chat sessions |
| Message | Yes | Yes | Conversation | Chat messages |
| MessageChunk | Yes | No | Message, Chunk | Citations |
| ApiKey | Yes | No | Tenant | API credentials |
| TenantSettings | Yes | No | Tenant | Configuration |
| UsageRecord | Yes | No | Tenant | Billing/analytics |
| AuditLog | Yes | No | Tenant | Event logging |

---

## Related Documentation

- [Architecture Overview](./overview.md)
- [ADR 0002: Database and Multi-Tenancy](../decisions/0002-database-and-multitenancy.md)
