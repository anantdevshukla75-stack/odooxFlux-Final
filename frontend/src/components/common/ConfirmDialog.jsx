import { useEffect, useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { FormField, Textarea } from '../ui/Input'

/**
 * Reusable confirmation dialog for destructive or financially consequential actions.
 * Optionally requires a written reason (e.g., booking cancellation/rejection).
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder = 'Enter a brief reason for this action…',
  loading = false,
}) {
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  useEffect(() => {
    if (open) {
      setReason('')
      setReasonError('')
    }
  }, [open])

  const handleConfirm = () => {
    if (requireReason && !reason.trim()) {
      setReasonError('A reason is required to continue.')
      return
    }
    setReasonError('')
    onConfirm?.(reason.trim())
  }

  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant}
            size="sm"
            loading={loading}
            onClick={handleConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {requireReason && (
        <FormField
          label={reasonLabel}
          htmlFor="confirm-reason"
          required
          error={reasonError}
        >
          <Textarea
            id="confirm-reason"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value)
              if (reasonError) setReasonError('')
            }}
            placeholder={reasonPlaceholder}
            rows={3}
            autoFocus
          />
        </FormField>
      )}
      {!requireReason && (
        <p className="text-sm text-charcoal-muted">
          Please confirm you want to proceed. This action will be recorded in the
          operations log.
        </p>
      )}
    </Modal>
  )
}
