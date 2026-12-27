/**
 * ISOLATED MOCK API ADAPTER — DEVELOPMENT / DEMO ONLY
 *
 * Strictly implements the API contract from PLAN.md Section 5 using snake_case JSON.
 * Active ONLY when VITE_USE_MOCK_API=true. Never imported when calling a live FastAPI backend.
 *
 * All authoritative calculations (queue position, availability/conflict checks with buffers,
 * billable quantities, invoice totals, balances, dashboard KPIs) execute inside this adapter
 * to simulate backend authority—never inside React presentation components.
 */

import { ApiError } from './apiClient'

const MOCK_LATENCY_MS = 180

const wait = (ms = MOCK_LATENCY_MS) => new Promise((r) => setTimeout(r, ms))
const uid = (prefix) => `${prefix}-${crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`
const nowIso = () => new Date().toISOString()
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

/** Demo accounts (mock mode only — real passwords are Argon2id-hashed on backend) */
const DEMO_USERS = [
  {
    id: 'user-admin-01',
    full_name: 'Rajendra Choudhary',
    phone: '9826011001',
    password: 'demo',
    role: 'admin',
    operator_id: null,
    is_active: true,
  },
  {
    id: 'user-mgr-01',
    full_name: 'Mahesh Verma',
    phone: '9826011002',
    password: 'demo',
    role: 'manager',
    operator_id: null,
    is_active: true,
  },
  {
    id: 'user-op-01',
    full_name: 'Vikram Singh',
    phone: '9826011003',
    password: 'demo',
    role: 'operator',
    operator_id: 'op-01',
    is_active: true,
  },
  {
    id: 'user-mech-01',
    full_name: 'Rameshwar Joshi',
    phone: '9826011004',
    password: 'demo',
    role: 'mechanic',
    operator_id: null,
    is_active: true,
  },
]

function createSeedState() {
  const villages = [
    { id: 'vil-01', name: 'Sanwer', district: 'Indore', state: 'Madhya Pradesh', created_at: '2026-10-01T06:00:00Z' },
    { id: 'vil-02', name: 'Depalpur', district: 'Indore', state: 'Madhya Pradesh', created_at: '2026-10-01T06:00:00Z' },
    { id: 'vil-03', name: 'Mhow', district: 'Indore', state: 'Madhya Pradesh', created_at: '2026-10-01T06:00:00Z' },
    { id: 'vil-04', name: 'Hatod', district: 'Indore', state: 'Madhya Pradesh', created_at: '2026-10-01T06:00:00Z' },
    { id: 'vil-05', name: 'Kshipra', district: 'Indore', state: 'Madhya Pradesh', created_at: '2026-10-01T06:00:00Z' },
    { id: 'vil-06', name: 'Betma', district: 'Indore', state: 'Madhya Pradesh', created_at: '2026-10-01T06:00:00Z' },
  ]

  const farmers = [
    {
      id: 'far-01',
      full_name: 'Ramesh Patel',
      phone: '9876543210',
      alternate_phone: null,
      village_id: 'vil-01',
      address: 'Near Hanuman Mandir, Sanwer',
      preferred_language: 'hi',
      notes: 'Prefers morning slots before 9 AM.',
      created_at: '2026-10-12T08:00:00Z',
      updated_at: '2026-11-02T08:00:00Z',
    },
    {
      id: 'far-02',
      full_name: 'Suresh Patidar',
      phone: '9826541201',
      alternate_phone: '9425012345',
      village_id: 'vil-02',
      address: 'Main Road, Depalpur',
      preferred_language: 'hi',
      notes: 'Coordinates group bookings for 4 nearby farmers.',
      created_at: '2026-10-15T09:15:00Z',
      updated_at: '2026-10-15T09:15:00Z',
    },
    {
      id: 'far-03',
      full_name: 'Kamlesh Sharma',
      phone: '9755123409',
      alternate_phone: null,
      village_id: 'vil-04',
      address: 'Canal Road, Hatod',
      preferred_language: 'hi',
      notes: 'Usually pays via UPI after harvest.',
      created_at: '2026-10-18T11:30:00Z',
      updated_at: '2026-10-18T11:30:00Z',
    },
    {
      id: 'far-04',
      full_name: 'Devendra Solanki',
      phone: '9981234560',
      alternate_phone: null,
      village_id: 'vil-05',
      address: 'Kshipra East Colony',
      preferred_language: 'hi',
      notes: null,
      created_at: '2026-10-20T07:45:00Z',
      updated_at: '2026-10-20T07:45:00Z',
    },
    {
      id: 'far-05',
      full_name: 'Bhagwati Prasad Verma',
      phone: '9425447812',
      alternate_phone: null,
      village_id: 'vil-06',
      address: 'Sarpanch Marg, Betma',
      preferred_language: 'hi',
      notes: 'Group booking lead — Betma West.',
      created_at: '2026-10-22T10:00:00Z',
      updated_at: '2026-10-22T10:00:00Z',
    },
    {
      id: 'far-06',
      full_name: 'Anita Deshmukh',
      phone: '9630112299',
      alternate_phone: null,
      village_id: 'vil-03',
      address: 'Mhow Bypass Farm Gate',
      preferred_language: 'hi',
      notes: null,
      created_at: '2026-10-25T14:20:00Z',
      updated_at: '2026-10-25T14:20:00Z',
    },
  ]

  const fields = [
    { id: 'fld-01', farmer_id: 'far-01', village_id: 'vil-01', name: 'North Canal Field', area_acres: 3.5, location_note: 'Near old banyan tree, east of canal', created_at: '2026-10-12T08:10:00Z', updated_at: '2026-10-12T08:10:00Z' },
    { id: 'fld-02', farmer_id: 'far-01', village_id: 'vil-01', name: 'Well-Side Plot', area_acres: 2.0, location_note: 'Behind borewell shed', created_at: '2026-10-12T08:15:00Z', updated_at: '2026-10-12T08:15:00Z' },
    { id: 'fld-03', farmer_id: 'far-02', village_id: 'vil-02', name: 'Depalpur Road Block', area_acres: 6.25, location_note: 'Opposite seed depot', created_at: '2026-10-15T09:20:00Z', updated_at: '2026-10-15T09:20:00Z' },
    { id: 'fld-04', farmer_id: 'far-03', village_id: 'vil-04', name: 'Hatod South Plot', area_acres: 4.5, location_note: 'Low-lying black soil — check moisture after rain', created_at: '2026-10-18T11:35:00Z', updated_at: '2026-10-18T11:35:00Z' },
    { id: 'fld-05', farmer_id: 'far-04', village_id: 'vil-05', name: 'River Bend Field', area_acres: 5.0, location_note: 'Near Kshipra bridge approach', created_at: '2026-10-20T07:50:00Z', updated_at: '2026-10-20T07:50:00Z' },
    { id: 'fld-06', farmer_id: 'far-05', village_id: 'vil-06', name: 'Betma West Cluster', area_acres: 8.0, location_note: 'Adjacent to Panchayat storage', created_at: '2026-10-22T10:10:00Z', updated_at: '2026-10-22T10:10:00Z' },
    { id: 'fld-07', farmer_id: 'far-06', village_id: 'vil-03', name: 'Mhow Ridge Plot', area_acres: 3.0, location_note: 'Accessible from gravel track', created_at: '2026-10-25T14:25:00Z', updated_at: '2026-10-25T14:25:00Z' },
  ]

  // Exact challenge catalogue rates (PLAN.md Section 1.2)
  const rental_services = [
    {
      id: 'srv-rotavator',
      name: 'Tractor + Rotavator',
      description: 'Tractor with rotavator, operator and diesel included.',
      billing_unit: 'hour',
      base_rate: 1000.0,
      is_active: true,
      requires_machine: true,
      requires_operator: true,
      created_at: '2026-10-01T06:00:00Z',
      updated_at: '2026-10-01T06:00:00Z',
    },
    {
      id: 'srv-seed-drill',
      name: 'Seed Drill',
      description: 'Precision seed drill pulled by tractor with operator.',
      billing_unit: 'acre',
      base_rate: 900.0,
      is_active: true,
      requires_machine: true,
      requires_operator: true,
      created_at: '2026-10-01T06:00:00Z',
      updated_at: '2026-10-01T06:00:00Z',
    },
    {
      id: 'srv-harvester',
      name: 'Combine Harvester',
      description: 'Full-width grain harvester with trained operator included.',
      billing_unit: 'acre',
      base_rate: 2000.0,
      is_active: true,
      requires_machine: true,
      requires_operator: true,
      created_at: '2026-10-01T06:00:00Z',
      updated_at: '2026-10-01T06:00:00Z',
    },
    {
      id: 'srv-small-tools',
      name: 'Small Tools',
      description: 'Battery sprayers & water pumps. Managed in P1 tool module (deposit required).',
      billing_unit: 'day',
      base_rate: 300.0,
      is_active: true,
      requires_machine: false,
      requires_operator: false,
      created_at: '2026-10-01T06:00:00Z',
      updated_at: '2026-10-01T06:00:00Z',
    },
  ]

  // Representative fleet subset matching challenge baseline
  const machines = [
    { id: 'mac-01', asset_code: 'TR-01', name: 'Tractor 01', machine_type: 'tractor', compatible_service_id: 'srv-rotavator', make_model: 'Mahindra 575 DI', current_meter_hours: 842.5, status: 'available', next_service_due_hours: 900, village_id: 'vil-01', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-20T06:00:00Z' },
    { id: 'mac-02', asset_code: 'TR-02', name: 'Tractor 02', machine_type: 'tractor', compatible_service_id: 'srv-rotavator', make_model: 'Swaraj 744 FE', current_meter_hours: 1120.0, status: 'in_use', next_service_due_hours: 1150, village_id: 'vil-02', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-25T06:00:00Z' },
    { id: 'mac-03', asset_code: 'TR-03', name: 'Tractor 03', machine_type: 'tractor', compatible_service_id: 'srv-rotavator', make_model: 'John Deere 5310', current_meter_hours: 615.0, status: 'maintenance', next_service_due_hours: 600, village_id: 'vil-04', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-24T06:00:00Z' },
    { id: 'mac-04', asset_code: 'SD-01', name: 'Seed Drill 01', machine_type: 'seed_drill', compatible_service_id: 'srv-seed-drill', make_model: 'Shaktiman 9-Tyne', current_meter_hours: 310.0, status: 'available', next_service_due_hours: 400, village_id: 'vil-01', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-20T06:00:00Z' },
    { id: 'mac-05', asset_code: 'SD-02', name: 'Seed Drill 02', machine_type: 'seed_drill', compatible_service_id: 'srv-seed-drill', make_model: 'Landforce Zero-Till', current_meter_hours: 278.5, status: 'reserved', next_service_due_hours: 350, village_id: 'vil-02', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-25T06:00:00Z' },
    { id: 'mac-06', asset_code: 'CH-01', name: 'Harvester 01', machine_type: 'combine_harvester', compatible_service_id: 'srv-harvester', make_model: 'Kartar 4000', current_meter_hours: 512.0, status: 'available', next_service_due_hours: 600, village_id: 'vil-05', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-22T06:00:00Z' },
    { id: 'mac-07', asset_code: 'CH-02', name: 'Harvester 02', machine_type: 'combine_harvester', compatible_service_id: 'srv-harvester', make_model: 'Preet 987 (New)', current_meter_hours: 94.0, status: 'breakdown', next_service_due_hours: 200, village_id: 'vil-06', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-25T15:00:00Z' },
    { id: 'mac-08', asset_code: 'SR-01', name: 'Straw Reaper 01', machine_type: 'straw_reaper', compatible_service_id: null, make_model: 'Vishwakarma SR-57', current_meter_hours: 190.0, status: 'available', next_service_due_hours: 300, village_id: 'vil-03', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-18T06:00:00Z' },
  ]

  const operators = [
    { id: 'op-01', full_name: 'Vikram Singh', phone: '9826011003', status: 'available', hourly_rate: 150, home_village_id: 'vil-01', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-20T06:00:00Z' },
    { id: 'op-02', full_name: 'Dinesh Yadav', phone: '9826022004', status: 'assigned', hourly_rate: 160, home_village_id: 'vil-02', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-25T06:00:00Z' },
    { id: 'op-03', full_name: 'Santosh Malviya', phone: '9826033005', status: 'available', hourly_rate: 140, home_village_id: 'vil-04', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-21T06:00:00Z' },
    { id: 'op-04', full_name: 'Harish Chauhan', phone: '9826044006', status: 'available', hourly_rate: 180, home_village_id: 'vil-05', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-22T06:00:00Z' },
    { id: 'op-05', full_name: 'Raju Kushwah', phone: '9826055007', status: 'off_duty', hourly_rate: 140, home_village_id: 'vil-06', created_at: '2026-10-01T06:00:00Z', updated_at: '2026-12-24T06:00:00Z' },
  ]

  const bookings = [
    {
      id: 'bkg-01',
      booking_code: 'DHR-2026-0001',
      farmer_id: 'far-01',
      field_id: 'fld-01',
      rental_service_id: 'srv-seed-drill',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'whatsapp',
      crop: 'wheat',
      requested_start_at: '2026-12-26T06:30:00+05:30',
      requested_end_at: '2026-12-26T10:30:00+05:30',
      requested_quantity: 3.5,
      area_acres_snapshot: 3.5,
      priority: 1,
      queue_position: null,
      group_name: null,
      agreed_rate: 900,
      status: 'in_progress',
      notes: 'Voice note transcribed by staff. Wants morning sowing.',
      created_at: '2026-12-24T07:00:00Z',
      updated_at: '2026-12-26T01:30:00Z',
    },
    {
      id: 'bkg-02',
      booking_code: 'DHR-2026-0002',
      farmer_id: 'far-02',
      field_id: 'fld-03',
      rental_service_id: 'srv-seed-drill',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'group',
      crop: 'wheat',
      requested_start_at: '2026-12-26T09:00:00+05:30',
      requested_end_at: '2026-12-26T13:00:00+05:30',
      requested_quantity: 6.25,
      area_acres_snapshot: 6.25,
      priority: 2,
      queue_position: null,
      group_name: 'Depalpur East Group',
      agreed_rate: 850,
      status: 'allocated',
      notes: 'Agreed group discount rate recorded at confirmation.',
      created_at: '2026-12-24T08:15:00Z',
      updated_at: '2026-12-25T10:00:00Z',
    },
    {
      id: 'bkg-03',
      booking_code: 'DHR-2026-0003',
      farmer_id: 'far-03',
      field_id: 'fld-04',
      rental_service_id: 'srv-rotavator',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'missed_call',
      crop: 'gram',
      requested_start_at: '2026-12-26T11:00:00+05:30',
      requested_end_at: '2026-12-26T14:00:00+05:30',
      requested_quantity: 3.0,
      area_acres_snapshot: 4.5,
      priority: 3,
      queue_position: 1,
      group_name: null,
      agreed_rate: 1000,
      status: 'confirmed',
      notes: 'Callback completed; field slightly damp after rainfall.',
      created_at: '2026-12-24T11:20:00Z',
      updated_at: '2026-12-25T06:00:00Z',
    },
    {
      id: 'bkg-04',
      booking_code: 'DHR-2026-0004',
      farmer_id: 'far-05',
      field_id: 'fld-06',
      rental_service_id: 'srv-harvester',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'call',
      crop: 'soybean',
      requested_start_at: '2026-12-27T07:00:00+05:30',
      requested_end_at: '2026-12-27T12:00:00+05:30',
      requested_quantity: 8.0,
      area_acres_snapshot: 8.0,
      priority: 4,
      queue_position: 2,
      group_name: 'Betma West Cluster',
      agreed_rate: null,
      status: 'queued',
      notes: 'Harvester 02 currently in breakdown; schedule with CH-01.',
      created_at: '2026-12-25T04:10:00Z',
      updated_at: '2026-12-25T04:10:00Z',
    },
    {
      id: 'bkg-05',
      booking_code: 'DHR-2026-0005',
      farmer_id: 'far-06',
      field_id: 'fld-07',
      rental_service_id: 'srv-rotavator',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'walk_in',
      crop: 'wheat',
      requested_start_at: '2026-12-27T10:00:00+05:30',
      requested_end_at: '2026-12-27T13:00:00+05:30',
      requested_quantity: 3.0,
      area_acres_snapshot: 3.0,
      priority: 5,
      queue_position: 3,
      group_name: null,
      agreed_rate: null,
      status: 'requested',
      notes: 'Farmer visited depot; needs afternoon rotavator slot.',
      created_at: '2026-12-25T09:40:00Z',
      updated_at: '2026-12-25T09:40:00Z',
    },
    {
      id: 'bkg-06',
      booking_code: 'DHR-2026-0006',
      farmer_id: 'far-04',
      field_id: 'fld-05',
      rental_service_id: 'srv-harvester',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'call',
      crop: 'soybean',
      requested_start_at: '2026-12-22T07:00:00+05:30',
      requested_end_at: '2026-12-22T11:30:00+05:30',
      requested_quantity: 5.0,
      area_acres_snapshot: 5.0,
      priority: 1,
      queue_position: null,
      group_name: null,
      agreed_rate: 2000,
      status: 'completed',
      notes: 'Completed on schedule; ready for payment reconciliation.',
      created_at: '2026-12-20T06:00:00Z',
      updated_at: '2026-12-22T06:45:00Z',
    },
    {
      id: 'bkg-07',
      booking_code: 'DHR-2026-0007',
      farmer_id: 'far-01',
      field_id: 'fld-02',
      rental_service_id: 'srv-rotavator',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'call',
      crop: 'wheat',
      requested_start_at: '2026-12-20T14:00:00+05:30',
      requested_end_at: '2026-12-20T17:00:00+05:30',
      requested_quantity: 2.5,
      area_acres_snapshot: 2.0,
      priority: 1,
      queue_position: null,
      group_name: null,
      agreed_rate: 1000,
      status: 'completed',
      notes: 'Completed and billed.',
      created_at: '2026-12-18T05:30:00Z',
      updated_at: '2026-12-20T12:15:00Z',
    },
    {
      id: 'bkg-08',
      booking_code: 'DHR-2026-0008',
      farmer_id: 'far-01',
      field_id: 'fld-02',
      rental_service_id: 'srv-rotavator',
      requested_by_user_id: 'user-mgr-01',
      request_source: 'call',
      crop: 'wheat',
      requested_start_at: '2026-12-26T14:00:00+05:30',
      requested_end_at: '2026-12-26T17:00:00+05:30',
      requested_quantity: 2.0,
      area_acres_snapshot: 2.0,
      priority: 2,
      queue_position: null,
      group_name: null,
      agreed_rate: 1000,
      status: 'allocated',
      notes: 'Afternoon rotavator slot near borewell shed.',
      created_at: '2026-12-25T06:00:00Z',
      updated_at: '2026-12-25T11:00:00Z',
    },
  ]

  // Seed a scheduled (not_started) job for Vikram Singh (op-01) so operator dashboard shows an upcoming task
  const assignments = [
    {
      id: 'asg-01',
      booking_id: 'bkg-01',
      machine_id: 'mac-04',
      operator_id: 'op-01',
      start_at: '2026-12-26T06:30:00+05:30',
      end_at: '2026-12-26T10:30:00+05:30',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
      origin_village_id: 'vil-01',
      destination_village_id: 'vil-01',
      status: 'started',
      notes: 'Morning sowing window.',
      created_at: '2026-12-25T08:00:00Z',
      updated_at: '2026-12-26T01:30:00Z',
    },
    {
      id: 'asg-02',
      booking_id: 'bkg-02',
      machine_id: 'mac-05',
      operator_id: 'op-02',
      start_at: '2026-12-26T09:00:00+05:30',
      end_at: '2026-12-26T13:00:00+05:30',
      buffer_before_minutes: 30,
      buffer_after_minutes: 45,
      origin_village_id: 'vil-02',
      destination_village_id: 'vil-02',
      status: 'scheduled',
      notes: 'Travel buffer included.',
      created_at: '2026-12-25T10:00:00Z',
      updated_at: '2026-12-25T10:00:00Z',
    },
    {
      id: 'asg-03',
      booking_id: 'bkg-06',
      machine_id: 'mac-06',
      operator_id: 'op-04',
      start_at: '2026-12-22T07:00:00+05:30',
      end_at: '2026-12-22T11:30:00+05:30',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
      origin_village_id: 'vil-05',
      destination_village_id: 'vil-05',
      status: 'completed',
      notes: null,
      created_at: '2026-12-21T09:00:00Z',
      updated_at: '2026-12-22T06:45:00Z',
    },
    {
      id: 'asg-04',
      booking_id: 'bkg-07',
      machine_id: 'mac-01',
      operator_id: 'op-03',
      start_at: '2026-12-20T14:00:00+05:30',
      end_at: '2026-12-20T17:00:00+05:30',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
      origin_village_id: 'vil-01',
      destination_village_id: 'vil-01',
      status: 'completed',
      notes: null,
      created_at: '2026-12-19T11:00:00Z',
      updated_at: '2026-12-20T12:15:00Z',
    },
    {
      id: 'asg-05',
      booking_id: 'bkg-08',
      machine_id: 'mac-01',
      operator_id: 'op-01',
      start_at: '2026-12-26T14:00:00+05:30',
      end_at: '2026-12-26T17:00:00+05:30',
      buffer_before_minutes: 30,
      buffer_after_minutes: 30,
      origin_village_id: 'vil-01',
      destination_village_id: 'vil-01',
      status: 'scheduled',
      notes: 'Check rotavator blade clearance before starting.',
      created_at: '2026-12-25T11:00:00Z',
      updated_at: '2026-12-25T11:00:00Z',
    },
  ]

  const jobs = [
    {
      id: 'job-01',
      booking_id: 'bkg-01',
      machine_id: 'mac-04',
      operator_id: 'op-01',
      started_at: '2026-12-26T06:40:00+05:30',
      ended_at: null,
      start_meter_hours: 308.0,
      end_meter_hours: null,
      actual_area_acres: 2.1,
      billable_quantity: null,
      non_billable_minutes: 0,
      completion_photo_key: null,
      completion_photo_url: null,
      operator_notes: 'Soil moisture good on north end.',
      farmer_confirmed: false,
      farmer_confirmed_at: null,
      farmer_confirmation_method: null,
      status: 'in_progress',
      created_at: '2026-12-26T01:10:00Z',
      updated_at: '2026-12-26T02:00:00Z',
    },
    {
      id: 'job-02',
      booking_id: 'bkg-06',
      machine_id: 'mac-06',
      operator_id: 'op-04',
      started_at: '2026-12-22T07:10:00+05:30',
      ended_at: '2026-12-22T11:25:00+05:30',
      start_meter_hours: 507.5,
      end_meter_hours: 511.75,
      actual_area_acres: 5.0,
      billable_quantity: 5.0,
      non_billable_minutes: 25,
      completion_photo_key: 'demo/job-02-field.jpg',
      completion_photo_url: null,
      operator_notes: '25 min unloading grain trolley marked non-billable.',
      farmer_confirmed: true,
      farmer_confirmed_at: '2026-12-22T11:30:00+05:30',
      farmer_confirmation_method: 'staff_assisted',
      status: 'completed',
      created_at: '2026-12-22T01:40:00Z',
      updated_at: '2026-12-22T06:00:00Z',
    },
    {
      id: 'job-03',
      booking_id: 'bkg-07',
      machine_id: 'mac-01',
      operator_id: 'op-03',
      started_at: '2026-12-20T14:05:00+05:30',
      ended_at: '2026-12-20T17:05:00+05:30',
      start_meter_hours: 840.0,
      end_meter_hours: 842.5,
      actual_area_acres: 2.0,
      billable_quantity: 2.5,
      non_billable_minutes: 30,
      completion_photo_key: 'demo/job-03-field.jpg',
      completion_photo_url: null,
      operator_notes: '30 min wet corner wait excluded from meter billing.',
      farmer_confirmed: true,
      farmer_confirmed_at: '2026-12-20T17:10:00+05:30',
      farmer_confirmation_method: 'staff_assisted',
      status: 'completed',
      created_at: '2026-12-20T08:35:00Z',
      updated_at: '2026-12-20T11:45:00Z',
    },
  ]

  const invoices = [
    {
      id: 'inv-01',
      invoice_number: 'DAR-INV-2026-0001',
      farmer_id: 'far-04',
      booking_id: 'bkg-06',
      issued_at: '2026-12-22T12:00:00+05:30',
      due_at: '2026-12-29T18:00:00+05:30',
      subtotal: 10000.0,
      discount_amount: 0.0,
      adjustment_amount: 0.0,
      total_amount: 10000.0,
      amount_paid: 4000.0,
      balance_due: 6000.0,
      status: 'partially_paid',
      notes: 'No GST — agricultural machinery hire (MVP rule).',
      created_at: '2026-12-22T06:30:00Z',
      updated_at: '2026-12-23T09:00:00Z',
    },
    {
      id: 'inv-02',
      invoice_number: 'DAR-INV-2026-0002',
      farmer_id: 'far-01',
      booking_id: 'bkg-07',
      issued_at: '2026-12-20T18:00:00+05:30',
      due_at: '2026-12-27T18:00:00+05:30',
      subtotal: 2500.0,
      discount_amount: 0.0,
      adjustment_amount: 0.0,
      total_amount: 2500.0,
      amount_paid: 2500.0,
      balance_due: 0.0,
      status: 'paid',
      notes: 'No GST — agricultural machinery hire (MVP rule).',
      created_at: '2026-12-20T12:30:00Z',
      updated_at: '2026-12-21T07:00:00Z',
    },
    {
      id: 'inv-03',
      invoice_number: 'DAR-INV-2026-0003',
      farmer_id: 'far-03',
      booking_id: null,
      issued_at: '2026-12-10T12:00:00+05:30',
      due_at: '2026-12-17T18:00:00+05:30',
      subtotal: 4500.0,
      discount_amount: 0.0,
      adjustment_amount: 0.0,
      total_amount: 4500.0,
      amount_paid: 0.0,
      balance_due: 4500.0,
      status: 'overdue',
      notes: 'Prior seed drill work — Hatod South Plot. No GST.',
      created_at: '2026-12-10T06:30:00Z',
      updated_at: '2026-12-18T00:00:00Z',
    },
  ]

  const invoice_items = [
    { id: 'iit-01', invoice_id: 'inv-01', job_id: 'job-02', description: 'Combine Harvester — River Bend Field (soybean)', quantity: 5.0, unit: 'acre', rate: 2000.0, line_total: 10000.0, created_at: '2026-12-22T06:30:00Z' },
    { id: 'iit-02', invoice_id: 'inv-02', job_id: 'job-03', description: 'Tractor + Rotavator — Well-Side Plot (wheat)', quantity: 2.5, unit: 'hour', rate: 1000.0, line_total: 2500.0, created_at: '2026-12-20T12:30:00Z' },
    { id: 'iit-03', invoice_id: 'inv-03', job_id: null, description: 'Seed Drill — Hatod South Plot (gram)', quantity: 5.0, unit: 'acre', rate: 900.0, line_total: 4500.0, created_at: '2026-12-10T06:30:00Z' },
  ]

  const payments = [
    { id: 'pay-01', invoice_id: 'inv-01', farmer_id: 'far-04', amount: 4000.0, method: 'upi', reference_number: 'UPI-63512900412', paid_at: '2026-12-23T14:30:00+05:30', received_by_user_id: 'user-mgr-01', notes: 'Part payment recorded manually from UPI screenshot.', created_at: '2026-12-23T09:00:00Z' },
    { id: 'pay-02', invoice_id: 'inv-02', farmer_id: 'far-01', amount: 2500.0, method: 'cash', reference_number: null, paid_at: '2026-12-21T12:15:00+05:30', received_by_user_id: 'user-mgr-01', notes: 'Settled in full at Sanwer depot.', created_at: '2026-12-21T07:00:00Z' },
  ]

  const reminders = []

  return {
    villages,
    farmers,
    fields,
    rental_services,
    machines,
    operators,
    bookings,
    assignments,
    jobs,
    invoices,
    invoice_items,
    payments,
    reminders,
    counters: {
      booking: 8,
      invoice: 3,
    },
  }
}

let db = createSeedState()

// Helpers for enrichment (joins matching API response contracts)
const byId = (list, id) => list.find((item) => item.id === id) || null

function enrichFarmer(farmer) {
  if (!farmer) return null
  const village = byId(db.villages, farmer.village_id)
  const fields = db.fields.filter((f) => f.farmer_id === farmer.id)
  const total_acres = round2(fields.reduce((sum, f) => sum + Number(f.area_acres), 0))
  const farmerInvoices = db.invoices.filter((i) => i.farmer_id === farmer.id && i.status !== 'void')
  const outstanding_balance = round2(farmerInvoices.reduce((sum, i) => sum + Number(i.balance_due), 0))
  return {
    ...farmer,
    village_name: village?.name || null,
    field_count: fields.length,
    total_acres,
    outstanding_balance,
  }
}

function enrichField(field) {
  if (!field) return null
  return {
    ...field,
    village_name: byId(db.villages, field.village_id)?.name || null,
  }
}

function enrichMachine(machine) {
  if (!machine) return null
  const service = byId(db.rental_services, machine.compatible_service_id)
  const village = byId(db.villages, machine.village_id)
  const hours_to_service =
    machine.next_service_due_hours != null
      ? round2(Number(machine.next_service_due_hours) - Number(machine.current_meter_hours))
      : null
  return {
    ...machine,
    compatible_service_name: service?.name || null,
    village_name: village?.name || null,
    service_due_soon: hours_to_service !== null && hours_to_service <= 50,
    hours_to_service,
  }
}

function enrichOperator(operator) {
  if (!operator) return null
  return {
    ...operator,
    home_village_name: byId(db.villages, operator.home_village_id)?.name || null,
  }
}

function recomputeQueuePositions() {
  const queueStatuses = ['requested', 'queued', 'confirmed']
  const eligible = db.bookings
    .filter((b) => queueStatuses.includes(b.status))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))

  db.bookings.forEach((b) => {
    b.queue_position = null
  })
  eligible.forEach((b, idx) => {
    b.queue_position = idx + 1
  })
}

function enrichBooking(booking) {
  if (!booking) return null
  const farmer = byId(db.farmers, booking.farmer_id)
  const field = byId(db.fields, booking.field_id)
  const service = byId(db.rental_services, booking.rental_service_id)
  const village = field ? byId(db.villages, field.village_id) : null
  const assignment = db.assignments.find(
    (a) => a.booking_id === booking.id && a.status !== 'cancelled',
  )
  const job = db.jobs.find((j) => j.booking_id === booking.id)
  const invoice = db.invoices.find((i) => i.booking_id === booking.id && i.status !== 'void')
  return {
    ...booking,
    farmer_name: farmer?.full_name || null,
    farmer_phone: farmer?.phone || null,
    field_name: field?.name || null,
    field_area_acres: field?.area_acres ?? booking.area_acres_snapshot,
    village_id: field?.village_id || farmer?.village_id || null,
    village_name: village?.name || null,
    service_name: service?.name || null,
    billing_unit: service?.billing_unit || null,
    base_rate: service?.base_rate ?? null,
    assignment: assignment
      ? {
          ...assignment,
          machine_name: byId(db.machines, assignment.machine_id)?.name || null,
          machine_asset_code: byId(db.machines, assignment.machine_id)?.asset_code || null,
          operator_name: byId(db.operators, assignment.operator_id)?.full_name || null,
        }
      : null,
    job_id: job?.id || null,
    job_status: job?.status || null,
    invoice_id: invoice?.id || null,
    invoice_number: invoice?.invoice_number || null,
  }
}

function enrichJob(job) {
  if (!job) return null
  const booking = byId(db.bookings, job.booking_id)
  const farmer = booking ? byId(db.farmers, booking.farmer_id) : null
  const field = booking ? byId(db.fields, booking.field_id) : null
  const service = booking ? byId(db.rental_services, booking.rental_service_id) : null
  const village = field ? byId(db.villages, field.village_id) : null
  const machine = byId(db.machines, job.machine_id)
  const operator = byId(db.operators, job.operator_id)
  const invoiceItem = db.invoice_items.find((it) => it.job_id === job.id)
  const invoice = invoiceItem ? byId(db.invoices, invoiceItem.invoice_id) : null
  const assignment = db.assignments.find(
    (a) => a.booking_id === job.booking_id && a.status !== 'cancelled',
  )
  const rate = booking?.agreed_rate ?? service?.base_rate ?? 0
  const estimated_amount =
    job.billable_quantity !== null && job.billable_quantity !== undefined
      ? round2(Number(job.billable_quantity) * Number(rate))
      : null

  return {
    ...job,
    assignment_id: assignment?.id || null,
    scheduled_start_at: assignment?.start_at || booking?.requested_start_at || null,
    scheduled_end_at: assignment?.end_at || booking?.requested_end_at || null,
    booking_instructions: booking?.notes || null,
    booking_code: booking?.booking_code || null,
    farmer_id: farmer?.id || null,
    farmer_name: farmer?.full_name || null,
    farmer_phone: farmer?.phone || null,
    field_name: field?.name || null,
    field_area_acres: field?.area_acres ?? null,
    village_name: village?.name || null,
    service_name: service?.name || null,
    billing_unit: service?.billing_unit || null,
    agreed_rate: rate,
    crop: booking?.crop || null,
    machine_name: machine?.name || null,
    machine_asset_code: machine?.asset_code || null,
    operator_name: operator?.full_name || null,
    estimated_billable_amount: estimated_amount,
    invoice_id: invoice?.id || null,
    invoice_number: invoice?.invoice_number || null,
  }
}

function enrichInvoice(invoice) {
  if (!invoice) return null
  const farmer = byId(db.farmers, invoice.farmer_id)
  const village = farmer ? byId(db.villages, farmer.village_id) : null
  const booking = invoice.booking_id ? byId(db.bookings, invoice.booking_id) : null
  const items = db.invoice_items.filter((it) => it.invoice_id === invoice.id)
  const payments = db.payments
    .filter((p) => p.invoice_id === invoice.id)
    .sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at))
  const reminders = db.reminders
    .filter((r) => r.invoice_id === invoice.id)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  return {
    ...invoice,
    farmer_name: farmer?.full_name || null,
    farmer_phone: farmer?.phone || null,
    village_name: village?.name || null,
    booking_code: booking?.booking_code || null,
    items,
    payments,
    reminders,
  }
}

function rangesOverlapWithBuffer(startA, endA, bufBeforeA, bufAfterA, startB, endB, bufBeforeB, bufAfterB) {
  const sA = new Date(startA).getTime() - (Number(bufBeforeA) || 0) * 60000
  const eA = new Date(endA).getTime() + (Number(bufAfterA) || 0) * 60000
  const sB = new Date(startB).getTime() - (Number(bufBeforeB) || 0) * 60000
  const eB = new Date(endB).getTime() + (Number(bufAfterB) || 0) * 60000
  return sA < eB && sB < eA
}

function checkAllocationConflicts({
  machine_id,
  operator_id,
  start_at,
  end_at,
  buffer_before_minutes = 30,
  buffer_after_minutes = 30,
  excludeAssignmentId = null,
}) {
  const conflicts = []
  const machine = byId(db.machines, machine_id)
  const operator = byId(db.operators, operator_id)

  if (!machine) {
    conflicts.push({ type: 'machine', message: 'Selected machine was not found.' })
  } else if (['maintenance', 'breakdown', 'inactive'].includes(machine.status)) {
    conflicts.push({
      type: 'machine',
      message: `${machine.name} (${machine.asset_code}) is currently in ${machine.status} status and cannot be allocated.`,
    })
  }

  if (!operator) {
    conflicts.push({ type: 'operator', message: 'Selected operator was not found.' })
  } else if (['off_duty', 'inactive'].includes(operator.status)) {
    conflicts.push({
      type: 'operator',
      message: `${operator.full_name} is currently ${operator.status.replace('_', ' ')} and cannot be allocated.`,
    })
  }

  db.assignments
    .filter((a) => a.status !== 'cancelled' && a.status !== 'completed' && a.id !== excludeAssignmentId)
    .forEach((existing) => {
      const overlap = rangesOverlapWithBuffer(
        start_at,
        end_at,
        buffer_before_minutes,
        buffer_after_minutes,
        existing.start_at,
        existing.end_at,
        existing.buffer_before_minutes,
        existing.buffer_after_minutes,
      )
      if (!overlap) return
      const bkg = byId(db.bookings, existing.booking_id)
      if (existing.machine_id === machine_id) {
        conflicts.push({
          type: 'machine',
          booking_code: bkg?.booking_code,
          message: `Machine ${machine?.name || machine_id} is already reserved (${bkg?.booking_code || 'existing job'}) including travel buffer.`,
        })
      }
      if (existing.operator_id === operator_id) {
        conflicts.push({
          type: 'operator',
          booking_code: bkg?.booking_code,
          message: `Operator ${operator?.full_name || operator_id} is already assigned (${bkg?.booking_code || 'existing job'}) including travel buffer.`,
        })
      }
    })

  return conflicts
}

function getAuthenticatedUser(token) {
  if (!token || !token.startsWith('mock-jwt:')) return null
  const userId = token.replace('mock-jwt:', '')
  return DEMO_USERS.find((u) => u.id === userId) || null
}

function requireAuth(token) {
  const user = getAuthenticatedUser(token)
  if (!user) {
    throw new ApiError({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Session expired or invalid. Please sign in again.',
    })
  }
  return user
}

function requireRole(user, allowedRoles) {
  if (!allowedRoles.includes(user.role)) {
    throw new ApiError({
      status: 403,
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action.',
    })
  }
}

function computeBillableQuantity(job, booking, service) {
  if (!service) return Number(job.actual_area_acres || 0)
  if (service.billing_unit === 'hour') {
    const start = Number(job.start_meter_hours)
    const end = Number(job.end_meter_hours)
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      const grossHours = end - start
      const nonBillableHours = (Number(job.non_billable_minutes) || 0) / 60
      return round2(Math.max(grossHours - nonBillableHours, 0))
    }
    return 0
  }
  if (service.billing_unit === 'acre') {
    return round2(Number(job.actual_area_acres ?? booking?.area_acres_snapshot ?? 0))
  }
  return 1
}

function recomputeInvoiceTotals(invoice) {
  const items = db.invoice_items.filter((it) => it.invoice_id === invoice.id)
  const subtotal = round2(items.reduce((sum, it) => sum + Number(it.line_total), 0))
  const total_amount = round2(
    Math.max(subtotal - Number(invoice.discount_amount || 0) + Number(invoice.adjustment_amount || 0), 0),
  )
  const payments = db.payments.filter((p) => p.invoice_id === invoice.id)
  const amount_paid = round2(payments.reduce((sum, p) => sum + Number(p.amount), 0))
  const balance_due = round2(Math.max(total_amount - amount_paid, 0))

  invoice.subtotal = subtotal
  invoice.total_amount = total_amount
  invoice.amount_paid = amount_paid
  invoice.balance_due = balance_due
  invoice.updated_at = nowIso()

  if (invoice.status !== 'draft' && invoice.status !== 'void') {
    if (balance_due <= 0) {
      invoice.status = 'paid'
    } else if (amount_paid > 0) {
      invoice.status = 'partially_paid'
    } else if (invoice.due_at && new Date(invoice.due_at) < new Date()) {
      invoice.status = 'overdue'
    } else {
      invoice.status = 'issued'
    }
  }
}

export async function handleMockRequest({ method, path, params = {}, body, token }) {
  await wait()

  // ---------------- AUTH ----------------
  if (method === 'POST' && path === '/auth/login') {
    const phone = String(body?.phone || '').trim()
    const password = String(body?.password || '')
    const user = DEMO_USERS.find((u) => u.phone === phone && u.password === password)
    if (!user) {
      throw new ApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid phone number or password.',
      })
    }
    return {
      access_token: `mock-jwt:${user.id}`,
      token_type: 'bearer',
      expires_in: 1800,
      user: {
        id: user.id,
        full_name: user.full_name,
        phone: user.phone,
        role: user.role,
        operator_id: user.operator_id,
      },
    }
  }

  if (method === 'GET' && path === '/auth/me') {
    const user = requireAuth(token)
    return {
      id: user.id,
      full_name: user.full_name,
      phone: user.phone,
      role: user.role,
      operator_id: user.operator_id,
    }
  }

  if (method === 'POST' && path === '/auth/logout') {
    return { detail: 'Signed out' }
  }

  // All remaining routes require authentication
  const user = requireAuth(token)

  // ---------------- VILLAGES ----------------
  if (method === 'GET' && path === '/villages') {
    return db.villages
  }
  if (method === 'POST' && path === '/villages') {
    requireRole(user, ['admin', 'manager'])
    if (!body?.name?.trim()) {
      throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Village name is required.' })
    }
    const village = {
      id: uid('vil'),
      name: body.name.trim(),
      district: body.district?.trim() || 'Indore',
      state: body.state?.trim() || 'Madhya Pradesh',
      created_at: nowIso(),
    }
    db.villages.push(village)
    return village
  }

  // ---------------- FARMERS & FIELDS ----------------
  if (method === 'GET' && path === '/farmers') {
    let rows = [...db.farmers]
    if (params.search) {
      const q = String(params.search).toLowerCase().trim()
      rows = rows.filter(
        (f) => f.full_name.toLowerCase().includes(q) || f.phone.includes(q),
      )
    }
    if (params.village_id) {
      rows = rows.filter((f) => f.village_id === params.village_id)
    }
    const offset = Number(params.offset || 0)
    const limit = Number(params.limit || 50)
    return rows.slice(offset, offset + limit).map(enrichFarmer)
  }

  if (method === 'POST' && path === '/farmers') {
    requireRole(user, ['admin', 'manager'])
    if (!body?.full_name?.trim() || !body?.phone?.trim() || !body?.village_id) {
      throw new ApiError({
        status: 422,
        code: 'VALIDATION_ERROR',
        message: 'Farmer name, phone number, and village are required.',
      })
    }
    const farmer = {
      id: uid('far'),
      full_name: body.full_name.trim(),
      phone: body.phone.trim(),
      alternate_phone: body.alternate_phone?.trim() || null,
      village_id: body.village_id,
      address: body.address?.trim() || null,
      preferred_language: body.preferred_language || 'hi',
      notes: body.notes?.trim() || null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.farmers.unshift(farmer)
    return enrichFarmer(farmer)
  }

  const farmerDetailMatch = path.match(/^\/farmers\/([^/]+)$/)
  if (farmerDetailMatch) {
    const farmer = byId(db.farmers, farmerDetailMatch[1])
    if (!farmer) {
      throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Farmer not found.' })
    }
    if (method === 'GET') {
      return {
        ...enrichFarmer(farmer),
        fields: db.fields.filter((f) => f.farmer_id === farmer.id).map(enrichField),
        bookings: db.bookings
          .filter((b) => b.farmer_id === farmer.id)
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .map(enrichBooking),
        invoices: db.invoices
          .filter((i) => i.farmer_id === farmer.id)
          .sort((a, b) => new Date(b.issued_at || b.created_at) - new Date(a.issued_at || a.created_at))
          .map(enrichInvoice),
      }
    }
    if (method === 'PATCH') {
      requireRole(user, ['admin', 'manager'])
      Object.assign(farmer, {
        full_name: body.full_name ?? farmer.full_name,
        phone: body.phone ?? farmer.phone,
        alternate_phone: body.alternate_phone !== undefined ? body.alternate_phone || null : farmer.alternate_phone,
        village_id: body.village_id ?? farmer.village_id,
        address: body.address !== undefined ? body.address || null : farmer.address,
        preferred_language: body.preferred_language ?? farmer.preferred_language,
        notes: body.notes !== undefined ? body.notes || null : farmer.notes,
        updated_at: nowIso(),
      })
      return enrichFarmer(farmer)
    }
  }

  const farmerFieldsMatch = path.match(/^\/farmers\/([^/]+)\/fields$/)
  if (farmerFieldsMatch) {
    const farmer = byId(db.farmers, farmerFieldsMatch[1])
    if (!farmer) {
      throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Farmer not found.' })
    }
    if (method === 'GET') {
      return db.fields.filter((f) => f.farmer_id === farmer.id).map(enrichField)
    }
    if (method === 'POST') {
      requireRole(user, ['admin', 'manager'])
      const area = Number(body?.area_acres)
      if (!body?.name?.trim() || !Number.isFinite(area) || area <= 0) {
        throw new ApiError({
          status: 422,
          code: 'VALIDATION_ERROR',
          message: 'Field name and positive area in acres are required.',
        })
      }
      const field = {
        id: uid('fld'),
        farmer_id: farmer.id,
        village_id: body.village_id || farmer.village_id,
        name: body.name.trim(),
        area_acres: round2(area),
        location_note: body.location_note?.trim() || null,
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.fields.push(field)
      return enrichField(field)
    }
  }

  const fieldPatchMatch = path.match(/^\/fields\/([^/]+)$/)
  if (fieldPatchMatch && method === 'PATCH') {
    requireRole(user, ['admin', 'manager'])
    const field = byId(db.fields, fieldPatchMatch[1])
    if (!field) {
      throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Field not found.' })
    }
    if (body.area_acres !== undefined) {
      const area = Number(body.area_acres)
      if (!Number.isFinite(area) || area <= 0) {
        throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Area in acres must be greater than zero.' })
      }
      field.area_acres = round2(area)
    }
    field.name = body.name ?? field.name
    field.village_id = body.village_id ?? field.village_id
    field.location_note = body.location_note !== undefined ? body.location_note || null : field.location_note
    field.updated_at = nowIso()
    return enrichField(field)
  }

  // ---------------- RENTAL SERVICES ----------------
  if (method === 'GET' && path === '/rental-services') {
    return db.rental_services
  }
  if (method === 'POST' && path === '/rental-services') {
    requireRole(user, ['admin'])
    const srv = {
      id: uid('srv'),
      name: body.name.trim(),
      description: body.description?.trim() || null,
      billing_unit: body.billing_unit,
      base_rate: round2(Number(body.base_rate)),
      is_active: body.is_active ?? true,
      requires_machine: body.requires_machine ?? true,
      requires_operator: body.requires_operator ?? true,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.rental_services.push(srv)
    return srv
  }
  const srvPatchMatch = path.match(/^\/rental-services\/([^/]+)$/)
  if (srvPatchMatch && method === 'PATCH') {
    requireRole(user, ['admin'])
    const srv = byId(db.rental_services, srvPatchMatch[1])
    if (!srv) {
      throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Rental service not found.' })
    }
    if (body.base_rate !== undefined) srv.base_rate = round2(Number(body.base_rate))
    srv.name = body.name ?? srv.name
    srv.description = body.description !== undefined ? body.description : srv.description
    srv.is_active = body.is_active ?? srv.is_active
    srv.updated_at = nowIso()
    return srv
  }

  // ---------------- MACHINES ----------------
  if (method === 'GET' && path === '/machines') {
    let rows = [...db.machines]
    if (params.machine_type) rows = rows.filter((m) => m.machine_type === params.machine_type)
    if (params.status) rows = rows.filter((m) => m.status === params.status)
    if (params.village_id) rows = rows.filter((m) => m.village_id === params.village_id)
    if (params.service_id) rows = rows.filter((m) => m.compatible_service_id === params.service_id)
    return rows.map(enrichMachine)
  }
  if (method === 'POST' && path === '/machines') {
    requireRole(user, ['admin', 'manager'])
    const machine = {
      id: uid('mac'),
      asset_code: body.asset_code.trim().toUpperCase(),
      name: body.name.trim(),
      machine_type: body.machine_type,
      compatible_service_id: body.compatible_service_id || null,
      make_model: body.make_model?.trim() || null,
      current_meter_hours: round2(Number(body.current_meter_hours || 0)),
      status: body.status || 'available',
      next_service_due_hours: body.next_service_due_hours ? round2(Number(body.next_service_due_hours)) : null,
      village_id: body.village_id || null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.machines.push(machine)
    return enrichMachine(machine)
  }
  const macMatch = path.match(/^\/machines\/([^/]+)$/)
  if (macMatch) {
    const machine = byId(db.machines, macMatch[1])
    if (!machine) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Machine not found.' })
    if (method === 'GET') return enrichMachine(machine)
    if (method === 'PATCH') {
      requireRole(user, ['admin', 'manager', 'mechanic'])
      Object.assign(machine, {
        name: body.name ?? machine.name,
        status: body.status ?? machine.status,
        village_id: body.village_id !== undefined ? body.village_id || null : machine.village_id,
        compatible_service_id: body.compatible_service_id !== undefined ? body.compatible_service_id || null : machine.compatible_service_id,
        current_meter_hours: body.current_meter_hours !== undefined ? round2(Number(body.current_meter_hours)) : machine.current_meter_hours,
        next_service_due_hours: body.next_service_due_hours !== undefined ? (body.next_service_due_hours ? round2(Number(body.next_service_due_hours)) : null) : machine.next_service_due_hours,
        updated_at: nowIso(),
      })
      return enrichMachine(machine)
    }
  }

  // ---------------- OPERATORS ----------------
  if (method === 'GET' && path === '/operators') {
    return db.operators.map(enrichOperator)
  }
  if (method === 'POST' && path === '/operators') {
    requireRole(user, ['admin'])
    const op = {
      id: uid('op'),
      full_name: body.full_name.trim(),
      phone: body.phone?.trim() || null,
      status: body.status || 'available',
      hourly_rate: body.hourly_rate ? round2(Number(body.hourly_rate)) : null,
      home_village_id: body.home_village_id || null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.operators.push(op)
    return enrichOperator(op)
  }
  const opMatch = path.match(/^\/operators\/([^/]+)$/)
  if (opMatch && method === 'PATCH') {
    requireRole(user, ['admin', 'manager'])
    const op = byId(db.operators, opMatch[1])
    if (!op) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Operator not found.' })
    Object.assign(op, {
      full_name: body.full_name ?? op.full_name,
      phone: body.phone !== undefined ? body.phone || null : op.phone,
      status: body.status ?? op.status,
      home_village_id: body.home_village_id !== undefined ? body.home_village_id || null : op.home_village_id,
      updated_at: nowIso(),
    })
    return enrichOperator(op)
  }

  // ---------------- BOOKINGS & QUEUE ----------------
  if (method === 'GET' && (path === '/bookings' || path === '/booking-queue')) {
    recomputeQueuePositions()
    let rows = [...db.bookings]
    if (path === '/booking-queue') {
      const queueStatuses = ['requested', 'queued', 'confirmed']
      rows = rows.filter((b) => queueStatuses.includes(b.status))
      rows.sort((a, b) => (a.queue_position || 999) - (b.queue_position || 999))
    } else {
      rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    }
    if (params.status) rows = rows.filter((b) => b.status === params.status)
    if (params.service_id) rows = rows.filter((b) => b.rental_service_id === params.service_id)
    if (params.crop) rows = rows.filter((b) => b.crop?.toLowerCase().includes(String(params.crop).toLowerCase()))
    if (params.from_date) {
      const fromTs = new Date(`${params.from_date}T00:00:00+05:30`).getTime()
      rows = rows.filter((b) => {
        const ref = b.requested_start_at || b.created_at
        return new Date(ref).getTime() >= fromTs
      })
    }
    if (params.to_date) {
      const toTs = new Date(`${params.to_date}T23:59:59+05:30`).getTime()
      rows = rows.filter((b) => {
        const ref = b.requested_start_at || b.created_at
        return new Date(ref).getTime() <= toTs
      })
    }
    if (params.village_id) {
      rows = rows.filter((b) => {
        const fld = byId(db.fields, b.field_id)
        return fld?.village_id === params.village_id
      })
    }
    if (params.search) {
      const q = String(params.search).toLowerCase()
      rows = rows.filter((b) => {
        const farmer = byId(db.farmers, b.farmer_id)
        return (
          b.booking_code.toLowerCase().includes(q) ||
          (farmer?.full_name || '').toLowerCase().includes(q) ||
          (farmer?.phone || '').includes(q)
        )
      })
    }
    return rows.map(enrichBooking)
  }

  if (method === 'POST' && path === '/bookings') {
    const farmer = byId(db.farmers, body?.farmer_id)
    const field = byId(db.fields, body?.field_id)
    const service = byId(db.rental_services, body?.rental_service_id)
    if (!farmer || !field || !service) {
      throw new ApiError({
        status: 422,
        code: 'VALIDATION_ERROR',
        message: 'Valid farmer, field, and rental service are required.',
      })
    }
    db.counters.booking += 1
    const booking = {
      id: uid('bkg'),
      booking_code: `DHR-2026-${String(db.counters.booking).padStart(4, '0')}`,
      farmer_id: farmer.id,
      field_id: field.id,
      rental_service_id: service.id,
      requested_by_user_id: user.id,
      request_source: body.request_source || 'call',
      crop: body.crop?.trim() || 'other',
      requested_start_at: body.requested_start_at || null,
      requested_end_at: body.requested_end_at || null,
      requested_quantity: Number(body.requested_quantity ?? field.area_acres),
      area_acres_snapshot: Number(body.area_acres_snapshot ?? field.area_acres),
      priority: db.bookings.length + 1,
      queue_position: null,
      group_name: body.group_name?.trim() || null,
      agreed_rate: body.agreed_rate ? round2(Number(body.agreed_rate)) : null,
      status: 'queued',
      notes: body.notes?.trim() || null,
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.bookings.push(booking)
    recomputeQueuePositions()
    return enrichBooking(booking)
  }

  const bookingDetailMatch = path.match(/^\/bookings\/([^/]+)$/)
  if (bookingDetailMatch) {
    const booking = byId(db.bookings, bookingDetailMatch[1])
    if (!booking) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Booking not found.' })
    recomputeQueuePositions()
    if (method === 'GET') return enrichBooking(booking)
    if (method === 'PATCH') {
      requireRole(user, ['admin', 'manager'])
      Object.assign(booking, {
        crop: body.crop ?? booking.crop,
        requested_start_at: body.requested_start_at !== undefined ? body.requested_start_at : booking.requested_start_at,
        requested_end_at: body.requested_end_at !== undefined ? body.requested_end_at : booking.requested_end_at,
        requested_quantity: body.requested_quantity ?? booking.requested_quantity,
        group_name: body.group_name !== undefined ? body.group_name || null : booking.group_name,
        agreed_rate: body.agreed_rate !== undefined ? (body.agreed_rate ? round2(Number(body.agreed_rate)) : null) : booking.agreed_rate,
        notes: body.notes !== undefined ? body.notes || null : booking.notes,
        updated_at: nowIso(),
      })
      return enrichBooking(booking)
    }
  }

  const bookingActionMatch = path.match(/^\/bookings\/([^/]+)\/(confirm|cancel|reject|allocate)$/)
  if (bookingActionMatch && method === 'POST') {
    requireRole(user, ['admin', 'manager'])
    const booking = byId(db.bookings, bookingActionMatch[1])
    const action = bookingActionMatch[2]
    if (!booking) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Booking not found.' })

    if (action === 'confirm') {
      if (!['requested', 'queued'].includes(booking.status)) {
        throw new ApiError({ status: 409, code: 'INVALID_TRANSITION', message: `Cannot confirm a booking in ${booking.status} status.` })
      }
      const service = byId(db.rental_services, booking.rental_service_id)
      booking.status = 'confirmed'
      booking.agreed_rate = body?.agreed_rate ? round2(Number(body.agreed_rate)) : (booking.agreed_rate ?? service?.base_rate ?? null)
      booking.updated_at = nowIso()
      recomputeQueuePositions()
      return enrichBooking(booking)
    }

    if (action === 'cancel' || action === 'reject') {
      if (['completed', 'cancelled', 'rejected'].includes(booking.status)) {
        throw new ApiError({ status: 409, code: 'INVALID_TRANSITION', message: `Booking is already ${booking.status}.` })
      }
      if (!body?.reason?.trim()) {
        throw new ApiError({ status: 422, code: 'REASON_REQUIRED', message: `Please provide a reason to ${action} this booking.` })
      }
      booking.status = action === 'cancel' ? 'cancelled' : 'rejected'
      booking.notes = `${booking.notes ? `${booking.notes}\n` : ''}[${action.toUpperCase()}] ${body.reason.trim()}`
      booking.updated_at = nowIso()
      const activeAsg = db.assignments.find((a) => a.booking_id === booking.id && a.status !== 'cancelled')
      if (activeAsg) {
        activeAsg.status = 'cancelled'
        activeAsg.updated_at = nowIso()
      }
      recomputeQueuePositions()
      return enrichBooking(booking)
    }

    if (action === 'allocate') {
      if (!['queued', 'confirmed', 'allocated'].includes(booking.status)) {
        throw new ApiError({ status: 409, code: 'INVALID_TRANSITION', message: `Cannot allocate a booking in ${booking.status} status.` })
      }
      const conflicts = checkAllocationConflicts({
        machine_id: body.machine_id,
        operator_id: body.operator_id,
        start_at: body.start_at,
        end_at: body.end_at,
        buffer_before_minutes: body.buffer_before_minutes ?? 30,
        buffer_after_minutes: body.buffer_after_minutes ?? 30,
      })
      if (conflicts.length > 0) {
        throw new ApiError({
          status: 409,
          code: 'ALLOCATION_CONFLICT',
          message: conflicts[0].message,
          raw: { detail: { code: 'ALLOCATION_CONFLICT', message: conflicts[0].message, conflicts } },
        })
      }
      const field = byId(db.fields, booking.field_id)
      const machine = byId(db.machines, body.machine_id)
      const service = byId(db.rental_services, booking.rental_service_id)
      const assignment = {
        id: uid('asg'),
        booking_id: booking.id,
        machine_id: body.machine_id,
        operator_id: body.operator_id,
        start_at: body.start_at,
        end_at: body.end_at,
        buffer_before_minutes: Number(body.buffer_before_minutes ?? 30),
        buffer_after_minutes: Number(body.buffer_after_minutes ?? 30),
        origin_village_id: machine?.village_id || null,
        destination_village_id: field?.village_id || null,
        status: 'scheduled',
        notes: body.notes?.trim() || null,
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.assignments.push(assignment)
      booking.status = 'allocated'
      if (!booking.agreed_rate && service) booking.agreed_rate = service.base_rate
      booking.updated_at = nowIso()
      if (machine && machine.status === 'available') machine.status = 'reserved'
      recomputeQueuePositions()
      return enrichBooking(booking)
    }
  }

  // ---------------- AVAILABILITY & ASSIGNMENTS ----------------
  if (method === 'GET' && path === '/availability') {
    const { service_id, start_at, end_at } = params
    const bufBefore = Number(params.buffer_before_minutes ?? 30)
    const bufAfter = Number(params.buffer_after_minutes ?? 30)

    const machines = db.machines
      .filter((m) => (!service_id || m.compatible_service_id === service_id))
      .map((m) => {
        const unavailableReason = ['maintenance', 'breakdown', 'inactive'].includes(m.status)
          ? `Machine is in ${m.status} status`
          : null
        const conflictingAssignment =
          start_at && end_at
            ? db.assignments.find(
                (a) =>
                  a.machine_id === m.id &&
                  a.status !== 'cancelled' &&
                  a.status !== 'completed' &&
                  rangesOverlapWithBuffer(
                    start_at,
                    end_at,
                    bufBefore,
                    bufAfter,
                    a.start_at,
                    a.end_at,
                    a.buffer_before_minutes,
                    a.buffer_after_minutes,
                  ),
              )
            : null
        const conflictBooking = conflictingAssignment ? byId(db.bookings, conflictingAssignment.booking_id) : null
        const reason =
          unavailableReason ||
          (conflictingAssignment
            ? `Overlaps ${conflictBooking?.booking_code || 'scheduled job'} (with travel buffer)`
            : null)
        return {
          ...enrichMachine(m),
          machine_id: m.id,
          available: !unavailableReason && !conflictingAssignment,
          reason,
        }
      })

    const operators = db.operators.map((op) => {
      const unavailableReason = ['off_duty', 'inactive'].includes(op.status)
        ? `Operator is ${op.status.replace('_', ' ')}`
        : null
      const conflictingAssignment =
        start_at && end_at
          ? db.assignments.find(
              (a) =>
                a.operator_id === op.id &&
                a.status !== 'cancelled' &&
                a.status !== 'completed' &&
                rangesOverlapWithBuffer(
                  start_at,
                  end_at,
                  bufBefore,
                  bufAfter,
                  a.start_at,
                  a.end_at,
                  a.buffer_before_minutes,
                  a.buffer_after_minutes,
                ),
            )
          : null
      const conflictBooking = conflictingAssignment ? byId(db.bookings, conflictingAssignment.booking_id) : null
      const reason =
        unavailableReason ||
        (conflictingAssignment
          ? `Assigned to ${conflictBooking?.booking_code || 'scheduled job'} (with travel buffer)`
          : null)
      return {
        ...enrichOperator(op),
        operator_id: op.id,
        available: !unavailableReason && !conflictingAssignment,
        reason,
      }
    })

    const active_assignments = db.assignments
      .filter((a) => a.status !== 'cancelled')
      .map((a) => {
        const bkg = byId(db.bookings, a.booking_id)
        const farmer = bkg ? byId(db.farmers, bkg.farmer_id) : null
        const field = bkg ? byId(db.fields, bkg.field_id) : null
        const village = field ? byId(db.villages, field.village_id) : null
        return {
          ...a,
          booking_code: bkg?.booking_code || null,
          farmer_name: farmer?.full_name || null,
          village_name: village?.name || null,
          machine_name: byId(db.machines, a.machine_id)?.name || null,
          machine_asset_code: byId(db.machines, a.machine_id)?.asset_code || null,
          operator_name: byId(db.operators, a.operator_id)?.full_name || null,
        }
      })
      .sort((a, b) => new Date(a.start_at) - new Date(b.start_at))

    return { machines, operators, active_assignments }
  }

  const assignmentActionMatch = path.match(/^\/assignments\/([^/]+)\/(reschedule|cancel|start-job)$/)
  if (assignmentActionMatch && method === 'POST') {
    const asg = byId(db.assignments, assignmentActionMatch[1])
    const action = assignmentActionMatch[2]
    if (!asg) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Assignment not found.' })

    if (action === 'cancel') {
      requireRole(user, ['admin', 'manager'])
      asg.status = 'cancelled'
      asg.updated_at = nowIso()
      const bkg = byId(db.bookings, asg.booking_id)
      if (bkg && bkg.status === 'allocated') {
        bkg.status = 'confirmed'
        bkg.updated_at = nowIso()
        recomputeQueuePositions()
      }
      return asg
    }

    if (action === 'reschedule') {
      requireRole(user, ['admin', 'manager'])
      const conflicts = checkAllocationConflicts({
        machine_id: body.machine_id || asg.machine_id,
        operator_id: body.operator_id || asg.operator_id,
        start_at: body.start_at,
        end_at: body.end_at,
        buffer_before_minutes: body.buffer_before_minutes ?? asg.buffer_before_minutes,
        buffer_after_minutes: body.buffer_after_minutes ?? asg.buffer_after_minutes,
        excludeAssignmentId: asg.id,
      })
      if (conflicts.length > 0) {
        throw new ApiError({
          status: 409,
          code: 'ALLOCATION_CONFLICT',
          message: conflicts[0].message,
          raw: { detail: { code: 'ALLOCATION_CONFLICT', message: conflicts[0].message, conflicts } },
        })
      }
      asg.machine_id = body.machine_id || asg.machine_id
      asg.operator_id = body.operator_id || asg.operator_id
      asg.start_at = body.start_at
      asg.end_at = body.end_at
      asg.buffer_before_minutes = Number(body.buffer_before_minutes ?? asg.buffer_before_minutes)
      asg.buffer_after_minutes = Number(body.buffer_after_minutes ?? asg.buffer_after_minutes)
      asg.updated_at = nowIso()
      return asg
    }

    if (action === 'start-job') {
      const existingJob = db.jobs.find((j) => j.booking_id === asg.booking_id)
      if (existingJob) return enrichJob(existingJob)
      const machine = byId(db.machines, asg.machine_id)
      const job = {
        id: uid('job'),
        booking_id: asg.booking_id,
        machine_id: asg.machine_id,
        operator_id: asg.operator_id,
        started_at: nowIso(),
        ended_at: null,
        start_meter_hours: body?.start_meter_hours !== undefined ? Number(body.start_meter_hours) : machine?.current_meter_hours ?? 0,
        end_meter_hours: null,
        actual_area_acres: null,
        billable_quantity: null,
        non_billable_minutes: 0,
        completion_photo_key: null,
        completion_photo_url: null,
        operator_notes: body?.operator_notes || null,
        farmer_confirmed: false,
        farmer_confirmed_at: null,
        farmer_confirmation_method: null,
        status: 'in_progress',
        created_at: nowIso(),
        updated_at: nowIso(),
      }
      db.jobs.unshift(job)
      asg.status = 'started'
      asg.updated_at = nowIso()
      const bkg = byId(db.bookings, asg.booking_id)
      if (bkg) {
        bkg.status = 'in_progress'
        bkg.updated_at = nowIso()
      }
      if (machine) machine.status = 'in_use'
      return enrichJob(job)
    }
  }

  // ---------------- JOBS ----------------
  if (method === 'GET' && path === '/jobs') {
    // Synthesize not_started views for scheduled assignments that don't have a job record yet
    const existingBookingIds = new Set(db.jobs.map((j) => j.booking_id))
    const pendingJobs = db.assignments
      .filter((a) => a.status === 'scheduled' && !existingBookingIds.has(a.booking_id))
      .map((a) => ({
        id: `pending-${a.id}`,
        booking_id: a.booking_id,
        machine_id: a.machine_id,
        operator_id: a.operator_id,
        started_at: null,
        ended_at: null,
        start_meter_hours: byId(db.machines, a.machine_id)?.current_meter_hours ?? null,
        end_meter_hours: null,
        actual_area_acres: null,
        billable_quantity: null,
        non_billable_minutes: 0,
        completion_photo_key: null,
        completion_photo_url: null,
        operator_notes: null,
        farmer_confirmed: false,
        farmer_confirmed_at: null,
        farmer_confirmation_method: null,
        status: 'not_started',
        created_at: a.created_at,
        updated_at: a.updated_at,
      }))

    let rows = [...pendingJobs, ...db.jobs]
    if (user.role === 'operator' && user.operator_id) {
      rows = rows.filter((j) => j.operator_id === user.operator_id)
    }
    if (params.status) rows = rows.filter((j) => j.status === params.status)
    return rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(enrichJob)
  }

  const jobDetailMatch = path.match(/^\/jobs\/([^/]+)$/)
  if (jobDetailMatch && method === 'GET') {
    const id = jobDetailMatch[1]
    if (id.startsWith('pending-')) {
      const asgId = id.replace('pending-', '')
      const asg = byId(db.assignments, asgId)
      if (!asg) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Assigned job not found.' })
      return enrichJob({
        id,
        booking_id: asg.booking_id,
        machine_id: asg.machine_id,
        operator_id: asg.operator_id,
        started_at: null,
        ended_at: null,
        start_meter_hours: byId(db.machines, asg.machine_id)?.current_meter_hours ?? null,
        end_meter_hours: null,
        actual_area_acres: null,
        billable_quantity: null,
        non_billable_minutes: 0,
        completion_photo_key: null,
        completion_photo_url: null,
        operator_notes: null,
        farmer_confirmed: false,
        farmer_confirmed_at: null,
        farmer_confirmation_method: null,
        status: 'not_started',
        created_at: asg.created_at,
        updated_at: asg.updated_at,
      })
    }
    const job = byId(db.jobs, id)
    if (!job) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Job not found.' })
    return enrichJob(job)
  }

  const jobActionMatch = path.match(/^\/jobs\/([^/]+)\/(execution|completion-photo|farmer-confirmation|complete)$/)
  if (jobActionMatch) {
    const job = byId(db.jobs, jobActionMatch[1])
    const action = jobActionMatch[2]
    if (!job) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Job not found.' })
    const booking = byId(db.bookings, job.booking_id)
    const service = booking ? byId(db.rental_services, booking.rental_service_id) : null

    if (action === 'execution' && method === 'PATCH') {
      const startM = body.start_meter_hours !== undefined && body.start_meter_hours !== '' ? Number(body.start_meter_hours) : job.start_meter_hours
      const endM = body.end_meter_hours !== undefined && body.end_meter_hours !== '' ? Number(body.end_meter_hours) : job.end_meter_hours
      if (startM !== null && endM !== null && endM < startM) {
        throw new ApiError({ status: 422, code: 'INVALID_METER', message: 'End meter reading cannot be less than start meter reading.' })
      }
      job.start_meter_hours = startM
      job.end_meter_hours = endM
      if (body.actual_area_acres !== undefined && body.actual_area_acres !== '') {
        job.actual_area_acres = round2(Number(body.actual_area_acres))
      }
      if (body.non_billable_minutes !== undefined) {
        job.non_billable_minutes = Math.max(0, Math.round(Number(body.non_billable_minutes) || 0))
      }
      if (body.operator_notes !== undefined) job.operator_notes = body.operator_notes || null
      job.billable_quantity = computeBillableQuantity(job, booking, service)
      job.updated_at = nowIso()
      return enrichJob(job)
    }

    if (action === 'completion-photo' && method === 'POST') {
      const file = body?.get?.('file')
      job.completion_photo_key = `mock-dev/${job.id}-${file?.name || 'evidence.jpg'}`
      job.completion_photo_url = file ? URL.createObjectURL(file) : null
      job.updated_at = nowIso()
      return enrichJob(job)
    }

    if (action === 'farmer-confirmation' && method === 'POST') {
      job.farmer_confirmed = Boolean(body.confirmed)
      job.farmer_confirmed_at = body.confirmed ? nowIso() : null
      job.farmer_confirmation_method = body.confirmation_method || 'staff_assisted'
      if (body.notes) {
        job.operator_notes = `${job.operator_notes ? `${job.operator_notes}\n` : ''}[CONFIRMATION] ${body.notes}`
      }
      if (!body.confirmed) {
        job.status = 'disputed'
      } else if (job.status === 'awaiting_confirmation') {
        job.status = 'awaiting_confirmation'
      }
      job.updated_at = nowIso()
      return enrichJob(job)
    }

    if (action === 'complete' && method === 'POST') {
      if (service?.billing_unit === 'hour' && (job.start_meter_hours == null || job.end_meter_hours == null)) {
        throw new ApiError({ status: 422, code: 'MISSING_METER', message: 'Start and end meter readings are required to complete an hourly job.' })
      }
      if (service?.billing_unit === 'acre' && (!job.actual_area_acres || Number(job.actual_area_acres) <= 0)) {
        throw new ApiError({ status: 422, code: 'MISSING_AREA', message: 'Completed area in acres is required.' })
      }
      job.billable_quantity = computeBillableQuantity(job, booking, service)
      job.ended_at = job.ended_at || nowIso()
      job.status = job.farmer_confirmed ? 'completed' : 'awaiting_confirmation'
      job.updated_at = nowIso()

      const machine = byId(db.machines, job.machine_id)
      if (machine) {
        if (job.end_meter_hours && job.end_meter_hours > machine.current_meter_hours) {
          machine.current_meter_hours = job.end_meter_hours
        }
        if (job.status === 'completed' && machine.status === 'in_use') {
          machine.status = 'available'
        }
      }
      const asg = db.assignments.find((a) => a.booking_id === job.booking_id && a.status !== 'cancelled')
      if (asg && job.status === 'completed') asg.status = 'completed'
      if (booking && job.status === 'completed') {
        booking.status = 'completed'
        booking.updated_at = nowIso()
      }
      return enrichJob(job)
    }
  }

  // ---------------- INVOICES & PAYMENTS ----------------
  if (method === 'GET' && path === '/invoices') {
    let rows = [...db.invoices]
    if (params.status) rows = rows.filter((i) => i.status === params.status)
    if (params.farmer_id) rows = rows.filter((i) => i.farmer_id === params.farmer_id)
    return rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).map(enrichInvoice)
  }

  if (method === 'POST' && path === '/invoices') {
    requireRole(user, ['admin', 'manager'])
    const job = byId(db.jobs, body?.job_id)
    if (!job) {
      throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Please select a completed job to invoice.' })
    }
    if (job.status !== 'completed') {
      throw new ApiError({ status: 409, code: 'JOB_NOT_COMPLETED', message: 'Only completed jobs with farmer confirmation can be invoiced.' })
    }
    const existingItem = db.invoice_items.find((it) => it.job_id === job.id)
    if (existingItem) {
      throw new ApiError({ status: 409, code: 'INVOICE_EXISTS', message: 'An invoice already exists for this job.' })
    }
    const booking = byId(db.bookings, job.booking_id)
    const service = booking ? byId(db.rental_services, booking.rental_service_id) : null
    const field = booking ? byId(db.fields, booking.field_id) : null
    const rate = round2(Number(booking?.agreed_rate ?? service?.base_rate ?? 0))
    const quantity = round2(Number(job.billable_quantity ?? computeBillableQuantity(job, booking, service)))
    const line_total = round2(quantity * rate)

    db.counters.invoice += 1
    const invoice = {
      id: uid('inv'),
      invoice_number: `DAR-INV-2026-${String(db.counters.invoice).padStart(4, '0')}`,
      farmer_id: booking.farmer_id,
      booking_id: booking.id,
      issued_at: nowIso(),
      due_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      subtotal: line_total,
      discount_amount: round2(Number(body.discount_amount || 0)),
      adjustment_amount: 0,
      total_amount: line_total,
      amount_paid: 0,
      balance_due: line_total,
      status: 'draft',
      notes: body.notes?.trim() || 'No GST — agricultural machinery hire (MVP rule).',
      created_at: nowIso(),
      updated_at: nowIso(),
    }
    db.invoices.unshift(invoice)
    db.invoice_items.push({
      id: uid('iit'),
      invoice_id: invoice.id,
      job_id: job.id,
      description: `${service?.name || 'Rental Service'} — ${field?.name || 'Field'} (${booking?.crop || 'crop'})`,
      quantity,
      unit: service?.billing_unit || 'unit',
      rate,
      line_total,
      created_at: nowIso(),
    })
    recomputeInvoiceTotals(invoice)
    return enrichInvoice(invoice)
  }

  const invDetailMatch = path.match(/^\/invoices\/([^/]+)$/)
  if (invDetailMatch && method === 'GET') {
    const invoice = byId(db.invoices, invDetailMatch[1])
    if (!invoice) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Invoice not found.' })
    return enrichInvoice(invoice)
  }

  const invActionMatch = path.match(/^\/invoices\/([^/]+)\/(issue|payments|reminders)$/)
  if (invActionMatch && method === 'POST') {
    requireRole(user, ['admin', 'manager'])
    const invoice = byId(db.invoices, invActionMatch[1])
    const action = invActionMatch[2]
    if (!invoice) throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'Invoice not found.' })

    if (action === 'issue') {
      if (invoice.status !== 'draft') {
        throw new ApiError({ status: 409, code: 'INVALID_TRANSITION', message: 'Only draft invoices can be issued.' })
      }
      invoice.status = 'issued'
      invoice.issued_at = nowIso()
      recomputeInvoiceTotals(invoice)
      return enrichInvoice(invoice)
    }

    if (action === 'payments') {
      if (invoice.status === 'draft' || invoice.status === 'void') {
        throw new ApiError({ status: 409, code: 'INVOICE_NOT_ISSUED', message: 'Issue the invoice before recording a payment.' })
      }
      const amount = round2(Number(body?.amount))
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new ApiError({ status: 422, code: 'INVALID_AMOUNT', message: 'Payment amount must be greater than zero.' })
      }
      if (amount > invoice.balance_due) {
        throw new ApiError({
          status: 422,
          code: 'OVERPAYMENT_NOT_ALLOWED',
          message: `Payment cannot exceed the outstanding balance of ₹${invoice.balance_due}.`,
        })
      }
      db.payments.unshift({
        id: uid('pay'),
        invoice_id: invoice.id,
        farmer_id: invoice.farmer_id,
        amount,
        method: body.method || 'cash',
        reference_number: body.reference_number?.trim() || null,
        paid_at: body.paid_at || nowIso(),
        received_by_user_id: user.id,
        notes: body.notes?.trim() || null,
        created_at: nowIso(),
      })
      recomputeInvoiceTotals(invoice)
      return enrichInvoice(invoice)
    }

    if (action === 'reminders') {
      const reminder = {
        id: uid('rem'),
        invoice_id: invoice.id,
        channel: body.channel || 'manual_copy',
        message_preview: body.message_preview || '',
        status: 'copied_not_sent',
        created_by_user_id: user.id,
        created_at: nowIso(),
      }
      db.reminders.unshift(reminder)
      return enrichInvoice(invoice)
    }
  }

  if (method === 'GET' && path === '/payments') {
    return db.payments
      .map((p) => {
        const inv = byId(db.invoices, p.invoice_id)
        const farmer = byId(db.farmers, p.farmer_id)
        return {
          ...p,
          invoice_number: inv?.invoice_number || null,
          farmer_name: farmer?.full_name || null,
        }
      })
      .sort((a, b) => new Date(b.paid_at) - new Date(a.paid_at))
  }

  // ---------------- DASHBOARD & REPORTS ----------------
  if (method === 'GET' && path === '/dashboard/summary') {
    const period = params.period || 'season'
    const issuedInvoices = db.invoices.filter((i) => !['draft', 'void'].includes(i.status))
    const revenue = round2(issuedInvoices.reduce((s, i) => s + Number(i.total_amount), 0))
    const collections = round2(db.payments.reduce((s, p) => s + Number(p.amount), 0))
    const outstanding_dues = round2(issuedInvoices.reduce((s, i) => s + Number(i.balance_due), 0))
    const activeMachines = db.machines.filter((m) => ['reserved', 'in_use'].includes(m.status)).length
    const operationalMachines = db.machines.filter((m) => !['maintenance', 'breakdown', 'inactive'].includes(m.status)).length
    const utilization_pct =
      db.machines.length > 0 ? Math.round((activeMachines / db.machines.length) * 100) : 0

    // Illustrative scaling for demo period switch so Today / Week / Season differ honestly
    const multiplier = period === 'today' ? 0.15 : period === 'week' ? 0.55 : 1
    return {
      period,
      revenue: period === 'season' ? revenue : round2(revenue * multiplier),
      collections: period === 'season' ? collections : round2(collections * multiplier),
      outstanding_dues,
      utilization_pct,
      utilization_basis: `${activeMachines} active of ${db.machines.length} total machines (snapshot)`,
      total_machines: db.machines.length,
      operational_machines: operationalMachines,
      breakdown_or_maintenance_count: db.machines.filter((m) => ['maintenance', 'breakdown'].includes(m.status)).length,
      pending_queue_count: db.bookings.filter((b) => ['requested', 'queued', 'confirmed'].includes(b.status)).length,
      active_jobs_count: db.jobs.filter((j) => j.status === 'in_progress').length,
      awaiting_confirmation_count: db.jobs.filter((j) => j.status === 'awaiting_confirmation').length,
      total_farmers: db.farmers.length,
      total_acres_registered: round2(db.fields.reduce((s, f) => s + Number(f.area_acres), 0)),
      overdue_invoices_count: db.invoices.filter((i) => i.status === 'overdue').length,
    }
  }

  if (method === 'GET' && path === '/reports/village-dues') {
    const map = {}
    db.invoices
      .filter((i) => !['draft', 'void'].includes(i.status) && i.balance_due > 0)
      .forEach((inv) => {
        const farmer = byId(db.farmers, inv.farmer_id)
        const village = farmer ? byId(db.villages, farmer.village_id) : null
        const key = village?.id || 'unknown'
        if (!map[key]) {
          map[key] = {
            village_id: key,
            village_name: village?.name || 'Unknown',
            invoice_count: 0,
            outstanding_amount: 0,
          }
        }
        map[key].invoice_count += 1
        map[key].outstanding_amount = round2(map[key].outstanding_amount + Number(inv.balance_due))
      })
    return Object.values(map).sort((a, b) => b.outstanding_amount - a.outstanding_amount)
  }

  if (method === 'GET' && path === '/reports/machine-performance') {
    return db.machines.map((m) => {
      const jobsForMachine = db.jobs.filter((j) => j.machine_id === m.id)
      const jobIds = jobsForMachine.map((j) => j.id)
      const income = round2(
        db.invoice_items
          .filter((it) => it.job_id && jobIds.includes(it.job_id))
          .reduce((s, it) => s + Number(it.line_total), 0),
      )
      return {
        machine_id: m.id,
        asset_code: m.asset_code,
        name: m.name,
        machine_type: m.machine_type,
        status: m.status,
        current_meter_hours: m.current_meter_hours,
        jobs_completed: jobsForMachine.filter((j) => j.status === 'completed').length,
        income,
        // Running cost intentionally omitted/marked incomplete until P1 diesel & maintenance modules land
        running_cost: null,
      }
    })
  }

  throw new ApiError({
    status: 404,
    code: 'ENDPOINT_NOT_FOUND',
    message: `Mock API endpoint not implemented: ${method} ${path}`,
  })
}
