import { Injectable, Logger } from '@nestjs/common';

/** A refusal from Bosta, with its own message and error code (e.g. 3003 District Not Found) */
export class BostaError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    readonly httpStatus?: number,
  ) {
    super(message);
  }
}

/**
 * Thin client for Bosta's business API (https://docs.bosta.co).
 * The key goes in the Authorization header as is. A Read/Write key is enough: we only create
 * and read deliveries, we never delete anything.
 */
@Injectable()
export class BostaClient {
  private readonly logger = new Logger(BostaClient.name);

  get baseUrl(): string {
    return (process.env.BOSTA_API_URL || 'https://app.bosta.co/api/v2').replace(/\/+$/, '');
  }

  /** Shipments are created only once the store has put its API key in the server settings */
  get enabled(): boolean {
    return Boolean(process.env.BOSTA_API_KEY?.trim());
  }

  async request<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) {
      if (!this.enabled) throw new BostaError('Bosta is not connected yet (BOSTA_API_KEY is missing)');
      headers.Authorization = process.env.BOSTA_API_KEY!.trim();
    }
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.warn(`Bosta ${method} ${path} did not answer: ${(error as Error).message}`);
      throw new BostaError('Bosta did not answer. Try again in a minute.');
    }
    const json = (await res.json().catch(() => null)) as
      | { success?: boolean; message?: string; errorCode?: number; data?: T }
      | null;
    if (!res.ok || !json || json.success === false) {
      const message = json?.message || `Bosta answered ${res.status}`;
      this.logger.warn(`Bosta ${method} ${path} refused (${res.status}${json?.errorCode ? `, code ${json.errorCode}` : ''}): ${message}`);
      throw new BostaError(message, json?.errorCode, res.status);
    }
    return (json.data ?? (json as unknown as T)) as T;
  }
}
