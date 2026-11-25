import {
  Card as UiCard,
  CardAction as UiCardAction,
  CardContent as UiCardContent,
  CardDescription as UiCardDescription,
  CardHeader as UiCardHeader,
  CardTitle as UiCardTitle,
} from '@/components/ui/card.jsx'
import { Badge } from '@/components/ui/badge.jsx'
import { cn } from '@/lib/utils'

export function Card({
  title,
  subtitle,
  badge = null,
  surface = 'light', // 'light' | 'dark'
  as: Tag = 'section',
  headingAs: HeadingTag = 'h1',
  className = '',
  children,
}) {
  const isDark = surface === 'dark'

  return (
    <UiCard
      className={cn(
        'ib-card',
        isDark ? 'ib-admin-dark ib-card--dark' : 'ib-card--light',
        className
      )}
    >
      {(title || subtitle || badge) && (
        <UiCardHeader className="ib-card-header">
          <div>
            {title && (
              <UiCardTitle>
                <HeadingTag className="ib-card-title">{title}</HeadingTag>
              </UiCardTitle>
            )}
            {subtitle && (
              <UiCardDescription className="ib-card-subtitle">{subtitle}</UiCardDescription>
            )}
          </div>
          {badge && (
            <UiCardAction>
              <Badge variant={isDark ? 'info' : 'secondary'} className="ib-card-badge">
                {badge}
              </Badge>
            </UiCardAction>
          )}
        </UiCardHeader>
      )}
      <UiCardContent className="p-0">{children}</UiCardContent>
    </UiCard>
  )
}
