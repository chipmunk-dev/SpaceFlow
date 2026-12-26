import { httpApi } from './http'
import { createDemo } from './demo/gateway'

export { ApiError } from './ApiError'
export { onSessionEnd } from './http'

// Vite resolves this at build time. The static distribution contains no PHP transport.
export const isDemo = import.meta.env.MODE === 'demo'
const demo = isDemo ? createDemo() : null
export const api: typeof httpApi = isDemo ? demo!.gateway : httpApi
export const simulateConflict = isDemo ? demo!.simulateConflict : undefined
