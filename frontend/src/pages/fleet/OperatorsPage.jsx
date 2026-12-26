import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { OPERATOR_STATUS_OPTIONS } from '../../constants/domain'
import { operatorCreateSchema, operatorStatusSchema } from '../../utils/schemas'
import { PageTransition } from '../../animations'
import { PageHeader } from '../../components/common/PageHeader'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { FormField, Input, Select } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { TableContainer, TableHead, Td, Th, Tr } from '../../components/ui/Table'
import { EmptyState, ErrorState, LoadingRows } from '../../components/common/StateViews'
import { IconPlus, IconUserCheck } from '../../components/ui/Icons'

export function OperatorsPage() {
  const { hasRole } = useAuth()
  const isAdmin = hasRole('admin')
  const toast = useToast()

  const operators = useAsync(() => fleetApi.listOperators(), [])
  const villages = useAsync(() => farmerApi.listVillages(), [])

  const [editing, setEditing] = useState(null)
  const [showCreate, setShowCreate] = useState(false)

  const statusForm = useForm({
    resolver: zodResolver(operatorStatusSchema),
    defaultValues: { status: 'available' },
  })

  const createForm = useForm({
    resolver: zodResolver(operatorCreateSchema),
    defaultValues: { full_name: '', phone: '', home_village_id: '' },
  })

  const onSaveStatus = async (values) => {
    try {
      await fleetApi.updateOperator(editing.id, { status: values.status })
      toast.success(`${editing.full_name} status updated.`)
      setEditing(null)
      operators.refetch()
    } catch (err) {
      toast.error(err.message)
    }
  }

  const onCreate = async (values) => {
    try {
      await fleetApi.createOperator({
        full_name: values.full_name,
        phone: values.phone || null,
        home_village_id: values.home_village_id || null,
      })
      toast.success('Operator added.')
      setShowCreate(false)
      operators.refetch()
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <PageTransition>
      <PageHeader
        title="Operators"
        description="Manage operator availability for scheduling and job assignments."
        actions={
          isAdmin && (
            <Button
              size="sm"
              onClick={() => {
                createForm.reset({
                  full_name: '',
                  phone: '',
                  home_village_id: villages.data?.[0]?.id || '',
                })
                setShowCreate(true)
              }}
            >
              <IconPlus className="h-4 w-4" />
              Add Operator
            </Button>
          )
        }
      />

      <Card>
        {operators.loading ? (
          <LoadingRows rows={5} />
        ) : operators.error ? (
          <div className="p-5">
            <ErrorState error={operators.error} onRetry={operators.refetch} />
          </div>
        ) : !operators.data?.length ? (
          <EmptyState icon={IconUserCheck} title="No operators registered" />
        ) : (
          <TableContainer>
            <TableHead>
              <tr>
                <Th>Operator</Th>
                <Th>Phone</Th>
                <Th>Home Village</Th>
                <Th>Status</Th>
                <Th align="right">Action</Th>
              </tr>
            </TableHead>
            <tbody>
              {operators.data.map((op) => (
                <Tr key={op.id}>
                  <Td className="font-semibold text-charcoal">{op.full_name}</Td>
                  <Td className="font-mono text-xs text-charcoal-muted">
                    {op.phone || '—'}
                  </Td>
                  <Td className="text-xs text-charcoal-muted">
                    {op.home_village_name || '—'}
                  </Td>
                  <Td>
                    <StatusBadge status={op.status} />
                  </Td>
                  <Td align="right">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setEditing(op)
                        statusForm.reset({ status: op.status })
                      }}
                    >
                      Change Status
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableContainer>
        )}
      </Card>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Update ${editing?.full_name || 'Operator'}`}
        description="Off-duty or inactive operators cannot be allocated to new bookings."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="op-status-form"
              loading={statusForm.formState.isSubmitting}
            >
              Save Status
            </Button>
          </>
        }
      >
        <form id="op-status-form" onSubmit={statusForm.handleSubmit(onSaveStatus)}>
          <FormField label="Availability status" htmlFor="op-status">
            <Select id="op-status" {...statusForm.register('status')}>
              {OPERATOR_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </FormField>
        </form>
      </Modal>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Add Operator"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              type="submit"
              form="op-create-form"
              loading={createForm.formState.isSubmitting}
            >
              Add Operator
            </Button>
          </>
        }
      >
        <form
          id="op-create-form"
          onSubmit={createForm.handleSubmit(onCreate)}
          noValidate
          className="space-y-4"
        >
          <FormField
            label="Full name"
            htmlFor="op-name"
            required
            error={createForm.formState.errors.full_name?.message}
          >
            <Input
              id="op-name"
              placeholder="e.g. Suresh Parmar"
              error={Boolean(createForm.formState.errors.full_name)}
              {...createForm.register('full_name')}
            />
          </FormField>
          <FormField
            label="Phone"
            htmlFor="op-phone"
            error={createForm.formState.errors.phone?.message}
          >
            <Input
              id="op-phone"
              type="tel"
              inputMode="numeric"
              placeholder="98260xxxxx"
              error={Boolean(createForm.formState.errors.phone)}
              {...createForm.register('phone')}
            />
          </FormField>
          <FormField label="Home village" htmlFor="op-vil">
            <Select id="op-vil" {...createForm.register('home_village_id')}>
              <option value="">Unassigned</option>
              {(villages.data || []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </FormField>
        </form>
      </Modal>
    </PageTransition>
  )
}
