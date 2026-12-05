const fmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

/** Ganze Cent → „12,50 €“. */
export const formatEuro = (cent: number): string => fmt.format((cent || 0) / 100);
