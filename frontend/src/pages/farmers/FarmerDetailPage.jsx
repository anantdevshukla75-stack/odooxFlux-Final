import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useToast } from '../../context/ToastContext'
import { isPositiveNumber } from '../../utils/validation'
import { formatAcres, formatDate, formatDateTime, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card, CardBody, CardHeader } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select, Textarea } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Drawer } from '../../components/ui/Drawer'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, PageLoader } from '../../components/common/StateViews'
import {
  IconEdit,
  IconInfo,
  IconMapPin,
  IconPhone,
  IconPlus,
} from '../../components/ui/Icons'

export function FarmerDetailPage() {
  const { farmerId } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const detail = useAsync(() => farmerApi.getFarmer(farmerId), [farmerId])
  const villages = useAsync(() => farmerApi.listVillages(), [])

  const [showFieldModal, setShowFieldModal] = useState(false)
  const [viewingField, setViewingField] = useState(null)
  const [editingField, setEditingField] = useState(null)
  const [fieldForm, setFieldForm] = useState({
    name: '',
    village_id: '',
    area_acres: '',
    location_note: '',
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [savingField, setSavingField] = useState(false)

  const [showEditFarmer, setShowEditFarmer] = useState(false)
  const [farmerForm, setFarmerForm] = useState({})
  const [savingFarmer, setSavingFarmer] = useState(false)

  if (detail.loading) return <PageLoader label="Loading farmer profile…" />
  if (detail.error) {
    return (
      <PageTransition>
        <PageHeader title="Farmer Profile" backTo="/farmers" backLabel="Back to Farmers" />
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      </PageTransition>
    )
  }

  const farmer = detail.data

  const openAddField = () => {
    setEditingField(null)
    setFieldForm({
      name: '',
      village_id: farmer.village_id,
      area_acres: '',
      location_note: '',
    })
    setFieldErrors({})
    setShowFieldModal(true)
  }

  const openEditField = (field) => {
    setEditingField(field)
    setFieldForm({
      name: field.name,
      village_id: field.village_id,
      area_acres: String(field.area_acres),
      location_note: field.location_note || '',
    })
    setFieldErrors({})
    setShowFieldModal(true)
  }

  const handleSaveField = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!fieldForm.name.trim()) errs.name = 'Field name is required.'
    if (!isPositiveNumber(fieldForm.area_acres)) {
      errs.area_acres = 'Enter a valid area greater than 0 acres.'
    }
    if (!fieldForm.village_id) errs.village_id = 'Select a village.'
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs)
      return
    }
    setSavingField(true)
    try {
      const payload = {
        name: fieldForm.name.trim(),
        village_id: fieldForm.village_id,
        area_acres: Number(fieldForm.area_acres),
        location_note: fieldForm.location_note.trim() || null,
      }
      if (editingField) {
        await farmerApi.updateField(editingField.id, payload)
        toast.success('Field details updated.')
      } else {
        await farmerApi.createField(farmer.id, payload)
        toast.success('Field added in acres.')
      }
      setShowFieldModal(false)
      detail.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSavingField(false)
    }
  }

  const openEditFarmer = () => {
    setFarmerForm({
      full_name: farmer.full_name,
      phone: farmer.phone,
      village_id: farmer.village_id,
      address: farmer.address || '',
      notes: farmer.notes || '',
    })
    setShowEditFarmer(true)
  }

  const handleSaveFarmer = async (e) => {
    e.preventDefault()
    setSavingFarmer(true)
    try {
      await farmerApi.updateFarmer(farmer.id, farmerForm)
      toast.success('Farmer profile updated.')
      setShowEditFarmer(false)
      detail.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSavingFarmer(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title={farmer.full_name}
        description={`${farmer.village_name || 'Indore'} · Registered ${formatDate(farmer.created_at)}`}
        backTo="/farmers"
        backLabel="Back to Farmers"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={openEditFarmer}>
              <IconEdit className="h-3.5 w-3.5" />
              Edit Profile
            </Button>
            <Link to={`/bookings/new?farmer_id=${farmer.id}`}>
              <Button size="sm">
                <IconPlus className="h-4 w-4" />
                New Booking
              </Button>
            </Link>
          </>
        }
      />

      {/* Profile Summary Strip */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-charcoal-subtle">Contact</p>
          <p className="mt-1.5 flex items-center gap-2 font-mono text-sm font-semibold text-charcoal">
            <IconPhone className="h-3.5 w-3.5 text-forest-700" />
            {farmer.phone}
          </p>
          {farmer.address && (
            <p className="mt-1 text-xs text-charcoal-muted">{farmer.address}</p>
          )}
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-charcoal-subtle">Total Field Area</p>
          <p className="mt-1 font-display text-xl font-bold text-charcoal tabular-nums">
            {formatAcres(farmer.total_acres)}
          </p>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            {farmer.fields?.length || 0} saved plot(s) · Stored in acres
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-charcoal-subtle">Outstanding Balance</p>
          <p
            className={
              Number(farmer.outstanding_balance) > 0
                ? 'mt-1 font-display text-xl font-bold text-status-danger tabular-nums'
                : 'mt-1 font-display text-xl font-bold text-forest-800 tabular-nums'
            }
          >
            {formatINR(farmer.outstanding_balance)}
          </p>
          <p className="mt-0.5 text-xs text-charcoal-muted">
            Across {farmer.invoices?.length || 0} invoice(s)
          </p>
        </Card>
      </div>

      {/* Fields Section */}
      <Card className="mb-6">
        <CardHeader
          title="Saved Fields"
          description="Always recorded in acres. Bigha varies by district and is never auto-converted."
          action={
            <Button variant="secondary" size="xs" onClick={openAddField}>
              <IconPlus className="h-3.5 w-3.5" />
              Add Field
            </Button>
          }
        />
        {!farmer.fields?.length ? (
          <EmptyState
            icon={IconMapPin}
            title="No fields recorded"
            description="Add a field in acres so bookings can snapshot the agreed area."
            action={
              <Button size="sm" onClick={openAddField}>
                Add First Field
              </Button>
            }
          />
        ) : (
          <TableContainer>
            <TableHead>
              <tr>
                <Th>Field Name</Th>
                <Th>Village</Th>
                <Th align="right">Area (Acres)</Th>
                <Th>Landmark / Note</Th>
                <Th align="right">Action</Th>
              </tr>
            </TableHead>
            <tbody>
              {farmer.fields.map((fld) => (
                <Tr key={fld.id} onClick={() => setViewingField(fld)}>
                  <Td className="font-semibold text-charcoal">{fld.name}</Td>
                  <Td className="text-charcoal-muted">{fld.village_name || '—'}</Td>
                  <Td align="right" className="font-semibold tabular-nums">
                    {formatAcres(fld.area_acres)}
                  </Td>
                  <Td className="text-xs text-charcoal-muted">
                    {fld.location_note || '—'}
                  </Td>
                  <Td align="right">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditField(fld)
                      }}
                    >
                      Edit
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableContainer>
        )}
      </Card>

      {/* Booking & Invoice History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Booking History" description="Recent rental requests" />
          {!farmer.bookings?.length ? (
            <EmptyState title="No bookings yet" className="py-8" />
          ) : (
            <CardBody className="divide-y divide-border-subtle/70 p-0">
              {farmer.bookings.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => navigate(`/bookings/${b.id}`)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-forest-50/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-charcoal">
                      {b.booking_code} · {b.service_name}
                    </p>
                    <p className="text-xs text-charcoal-subtle">
                      {b.field_name} · {formatAcres(b.area_acres_snapshot)} · {b.crop}
                    </p>
                  </div>
                  <StatusBadge status={b.status} />
                </button>
              ))}
            </CardBody>
          )}
        </Card>

        <Card>
          <CardHeader title="Invoices" description="Billed history and dues" />
          {!farmer.invoices?.length ? (
            <EmptyState title="No invoices yet" className="py-8" />
          ) : (
            <CardBody className="divide-y divide-border-subtle/70 p-0">
              {farmer.invoices.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => navigate(`/invoices/${inv.id}`)}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-forest-50/40"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-charcoal">
                      {inv.invoice_number}
                    </p>
                    <p className="text-xs text-charcoal-subtle tabular-nums">
                      Total {formatINR(inv.total_amount)} · Balance {formatINR(inv.balance_due)}
                    </p>
                  </div>
                  <StatusBadge status={inv.status} />
                </button>
              ))}
            </CardBody>
          )}
        </Card>
      </div>

      {/* Field Details Drawer */}
      <Drawer
        open={Boolean(viewingField)}
        onClose={() => setViewingField(null)}
        title={viewingField?.name || 'Field Details'}
        description={`Normalized area stored in acres · ${viewingField?.village_name || ''}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setViewingField(null)}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={() => {
                const target = viewingField
                setViewingField(null)
                openEditField(target)
              }}
            >
              <IconEdit className="h-3.5 w-3.5" />
              Edit Field
            </Button>
          </>
        }
      >
        {viewingField && (
          <dl className="space-y-4 text-sm">
            <div className="rounded-xl border border-forest-100 bg-forest-50 p-4">
              <dt className="text-xs font-medium text-forest-800/80">Normalized Area</dt>
              <dd className="mt-1 font-display text-2xl font-bold text-forest-900 tabular-nums">
                {formatAcres(viewingField.area_acres)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Village</dt>
              <dd className="mt-0.5 font-semibold text-charcoal">
                {viewingField.village_name || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-charcoal-subtle">Landmark / Directions</dt>
              <dd className="mt-0.5 text-charcoal-muted">
                {viewingField.location_note || 'No landmark notes added.'}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-border-subtle pt-4 text-xs">
              <div>
                <dt className="text-charcoal-subtle">Created</dt>
                <dd className="mt-0.5 text-charcoal-muted">
                  {formatDateTime(viewingField.created_at)}
                </dd>
              </div>
              <div>
                <dt className="text-charcoal-subtle">Last updated</dt>
                <dd className="mt-0.5 text-charcoal-muted">
                  {formatDateTime(viewingField.updated_at)}
                </dd>
              </div>
            </div>
          </dl>
        )}
      </Drawer>

      {/* Add/Edit Field Modal */}
      <Modal
        open={showFieldModal}
        onClose={() => setShowFieldModal(false)}
        title={editingField ? 'Edit Field' : 'Add Field'}
        description="Record field area in acres (canonical unit)."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowFieldModal(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" form="field-form" loading={savingField}>
              {editingField ? 'Save Changes' : 'Add Field'}
            </Button>
          </>
        }
      >
        <form id="field-form" onSubmit={handleSaveField} className="space-y-4">
          <FormField label="Field name" htmlFor="fld-name" required error={fieldErrors.name}>
            <Input
              id="fld-name"
              value={fieldForm.name}
              onChange={(e) => setFieldForm({ ...fieldForm, name: e.target.value })}
              placeholder="e.g. North Canal Field"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Village" htmlFor="fld-village" required error={fieldErrors.village_id}>
              <Select
                id="fld-village"
                value={fieldForm.village_id}
                onChange={(e) => setFieldForm({ ...fieldForm, village_id: e.target.value })}
              >
                {(villages.data || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Area (in acres)"
              htmlFor="fld-area"
              required
              error={fieldErrors.area_acres}
            >
              <Input
                id="fld-area"
                type="number"
                step="0.01"
                min="0.01"
                value={fieldForm.area_acres}
                onChange={(e) => setFieldForm({ ...fieldForm, area_acres: e.target.value })}
                placeholder="3.5"
                suffix="acres"
              />
            </FormField>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/70 p-3 text-xs text-amber-700">
            <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Do not enter unverified bigha values. Bigha size differs across districts—convert
              locally to <strong>acres</strong> before saving.
            </span>
          </div>

          <FormField label="Landmark / directions" htmlFor="fld-note">
            <Textarea
              id="fld-note"
              value={fieldForm.location_note}
              onChange={(e) => setFieldForm({ ...fieldForm, location_note: e.target.value })}
              placeholder="Approach track, canal landmark, wet soil warning…"
              rows={2}
            />
          </FormField>
        </form>
      </Modal>

      {/* Edit Farmer Modal */}
      <Modal
        open={showEditFarmer}
        onClose={() => setShowEditFarmer(false)}
        title="Edit Farmer Profile"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowEditFarmer(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" form="edit-farmer-form" loading={savingFarmer}>
              Save Profile
            </Button>
          </>
        }
      >
        <form id="edit-farmer-form" onSubmit={handleSaveFarmer} className="space-y-4">
          <FormField label="Full name" htmlFor="ef-name" required>
            <Input
              id="ef-name"
              value={farmerForm.full_name || ''}
              onChange={(e) => setFarmerForm({ ...farmerForm, full_name: e.target.value })}
            />
          </FormField>
          <FormField label="Phone" htmlFor="ef-phone" required>
            <Input
              id="ef-phone"
              value={farmerForm.phone || ''}
              onChange={(e) => setFarmerForm({ ...farmerForm, phone: e.target.value })}
            />
          </FormField>
          <FormField label="Address" htmlFor="ef-address">
            <Input
              id="ef-address"
              value={farmerForm.address || ''}
              onChange={(e) => setFarmerForm({ ...farmerForm, address: e.target.value })}
            />
          </FormField>
          <FormField label="Notes" htmlFor="ef-notes">
            <Textarea
              id="ef-notes"
              value={farmerForm.notes || ''}
              onChange={(e) => setFarmerForm({ ...farmerForm, notes: e.target.value })}
              rows={2}
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
