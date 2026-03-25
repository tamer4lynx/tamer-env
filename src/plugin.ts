import fs from 'fs';
import path from 'path';
import { config as loadEnvFile } from 'dotenv';
import type { RsbuildPlugin } from '@rsbuild/core';

export interface TamerEnvOptions {
  /** Directory containing `.env*` files (default: Rsbuild `context.rootPath`). */
  root?: string;
  /**
   * Only keys with this prefix are passed to `process.env.*` in the bundle.
   * Default: `TAMER_PUBLIC_` (secrets must not use this prefix).
   */
  publicPrefix?: string;
  /** Extra env keys to include (full name), even without `publicPrefix`. */
  include?: string[];
  /** When true, do not read `.env` files (use only `process.env`). */
  skipDotenv?: boolean;
  /**
   * Map **compile-time** identifiers to env var names (e.g. `{ __OAUTH_CLIENT_ID__: 'OAUTH_CLIENT_ID' }`).
   * Use when app code references `__FOO__` instead of `process.env.FOO`.
   */
  defineFromEnv?: Record<string, string>;
  /** Fallback when an env key from `defineFromEnv` is missing (same keys as in `.env`, not `__FOO__` names). */
  envDefaults?: Record<string, string>;
}

function readEnvFiles(root: string): Record<string, string> {
  const merged: Record<string, string> = {};
  const mode = process.env.NODE_ENV === 'production' ? 'production' : 'development';
  const chain = [`.env`, `.env.local`, `.env.${mode}`, `.env.${mode}.local`];
  for (const name of chain) {
    const p = path.join(root, name);
    if (!fs.existsSync(p)) continue;
    const { parsed } = loadEnvFile({ path: p, override: true });
    if (parsed) Object.assign(merged, parsed);
  }
  return merged;
}

function mergedEnv(root: string, skipDotenv: boolean): Record<string, string> {
  const fromFiles = skipDotenv ? {} : readEnvFiles(root);
  const keys = new Set([...Object.keys(fromFiles), ...Object.keys(process.env)]);
  const out: Record<string, string> = {};
  for (const k of keys) {
    const v = process.env[k] ?? fromFiles[k];
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function pluginTamerEnv(options?: TamerEnvOptions): RsbuildPlugin {
  const publicPrefix = options?.publicPrefix ?? 'TAMER_PUBLIC_';
  const include = new Set(options?.include ?? []);
  const skipDotenv = options?.skipDotenv === true;

  return {
    name: 'tamer-env',
    setup(api) {
      api.modifyRsbuildConfig((config) => {
        const root = options?.root ?? api.context?.rootPath ?? process.cwd();
        const env = mergedEnv(path.resolve(root), skipDotenv);
        const fromEnv: Record<string, string> = {};
        const defineMap = options?.defineFromEnv ?? {};
        const envDefaults = options?.envDefaults ?? {};
        for (const [defineKey, envKey] of Object.entries(defineMap)) {
          const v = env[envKey] ?? process.env[envKey] ?? envDefaults[envKey];
          fromEnv[defineKey] = JSON.stringify(v ?? '');
        }
        for (const [k, v] of Object.entries(env)) {
          if (!include.has(k) && !k.startsWith(publicPrefix)) continue;
          fromEnv[`process.env.${k}`] = JSON.stringify(v);
        }
        const userDefine = (config.source?.define ?? {}) as Record<string, string>;
        return {
          ...config,
          source: {
            ...config.source,
            define: { ...fromEnv, ...userDefine },
          },
        };
      });
    },
  };
}
