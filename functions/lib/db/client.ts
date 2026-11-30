import type { Database } from './types.ts';

let database: Database | null = null;
let client: any = null;

export function setDatabaseClient(next: any): void {
  client = next;
}

export function getDatabaseClient(): any {
  if (!client) {
    throw new Error('database_not_configured');
  }
  return client;
}

export function setDb(instance: Database): void {
  database = instance;
}

export async function getDb(): Promise<Database> {
  if (!database) {
    throw new Error('database_not_configured');
  }
  return database;
}
