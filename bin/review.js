#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { reviewContribution } from '../src/index.js';

function argValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const input = process.argv[2];
if (!input || input.startsWith('--')) {
  console.error('Usage: true-review contribution.json --policy policies/example.json');
  process.exit(2);
}

try {
  const contribution = JSON.parse(readFileSync(input, 'utf8'));
  const policy = JSON.parse(readFileSync(argValue('--policy') || 'policies/example.json', 'utf8'));
  const verdict = await reviewContribution(contribution, {
    policy,
    openRouterKey: process.env.OPENROUTER_KEY
  });
  console.log(JSON.stringify(verdict, null, 2));
  process.exit(verdict.decision === 'approved' ? 0 : 1);
} catch (error) {
  console.error(JSON.stringify({ decision: 'rejected', failClosed: true, error: error.message }, null, 2));
  process.exit(1);
}
