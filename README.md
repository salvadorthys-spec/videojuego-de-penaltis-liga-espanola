# Parada: penaltis de portero

Juego de penaltis en 3D en el que tú eres el portero. Es la tanda de penaltis de una final de copa entre el Unión Atlántica (tu equipo) y el Deportivo Sierra.

**Jugar:** https://parada-penaltis-portero.netlify.app

## Cómo se juega

- **Móvil:** el joystick de la izquierda sirve para deslizarte por la línea. El botón *Estirarse* te lanza hacia donde apunta el joystick. También puedes deslizar el dedo en cualquier dirección o tocar un punto de la portería.
- **Mando:** el stick izquierdo sirve para moverte y apuntar, y **A** (o cualquier botón) para estirarte. Con el stick derecho te lanzas al instante en esa dirección.
- **Teclado y ratón:** con `A`/`D` o `←`/`→` te deslizas, con `W`/`S` o `↑`/`↓` apuntas arriba o abajo y con `Espacio` te estiras. Si haces clic en la portería, te lanzas a ese punto.

Puedes tirarte en cualquier dirección y tantas veces como quieras en cada penalti. Pero si te adelantas antes del disparo, el delantero te la cambia de lado. Hay tres niveles de dificultad (Fácil, Normal y Leyenda) y muerte súbita si la tanda acaba en empate.

## Archivos

- `index.html`: la página y la interfaz (marcador, menús y controles táctiles).
- `style.css`: los estilos.
- `game.js`: el juego (estadio, afición, jugadores, física del balón, controles y sonido). Usa [three.js](https://threejs.org) 0.149.0 desde jsDelivr.

No necesita instalación ni compilación: basta con servir la carpeta como web estática.
