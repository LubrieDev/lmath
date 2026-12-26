const CON_LIMITES = /\\(lim(?:sup|inf)?|sum|prod|max|min|sup|inf)(?![a-zA-Z])\s*(?=[_^])/g;

/**
 * En línea y dentro de una tabla, MathJax compone `\lim_{x \to 0}` con lo de debajo a un lado, como
 * un subíndice. Quien escribió `\nolimits` lo conserva.
 */
export const conLimitesDebajo = (tex: string): string => tex.replace(CON_LIMITES, "\\$1\\limits");
