import { Pipe, PipeTransform } from '@angular/core';

export const EUR_TO_FCFA_RATE = 655.957;

/**
 * Format any integer or number in FCFA with standard French space thousands separator
 * (e.g. 10 000 FCFA, 4 500 FCFA), NEVER a comma (,) which confuses users.
 */
export function formatFcfa(
  val: number | null | undefined,
  options?: { showSign?: boolean; showUnit?: boolean }
): string {
  if (val === null || val === undefined || isNaN(val)) {
    return options?.showUnit !== false ? '0 FCFA' : '0';
  }
  const rounded = Math.round(val);
  const formatted = Math.abs(rounded).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  let sign = '';
  if (options?.showSign && rounded > 0) {
    sign = '+';
  } else if (rounded < 0) {
    sign = '-';
  }
  const unit = options?.showUnit !== false ? ' FCFA' : '';
  return `${sign}${formatted}${unit}`;
}

@Pipe({
  name: 'fcfa',
  standalone: true
})
export class FcfaPipe implements PipeTransform {
  transform(eurAmount: number | null | undefined, showUnit = true): string {
    if (eurAmount === null || eurAmount === undefined || isNaN(eurAmount)) {
      return showUnit ? '0 FCFA' : '0';
    }
    const fcfa = Math.round(eurAmount * EUR_TO_FCFA_RATE);
    return formatFcfa(fcfa, { showUnit });
  }
}

@Pipe({
  name: 'fcfaVal',
  standalone: true
})
export class FcfaValPipe implements PipeTransform {
  transform(
    fcfaAmount: number | null | undefined,
    showSign = false,
    showUnit = true
  ): string {
    return formatFcfa(fcfaAmount, { showSign, showUnit });
  }
}
