const rawAdminPath = import.meta.env.VITE_ADMIN_PATH || '/private-rk25'
const trimmed = rawAdminPath.replace(/^\/+|\/+$/g, '')

export const ADMIN_BASE_PATH = trimmed ? `/${trimmed}` : '/private-rk25'
export const ADMIN_LOGIN_PATH = `${ADMIN_BASE_PATH}/login`
