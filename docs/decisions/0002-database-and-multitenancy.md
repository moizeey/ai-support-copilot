# ADR 0002: Database Architecture and Multi-Tenancy Strategy

**Date**: 2024

**Status**: Accepted

## Context

We are building a multi-tenant SaaS platform for AI-powered customer support. The database must support:

1. Complete isolation between tenant organizations
2. Users belonging to multiple tenants with different roles
3. Document storage and processing for RAG (Retrieval-Augmented Generation)
4. Vector embeddings for semantic search
5. Conversation history with citation tracking
6. API key authentication
7. Usage tracking for billing
8. Comprehensive audit logging

We need a database architecture that enforces tenant isolation at the schema level, supports pgvector for embeddings, and scales from startup to enterprise customers.

## Decision Drivers

### Security Requirements

- **Tenant Isolation**: No customer's data should ever be accessible by another customer
- **IDOR Prevention**: Insecure Direct Object Reference attacks must be impossible
- **Credential Security**: API keys and passwords must never be stored in plaintext
- **Audit Trail**: All significant actions must be logged for compliance

### Technical Requirements

- **PostgreSQL**: Required for relational data and pgvector extension
- **Prisma ORM**: Type-safe database access with excellent developer experience
- **Multi-tenancy**: Support for users belonging to multiple organizations
- **Vector Search**: Efficient similarity search on document embeddings
- **Soft Deletion**: Data recovery and compliance requirements

### Scalability Requirements

- Support from single-digit tenants to thousands
- Handle millions of chunks and vector embeddings
- Efficient time-series queries for usage tracking
- Flexible configuration without schema changes

## Decision

### Database Choice: PostgreSQL + pgvector

We will use **PostgreSQL 15+** with the **pgvector** extension as our primary database.

**Rationale**:
- Single database handles both relational and vector data
- pgvector provides efficient similarity search with HNSW/IVFFlat indexes
- Mature ecosystem with excellent Prisma support
- Row Level Security available for defense-in-depth
- JSONB support for flexible configuration

**Alternatives Considered**:

| Option | Pros | Cons | Decision |
|--------|------|------|----------|
| PostgreSQL + pgvector | Unified stack, mature, good Prisma support | Vector performance not as fast as dedicated solutions | **Selected** |
| PostgreSQL + Pinecone | Best-in-class vector search | Additional infrastructure, complexity, cost | Rejected |
| PostgreSQL + Weaviate | Open-source vector DB | Additional service to manage | Rejected |
| MongoDB + Atlas Search | Document + vector in one | Less mature vector search, different query paradigm | Rejected |
| Separate relational + vector DBs | Best-of-breed each | Complexity, eventual consistency issues | Rejected |

### Multi-Tenancy Strategy: Discriminator Column with Application Enforcement

We will use **discriminator column** (`tenantId` on every tenant-scoped table) with **application-level enforcement**.

**Rationale**:
- Clear schema-level representation of ownership
- Efficient indexing on `tenantId`
- Flexible for application logic
- Compatible with connection pooling and read replicas

**Alternatives Considered**:

| Strategy | Pros | Cons | Decision |
|----------|------|------|----------|
| **Discriminator Column** | Simple, clear, efficient indexing, easy to understand | Requires discipline in application code | **Selected** |
| Schema-per-tenant | Ultimate isolation, easy backup per tenant | Expensive at scale, migration complexity | Rejected for now |
| Database-per-tenant | Physical isolation, compliance friendly | Very expensive, operational complexity | Rejected for now |
| Row Level Security (RLS) only | Database-enforced, no application trust needed | Harder to debug, less flexible | Will add as defense-in-depth later |

### User-to-Tenant Relationship: Many-to-Many via Membership

Users exist globally and belong to tenants through explicit **Membership** records with roles.

**Rationale**:
- Supports users in multiple organizations
- Different roles per tenant
- Clean separation of identity vs. authorization
- Invitation flow supported

```
User (1) ←── (N) Membership (N) ──→ (1) Tenant
```

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Membership junction table** | Flexible, supports multiple tenants, clear roles | Extra join in queries | **Selected** |
| tenantId on User | Simpler queries | User can only belong to one tenant | Rejected |
| Separate user tables per tenant | Isolation | Can't have cross-tenant users, complex auth | Rejected |

### Document → Chunk → Embedding Design

Documents are split into Chunks, each with its own embedding. Chunks include denormalized `tenantId` for efficient vector search filtering.

**Rationale**:
- Documents can be large; chunking enables precise retrieval
- Each chunk needs its own embedding for granular search
- Denormalized `tenantId` on Chunk enables single-table vector queries
- Citation tracking links Messages back to source Chunks

```
Document (1) → (N) Chunk (N) → MessageChunk (N) → (1) Message
```

**Key Design Decisions**:

1. **Chunk includes tenantId**: Even though Chunk belongs to Document (which has tenantId), we denormalize tenantId onto Chunk. This avoids expensive joins during vector similarity search.

2. **MessageChunk junction table**: Many-to-many relationship between Messages and Chunks enables:
   - Multiple chunks cited per message
   - Same chunk cited by multiple messages
   - Relevance score stored per citation

3. **Embedding dimension in schema**: Using `Unsupported("vector(1536)")` allows Prisma to work with pgvector while specifying the dimension.

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Chunk with tenantId** | Fast filtered vector search | Slight denormalization | **Selected** |
| Join through Document | Normalized | Expensive for vector queries | Rejected |
| One embedding per document | Simpler | Less precise retrieval | Rejected |

### API Key Storage: Hash Only, Never Raw

API keys are bcrypt-hashed before storage. Only a prefix is stored in plaintext for identification.

**Rationale**:
- If database is compromised, raw keys are not exposed
- Prefix allows users to identify which key is being used
- Constant-time comparison prevents timing attacks

**Storage Format**:
```typescript
{
  id: "key_abc123",
  name: "Production App",
  keyPrefix: "sk_live_ab",  // First ~8 chars
  keyHash: "$2b$12$...",     // bcrypt hash
  // ...
}
```

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **bcrypt hash + prefix** | Secure, identifiable | Slightly more complex validation | **Selected** |
| Store raw key | Simple | Catastrophic if DB compromised | Rejected |
| Encrypted key | Reversible for display | Encryption key management | Rejected |
| Hash only (no prefix) | Most secure | Can't identify which key was used | Rejected |

### Soft Deletion with deletedAt Timestamp

Most models include `deletedAt DateTime?` field for soft deletion.

**Rationale**:
- Allows data recovery within retention period
- Maintains referential integrity
- Compliance requirement for some industries
- Audit trail preserved

**Behavior**:
- Set `deletedAt = NOW()` on delete
- Filter `where: { deletedAt: null }` in queries
- Scheduled job permanently removes old soft-deleted records

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Soft delete with deletedAt** | Recovery possible, audit preserved | Queries must filter, storage grows | **Selected** |
| Hard delete only | Simple, no storage growth | No recovery, breaks referential integrity | Rejected |
| Separate archive tables | Clean active tables | Complex queries, migration needed | Deferred |

### Audit Log: Restrict on Delete

AuditLog uses `onDelete: Restrict` to prevent accidental or malicious deletion of audit trail.

**Rationale**:
- Compliance requirement (SOC2, GDPR, etc.)
- Prevents covering tracks after compromise
- Forces explicit handling if deletion truly needed

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Restrict** | Cannot accidentally delete | Must handle explicitly | **Selected** |
| Cascade | Automatic cleanup | Loses audit trail | Rejected |
| Soft delete on audit logs | Can recover | Still allows tampering | Rejected |

### Usage Tracking: Event-Sourced Records

UsageRecord stores individual events rather than aggregated counters.

**Rationale**:
- Immutable audit trail of usage
- Flexible aggregation (by day, month, metric type, etc.)
- Can correct errors by adjusting future records
- Supports detailed analytics

**Schema**:
```prisma
model UsageRecord {
  id         String   @id @default(cuid())
  tenantId   String
  metricType String   // ai_requests, tokens_input, etc.
  quantity   Int
  createdAt  DateTime @default(now())
  resourceId String?
  metadata   Json?
}
```

**Query Pattern**:
```typescript
// Aggregate for billing period
const usage = await db.usageRecord.aggregate({
  where: {
    tenantId,
    metricType: 'tokens_input',
    createdAt: { gte: startOfMonth, lt: endOfMonth }
  },
  _sum: { quantity: true }
});
```

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Event-sourced records** | Immutable, flexible, auditable | More rows, aggregation needed | **Selected** |
| Aggregated counters | Fast reads | Hard to correct errors, loses detail | Rejected |
| Time-series database | Optimized for this | Additional infrastructure | Deferred |

### Primary Key Strategy: cuid()

All models use `cuid()` for primary keys instead of auto-increment integers.

**Rationale**:
- Distributed ID generation (no coordination needed)
- Not sequentially enumerable (harder to guess IDs)
- Sortable by creation time
- Works well with sharding in future

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **cuid()** | Distributed, non-enumerable, sortable | Longer than int | **Selected** |
| Auto-increment int | Short, simple | Enumerable, reveals volume, single point of generation | Rejected |
| UUID v4 | Standard | Not sortable, random | Rejected |
| ULID | Sortable, standard | Less established | Considered for future |

### Indexing Strategy: Composite Indexes with tenantId First

All secondary indexes include `tenantId` as the first column.

**Rationale**:
- Every query filters by tenantId first
- Composite index enables index-only scans
- PostgreSQL can efficiently use leftmost prefix

**Examples**:
```prisma
@@index([tenantId])              // Simple tenant filter
@@index([tenantId, status])       // Find pending docs for tenant
@@index([tenantId, createdAt])    // Tenant timeline queries
@@index([tenantId, userId])       // User conversations in tenant
```

**Alternatives Considered**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Composite with tenantId first** | Matches query patterns | Larger indexes | **Selected** |
| Separate indexes | Smaller individual indexes | Less efficient for common queries | Rejected |
| Partial indexes | Smaller for filtered subsets | More complex | Deferred |

## Consequences

### Positive

1. **Strong Tenant Isolation**: Schema design makes cross-tenant access difficult
2. **Type Safety**: Prisma generates TypeScript types automatically
3. **Flexible Configuration**: JSON fields allow customization without migrations
4. **Audit Trail**: Comprehensive logging for compliance and debugging
5. **Secure Credentials**: Hash-based storage protects against breaches
6. **Recovery Possible**: Soft deletion allows undoing mistakes
7. **Scalable**: Design supports growth from startup to enterprise

### Negative

1. **Application Discipline Required**: Must always include `tenantId` in queries
2. **Denormalization**: Chunk.tenantId duplicates Document.tenantId
3. **Storage Overhead**: Soft deletion and audit logs increase storage
4. **Query Complexity**: Some queries require multiple joins
5. **pgvector Learning Curve**: Team must learn vector similarity concepts

### Mitigations

| Risk | Mitigation |
|------|------------|
| Missing tenantId in queries | Code review checklist, lint rules, integration tests |
| Denormalization inconsistency | Transaction updates, database triggers (future) |
| Storage growth | Scheduled cleanup jobs, archive tables (future) |
| Query performance | Careful indexing, query analysis, caching layer |
| pgvector complexity | Documentation, training, gradual rollout |

## Security Analysis

### Threat: Cross-Tenant Data Access

**Attack Vector**: Attacker modifies request to access another tenant's data.

**Mitigations**:
1. `tenantId` required on all queries
2. `tenantId` comes from authenticated session, not client input
3. Foreign key constraints enforce valid tenant references
4. Future: Row Level Security policies as defense-in-depth

### Threat: IDOR (Insecure Direct Object Reference)

**Attack Vector**: Attacker guesses resource IDs to access unauthorized data.

**Mitigations**:
1. All queries include `where: { tenantId, id }`
2. cuid() makes IDs harder to enumerate than sequential integers
3. Authorization checks verify membership before access

### Threat: API Key Leakage

**Attack Vector**: Database breach exposes API keys.

**Mitigations**:
1. Only bcrypt hash stored, not raw keys
2. bcrypt is slow, making brute-force expensive
3. Keys can be revoked immediately
4. Rate limiting on API key usage

### Threat: Vector Search Leakage

**Attack Vector**: Similarity search returns chunks from wrong tenant.

**Mitigations**:
1. `WHERE tenantId = ?` included in all vector queries
2. Index on `tenantId` ensures filter applied before similarity calculation
3. Future: RLS policy on Chunk table

## Future Considerations

### Phase 2: Row Level Security

Add PostgreSQL Row Level Security policies as defense-in-depth:

```sql
ALTER TABLE "Chunk" ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON "Chunk"
  FOR ALL
  USING (tenantId = current_setting('app.current_tenant_id')::uuid);
```

This provides database-level enforcement even if application code has bugs.

### Phase 3: Read Replicas

Schema supports read/write splitting via Prisma:

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
  writeUrl = env("DATABASE_WRITE_URL")
  readUrl  = env("DATABASE_READ_URL")
}
```

### Phase 4: Partitioning

For high-volume tables (UsageRecord, AuditLog):

```sql
-- Partition by date range
CREATE TABLE usage_record_2024_q1 PARTITION OF "UsageRecord"
  FOR VALUES FROM ('2024-01-01') TO ('2024-04-01');
```

### Phase 5: Horizontal Sharding

If single database becomes bottleneck:

- Shard by `tenantId`
- Use Citus or application-level routing
- Consider dedicated databases for enterprise tenants

## References

- [Prisma Documentation](https://www.prisma.io/docs)
- [pgvector GitHub](https://github.com/pgvector/pgvector)
- [Multi-Tenant SaaS Database Design](https://docs.aws.amazon.com/prescriptive-guidance/latest/saas-multitenant-strategies/database.html)
- [OWASP IDOR Prevention](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/05-Authorization_Testing/04-Testing_for_Insecure_Direct_Object_References)

## Related Decisions

- [ADR 0001: Monorepo Structure](./0001-monorepo-structure.md)
