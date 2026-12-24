/**
 * Cloudflare builds branches other than main as production builds, which would save to the real `prod-` data.
 * Those previews, and any build with VITE_USE_DEV_DATA=true, use the `dev-` data instead.
 */
export function usesDevData(env) {
  if (env.VITE_USE_DEV_DATA) return env.VITE_USE_DEV_DATA === 'true';
  return !!env.WORKERS_CI_BRANCH && env.WORKERS_CI_BRANCH !== 'main';
}
