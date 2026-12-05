/** Shared look for text inputs, selects and textareas, including the invalid state. */
export function controlClasses(invalid: boolean): string[] {
  return [
    'w-full rounded-(--radius-control) border-[1.5px] bg-white px-3 text-base text-ink placeholder:text-ink-faint',
    'focus:border-brand-600 focus:shadow-[0_0_0_3px_var(--color-brand-200)] focus:outline-none',
    invalid ? 'border-high-bar' : 'border-control-border',
  ]
}
