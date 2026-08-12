/**
 * AI Support Copilot - Shared Package
 * 
 * This package contains shared types, constants, and utilities
 * used across all applications in the monorepo.
 * 
 * Contents:
 * - TypeScript interfaces for domain entities (Tenant, User, Document, etc.)
 * - Zod schemas for runtime validation
 * - Shared constants and configuration values
 * - Utility functions used by multiple apps
 */

// Domain Types (to be expanded)
export interface Tenant {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface User {
  id: string;
  email: string;
  tenantId: string;
  role: 'admin' | 'member';
  createdAt: Date;
  updatedAt: Date;
}

export interface Document {
  id: string;
  tenantId: string;
  name: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
  updatedAt: Date;
}

// Shared constants
export const APP_NAME = 'AI Support Copilot';
export const VERSION = '1.0.0';

// Utility functions (to be expanded)
export function generateId(): string {
  return crypto.randomUUID();
}

console.log('Shared package loaded');
