# Estado de los servicios de iNEC

Página pública: https://estado.inec.education

Cada 15 minutos, aproximadamente, GitHub revisa los servicios de `servicios.json`. Si uno no responde tras 3 intentos, la página lo marca fuera de servicio y abre un aviso en la bitácora. Cuando vuelve, el aviso se cierra solo. Nadie tiene que publicar nada.

- `servicios.json`: qué se vigila. Un servicio sin `url` solo cambia con un aviso.
- `avisos.json`: avisos escritos a mano (por ejemplo, el asistente virtual). Para cerrar uno, pon la fecha en `fin`.
- `revisar.mjs`: la revisión. El resultado se guarda en la rama `datos`.
- `index.html`: la página.

Este repositorio es público: no escribas aquí claves, saldos ni nombres de personas.
