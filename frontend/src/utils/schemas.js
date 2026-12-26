/**
 * Centralized Zod validation schemas for all forms in Dharti Agri Rentals.
 *
 * Client-side schemas handle UX feedback only.
 * The FastAPI backend remains authoritative for all business & financial validation.
 */

import { z } from 'zod'

const PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/

const requiredPhone = z
  .string()
  .trim()
  .min(1, 'Phone number is required.')
  .refine((val) => PHONE_REGEX.test(val.replace(/[\s-]/g, '')), {
    message: 'Enter a valid 10-digit Indian mobile number.',
  })

const optionalPhone = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''))
  .refine(
    (val) => !val || PHONE_REGEX.test(val.replace(/[\s-]/g, '')),
    { message: 'Enter a valid 10-digit Indian mobile number.' },
  )

const positiveNumber = (label) =>
  z.coerce
    .number({ message: `Enter a valid ${label}.` })
    .finite(`Enter a valid ${label}.`)
    .gt(0, `${label} must be greater than zero.`)

const nonNegativeNumber = (label) =>
  z.coerce
    .number({ message: `Enter a valid ${label}.` })
    .finite(`Enter a valid ${label}.`)
    .min(0, `${label} cannot be negative.`)

const optionalNonNegative = (label) =>
  z
    .union([z.literal(''), z.null(), z.undefined(), z.coerce.number()])
    .refine(
      (val) =>
        val === '' || val === null || val === undefined || (Number.isFinite(val) && val >= 0),
      { message: `${label} cannot be negative.` },
    )

function checkDateWindow(data, ctx, startKey = 'start_local', endKey = 'end_local') {
  const s = data[startKey]
  const e = data[endKey]
  if (!s || !e) return
  if (new Date(`${e}:00+05:30`) <= new Date(`${s}:00+05:30`)) {
    ctx.addIssue({
      code: 'custom',
      path: [endKey],
      message: 'End time must be after start time.',
    })
  }
}

/* ---------------- Auth ---------------- */
export const loginSchema = z.object({
  phone: requiredPhone,
  password: z.string().min(1, 'Enter your password.'),
})

/* ---------------- Confirmation Dialog ---------------- */
export const reasonSchema = z.object({
  reason: z.string().trim().min(1, 'A reason is required to continue.'),
})

/* ---------------- Farmers, Villages & Fields ---------------- */
export const farmerSchema = z.object({
  full_name: z.string().trim().min(1, 'Farmer name is required.'),
  phone: requiredPhone,
  alternate_phone: optionalPhone,
  village_id: z.string().min(1, 'Select a village.'),
  preferred_language: z.enum(['hi', 'en']).default('hi'),
  address: z.string().trim().optional().or(z.literal('')),
  notes: z.string().trim().optional().or(z.literal('')),
})

export const farmerEditSchema = z.object({
  full_name: z.string().trim().min(1, 'Farmer name is required.'),
  phone: requiredPhone,
  address: z.string().trim().optional().or(z.literal('')),
  notes: z.string().trim().optional().or(z.literal('')),
})

export const villageSchema = z.object({
  name: z.string().trim().min(1, 'Village name is required.'),
  district: z.string().trim().optional().or(z.literal('')),
})

export const fieldSchema = z.object({
  name: z.string().trim().min(1, 'Field name is required.'),
  village_id: z.string().min(1, 'Select a village.'),
  area_acres: positiveNumber('area in acres'),
  location_note: z.string().trim().optional().or(z.literal('')),
})

/* ---------------- Rental Catalogue & Fleet ---------------- */
export const serviceRateSchema = z.object({
  base_rate: positiveNumber('base rate'),
  description: z.string().trim().optional().or(z.literal('')),
})

export const machineCreateSchema = z.object({
  asset_code: z.string().trim().min(1, 'Asset code is required.'),
  name: z.string().trim().min(1, 'Machine name is required.'),
  machine_type: z.enum(['tractor', 'seed_drill', 'combine_harvester', 'straw_reaper']),
  compatible_service_id: z.string().optional().or(z.literal('')),
  make_model: z.string().trim().optional().or(z.literal('')),
  village_id: z.string().optional().or(z.literal('')),
  current_meter_hours: nonNegativeNumber('meter reading').default(0),
  next_service_due_hours: optionalNonNegative('service threshold'),
})

export const machineQuickUpdateSchema = z.object({
  status: z.enum(['available', 'reserved', 'in_use', 'maintenance', 'breakdown', 'inactive']),
  current_meter_hours: nonNegativeNumber('meter reading'),
})

export const machineDetailEditSchema = z.object({
  name: z.string().trim().min(1, 'Machine name is required.'),
  status: z.enum(['available', 'reserved', 'in_use', 'maintenance', 'breakdown', 'inactive']),
  village_id: z.string().optional().or(z.literal('')),
  compatible_service_id: z.string().optional().or(z.literal('')),
  current_meter_hours: nonNegativeNumber('meter reading'),
  next_service_due_hours: optionalNonNegative('service threshold'),
})

export const operatorCreateSchema = z.object({
  full_name: z.string().trim().min(1, 'Operator name is required.'),
  phone: optionalPhone,
  home_village_id: z.string().optional().or(z.literal('')),
})

export const operatorStatusSchema = z.object({
  status: z.enum(['available', 'assigned', 'off_duty', 'inactive']),
})

/* ---------------- Bookings ---------------- */
export const newBookingSchema = z
  .object({
    farmer_id: z.string().min(1, 'Select a farmer.'),
    field_id: z.string().min(1, 'Select a field.'),
    rental_service_id: z.string().min(1, 'Select a rental service.'),
    request_source: z.enum(['call', 'missed_call', 'whatsapp', 'walk_in', 'group', 'other']),
    crop: z.string().trim().min(1, 'Select the crop.'),
    requested_quantity: z
      .union([z.literal(''), z.coerce.number()])
      .refine((v) => v === '' || (Number.isFinite(v) && v > 0), {
        message: 'Requested quantity must be greater than zero.',
      }),
    requested_start: z.string().optional().or(z.literal('')),
    requested_end: z.string().optional().or(z.literal('')),
    notes: z.string().trim().optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => checkDateWindow(data, ctx, 'requested_start', 'requested_end'))

export const editBookingSchema = z
  .object({
    crop: z.string().trim().min(1, 'Select the crop.'),
    requested_quantity: z
      .union([z.literal(''), z.coerce.number()])
      .refine((v) => v === '' || (Number.isFinite(v) && v > 0), {
        message: 'Requested quantity must be greater than zero.',
      }),
    requested_start: z.string().optional().or(z.literal('')),
    requested_end: z.string().optional().or(z.literal('')),
    notes: z.string().trim().optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => checkDateWindow(data, ctx, 'requested_start', 'requested_end'))

/* ---------------- Schedule & Allocation ---------------- */
export const allocateSchema = z
  .object({
    booking_id: z.string().min(1, 'Select a queued or confirmed booking.'),
    start_local: z.string().min(1, 'Start time is required.'),
    end_local: z.string().min(1, 'End time is required.'),
    buffer_before_minutes: nonNegativeNumber('buffer before'),
    buffer_after_minutes: nonNegativeNumber('buffer after'),
    machine_id: z.string().min(1, 'Select a machine.'),
    operator_id: z.string().min(1, 'Select an operator.'),
    notes: z.string().trim().optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => checkDateWindow(data, ctx, 'start_local', 'end_local'))

export const rescheduleSchema = z
  .object({
    start_local: z.string().min(1, 'Start time is required.'),
    end_local: z.string().min(1, 'End time is required.'),
    buffer_before_minutes: nonNegativeNumber('buffer before'),
    buffer_after_minutes: nonNegativeNumber('buffer after'),
    machine_id: z.string().min(1, 'Select a machine.'),
    operator_id: z.string().min(1, 'Select an operator.'),
  })
  .superRefine((data, ctx) => checkDateWindow(data, ctx, 'start_local', 'end_local'))

/* ---------------- Jobs ---------------- */
export const jobExecutionSchema = z
  .object({
    start_meter_hours: optionalNonNegative('start meter reading'),
    end_meter_hours: optionalNonNegative('end meter reading'),
    actual_area_acres: optionalNonNegative('area completed'),
    non_billable_minutes: nonNegativeNumber('non-billable minutes'),
    operator_notes: z.string().trim().optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    const s = data.start_meter_hours
    const e = data.end_meter_hours
    if (s !== '' && s != null && e !== '' && e != null && Number(e) < Number(s)) {
      ctx.addIssue({
        code: 'custom',
        path: ['end_meter_hours'],
        message: 'End meter reading cannot be less than start meter reading.',
      })
    }
  })

/* ---------------- Finance ---------------- */
export const generateInvoiceSchema = z.object({
  job_id: z.string().min(1, 'Select a completed job to bill.'),
  discount_amount: nonNegativeNumber('discount amount').default(0),
})

export const paymentSchema = z.object({
  amount: positiveNumber('payment amount'),
  method: z.enum(['cash', 'upi', 'other']),
  reference_number: z.string().trim().optional().or(z.literal('')),
  paid_at_local: z.string().optional().or(z.literal('')),
  notes: z.string().trim().optional().or(z.literal('')),
})
