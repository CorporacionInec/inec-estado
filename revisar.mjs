// Revisa los servicios de servicios.json, suma los avisos de avisos.json y actualiza estado.json.
// Uso: node revisar.mjs <ruta de estado.json> [servicios.json] [avisos.json]
import { readFile, writeFile } from 'node:fs/promises';

const [rutaEstado = 'estado.json', rutaServicios = 'servicios.json', rutaAvisos = 'avisos.json'] = process.argv.slice(2);
const DIAS_GUARDADOS = 90;
const MAX_BITACORA = 200;

const leer = async ruta => JSON.parse(await readFile(ruta, 'utf8'));
const espera = s => new Promise(r => setTimeout(r, s * 1000));
const diaBogota = fecha => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(fecha);

// Un servicio está caído si no contesta o si contesta con error del servidor o página inexistente.
// Un 401, 403 o 429 significa que está encendido, aunque rechace a un robot.
async function responde(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (monitor de estado)' } });
    await r.body?.cancel();
    return r.status < 400 || [401, 403, 429].includes(r.status);
  } catch {
    return false;
  }
}

async function enLinea(url, intentos, pausa) {
  for (let i = 1; i <= intentos; i++) {
    if (await responde(url)) return true;
    if (i < intentos) await espera(pausa);
  }
  return false;
}

const config = await leer(rutaServicios);
const avisos = await leer(rutaAvisos);
// Solo se empieza de cero si el archivo no existe; si está dañado, falla para no borrar el historial.
const previo = await leer(rutaEstado).catch(e => {
  if (e.code === 'ENOENT') return { servicios: [], bitacora: [] };
  throw e;
});

// Si el propio monitor no tiene internet, no se culpa a los servicios.
if (!(await enLinea(config.control, config.intentos, config.pausaSegundos))) {
  console.error('El monitor no tiene conexión. No se cambia el estado.');
  process.exit(1);
}

const ahora = new Date();
const iso = ahora.toISOString();
const hoy = diaBogota(ahora);
const limite = diaBogota(new Date(ahora - DIAS_GUARDADOS * 864e5));
const automaticos = previo.bitacora.filter(b => b.automatico);

const servicios = await Promise.all(config.servicios.map(async s => {
  const antes = previo.servicios.find(p => p.id === s.id);
  const dias = Object.fromEntries(Object.entries(antes?.dias ?? {}).filter(([d]) => d > limite));
  let estado = 'sin_novedad';

  if (s.url) {
    const ok = await enLinea(s.url, config.intentos, config.pausaSegundos);
    estado = ok ? 'ok' : 'caido';
    const dia = (dias[hoy] ??= { revisiones: 0, fallas: 0 });
    dia.revisiones++;
    if (!ok) dia.fallas++;

    const abierto = automaticos.find(b => b.servicio === s.id && !b.fin);
    if (!ok && !abierto) {
      automaticos.push({
        id: `${iso}-${s.id}`, servicio: s.id, estado: 'caido', automatico: true,
        titulo: `${s.nombre}: fuera de servicio`,
        texto: 'Detectamos que este servicio no está funcionando. Lo seguimos revisando y este aviso se cerrará solo cuando vuelva.',
        inicio: iso, fin: null,
      });
    } else if (ok && abierto) {
      abierto.fin = iso;
      abierto.titulo = `${s.nombre}: servicio restablecido`;
      abierto.texto = 'El servicio dejó de funcionar y ya se restableció.';
    }
  }

  const aviso = avisos.find(a => a.servicio === s.id && !a.fin);
  if (aviso && estado !== 'caido') estado = aviso.estado;
  return { id: s.id, nombre: s.nombre, detalle: s.detalle, vigilado: Boolean(s.url), estado, dias };
}));

const vigentes = new Set(config.servicios.map(s => s.id));
for (const b of automaticos) if (!b.fin && !vigentes.has(b.servicio)) b.fin = iso;

const bitacora = [...automaticos, ...avisos]
  .sort((a, b) => new Date(b.inicio) - new Date(a.inicio))
  .slice(0, MAX_BITACORA);

await writeFile(rutaEstado, JSON.stringify({ actualizado: iso, servicios, bitacora }, null, 1) + '\n');
for (const s of servicios) console.log(`${s.estado.padEnd(12)} ${s.nombre}`);
