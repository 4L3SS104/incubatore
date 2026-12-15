/** Nome di una voce del catalogo ripulito: niente spazi ai lati, spazi interni singoli. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}
