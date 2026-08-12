# ADR 0001: Monorepo Structure with Turborepo and pnpm

## Status

**Accepted**

## Context

We are building a multi-tenant SaaS platform with multiple independently deployable services (API, web frontend, RAG worker) and shared libraries (types, AI abstractions, database client). We need a repository structure that:

1. Allows independent development and deployment of services
2. Shares code safely between applications
3. Provides fast build times and caching
4. Enforces clear boundaries between components
5. Scales as the team and codebase grow

## Decision

We will use a **monorepo** structure managed by **Turborepo** with **pnpm workspaces**.

### Directory Structure

```
ai-support-copilot/
├── apps/                    # Independently runnable applications
│   ├── api/                 # Express REST API
│   ├── web/                 # React + Vite frontend
│   └── rag-worker/          # Async document ingestion
├── packages/                # Shared libraries
│   ├── shared/              # Types, constants, utilities
│   └── ai/                  # AI provider abstractions
├── docs/                    # Documentation
├── tests/                   # E2E and integration tests
└── docker/                  # Container configurations
```

### Technology Choices

| Tool | Purpose | Why Selected |
|------|---------|--------------|
| **Turborepo** | Build system | Fast cached builds, simple configuration, excellent TypeScript support, parallel task execution |
| **pnpm** | Package manager | Efficient disk usage via content-addressable storage, strict dependency isolation, fast installs, workspace support |
| **TypeScript** | Language | Type safety across monorepo, shared types via path mappings |
| **ESLint + Prettier** | Code quality | Consistent style, caught errors early |

### Apps vs Packages Convention

**Apps (`apps/`)**: Independently runnable/deployable units
- Have their own entry point (`src/index.ts` or `src/main.tsx`)
- Can be built and deployed independently
- Examples: API server, web app, worker service

**Packages (`packages/`)**: Reusable libraries
- Cannot run independently
- Export types, functions, components for apps to import
- Examples: Shared types, AI abstractions, database client

**Rule**: If it has a `start` or `dev` script that runs a server/application, it's an app. If it's imported by other code, it's a package.

### Workspace Configuration

```yaml
# pnpm-workspace.yaml
packages:
  - 'apps/*'
  - 'packages/*'
```

### Import Paths

Apps import packages using scoped package names:

```typescript
import { Tenant, User } from '@ai-support-copilot/shared';
import { LLMProvider } from '@ai-support-copilot/ai';
```

TypeScript path mappings in `tsconfig.base.json` resolve these imports.

## Consequences

### Positive

1. **Code Sharing**: Shared types ensure consistency across apps
2. **Atomic Commits**: Changes spanning multiple apps in one commit
3. **Fast Builds**: Turborepo caches build outputs, only rebuilds what changed
4. **Dependency Management**: Single version of each dependency, no duplication
5. **Clear Boundaries**: Apps/packages convention enforces separation of concerns
6. **Independent Deployment**: Each app can be deployed separately
7. **Efficient Storage**: pnpm's content-addressable storage saves disk space

### Negative

1. **Learning Curve**: Developers must understand monorepo concepts
2. **CI Complexity**: Need to configure CI for monorepo builds
3. **Initial Setup**: More configuration than separate repos
4. **Coupling Risk**: Shared packages can become dumping grounds

### Mitigations

- Document the architecture clearly (see `docs/architecture/overview.md`)
- Use ESLint rules to enforce import boundaries
- Keep shared packages focused and minimal
- Provide clear examples in documentation

## Alternatives Considered

### Separate Repositories

**Rejected because:**
- Code duplication across services
- Difficult to maintain consistent types
- Atomic changes across services impossible
- More CI/CD configuration overhead

### Nx

**Rejected because:**
- More complex configuration than Turborepo
- Steeper learning curve
- Turborepo provides sufficient features for our needs
- Simpler mental model

### Yarn Workspaces

**Rejected because:**
- pnpm has better dependency isolation (no phantom dependencies)
- pnpm is more disk-efficient
- Similar workspace functionality

### Lerna

**Rejected because:**
- Lerna is now primarily for versioning/publishing
- Turborepo has better build performance
- Simpler configuration

## Future Considerations

1. **Component Libraries**: May add `packages/ui` for shared React components
2. **Database Package**: May add `packages/database` for Prisma schema and client
3. **Auth Package**: May add `packages/auth` for authentication utilities
4. **Regional Deploys**: May split into multiple repos if regional isolation needed

## References

- [Turborepo Documentation](https://turbo.build/repo)
- [pnpm Workspaces](https://pnpm.io/workspaces)
- [Monorepo Patterns](https://monorepo.tools)
