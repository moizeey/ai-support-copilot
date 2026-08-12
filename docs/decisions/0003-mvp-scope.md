# ADR 0003: Simplify to MVP Scope for Internship Portfolio

## Status
Accepted

## Context

This project is intended as an **internship portfolio piece** to demonstrate practical AI engineering skills. The original architecture was designed as an enterprise SaaS platform with:

- Multiple apps (web, api, rag-worker)
- Redis + BullMQ for async job processing
- Complex RBAC with 5 role types
- Billing/subscriptions with Stripe
- Usage tracking and analytics
- Audit logging system
- Row Level Security policies
- Database partitioning considerations
- Read replica architecture

### Problem

The enterprise architecture creates several issues for an internship-focused project:

1. **Too complex to complete** - Building all components would take months
2. **Too complex to explain** - Interview explanations would be superficial
3. **Over-engineered** - Features added for scale that will never be needed
4. **Unclear demonstration** - RAG/AI concepts get buried in infrastructure
5. **Deployment complexity** - Hard to deploy and demo a multi-service architecture

## Decision

**Simplify the architecture to MVP scope** focused on demonstrating core AI engineering skills:

### What We Keep
- ✅ Multi-tenant architecture with tenantId isolation
- ✅ RAG pipeline (document → chunk → embed → retrieve → generate)
- ✅ Vector search with pgvector
- ✅ Source citations showing which chunks informed answers
- ✅ Simple authentication (JWT + bcrypt)
- ✅ Basic roles (owner/admin/member as strings)
- ✅ Clean monorepo structure
- ✅ TypeScript throughout

### What We Remove (for now)
- ❌ rag-worker app (synchronous processing)
- ❌ Redis/BullMQ/Kafka
- ❌ Stripe/billing integration
- ❌ UsageRecord model
- ❌ TenantSettings model
- ❌ AuditLog model
- ❌ Complex RBAC enums
- ❌ Row Level Security policies
- ❌ Database partitioning
- ❌ Read replicas
- ❌ WebSockets

## Consequences

### Positive
1. **Completable scope** - Can build full MVP in reasonable time
2. **Clearer demonstration** - RAG concepts are front-and-center
3. **Easier to explain** - Can walk through every component in interview
4. **Simpler deployment** - Single database, single API app
5. **Focus on AI** - Time spent on RAG quality, not infrastructure
6. **Type-safe throughout** - Prisma + TypeScript provides excellent DX
7. **Extensible** - Removed features can be added later if needed

### Negative
1. **No async processing** - Document processing blocks request (acceptable for MVP demo)
2. **No billing** - Cannot demonstrate subscription business model
3. **No audit trail** - Cannot show compliance features
4. **Simpler auth** - No OAuth/SSO demonstration
5. **Single AI provider** - Cannot demonstrate provider abstraction initially

### Risks Mitigated
- **Performance concerns**: MVP handles small document sets; async can be added later
- **Security concerns**: Basic JWT auth is sufficient for portfolio; enterprise auth is similar pattern
- **Scalability concerns**: Not needed for demo; architecture supports adding workers later

## Alternatives Considered

### Alternative 1: Keep Enterprise Architecture
**Rejected because:**
- Would require 3-4x more development time
- Interview explanation would be surface-level
- Over-engineering signals poor judgment to interviewers

### Alternative 2: No Multi-Tenancy
**Rejected because:**
- Multi-tenancy demonstrates important architectural thinking
- Shows understanding of data isolation
- Differentiates from simple chatbot demos
- Core requirement for "SaaS" demonstration

### Alternative 3: Use Managed Services (Supabase, Firebase)
**Rejected because:**
- Less learning opportunity
- Harder to explain internal workings
- Less control over implementation details
- Interviewers want to see YOUR code, not service configuration

## Implementation Notes

### Database Schema Changes
The Prisma schema is reduced from ~620 lines to ~360 lines:

**Removed models:**
- `UsageRecord` - billing not needed
- `TenantSettings` - use environment variables
- `AuditLog` - over-engineering for MVP

**Simplified enums:**
- `Role` enum → simple string field ("owner", "admin", "member")
- Removed `DocumentStatus.ARCHIVED` - soft delete not needed
- Removed `ApiKeyScope` - simplified API key model

**Removed fields:**
- `deletedAt` from most models (keep it simple)
- `stripeCustomerId`, `plan`, `subscriptionStatus` from Tenant
- `avatarUrl`, `emailVerificationToken` from User
- `processingJobId`, `tags`, `sourceUrl` from Document
- `metadata` from Chunk
- `status`, `externalId`, `metadata`, `source` from Conversation
- `tokenCount`, `modelUsed`, `latencyMs`, `errorMessage`, `retryCount` from Message (kept minimal metadata)

### Architecture Changes
- **No worker app** - Document processing happens synchronously in API
- **No Redis** - No job queue needed
- **Simple file storage** - Local filesystem instead of S3 for MVP

### Documentation Updates
- New `docs/architecture/mvp-scope.md` explains what's included/excluded
- Updated `docs/architecture/database.md` reflects simplified schema
- Updated `docs/architecture/overview.md` removes worker/Redis references
- This ADR explains why we chose simplicity

## Success Criteria

The MVP is successful when:

1. ✅ User can register and create a workspace
2. ✅ User can upload a document
3. ✅ Document is chunked and embedded
4. ✅ User can chat with AI about their documents
5. ✅ AI response includes citations
6. ✅ Company A cannot access Company B's data
7. ✅ Codebase is understandable end-to-end
8. ✅ Can deploy and demo in interview

## Future Extensions

If this project gets traction or needs expansion:

1. **Add async processing** - Install BullMQ, move chunking to worker
2. **Add billing** - Create UsageRecord model, integrate Stripe
3. **Add OAuth** - Add Google/GitHub login alongside email/password
4. **Add audit logging** - Create AuditLog model, log significant actions
5. **Add hybrid search** - Combine keyword + vector search
6. **Add re-ranking** - Use cross-encoder for better results

These extensions demonstrate growth potential without blocking initial completion.

## Conclusion

This decision prioritizes **completion and clarity** over comprehensiveness. An internship portfolio should demonstrate depth in core concepts (RAG, multi-tenancy, TypeScript) rather than breadth of enterprise features. The simplified architecture is still impressive while being achievable and explainable.

**Key insight:** Interviewers care more about understanding YOUR decisions and implementations than checking boxes of enterprise features. A complete, well-explained MVP beats an incomplete enterprise architecture.
