# Plane Rider 3D

Abre `index.html` en el navegador (doble clic). Funciona sin internet: Three.js viene incluido en `js/lib`.

## Controles
| Tecla | Acción |
|---|---|
| ESPACIO / W / ↑ (mantener) | Subir — al soltar, el avión planea hacia abajo |
| A / D / ← / → | Girar |
| S / ↓ | Frenar |
| SHIFT / E | Turbo |
| P / ESC | Pausa |

En celular aparecen botones táctiles.

## Estructura
```
PlaneRider/
├── index.html        UI (menú, HUD, hangar, ajustes, pausa, game over)
├── css/style.css     estilos
└── js/
    ├── lib/three.min.js
    ├── config.js     constantes, catálogo de aviones/estelas, zonas, guardado
    ├── audio.js      sonidos sintetizados (motor, viento, monedas, turbo…)
    ├── world.js      cielo, terreno infinito, río, árboles, nubes, tormenta, zonas
    ├── planes.js     8 modelos 3D de aviones
    ├── effects.js    partículas, estelas tipo cinta, líneas de velocidad
    ├── obstacles.js  obstáculos, monedas, anillos, aviones cruzados
    ├── ui.js         HUD y hangar con vista previa 3D
    └── game.js       bucle, física, cámara y colisiones
```

## Qué hay
- 5 zonas que cambian con la distancia: Valle → Desierto → Glaciar → Volcán → Noche (y se repiten)
- Obstáculos: pilares de roca, arcos, rocas flotantes, puertas láser, aerogeneradores, globos, barreras de minas y aviones que cruzan (con aviso)
- Anillos dorados (monedas extra) y combos al pasar cerca de obstáculos
- Techo de tormenta: si subes demasiado te alcanzan los rayos
- 8 aviones y 9 estelas en el hangar. Tus monedas y compras de la versión anterior se conservan
- Ajuste de calidad (Baja = sin sombras, mejor en celular)
