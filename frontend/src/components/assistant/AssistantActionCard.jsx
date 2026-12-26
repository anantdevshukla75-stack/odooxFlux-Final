import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { formatDateTime, formatINR } from '../../utils/format'
import { IconArrowRight, IconCheckCircle, IconX } from '../ui/Icons'

const FIELD_LABELS = {
  service_name: 'Service',
  area_acres: 'Area',
  requested_date: 'Date',
  requested_time: 'Time',
  village_name: 'Village',
  farmer_name: 'Farmer',
  crop: 'Crop',
  machine_asset_code: 'Machine',
  severity: 'Severity',
  description: 'Description',
  quantity_litres: 'Diesel',
  cost_amount: 'Cost',
  odometer_or_meter_hours: 'Meter Hours',
}

function formatFieldValue(key, value) {
  if (value === null || value === undefined || value === '') return null
  if (key === 'area_acres') return `${value} acres`
  if (key === 'quantity_litres') return `${value} L`
  if (key === 'cost_amount') return formatINR(value)
  if (key === 'odometer_or_meter_hours') return `${value} hrs`
  return String(value)
}

export function AssistantActionCard({
  proposal,
  outcomeStatus, // null | 'executed' | 'rejected'
  outcomeMessage,
  resultNav,
  busy = false,
  onConfirm,
  onReject,
  onNavigate,
}) {
  if (!proposal) return null

  const status = outcomeStatus || proposal.status || 'awaiting_confirmation'
  const entries = Object.entries(proposal.prefilled_payload || {}).filter(
    ([key, val]) => FIELD_LABELS[key] && val !== null && val !== undefined && val !== '',
  )

  return (
    <div className="mt-2.5 rounded-xl border border-amber-100 bg-amber-50/70 p-3 dark:border-amber-100 dark:bg-amber-50/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
          {proposal.type?.replace(/_/g, ' ')}
        </span>
        <Badge
          tone={
            status === 'executed'
              ? 'forest'
              : status === 'rejected'
                ? 'neutral'
                : 'amber'
          }
          dot
        >
          {status === 'executed'
            ? 'Confirmed'
            : status === 'rejected'
              ? 'Cancelled'
              : 'Awaiting Confirmation'}
        </Badge>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-charcoal">{proposal.summary}</p>

      {entries.length > 0 && (
        <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg border border-border-subtle bg-surface p-2.5 text-[11px]">
          {entries.map(([key, val]) => {
            const display = formatFieldValue(key, val)
            if (!display) return null
            return (
              <div key={key} className={key === 'description' ? 'col-span-2' : ''}>
                <dt className="text-charcoal-subtle">{FIELD_LABELS[key]}</dt>
                <dd className="font-semibold text-charcoal">{display}</dd>
              </div>
            )
          })}
        </dl>
      )}

      {proposal.expires_at && status === 'awaiting_confirmation' && (
        <p className="mt-2 text-[10px] text-charcoal-subtle">
          Expires: {formatDateTime(proposal.expires_at)}
        </p>
      )}

      {outcomeMessage && (
        <p className="mt-2 text-[11px] font-medium text-charcoal-muted">{outcomeMessage}</p>
      )}

      {status === 'awaiting_confirmation' && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            size="xs"
            variant="primary"
            loading={busy}
            disabled={busy || !proposal.confirmation_token}
            onClick={() => onConfirm?.(proposal)}
            icon={<IconCheckCircle className="h-3.5 w-3.5" />}
          >
            Confirm &amp; Execute
          </Button>
          <Button
            size="xs"
            variant="outline"
            disabled={busy || !proposal.confirmation_token}
            onClick={() => onReject?.(proposal)}
            icon={<IconX className="h-3.5 w-3.5" />}
          >
            Cancel
          </Button>
        </div>
      )}

      {status === 'executed' && resultNav && (
        <div className="mt-2.5">
          <Button
            size="xs"
            variant="outline"
            onClick={() => onNavigate?.(resultNav, proposal.prefilled_payload)}
            icon={<IconArrowRight className="h-3.5 w-3.5" />}
            iconPosition="right"
            iconEffect="arrow"
          >
            Open Prefilled Form
          </Button>
        </div>
      )}
    </div>
  )
}
