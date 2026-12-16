/**
 * La fórmula flotante y el popover ⓘ compiten por el mismo sitio sobre el plano, así que abrir uno
 * cierra el otro. Con este par y no con referencias cruzadas porque los ⓘ se montan en sitios
 * distintos y ninguno debe conocer al resto: cada uno registra cómo se cierra y avisa de que se abre.
 */
export interface ExclusionPopover {
/** Lo llama quien va a abrirse, para que se cierre lo que hubiera abierto. */
alAbrir: () => void;
/** Lo llama quien puede quedar abierto, para dejar dicho cómo se le cierra. */
registrar: (cerrar: () => void) => void;
}

/**
 * Una fila del panel ⓘ de `_trig`. El tercer elemento la separa de la anterior con un filete:
 * marca el cierre de la lista (la identidad pitagórica tras las seis razones), no un título.
 */
export type FilaInfo = readonly [etiqueta: string, valor: string, separada?: boolean];
