import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { reasonSchema } from '../../utils/schemas'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { FormField, Textarea } from '../ui/Input'

/**
 * Reusable confirmation dialog for destructive or financially consequential actions.
 * Optionally requires a written reason validated via react-hook-form + zod.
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
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: requireReason ? zodResolver(reasonSchema) : undefined,
    defaultValues: { reason: '' },
  })

  useEffect(() => {
    if (open) reset({ reason: '' })
  }, [open, reset])

  const submitWithReason = (values) => onConfirm?.(values.reason)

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
          {requireReason ? (
            <Button
              variant={variant}
              size="sm"
              type="submit"
              form="confirm-reason-form"
              loading={loading}
            >
              {confirmLabel}
            </Button>
          ) : (
            <Button
              variant={variant}
              size="sm"
              loading={loading}
              onClick={() => onConfirm?.('')}
            >
              {confirmLabel}
            </Button>
          )}
        </>
      }
    >
      {requireReason ? (
        <form id="confirm-reason-form" onSubmit={handleSubmit(submitWithReason)}>
          <FormField
            label={reasonLabel}
            htmlFor="confirm-reason"
            required
            error={errors.reason?.message}
          >
            <Textarea
              id="confirm-reason"
              placeholder={reasonPlaceholder}
              rows={3}
              autoFocus
              error={Boolean(errors.reason)}
              {...register('reason')}
            />
          </FormField>
        </form>
      ) : (
        <p className="text-sm text-charcoal-muted">
          Please confirm you want to proceed. This action will be recorded in the
          operations log.
        </p>
      )}
    </Modal>
  )
}
