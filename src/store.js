import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function readJsonFile(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function writeJsonFile(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export class JsonStore {
  constructor(path, initial = {}) {
    this.path = path;
    this.data = readJsonFile(path, initial);
  }

  get(key, fallback) {
    return this.data[key] ?? fallback;
  }

  set(key, value) {
    this.data[key] = value;
    writeJsonFile(this.path, this.data);
    return value;
  }

  update(key, updater, fallback) {
    const value = updater(this.get(key, fallback));
    return this.set(key, value);
  }
}
