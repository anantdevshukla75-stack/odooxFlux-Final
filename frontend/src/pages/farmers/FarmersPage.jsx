import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useDebounce } from '../../hooks/useDebounce'
import { useToast } from '../../context/ToastContext'
import { farmerSchema, villageSchema } from '../../utils/schemas'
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
  const [showVillageModal, setShowVillageModal] = useState(false)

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

  const farmerForm = useForm({
    resolver: zodResolver(farmerSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      alternate_phone: '',
      village_id: '',
      address: '',
      preferred_language: 'hi',
      notes: '',
    },
  })

  const villageForm = useForm({
    resolver: zodResolver(villageSchema),
    defaultValues: { name: '', district: 'Indore' },
  })

  const openCreate = () => {
    farmerForm.reset({
      full_name: '',
      phone: '',
      alternate_phone: '',
      village_id: villages.data?.[0]?.id || '',
      address: '',
      preferred_language: 'hi',
      notes: '',
    })
    setShowCreate(true)
  }

  const onCreateFarmer = async (values) => {
    try {
      const created = await farmerApi.createFarmer({
        full_name: values.full_name,
        phone: values.phone,
        alternate_phone: values.alternate_phone || null,
        village_id: values.village_id,
        address: values.address || null,
        preferred_language: values.preferred_language,
        notes: values.notes || null,
      })
      toast.success(`${created.full_name} added to directory.`, 'Farmer registered')
      setShowCreate(false)
      farmers.refetch()
      navigate(`/farmers/${created.id}`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  const onAddVillage = async (values) => {
    try {
      const created = await farmerApi.createVillage({
        name: values.name,
        district: values.district || 'Indore',
        state: 'Madhya Pradesh',
      })
      toast.success(`${created.name} added to villages list.`)
      setShowVillageModal(false)
      villages.refetch()
    } catch (err) {
      toast.error(err.message)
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
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
              onClick={() => {
                villageForm.reset({ name: '', district: 'Indore' })
                setShowVillageModal(true)
              }}
            >
              Add Village
            </Button>
            <Button
              size="sm"
              icon={<IconPlus className="h-4 w-4" />}
              iconEffect="plus"
              onClick={openCreate}
            >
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
              <Button
                size="sm"
                icon={<IconPlus className="h-4 w-4" />}
                iconEffect="plus"
                onClick={openCreate}
              >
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
            <Button
              size="sm"
              type="submit"
              form="create-farmer-form"
              loading={farmerForm.formState.isSubmitting}
            >
              Save Farmer
            </Button>
          </>
        }
      >
        <form
          id="create-farmer-form"
          onSubmit={farmerForm.handleSubmit(onCreateFarmer)}
          noValidate
          className="space-y-4"
        >
          <FormField
            label="Full name"
            htmlFor="farmer-name"
            required
            error={farmerForm.formState.errors.full_name?.message}
          >
            <Input
              id="farmer-name"
              placeholder="e.g. Ramesh Patel"
              error={Boolean(farmerForm.formState.errors.full_name)}
              {...farmerForm.register('full_name')}
            />
          </FormField>

          <FormGrid>
            <FormField
              label="Phone number"
              htmlFor="farmer-phone"
              required
              error={farmerForm.formState.errors.phone?.message}
            >
              <Input
                id="farmer-phone"
                type="tel"
                inputMode="numeric"
                placeholder="9876543210"
                error={Boolean(farmerForm.formState.errors.phone)}
                {...farmerForm.register('phone')}
              />
            </FormField>
            <FormField
              label="Alternate phone"
              htmlFor="farmer-alt-phone"
              error={farmerForm.formState.errors.alternate_phone?.message}
            >
              <Input
                id="farmer-alt-phone"
                type="tel"
                inputMode="numeric"
                placeholder="Optional"
                error={Boolean(farmerForm.formState.errors.alternate_phone)}
                {...farmerForm.register('alternate_phone')}
              />
            </FormField>
          </FormGrid>

          <FormGrid>
            <FormField
              label="Village"
              htmlFor="farmer-village"
              required
              error={farmerForm.formState.errors.village_id?.message}
            >
              <Select
                id="farmer-village"
                error={Boolean(farmerForm.formState.errors.village_id)}
                {...farmerForm.register('village_id')}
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
              <Select id="farmer-lang" {...farmerForm.register('preferred_language')}>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="en">English</option>
              </Select>
            </FormField>
          </FormGrid>

          <FormField label="Address / Landmark" htmlFor="farmer-address">
            <Input
              id="farmer-address"
              placeholder="e.g. Near Hanuman Mandir, Sanwer"
              {...farmerForm.register('address')}
            />
          </FormField>

          <FormField label="Notes" htmlFor="farmer-notes">
            <Textarea
              id="farmer-notes"
              placeholder="Slot preferences, payment habits, group cluster…"
              rows={2}
              {...farmerForm.register('notes')}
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
            <Button
              size="sm"
              type="submit"
              form="add-village-form"
              loading={villageForm.formState.isSubmitting}
            >
              Save Village
            </Button>
          </>
        }
      >
        <form
          id="add-village-form"
          onSubmit={villageForm.handleSubmit(onAddVillage)}
          noValidate
          className="space-y-4"
        >
          <FormField
            label="Village name"
            htmlFor="vil-name"
            required
            error={villageForm.formState.errors.name?.message}
          >
            <Input
              id="vil-name"
              placeholder="e.g. Rau"
              error={Boolean(villageForm.formState.errors.name)}
              {...villageForm.register('name')}
            />
          </FormField>
          <FormField label="District" htmlFor="vil-district">
            <Input
              id="vil-district"
              placeholder="Indore"
              {...villageForm.register('district')}
            />
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
