/** Shared look for text inputs, selects and textareas, with the invalid state from the Component library. */
export function controlClasses(invalid: boolean): string[] {
  return [
    'w-full rounded-[10px] border-[1.5px] bg-white px-3 text-sm text-ink placeholder:text-ink-faint',
    'focus:border-brand-600 focus:shadow-[0_0_0_4px_var(--color-brand-100)] focus:outline-none',
    invalid ? 'border-high-bar' : 'border-brand-200',
  ]
}
