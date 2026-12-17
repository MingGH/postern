import { Ban, Cloud, EyeOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { GithubMark } from './icons/GithubMark'

const ICONS = [GithubMark, Ban, EyeOff, Cloud]

export function TrustStrip() {
  const { t } = useTranslation()
  const chips = t('trust.chips', { returnObjects: true }) as unknown as string[]

  return (
    <div className="trust-strip">
      <div className="container trust-strip__inner">
        {chips.map((chip, index) => {
          const Icon = ICONS[index] ?? EyeOff
          return (
            <div className="trust-strip__item" key={chip}>
              <Icon size={17} strokeWidth={2} aria-hidden="true" />
              <span>{chip}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
