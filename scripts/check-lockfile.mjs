import { readFileSync } from 'node:fs';

try {
  JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
} catch (error) {
  console.error(`package-lock.json is not valid JSON: ${error.message}`);
  process.exit(1);
}
