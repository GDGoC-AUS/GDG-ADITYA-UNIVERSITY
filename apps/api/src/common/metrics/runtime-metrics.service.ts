import { Injectable } from '@nestjs/common';

export interface RecentExceptionEntry {
  method: string;
  path: string;
  statusCode: number;
  message: string;
  timestamp: string;
}

const MAX_LATENCY_SAMPLES = 500;
const MAX_EXCEPTIONS = 25;

/**
 * Lightweight bounded in-memory runtime metrics collector.
 * Tracks request counts, p50/p95 latency, 4xx/5xx/429 totals, and recent exceptions
 * without adding per-request database writes or storing PII/secrets.
 */
@Injectable()
export class RuntimeMetricsService {
  private totalRequests = 0;
  private error4xx = 0;
  private error5xx = 0;
  private rateLimitEvents = 0;
  private authFailures = 0;
  private latencies: number[] = [];
  private exceptions: RecentExceptionEntry[] = [];

  recordRequest(statusCode: number, durationMs: number): void {
    this.totalRequests += 1;
    if (statusCode === 429) this.rateLimitEvents += 1;
    if (statusCode === 401) this.authFailures += 1;
    if (statusCode >= 500) {
      this.error5xx += 1;
    } else if (statusCode >= 400) {
      this.error4xx += 1;
    }

    if (Number.isFinite(durationMs) && durationMs >= 0) {
      this.latencies.push(durationMs);
      if (this.latencies.length > MAX_LATENCY_SAMPLES) {
        this.latencies.shift();
      }
    }
  }

  recordException(entry: Omit<RecentExceptionEntry, 'timestamp'>): void {
    this.exceptions.unshift({
      ...entry,
      message: entry.message.slice(0, 200),
      timestamp: new Date().toISOString()
    });
    if (this.exceptions.length > MAX_EXCEPTIONS) {
      this.exceptions.pop();
    }
  }

  snapshot() {
    const sorted = [...this.latencies].sort((a, b) => a - b);
    const percentile = (p: number) => {
      if (sorted.length === 0) return 0;
      const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
      return Math.round(sorted[idx] * 10) / 10;
    };

    const avgMs =
      sorted.length > 0
        ? Math.round((sorted.reduce((sum, n) => sum + n, 0) / sorted.length) * 10) / 10
        : 0;

    return {
      totalRequests: this.totalRequests,
      error4xx: this.error4xx,
      error5xx: this.error5xx,
      rateLimitEvents: this.rateLimitEvents,
      authFailures: this.authFailures,
      latencyMs: {
        samples: sorted.length,
        avg: avgMs,
        p50: percentile(50),
        p95: percentile(95)
      },
      recentExceptions: this.exceptions.slice(0, 10)
    };
  }
}
