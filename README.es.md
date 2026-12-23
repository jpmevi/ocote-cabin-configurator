# Ocote, configurador de cabañas en 3D

Elige el tamaño, la madera, las ventanas, el techo y el interior de una cabaña. Cambia en 3D al instante, de día o de noche, y el precio la sigue. Después puedes guardarla, compartirla, descargar una cotización y reservarla con un depósito de prueba.

**[Pruébala en vivo](https://ocote-cabins.vercel.app/es)** · [English version](README.md)

![Página de inicio con una cabaña de alerce en un claro](docs/home.webp)

> Proyecto de demostración. Ocote no es una empresa real, los precios son ejemplos y no se cobran pagos reales.

## Qué hace

- **Diseñador 3D.** 2,592 cabañas posibles, construidas por código y sin archivos de modelos. Cada tabla es geometría real, cortada alrededor de las ventanas.
- **Del día a la noche.** Un control mueve el sol, el cielo, las lámparas y las sombras. El techo se levanta para mostrar el interior amueblado.
- **Precio al momento.** Cada opción muestra cuánto suma o resta.
- **Diseños guardados.** Un enlace corto conserva la cabaña y el precio que tenía ese día.
- **Cotización en PDF.** Una fachada y un plano, dibujados con las mismas medidas que la escena 3D.
- **Pagos de prueba.** Stripe Checkout en modo de prueba, o una página simulada y bien identificada cuando no hay clave.
- **Panel de pedidos.** Cambios de estado, historial y totales, más una vista de solo lectura con pedidos de ejemplo.
- **Inglés y español**, en celular y computadora.

![Diseñador de noche con una cabaña de cedro quemado](docs/designer.webp)

## Tecnología

Next.js 16, React 19, TypeScript, Three.js, Node.js, PostgreSQL con Drizzle, Stripe, Vitest y Playwright.

## Cómo ejecutarlo

Necesitas Node.js 22 y Docker (o tu propio PostgreSQL).

```bash
docker compose up -d
npm install
cp .env.example .env.local
# Pon en SESSION_SECRET el resultado de: openssl rand -hex 32
npm run db:migrate
npm run db:seed        # pedidos de ejemplo para el panel
npm run dev            # http://localhost:3000
```

Para entrar al panel con tu propia cuenta, ejecuta `npm run panel:password -- "una contraseña larga"` y copia en `.env.local` la línea que imprime.

## Publicarlo

Necesita servidor y base de datos, así que un alojamiento estático como GitHub Pages no alcanza. Con Vercel y Neon:

1. Crea una base de datos PostgreSQL en Neon y copia su cadena de conexión.
2. Importa este repositorio en Vercel. Detecta Next.js por su cuenta.
3. Conéctalos con la integración de Neon para Vercel, que pone `DATABASE_URL` por ti, y agrega `DEMO_PANEL=true`. Las sesiones se firman con una clave derivada de la contraseña de la base de datos, salvo que definas `SESSION_SECRET`. Agrega también `APP_URL` si usas tu propio dominio. `ADMIN_PASSWORD_HASH` abre el panel para el dueño.
4. Despliega. Cada despliegue ejecuta las migraciones y renueva los pedidos de ejemplo.
5. Para Stripe, crea un webhook en modo de prueba hacia `/api/stripe/webhook`. Los eventos están en el [README en inglés](README.md#deploy).

La arquitectura, la seguridad, el rendimiento y las pruebas se explican en el [README en inglés](README.md#how-it-is-built).

## Licencia

[MIT](LICENSE), por Juan Pablo Meza.
