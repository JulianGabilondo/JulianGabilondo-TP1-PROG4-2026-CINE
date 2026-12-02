export type Permiso =
  | 'peliculas' | 'funciones' | 'productos' | 'reportes'
  | 'usuarios' | 'roles' | 'propuestas' | 'validar_qr';

// Catálogo que usa la pantalla de roles. Si agregás un permiso nuevo,
// también hay que agregarlo al check de rol_permisos en la base.
export const PERMISOS: { clave: Permiso; etiqueta: string; descripcion: string }[] = [
  { clave: 'peliculas', etiqueta: 'Películas', descripcion: 'Crear y editar películas y géneros' },
  { clave: 'funciones', etiqueta: 'Funciones', descripcion: 'Programar y cancelar funciones, ver listas de espera' },
  { clave: 'productos', etiqueta: 'Candy bar', descripcion: 'Productos, combos y cupones' },
  { clave: 'reportes', etiqueta: 'Reportes', descripcion: 'Facturación, gráficos y log de actividad' },
  { clave: 'usuarios', etiqueta: 'Usuarios', descripcion: 'Asignar roles a los usuarios' },
  { clave: 'roles', etiqueta: 'Roles', descripcion: 'Crear y editar roles y sus permisos' },
  { clave: 'propuestas', etiqueta: 'Propuestas', descripcion: 'Aceptar o rechazar propuestas de películas' },
  { clave: 'validar_qr', etiqueta: 'Validar entradas', descripcion: 'Escanear QR en la puerta y en el candy bar' }
];

// Permisos que abren el panel de administración (validar_qr tiene su propia pantalla)
export const PERMISOS_ADMIN: Permiso[] = PERMISOS
  .map(p => p.clave)
  .filter(p => p !== 'validar_qr');