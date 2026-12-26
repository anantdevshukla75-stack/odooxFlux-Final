import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { bookingApi } from '../../services/bookingApi'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useDebounce } from '../../hooks/useDebounce'
import {
  BOOKING_STATUS_OPTIONS,
  CROP_SUGGESTIONS,
  REQUEST_SOURCE_LABELS,
} from '../../constants/domain'
import { formatAcres, formatINR, formatTimeRange } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input, SearchInput, Select } from '../../components/ui/Input'
import { StatusBadge } from '../../components/ui/Badge'
import { Tabs } from '../../components/ui/Tabs'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconClipboardList, IconPlus, IconX } from '../../components/ui/Icons'

export function BookingsPage() {
  const navigate = useNavigate()
  const [view, setView] = useState('queue')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [serviceFilter, setServiceFilter] = useState('')
  const [villageFilter, setVillageFilter] = useState('')
  const [cropFilter, setCropFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const debouncedSearch = useDebounce(search, 250)

  const services = useAsync(() => fleetApi.listServices(), [])
  const villages = useAsync(() => farmerApi.listVillages(), [])

  const bookings = useAsync(
    () => {
      const params = {
        status: statusFilter || undefined,
        service_id: serviceFilter || undefined,
        village_id: villageFilter || undefined,
        crop: cropFilter || undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        search: debouncedSearch || undefined,
      }
      return view === 'queue'
        ? bookingApi.getQueue(params)
        : bookingApi.listBookings(params)
    },
    [view, statusFilter, serviceFilter, villageFilter, cropFilter, fromDate, toDate, debouncedSearch],
  )

  const hasFilters = Boolean(
    search || statusFilter || serviceFilter || villageFilter || cropFilter || fromDate || toDate,
  )

  const clearFilters = () => {
    setSearch('')
    setStatusFilter('')
    setServiceFilter('')
    setVillageFilter('')
    setCropFilter('')
    setFromDate('')
    setToDate('')
  }

  return (
    <PageTransition>
      <PageHeader
        title="Booking Queue"
        description="Backend-ordered FIFO queue by request time. Filter pending enquiries, confirm bookings, and dispatch them from the schedule."
        actions={
          <Link to="/bookings/new">
            <Button
              size="sm"
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
            >
              New Booking
            </Button>
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 pt-2">
          <Tabs
            variant="underline"
            active={view}
            onChange={(next) => {
              setView(next)
              setStatusFilter('')
            }}
            items={[
              { value: 'queue', label: 'Active Queue (FIFO)' },
              { value: 'all', label: 'All Bookings' },
            ]}
          />
          {hasFilters && (
            <Button
              variant="ghost"
              size="xs"
              onClick={clearFilters}
              className="mb-1.5"
            >
              <IconX className="h-3.5 w-3.5" />
              Clear filters
            </Button>
          )}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 border-b border-border-subtle p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Code, farmer or phone…"
          />

          <Select
            value={villageFilter}
            onChange={(e) => setVillageFilter(e.target.value)}
            aria-label="Filter by village"
          >
            <option value="">All villages</option>
            {(villages.data || []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>

          <Select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            aria-label="Filter by service"
          >
            <option value="">All services</option>
            {(services.data || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>

          <Select
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            aria-label="Filter by crop"
          >
            <option value="">All crops</option>
            {CROP_SUGGESTIONS.map((c) => (
              <option key={c} value={c} className="capitalize">
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </option>
            ))}
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {(view === 'queue'
              ? BOOKING_STATUS_OPTIONS.filter((o) =>
                ['requested', 'queued', 'confirmed'].includes(o.value),
              )
              : BOOKING_STATUS_OPTIONS
            ).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-1.5">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="From date"
              title="From date (IST)"
              className="px-2 text-xs"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="To date"
              title="To date (IST)"
              className="px-2 text-xs"
            />
          </div>
        </div>

        {bookings.loading ? (
          <LoadingRows rows={5} />
        ) : bookings.error ? (
          <div className="p-5">
            <ErrorState error={bookings.error} onRetry={bookings.refetch} />
          </div>
        ) : !bookings.data?.length ? (
          <EmptyState
            icon={IconClipboardList}
            title={
              view === 'queue'
                ? 'No pending bookings in queue'
                : 'No bookings match filters'
            }
            description="Record an incoming phone, missed-call, WhatsApp, or walk-in enquiry."
            action={
              <Link to="/bookings/new">
                <Button
                  size="sm"
                  icon={<IconPlus className="h-4 w-4" />}
                  iconEffect="plus"
                >
                  Create Booking
                </Button>
              </Link>
            }
          />
        ) : (
          <TableContainer>
            <TableHead>
              <tr>
                {view === 'queue' && <Th>Pos</Th>}
                <Th>Booking</Th>
                <Th>Farmer &amp; Field</Th>
                <Th>Service</Th>
                <Th>Requested Window</Th>
                <Th>Source</Th>
                <Th>Status</Th>
              </tr>
            </TableHead>
            <tbody>
              {bookings.data.map((b) => {
                const isPending = ['requested', 'queued'].includes(b.status)
                return (
                  <Tr
                    key={b.id}
                    onClick={() => navigate(`/bookings/${b.id}`)}
                    className={isPending ? 'bg-amber-50/25' : undefined}
                  >
                    {view === 'queue' && (
                      <Td>
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-forest-50 text-xs font-bold text-forest-800 ring-1 ring-forest-100 tabular-nums">
                          #{b.queue_position ?? '—'}
                        </span>
                      </Td>
                    )}
                    <Td>
                      <p className="font-mono text-xs font-semibold text-forest-900">
                        {b.booking_code}
                      </p>
                      <p className="mt-0.5 text-[11px] capitalize text-charcoal-subtle">
                        {b.crop}
                      </p>
                    </Td>
                    <Td>
                      <p className="font-semibold text-charcoal">{b.farmer_name}</p>
                      <p className="text-xs text-charcoal-subtle">
                        {b.field_name} · {b.village_name} · {formatAcres(b.area_acres_snapshot)}
                      </p>
                    </Td>
                    <Td>
                      <p className="text-xs font-semibold text-charcoal">{b.service_name}</p>
                      <p className="text-[11px] text-charcoal-subtle tabular-nums">
                        {b.agreed_rate
                          ? `${formatINR(b.agreed_rate)}/${b.billing_unit}`
                          : b.base_rate
                            ? `${formatINR(b.base_rate)}/${b.billing_unit}`
                            : '—'}
                      </p>
                    </Td>
                    <Td className="text-xs text-charcoal-muted">
                      {formatTimeRange(b.requested_start_at, b.requested_end_at)}
                    </Td>
                    <Td className="text-xs text-charcoal-subtle">
                      {REQUEST_SOURCE_LABELS[b.request_source] || b.request_source}
                    </Td>
                    <Td>
                      <StatusBadge status={b.status} />
                    </Td>
                  </Tr>
                )
              })}
            </tbody>
          </TableContainer>
        )}
      </Card>
    </PageTransition>
  )
}
