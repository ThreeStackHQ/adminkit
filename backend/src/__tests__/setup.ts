import 'dotenv/config';
import { beforeAll, afterAll } from 'vitest';

// Set test environment variables
process.env.NODE_ENV = 'test';

// Provide a test DATABASE_URL if not set
// Note: These tests are currently integration tests that need a real database
// For unit tests without database, mock the database layer instead
if (!process.env.DATABASE_URL) {
  // Use a test database URL or the same database (for now)
  // In production, you should use a separate test database
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ||
    'postgres://postgres:devpassword123@localhost:5432/codevier_ops_hub_test';
}

// Set other required env vars for tests
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-do-not-use-in-production';

// Global test setup
beforeAll(async () => {
  // Any global setup can go here
  // For now, we'll use the existing database connection
  // In the future, consider:
  // - Running migrations on test database
  // - Seeding test data
  // - Resetting database between test suites
});

// Global test cleanup
afterAll(async () => {
  // Cleanup code here if needed
  // Consider closing database connections
});
