export type EstadoPropuesta = 'pendiente' | 'aceptada' | 'rechazada';

export interface PropuestaPelicula {
  id: number;
  usuario_id: string;
  titulo: string;
  descripcion: string;
  motivo: string;
  estado: EstadoPropuesta;
  created_at: string;
  // Se completa con el join a `perfiles` (solo en la vista del admin)
  autor_nombre?: string;
}