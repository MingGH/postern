import clsx from 'clsx'
import { SITE } from '../config'

interface LogoProps {
  light?: boolean
  className?: string
}

export function Logo({ light = false, className }: LogoProps) {
  return (
    <span className={clsx('logo', light && 'logo--light', className)}>
      <img
        className="logo__mark"
        src={light ? '/brand/logo-mark-light.svg' : '/brand/logo-mark.svg'}
        alt=""
        width="36"
        height="36"
        aria-hidden="true"
      />
      <span className="logo__word">{SITE.name}</span>
    </span>
  )
}
