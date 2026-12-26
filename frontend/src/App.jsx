import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { AppLayout } from './components/layout/AppLayout'
import { ProtectedRoute } from './components/layout/ProtectedRoute'
import { NotFoundPage } from './pages/errors/NotFoundPage'
import { UnauthorizedPage } from './pages/errors/UnauthorizedPage'

import { LoginPage } from './pages/auth/LoginPage'
import { DashboardPage } from './pages/dashboard/DashboardPage'
import { FarmersPage } from './pages/farmers/FarmersPage'
import { FarmerDetailPage } from './pages/farmers/FarmerDetailPage'
import { ServicesPage } from './pages/fleet/ServicesPage'
import { MachinesPage } from './pages/fleet/MachinesPage'
import { MachineDetailPage } from './pages/fleet/MachineDetailPage'
import { OperatorsPage } from './pages/fleet/OperatorsPage'
import { BookingsPage } from './pages/bookings/BookingsPage'
import { NewBookingPage } from './pages/bookings/NewBookingPage'
import { BookingDetailPage } from './pages/bookings/BookingDetailPage'
import { SchedulePage } from './pages/schedule/SchedulePage'
import { JobsPage } from './pages/jobs/JobsPage'
import { JobDetailPage } from './pages/jobs/JobDetailPage'
import { InvoicesPage } from './pages/finance/InvoicesPage'
import { InvoiceDetailPage } from './pages/finance/InvoiceDetailPage'

export function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="bookings"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <BookingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="bookings/new"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <NewBookingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="bookings/:bookingId"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <BookingDetailPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="schedule"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <SchedulePage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="farmers"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <FarmersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="farmers/:farmerId"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <FarmerDetailPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="services"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'operator']}>
                    <ServicesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="machines"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
                    <MachinesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="machines/:machineId"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
                    <MachineDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="operators"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <OperatorsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="jobs"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'operator']}>
                    <JobsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="jobs/:jobId"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager', 'operator']}>
                    <JobDetailPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="invoices"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <InvoicesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="invoices/:invoiceId"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'manager']}>
                    <InvoiceDetailPage />
                  </ProtectedRoute>
                }
              />

              <Route path="unauthorized" element={<UnauthorizedPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
    </ErrorBoundary>
  )
}

export default App
