/**
 * Lightweight client-side validation helpers for UX.
 * Backend remains authoritative for all business & financial validation.
 */

export function isValidPhone(value) {
  if (!value) return false
  const cleaned = String(value).replace(/[\s-]/g, '')
  return /^(\+91)?[6-9]\d{9}$/.test(cleaned)
}

export function isPositiveNumber(value) {
  if (value === '' || value === null || value === undefined) return false
  const num = Number(value)
  return Number.isFinite(num) && num > 0
}

export function isNonNegativeNumber(value) {
  if (value === '' || value === null || value === undefined) return false
  const num = Number(value)
  return Number.isFinite(num) && num >= 0
}

export function validateDateRange(startValue, endValue) {
  if (!startValue || !endValue) return null
  const start = new Date(startValue)
  const end = new Date(endValue)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Please enter valid start and end times.'
  }
  if (end <= start) {
    return 'End time must be after start time.'
  }
  return null
}

export function validateMeterRange(startMeter, endMeter) {
  if (startMeter === '' || endMeter === '' || startMeter === null || endMeter === null) {
    return null
  }
  const s = Number(startMeter)
  const e = Number(endMeter)
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 'Enter valid meter readings.'
  if (e < s) return 'End meter reading cannot be less than start meter reading.'
  return null
}
