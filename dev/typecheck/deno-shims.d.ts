declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};

declare module '*_qoder/backend.mjs' {
  export function createDatabaseClient(): any;
  export function createSiteContext(
    request: Request,
    options?: { forwardApplicationCredentials?: boolean },
  ): { request: Request; requestId?: string };
  export function errorResponse(error: unknown, requestId?: string): Response;
}

declare module '*_qoder/storage.mjs' {
  export const storage: any;
  export function createStorageClient(): any;
}
