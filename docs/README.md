# AI Support Copilot - Documentation Index

Welcome to the AI Support Copilot documentation. This documentation is organized by category and provides comprehensive information about the architecture, development practices, and technical decisions of this multi-tenant SaaS platform.

## Documentation Structure

### Architecture Documentation (`docs/architecture/`)

System-level documentation explaining how components fit together:

- **[Overview](./architecture/overview.md)** - Complete system architecture, component relationships, and data flows
- **[Database Architecture](./architecture/database.md)** - Database schema, multi-tenancy strategy, indexing, and security

### Development Documentation (`docs/development/`)

Guides for developers working on the codebase:

- Component-specific documentation (to be added as features are implemented)
- API reference documentation
- Testing guidelines

### Architectural Decisions (`docs/decisions/`)

Record of significant architectural decisions with rationale:

- **[ADR 0001: Monorepo Structure](./decisions/0001-monorepo-structure.md)** - Why we use Turborepo, pnpm, apps/, and packages/
- **[ADR 0002: Database and Multi-Tenancy](./decisions/0002-database-and-multitenancy.md)** - Database architecture, tenant isolation strategy, security decisions

## Quick Reference

### Repository Structure

```
ai-support-copilot/
├── apps/                    # Independently runnable applications
│   ├── api/                 # Express REST API server
│   ├── web/                 # React frontend application
│   └── rag-worker/          # Async document ingestion worker
├── packages/                # Shared libraries
│   ├── shared/              # Types, constants, utilities
│   └── ai/                  # AI provider abstractions
├── docs/                    # This documentation
├── tests/                   # E2E and integration tests
└── docker/                  # Container configurations
```

### Key Commands

| Command | Description |
|---------|-------------|
| `pnpm install` | Install all dependencies |
| `pnpm build` | Build all packages and apps |
| `pnpm dev` | Run all apps in development mode |
| `pnpm lint` | Lint all packages and apps |
| `pnpm test` | Run unit tests |
| `pnpm test:e2e` | Run end-to-end tests |
| `pnpm typecheck` | Type-check all TypeScript code |

### Package Naming Convention

- **Apps**: `@ai-support-copilot/{app-name}` (e.g., `@ai-support-copilot/api`)
- **Packages**: `@ai-support-copilot/{package-name}` (e.g., `@ai-support-copilot/shared`)

### Import Paths

Use the following import paths in your code:

```typescript
// From any app or package
import { Tenant, User } from '@ai-support-copilot/shared';
import { LLMProvider, EmbeddingsProvider } from '@ai-support-copilot/ai';
```

## Documentation Convention

Every major component includes documentation covering:

1. **Purpose** - What and why
2. **Architecture** - System position and connections
3. **Entry Point** - Where execution begins
4. **Code Flow** - Step-by-step execution
5. **Important Files** - Key files and their roles
6. **Dependencies** - Why each dependency was chosen
7. **Data Flow** - How data moves through the component
8. **Extension Points** - Where to add new functionality
9. **Examples** - Practical usage examples
10. **Decisions** - Architectural choices and alternatives

## Contributing

When adding new features or components:

1. Create corresponding documentation in the appropriate directory
2. Update this index if adding new documentation categories
3. Follow the documentation convention above
4. Include ADRs for significant architectural decisions

## Getting Started

1. Read the [Architecture Overview](./architecture/overview.md) to understand the system
2. Review [ADR 0001](./decisions/0001-monorepo-structure.md) for monorepo rationale
3. Set up your development environment (see root README.md)
4. Start with `pnpm dev` to run all services locally
