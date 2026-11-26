/** Rechaza cualquier base que no sea local: las pruebas nunca deben tocar Atlas ni producción. */
export function assertLocalMongo(uri: string | undefined): string {
  if (!uri || !/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\//.test(uri)) {
    throw new Error(`Las pruebas sólo pueden usar MongoDB en memoria/local. URI recibida: ${uri ? uri.replace(/\/\/[^@]*@/, "//***@") : "(vacía)"}`);
  }
  return uri;
}
