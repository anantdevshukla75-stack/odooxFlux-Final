/**
 * Shared domain enums and display metadata.
 * Strictly aligned with PLAN.md Section 6.1, 6.2 & Section 4.3.
 * Do not invent or rename backend enum values here without updating PLAN.md.
 */

export const ROLE_LABELS = {
  admin: 'Owner / Admin',
  manager: 'Manager / Dispatcher',
  operator: 'Operator',
  mechanic: 'Mechanic / Storekeeper',
}

export const MACHINE_TYPES = [
  { value: 'tractor', label: 'Tractor' },
  { value: 'seed_drill', label: 'Seed Drill' },
  { value: 'combine_harvester', label: 'Combine Harvester' },
  { value: 'straw_reaper', label: 'Straw Reaper' },
]

export const MACHINE_TYPE_LABELS = {
  tractor: 'Tractor',
  seed_drill: 'Seed Drill',
  combine_harvester: 'Combine Harvester',
  straw_reaper: 'Straw Reaper',
}

export const MACHINE_STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'in_use', label: 'In Use' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'breakdown', label: 'Breakdown' },
  { value: 'inactive', label: 'Inactive' },
]

export const OPERATOR_STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'off_duty', label: 'Off Duty' },
  { value: 'inactive', label: 'Inactive' },
]

export const BOOKING_STATUS_OPTIONS = [
  { value: 'requested', label: 'Requested' },
  { value: 'queued', label: 'Queued' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'allocated', label: 'Allocated' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Rejected' },
]

export const REQUEST_SOURCE_OPTIONS = [
  { value: 'call', label: 'Phone Call' },
  { value: 'missed_call', label: 'Missed Call' },
  { value: 'whatsapp', label: 'WhatsApp (Manual Entry)' },
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'group', label: 'Farmer Group / Sarpanch' },
  { value: 'other', label: 'Other' },
]

export const REQUEST_SOURCE_LABELS = Object.fromEntries(
  REQUEST_SOURCE_OPTIONS.map((item) => [item.value, item.label]),
)

export const BILLING_UNIT_LABELS = {
  hour: 'Hour',
  acre: 'Acre',
  day: 'Day',
}

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI (Manual Record)' },
  { value: 'other', label: 'Other' },
]

export const PAYMENT_METHOD_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  other: 'Other',
}

export const CONFIRMATION_METHOD_OPTIONS = [
  { value: 'staff_assisted', label: 'Staff-assisted (on shared device)' },
  { value: 'portal', label: 'Farmer portal' },
  { value: 'phone_verified', label: 'Phone verified by staff' },
]

export const INVOICE_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'issued', label: 'Issued' },
  { value: 'partially_paid', label: 'Partially Paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'void', label: 'Void' },
]

export const JOB_STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'awaiting_confirmation', label: 'Awaiting Confirmation' },
  { value: 'completed', label: 'Completed' },
  { value: 'disputed', label: 'Disputed' },
]

export const TOOL_STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'issued', label: 'Issued' },
  { value: 'repair', label: 'Repair' },
  { value: 'retired', label: 'Retired' },
]

export const TOOL_RENTAL_STATUS_OPTIONS = [
  { value: 'issued', label: 'Issued' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'returned', label: 'Returned' },
  { value: 'closed', label: 'Closed' },
  { value: 'disputed', label: 'Disputed' },
]

export const MAINTENANCE_SERVICE_TYPE_OPTIONS = [
  { value: 'preventive', label: 'Preventive Service' },
  { value: 'repair', label: 'Repair' },
]

export const BREAKDOWN_SEVERITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
]

export const BREAKDOWN_STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'in_repair', label: 'In Repair' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

/**
 * Allowed breakdown lifecycle transitions (verified in maintenance_service.py).
 * Quick fixes may move directly from open -> resolved.
 */
export const BREAKDOWN_TRANSITIONS = {
  open: ['in_repair', 'resolved'],
  in_repair: ['resolved'],
  resolved: ['closed'],
  closed: [],
}

export const PAY_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'paid', label: 'Paid' },
]

export const SUBSIDY_STATUS_OPTIONS = [
  { value: 'planned', label: 'Planned' },
  { value: 'documents_pending', label: 'Documents Pending' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'received', label: 'Received' },
  { value: 'rejected', label: 'Rejected' },
]

/**
 * Allowed subsidy claim status transitions (verified in payroll_service.py).
 */
export const SUBSIDY_TRANSITIONS = {
  planned: ['documents_pending', 'submitted'],
  documents_pending: ['submitted', 'planned'],
  submitted: ['approved', 'rejected'],
  approved: ['received', 'rejected'],
  rejected: ['submitted'],
  received: [],
}

export const CROP_SUGGESTIONS = [
  'soybean',
  'wheat',
  'gram',
  'maize',
  'potato',
  'onion',
  'other',
]

/**
 * Consistent semantic status styling across the entire platform.
 * Uses: Forest Green (positive/ready), Harvest Amber (pending/attention),
 * Info Slate Blue (active/in-flight), Danger Red (conflict/breakdown/overdue),
 * Neutral Stone (inactive/cancelled/draft).
 */
export const STATUS_META = {
  // Booking
  requested: { label: 'Requested', tone: 'amber' },
  queued: { label: 'Queued', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'info' },
  allocated: { label: 'Allocated', tone: 'forest' },
  in_progress: { label: 'In Progress', tone: 'info' },
  completed: { label: 'Completed', tone: 'forest' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  rejected: { label: 'Rejected', tone: 'danger' },

  // Assignment
  scheduled: { label: 'Scheduled', tone: 'info' },
  started: { label: 'Started', tone: 'info' },

  // Job
  not_started: { label: 'Not Started', tone: 'neutral' },
  awaiting_confirmation: { label: 'Awaiting Confirmation', tone: 'amber' },
  disputed: { label: 'Disputed', tone: 'danger' },

  // Machine
  available: { label: 'Available', tone: 'forest' },
  reserved: { label: 'Reserved', tone: 'info' },
  in_use: { label: 'In Use', tone: 'info' },
  maintenance: { label: 'Maintenance', tone: 'amber' },
  breakdown: { label: 'Breakdown', tone: 'danger' },
  inactive: { label: 'Inactive', tone: 'neutral' },

  // Operator
  assigned: { label: 'Assigned', tone: 'info' },
  off_duty: { label: 'Off Duty', tone: 'neutral' },

  // Invoice
  draft: { label: 'Draft', tone: 'neutral' },
  issued: { label: 'Issued', tone: 'info' },
  partially_paid: { label: 'Partially Paid', tone: 'amber' },
  paid: { label: 'Paid', tone: 'forest' },
  overdue: { label: 'Overdue', tone: 'danger' },
  void: { label: 'Void', tone: 'neutral' },

  // Small Tools & Tool Rentals
  repair: { label: 'Repair', tone: 'amber' },
  retired: { label: 'Retired', tone: 'neutral' },
  returned: { label: 'Returned', tone: 'info' },
  closed: { label: 'Closed', tone: 'forest' },

  // Maintenance & Breakdowns
  preventive: { label: 'Preventive', tone: 'info' },
  open: { label: 'Open', tone: 'danger' },
  in_repair: { label: 'In Repair', tone: 'amber' },
  resolved: { label: 'Resolved', tone: 'forest' },

  // Breakdown Severity
  low: { label: 'Low', tone: 'neutral' },
  medium: { label: 'Medium', tone: 'info' },
  high: { label: 'High', tone: 'amber' },
  critical: { label: 'Critical', tone: 'danger' },

  // Operator Pay & Subsidy Claims
  pending: { label: 'Pending', tone: 'amber' },
  approved: { label: 'Approved', tone: 'info' },
  planned: { label: 'Planned', tone: 'neutral' },
  documents_pending: { label: 'Docs Pending', tone: 'amber' },
  submitted: { label: 'Submitted', tone: 'info' },
  received: { label: 'Received', tone: 'forest' },
}
