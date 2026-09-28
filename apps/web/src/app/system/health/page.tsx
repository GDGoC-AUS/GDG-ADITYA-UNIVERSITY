'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { fetchHealth, API_BASE_URL } from '@/lib/api-client';
import { getSessionToken } from '@/lib/api';
import { HealthResponse, UserRole } from '@gdg/types';
import {
  Activity,
  Server,
  Database,
  Globe,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';
import Link from 'next/link';

export default function SystemHealthPage() {
  const [healthData, setHealthData] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latency, setLatency] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastChecked, setLastChecked] = useState<string>('');
  const [userRole, setUserRole] = useState<string | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);

  useEffect(() => {
    const token = getSessionToken();
    if (!token) {
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      return;
    }

    try {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        setUserRole(parsed.role || null);
      }
    } catch {
      // Ignore json parse error
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  const checkConnectivity = useCallback(async () => {
    setLoading(true);
    const result = await fetchHealth();
    setHealthData(result.data);
    setError(result.error);
    setLatency(result.latencyMs);
    setLoading(false);
    setLastChecked(new Date().toLocaleTimeString());
  }, []);

  useEffect(() => {
    if (!checkingAuth && userRole === UserRole.ADMIN) {
      void checkConnectivity();
    }
  }, [checkingAuth, userRole, checkConnectivity]);

  if (checkingAuth) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-gray-400">Verifying administrative access...</p>
      </div>
    );
  }

  if (userRole !== UserRole.ADMIN) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="max-w-md w-full rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-400 mb-4" />
          <h1 className="text-xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-sm text-gray-400 mb-6">
            The system diagnostic dashboard is restricted to system administrators.
          </p>
          <Link
            href="/dashboard"
            className="inline-block rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 transition"
          >
            ← Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Hero / Header Section */}
      <div className="border border-gray-800 bg-gradient-to-br from-gray-900 via-gray-900/90 to-gray-950 p-8 rounded-2xl shadow-xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <Badge variant="default" className="text-xs">
              GDG on Campus
            </Badge>
            <Badge variant="outline" className="text-xs">
              Aditya University Chapter
            </Badge>
            <Badge variant="success" className="text-xs">
              System Admin Portal
            </Badge>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white mb-2">
            System & Infrastructure Health
          </h1>
          <p className="text-gray-400 text-sm sm:text-base max-w-2xl">
            Real-time backend API connectivity probe, service latency measurements, database and
            microservice operational status.
          </p>
        </div>
      </div>

      {/* Connectivity & Health Status Panel */}
      <Card className="border-gray-800 bg-gray-900/70 shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-400" />
              API Connectivity & Health Diagnostic
            </CardTitle>
            <CardDescription className="text-xs text-gray-400 mt-1">
              Target endpoint:{' '}
              <code className="text-blue-300 font-mono bg-blue-950/40 px-1.5 py-0.5 rounded">
                {API_BASE_URL}/api/health
              </code>
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={checkConnectivity}
            disabled={loading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Probing...' : 'Recheck API'}</span>
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Status Card */}
            <div className="p-4 rounded-lg bg-gray-950/60 border border-gray-800/80">
              <span className="text-xs font-medium text-gray-400 block mb-1">Backend Status</span>
              {loading ? (
                <span className="text-sm text-gray-400 animate-pulse">Connecting...</span>
              ) : healthData?.status === 'ok' ? (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm font-semibold text-emerald-400">ONLINE (200 OK)</span>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span className="text-sm font-semibold text-amber-400">
                    OFFLINE / UNREACHABLE
                  </span>
                </div>
              )}
            </div>

            {/* Latency Card */}
            <div className="p-4 rounded-lg bg-gray-950/60 border border-gray-800/80">
              <span className="text-xs font-medium text-gray-400 block mb-1">Response Latency</span>
              <span className="text-sm font-mono font-semibold text-gray-200">
                {latency !== null ? `${latency} ms` : '—'}
              </span>
            </div>

            {/* Last Checked */}
            <div className="p-4 rounded-lg bg-gray-950/60 border border-gray-800/80">
              <span className="text-xs font-medium text-gray-400 block mb-1">Last Probed</span>
              <span className="text-sm font-mono text-gray-300">{lastChecked || 'Pending'}</span>
            </div>
          </div>

          {/* Detailed Response Payload */}
          <div className="mt-4">
            <span className="text-xs font-semibold text-gray-400 block mb-2">
              Health Probe Payload (JSON):
            </span>
            <pre className="p-4 rounded-lg bg-black/70 border border-gray-800 text-xs font-mono text-emerald-300 overflow-x-auto">
              {loading
                ? '// Fetching health status from NestJS backend...'
                : healthData
                  ? JSON.stringify(healthData, null, 2)
                  : `// Connection Error:\n// ${error || 'Could not establish connection to ' + API_BASE_URL + '/api/health'}\n// Ensure NestJS API is started via "pnpm --filter @gdg/api dev"`}
            </pre>
          </div>
        </CardContent>
      </Card>

      {/* Monorepo Architecture Stack Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-gray-800 bg-gray-900/60">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <Globe className="w-5 h-5 text-blue-400" />
              <Badge variant="success">Active</Badge>
            </div>
            <CardTitle className="text-base font-semibold mt-2">Frontend</CardTitle>
            <CardDescription className="text-xs text-gray-400">
              Next.js 15 App Router
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-gray-400 space-y-1">
            <p>• Strict TypeScript</p>
            <p>• Tailwind CSS & shadcn/ui</p>
            <p>• Monorepo @gdg/web</p>
          </CardContent>
        </Card>

        <Card className="border-gray-800 bg-gray-900/60">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <Server className="w-5 h-5 text-red-400" />
              <Badge variant={healthData?.status === 'ok' ? 'success' : 'secondary'}>
                {healthData?.status === 'ok' ? 'Connected' : 'Ready'}
              </Badge>
            </div>
            <CardTitle className="text-base font-semibold mt-2">Backend API</CardTitle>
            <CardDescription className="text-xs text-gray-400">NestJS Modular REST</CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-gray-400 space-y-1">
            <p>• Prefix: /api</p>
            <p>• Validation & Helmet CORS</p>
            <p>• Swagger docs at /api/docs</p>
          </CardContent>
        </Card>

        <Card className="border-gray-800 bg-gray-900/60">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <Database className="w-5 h-5 text-emerald-400" />
              <Badge variant="outline">Configured</Badge>
            </div>
            <CardTitle className="text-base font-semibold mt-2">Database Layer</CardTitle>
            <CardDescription className="text-xs text-gray-400">
              Prisma ORM & PostgreSQL
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-gray-400 space-y-1">
            <p>• Supabase Direct & Pooled</p>
            <p>• Multi-environment URL</p>
            <p>• Clean Connection Lifecycle</p>
          </CardContent>
        </Card>

        <Card className="border-gray-800 bg-gray-900/60">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
              <Badge variant="outline">Docker & CI</Badge>
            </div>
            <CardTitle className="text-base font-semibold mt-2">Infrastructure</CardTitle>
            <CardDescription className="text-xs text-gray-400">
              DevOps & GitHub Actions
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-gray-400 space-y-1">
            <p>• GitHub Actions Matrix</p>
            <p>• Redis BullMQ Ready</p>
            <p>• Multi-stage Dockerfiles</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
