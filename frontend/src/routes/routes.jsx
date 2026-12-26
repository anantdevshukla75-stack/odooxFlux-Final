import { Route, Routes } from 'react-router-dom'
import { AppLayout } from '../components/layout/AppLayout'
import { ProtectedRoute } from '../components/layout/ProtectedRoute'

import { LoginPage } from '../pages/auth/LoginPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { FarmersPage } from '../pages/farmers/FarmersPage'
import { FarmerDetailPage } from '../pages/farmers/FarmerDetailPage'
import { ServicesPage } from '../pages/fleet/ServicesPage'
import { MachinesPage } from '../pages/fleet/MachinesPage'
import { MachineDetailPage } from '../pages/fleet/MachineDetailPage'
import { OperatorsPage } from '../pages/fleet/OperatorsPage'
import { BookingsPage } from '../pages/bookings/BookingsPage'
import { NewBookingPage } from '../pages/bookings/NewBookingPage'
import { BookingDetailPage } from '../pages/bookings/BookingDetailPage'
import { SchedulePage } from '../pages/schedule/SchedulePage'
import { JobsPage } from '../pages/jobs/JobsPage'
import { JobDetailPage } from '../pages/jobs/JobDetailPage'
import { InvoicesPage } from '../pages/finance/InvoicesPage'
import { InvoiceDetailPage } from '../pages/finance/InvoiceDetailPage'
import { ToolsPage } from '../pages/tools/ToolsPage'
import { ToolRentalDetailPage } from '../pages/tools/ToolRentalDetailPage'
import { DieselEntryPage } from '../pages/diesel/DieselEntryPage'
import { DieselHistoryPage } from '../pages/diesel/DieselHistoryPage'
import { MaintenancePage } from '../pages/maintenance/MaintenancePage'
import { BreakdownsPage } from '../pages/maintenance/BreakdownsPage'
import { SparePartsPage } from '../pages/maintenance/SparePartsPage'
import { OperatorPayPage } from '../pages/payroll/OperatorPayPage'
import { SubsidyClaimsPage } from '../pages/payroll/SubsidyClaimsPage'
import { ReportsPage } from '../pages/reports/ReportsPage'
import { NotFoundPage } from '../pages/errors/NotFoundPage'
import { UnauthorizedPage } from '../pages/errors/UnauthorizedPage'

export function AppRoutes() {
  return (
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

        <Route
          path="tools"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
              <ToolsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="tool-rentals/:rentalId"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
              <ToolRentalDetailPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="diesel"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
              <DieselHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="diesel/new"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'operator']}>
              <DieselEntryPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="maintenance"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
              <MaintenancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="breakdowns"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
              <BreakdownsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="spare-parts"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager', 'mechanic']}>
              <SparePartsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="operator-pay"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager']}>
              <OperatorPayPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="subsidy-claims"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager']}>
              <SubsidyClaimsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="reports"
          element={
            <ProtectedRoute allowedRoles={['admin', 'manager']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />

        <Route path="unauthorized" element={<UnauthorizedPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
