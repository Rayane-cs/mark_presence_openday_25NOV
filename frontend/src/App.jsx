import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ADMIN_BASE_PATH, ADMIN_LOGIN_PATH } from './lib/routes.js'
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx'
import { AdminLoginPage } from './pages/AdminLoginPage.jsx'
import { NotFoundPage } from './pages/NotFoundPage.jsx'
import { PublicAttendancePage } from './pages/PublicAttendancePage.jsx'

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<PublicAttendancePage />} />
      <Route path={ADMIN_LOGIN_PATH} element={<AdminLoginPage />} />
      <Route path={ADMIN_BASE_PATH} element={<AdminDashboardPage />} />
      <Route path={`${ADMIN_BASE_PATH}/*`} element={<AdminDashboardPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
