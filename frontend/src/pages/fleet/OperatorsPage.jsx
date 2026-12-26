import { useState } from 'react'
import { fleetApi } from '../../services/fleetApi'
import { farmerApi } from '../../services/farmerApi'
import { useAsync } from '../../hooks/useAsync'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { OPERATOR_STATUS_OPTIONS } from '../../constants/domain'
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
  const [editStatus, setEditStatus] = useState('available')
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ full_name: '', phone: '', home_village_id: '' })
  const [saving, setSaving] = useState(false)

  const handleStatusSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await fleetApi.updateOperator(editing.id, { status: editStatus })
      toast.success(`${editing.full_name} status updated.`)
      setEditing(null)
      operators.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.full_name.trim()) {
      toast.error('Operator name is required.')
      return
    }
    setSaving(true)
    try {
      await fleetApi.createOperator({
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || null,
        home_village_id: form.home_village_id || null,
      })
      toast.success('Operator added.')
      setShowCreate(false)
      operators.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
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
                setForm({ full_name: '', phone: '', home_village_id: villages.data?.[0]?.id || '' })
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
                        setEditStatus(op.status)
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
            <Button size="sm" type="submit" form="op-status-form" loading={saving}>
              Save Status
            </Button>
          </>
        }
      >
        <form id="op-status-form" onSubmit={handleStatusSave}>
          <FormField label="Availability status" htmlFor="op-status">
            <Select
              id="op-status"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
            >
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
            <Button size="sm" type="submit" form="op-create-form" loading={saving}>
              Add Operator
            </Button>
          </>
        }
      >
        <form id="op-create-form" onSubmit={handleCreate} className="space-y-4">
          <FormField label="Full name" htmlFor="op-name" required>
            <Input
              id="op-name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="e.g. Suresh Parmar"
            />
          </FormField>
          <FormField label="Phone" htmlFor="op-phone">
            <Input
              id="op-phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="98260xxxxx"
            />
          </FormField>
          <FormField label="Home village" htmlFor="op-vil">
            <Select
              id="op-vil"
              value={form.home_village_id}
              onChange={(e) => setForm({ ...form, home_village_id: e.target.value })}
            >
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
