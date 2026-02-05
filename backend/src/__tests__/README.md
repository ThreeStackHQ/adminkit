# Backend Test Suite

This directory contains the test suite for the CodeVier Operations Hub backend.

## Test Framework

- **Vitest** - Fast unit test framework
- **Supertest** - HTTP integration testing
- **TypeScript** - Full type safety in tests

## Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode (re-runs on file changes)
npm run test:watch

# Run tests with UI
npm run test:ui

# Run tests with coverage report
npm run test:coverage
```

## Test Structure

```
src/__tests__/
├── setup.ts              # Global test setup and configuration
├── integration/          # Integration tests (API endpoints)
│   ├── auth.test.ts     # Authentication flow tests
│   ├── tasks.test.ts    # Task CRUD tests
│   └── health.test.ts   # Health check tests
└── unit/                 # Unit tests (pure logic, no database)
```

## Test Types

### Integration Tests

Integration tests test the full HTTP request/response cycle, including:
- Request validation (Zod schemas)
- Error handling
- Response format
- Status codes

**Note:** Most integration tests currently **require a running database** to pass fully. Tests that interact with the database are marked with `.skip()` when no test database is available.

### Unit Tests

Unit tests test individual functions and modules in isolation. These should:
- Not require database connections
- Use mocks for external dependencies
- Run very fast

## Current Status

✅ **Working:**
- Test infrastructure set up
- Health check tests passing
- HTTP request/response validation tests
- Vitest configuration

⚠️ **Needs Database:**
- Auth integration tests (signin, password reset)
- Task CRUD tests (create, read, update, delete)
- Any test that queries the database

## Future Improvements

### Short Term
1. **Add test database support**
   - Use separate test database
   - Run migrations before tests
   - Seed test data
   - Clean up after tests

2. **Fix validation error expectations**
   - Update tests to expect 400 instead of 500 for Zod validation errors
   - Improve error response consistency

### Long Term
1. **Add unit tests**
   - Pure business logic
   - Utility functions
   - Validation schemas

2. **Add GitHub webhook tests**
   - Signature verification
   - Event processing
   - Error handling

3. **Increase coverage**
   - Target: 70-80% code coverage
   - Focus on critical paths first

4. **Add E2E tests**
   - Full user flows
   - Multi-step operations
   - State transitions

## Writing New Tests

### Integration Test Template

```typescript
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import type { Application } from 'express';

describe('My API Endpoint', () => {
  let app: Application;

  beforeAll(() => {
    app = createApp();
  });

  it('should return 200 for valid request', async () => {
    const response = await request(app)
      .get('/api/my-endpoint')
      .expect(200);

    expect(response.body).toHaveProperty('data');
  });

  it('should return 400 for invalid input', async () => {
    const response = await request(app)
      .post('/api/my-endpoint')
      .send({ invalid: 'data' })
      .expect(400);

    expect(response.body).toHaveProperty('error');
  });
});
```

### Unit Test Template

```typescript
import { describe, it, expect } from 'vitest';
import { myFunction } from '../utils/myFunction.js';

describe('myFunction', () => {
  it('should return expected value for valid input', () => {
    const result = myFunction('valid input');
    expect(result).toBe('expected output');
  });

  it('should throw error for invalid input', () => {
    expect(() => myFunction(null)).toThrow();
  });
});
```

## CI/CD Integration

Tests will run automatically in CI/CD pipeline:
- On every pull request
- Before deployment
- Nightly builds

**CI Requirements:**
- Node.js 18+
- PostgreSQL test database
- Environment variables configured

## Debugging Tests

### Run single test file
```bash
npx vitest run src/__tests__/integration/auth.test.ts
```

### Run tests matching pattern
```bash
npx vitest run -t "should return 400"
```

### Enable verbose logging
```bash
DEBUG=* npm test
```

## Resources

- [Vitest Documentation](https://vitest.dev/)
- [Supertest Documentation](https://github.com/ladjs/supertest)
- [Testing Best Practices](https://github.com/goldbergyoni/javascript-testing-best-practices)
