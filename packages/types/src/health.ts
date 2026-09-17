export interface HealthResponse {
  status: 'ok' | 'error' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  version: string;
  service: string;
}

export interface VersionResponse {
  version: string;
  service: string;
  nodeVersion: string;
  timestamp: string;
  environment: string;
}
