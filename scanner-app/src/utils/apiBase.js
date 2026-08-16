export function resolveApiBase() {
  const envBase = import.meta.env.VITE_BACKEND_API_URL
  if (envBase) return envBase

  // Gunakan relative /api yang otomatis di-proxy oleh Vite server ke backend
  return '/api'
}