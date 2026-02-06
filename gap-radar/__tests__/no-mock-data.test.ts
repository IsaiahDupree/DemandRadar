import { describe, it, expect } from '@jest/globals';
import * as fs from 'fs';
import * as path from 'path';

describe('NOMOCK-007: Remove all mock-data dependencies', () => {
  it('should not have mock-data.ts file', () => {
    const mockDataPath = path.join(process.cwd(), 'src/lib/mock-data.ts');
    const exists = fs.existsSync(mockDataPath);
    expect(exists).toBe(false);
  });

  it('should not import from mock-data in any src/ file', () => {
    const srcPath = path.join(process.cwd(), 'src');
    const violations: string[] = [];

    function scanDir(dir: string) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
          scanDir(fullPath);
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          // Skip test files
          if (entry.name.includes('.test.') || entry.name.includes('.spec.')) {
            continue;
          }

          const content = fs.readFileSync(fullPath, 'utf-8');
          if (content.includes("from '@/lib/mock-data'") || content.includes('from "@/lib/mock-data"')) {
            violations.push(fullPath);
          }
        }
      }
    }

    scanDir(srcPath);

    if (violations.length > 0) {
      throw new Error(
        `Found ${violations.length} file(s) importing from mock-data:\n${violations.join('\n')}`
      );
    }

    expect(violations).toEqual([]);
  });

  it('should have test fixtures available for tests', () => {
    const fixturesPath = path.join(process.cwd(), '__tests__/fixtures/index.ts');
    const exists = fs.existsSync(fixturesPath);
    expect(exists).toBe(true);
  });
});
