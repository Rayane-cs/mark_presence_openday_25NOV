import {
  Alert as UiAlert,
  AlertDescription as UiAlertDescription,
  AlertTitle as UiAlertTitle,
} from '@/components/ui/alert.jsx'

export function Alert({ variant = 'info', title, children, className = '' }) {
  return (
    <UiAlert variant={variant} className={className}>
      {title && <UiAlertTitle className="ib-alert-title">{title}</UiAlertTitle>}
      <UiAlertDescription>{children}</UiAlertDescription>
    </UiAlert>
  )
}
