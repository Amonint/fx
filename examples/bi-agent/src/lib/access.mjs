// Permisos de la petición en curso. `access` null = sin recorte (admin, feed con token, procesos internos);
// { scopes: [{ network, account }] } = usuario restringido. account '*' = toda la red.
import { AsyncLocalStorage } from 'node:async_hooks'

// En globalThis para que el middleware y las rutas compartan el mismo almacén aunque Vite duplique el módulo.
const store = (globalThis.__biAccess ??= new AsyncLocalStorage())

export const runWithAccess = (access, fn) => store.run(access, fn)
export const currentAccess = () => store.getStore() ?? null
export const allows = (access, network, account = '*') => !access || access.scopes.some((s) => s.network === network && (s.account === '*' || s.account === account))
