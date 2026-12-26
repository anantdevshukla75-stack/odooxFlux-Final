import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useDebounce } from '../../hooks/useDebounce'
import { useToast } from '../../context/ToastContext'
import { isValidPhone } from '../../utils/validation'
import { formatAcres, formatINR } from '../../utils/format'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { FormField, Input, SearchInput, Select, Textarea } from '../../components/ui/Input'
import { FormGrid } from '../../components/ui/FormLayout'
import { Modal } from '../../components/ui/Modal'
import { Pagination } from '../../components/ui/Pagination'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconPlus, IconUsers } from '../../components/ui/Icons'

const PAGE_LIMIT = 20

export function FarmersPage() {
  const navigate = useNavigate()
  const toast = useToast()

  const [search, setSearch] = useState('')
  const [villageFilter, setVillageFilter] = useState('')
  const [offset, setOffset] = useState(0)
  const debouncedSearch = useDebounce(search, 250)

  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    alternate_phone: '',
    village_id: '',
    address: '',
    preferred_language: 'hi',
    notes: '',
  })
  const [formErrors, setFormErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const [showVillageModal, setShowVillageModal] = useState(false)
  const [villageName, setVillageName] = useState('')
  const [villageDistrict, setVillageDistrict] = useState('Indore')

  const villages = useAsync(() => farmerApi.listVillages(), [])
  const farmers = useAsync(
    () =>
      farmerApi.listFarmers({
        search: debouncedSearch || undefined,
        village_id: villageFilter || undefined,
        limit: PAGE_LIMIT,
        offset,
      }),
    [debouncedSearch, villageFilter, offset],
  )

  const openCreate = () => {
    setForm({
      full_name: '',
      phone: '',
      alternate_phone: '',
      village_id: villages.data?.[0]?.id || '',
      address: '',
      preferred_language: 'hi',
      notes: '',
    })
    setFormErrors({})
    setShowCreate(true)
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    const errs = {}
    if (!form.full_name.trim()) errs.full_name = 'Farmer name is required.'
    if (!isValidPhone(form.phone)) errs.phone = 'Enter a valid 10-digit Indian mobile number.'
    if (!form.village_id) errs.village_id = 'Select a village.'
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs)
      return
    }
    setSaving(true)
    try {
      const created = await farmerApi.createFarmer({
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        alternate_phone: form.alternate_phone.trim() || null,
        village_id: form.village_id,
        address: form.address.trim() || null,
        preferred_language: form.preferred_language,
        notes: form.notes.trim() || null,
      })
      toast.success(`${created.full_name} added to directory.`, 'Farmer registered')
      setShowCreate(false)
      farmers.refetch()
      navigate(`/farmers/${created.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleAddVillage = async (e) => {
    e.preventDefault()
    if (!villageName.trim()) {
      toast.error('Village name is required.')
      return
    }
    setSaving(true)
    try {
      const created = await farmerApi.createVillage({
        name: villageName.trim(),
        district: villageDistrict.trim() || 'Indore',
        state: 'Madhya Pradesh',
      })
      toast.success(`${created.name} added to villages list.`)
      setShowVillageModal(false)
      setVillageName('')
      villages.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Farmers & Fields"
        description="Search farmer records by name or phone number, manage village profiles, and store field area in acres."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setVillageName('')
                setVillageDistrict('Indore')
                setShowVillageModal(true)
              }}
            >
              <IconPlus className="h-4 w-4" />
              Add Village
            </Button>
            <Button size="sm" onClick={openCreate}>
              <IconPlus className="h-4 w-4" />
              Add Farmer
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border-subtle p-4 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setOffset(0)
            }}
            onClear={() => {
              setSearch('')
              setOffset(0)
            }}
            placeholder="Search by farmer name or phone…"
            className="flex-1"
          />
          <Select
            value={villageFilter}
            onChange={(e) => {
              setVillageFilter(e.target.value)
              setOffset(0)
            }}
            className="sm:w-52"
            aria-label="Filter by village"
          >
            <option value="">All villages</option>
            {(villages.data || []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.district})
              </option>
            ))}
          </Select>
        </div>

        {farmers.loading ? (
          <LoadingRows rows={5} />
        ) : farmers.error ? (
          <div className="p-5">
            <ErrorState error={farmers.error} onRetry={farmers.refetch} />
          </div>
        ) : !farmers.data?.length ? (
          <EmptyState
            icon={IconUsers}
            title="No farmers found"
            description={
              search || villageFilter
                ? 'Try clearing your search or village filter.'
                : 'Register your first farmer to begin recording fields and bookings.'
            }
            action={
              <Button size="sm" onClick={openCreate}>
                <IconPlus className="h-4 w-4" />
                Add Farmer
              </Button>
            }
          />
        ) : (
          <>
            <TableContainer>
              <TableHead>
                <tr>
                  <Th>Farmer</Th>
                  <Th>Village</Th>
                  <Th align="right">Fields</Th>
                  <Th align="right">Total Area</Th>
                  <Th align="right">Outstanding</Th>
                </tr>
              </TableHead>
              <tbody>
                {farmers.data.map((f) => (
                  <Tr key={f.id} onClick={() => navigate(`/farmers/${f.id}`)}>
                    <Td>
                      <p className="font-semibold text-charcoal">{f.full_name}</p>
                      <p className="font-mono text-xs text-charcoal-subtle">{f.phone}</p>
                    </Td>
                    <Td className="text-charcoal-muted">{f.village_name || '—'}</Td>
                    <Td align="right" className="tabular-nums">
                      {f.field_count ?? 0}
                    </Td>
                    <Td align="right" className="font-medium tabular-nums">
                      {formatAcres(f.total_acres)}
                    </Td>
                    <Td align="right">
                      <span
                        className={
                          Number(f.outstanding_balance) > 0
                            ? 'font-semibold text-status-danger tabular-nums'
                            : 'text-charcoal-subtle tabular-nums'
                        }
                      >
                        {formatINR(f.outstanding_balance)}
                      </span>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableContainer>

            <Pagination
              offset={offset}
              limit={PAGE_LIMIT}
              count={farmers.data.length}
              onChange={setOffset}
            />
          </>
        )}
      </Card>

      {/* Register Farmer Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Register Farmer"
        description="Save reusable contact details once. Multiple family members may share a phone number."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" form="create-farmer-form" loading={saving}>
              Save Farmer
            </Button>
          </>
        }
      >
        <form id="create-farmer-form" onSubmit={handleCreate} className="space-y-4">
          <FormField label="Full name" htmlFor="farmer-name" required error={formErrors.full_name}>
            <Input
              id="farmer-name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="e.g. Ramesh Patel"
            />
          </FormField>

          <FormGrid>
            <FormField label="Phone number" htmlFor="farmer-phone" required error={formErrors.phone}>
              <Input
                id="farmer-phone"
                type="tel"
                inputMode="numeric"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
              />
            </FormField>
            <FormField label="Alternate phone" htmlFor="farmer-alt-phone">
              <Input
                id="farmer-alt-phone"
                type="tel"
                inputMode="numeric"
                value={form.alternate_phone}
                onChange={(e) => setForm({ ...form, alternate_phone: e.target.value })}
                placeholder="Optional"
              />
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField label="Village" htmlFor="farmer-village" required error={formErrors.village_id}>
              <Select
                id="farmer-village"
                value={form.village_id}
                onChange={(e) => setForm({ ...form, village_id: e.target.value })}
              >
                <option value="">Select village</option>
                {(villages.data || []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Preferred language" htmlFor="farmer-lang">
              <Select
                id="farmer-lang"
                value={form.preferred_language}
                onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}
              >
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="en">English</option>
              </Select>
            </FormField>
          </FormGrid>

          <FormField label="Address / Landmark" htmlFor="farmer-address">
            <Input
              id="farmer-address"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="e.g. Near Hanuman Mandir, Sanwer"
            />
          </FormField>

          <FormField label="Notes" htmlFor="farmer-notes">
            <Textarea
              id="farmer-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Slot preferences, payment habits, group cluster…"
              rows={2}
            />
          </FormField>
        </form>
      </Modal>

      {/* Add Village Modal */}
      <Modal
        open={showVillageModal}
        onClose={() => setShowVillageModal(false)}
        title="Add Village"
        description="Add a service village in Indore or surrounding district."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowVillageModal(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" form="add-village-form" loading={saving}>
              Save Village
            </Button>
          </>
        }
      >
        <form id="add-village-form" onSubmit={handleAddVillage} className="space-y-4">
          <FormField label="Village name" htmlFor="vil-name" required>
            <Input
              id="vil-name"
              value={villageName}
              onChange={(e) => setVillageName(e.target.value)}
              placeholder="e.g. Rau"
            />
          </FormField>
          <FormField label="District" htmlFor="vil-district">
            <Input
              id="vil-district"
              value={villageDistrict}
              onChange={(e) => setVillageDistrict(e.target.value)}
              placeholder="Indore"
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
