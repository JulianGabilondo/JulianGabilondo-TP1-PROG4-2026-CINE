import { Component, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MapaButacasComponent } from '../mapa-butacas/mapa-butacas.component';
import { FuncionesService } from '../../../core/services/funciones.service';
import { CandyService } from '../../../core/services/candy.service';
import { CuponesService } from '../../../core/services/cupones.service';
import { CanjesService } from '../../../core/services/canjes.service';
import { EntradasService, ItemCandyCarrito, ComboComprado, DatosCompra } from '../../../core/services/entradas.service';
import { AuthService } from '../../../core/services/auth.service';
import { ButacaConEstado } from '../../../models/butaca.model';
import { CandyProducto, Combo } from '../../../models/candy.model';
import { Funcion } from '../../../models/resena.model';
import { InfoPreventa, precioBaseVigente, formatearFecha } from '../../../shared/preventa';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [FormsModule, MapaButacasComponent],
  templateUrl: './checkout.component.html',
  styleUrl: './checkout.component.scss'
})
export class CheckoutComponent implements OnInit {
  funcion = signal<Funcion | null>(null);
  peliculaTitulo = signal('');
  restriccionEdad = signal<number | null>(null);
  salaId = signal<number>(0);
  salaNombre = signal('');
  preventa = signal<InfoPreventa | null>(null);

  butacasSeleccionadas = signal<ButacaConEstado[]>([]);
  productosCandy = signal<CandyProducto[]>([]);
  carritoCandy = signal<ItemCandyCarrito[]>([]);

  // Combos
  combosDisponibles = signal<Combo[]>([]); // ya vienen con los destacados primero
  combosElegidos = signal<Record<number, number>>({}); // combo_id → cantidad
  errorCombo = signal<string | null>(null);

  codigoCuponManual = signal('');
  cuponAplicado = signal<{ id: number; tipo: string; porcentaje: number } | null>(null);
  errorCupon = signal<string | null>(null);
  usarCredito = signal(false);

  // Canje de puntos
  costoEntradaPuntos = signal<number | null>(null); // null = canje de entradas deshabilitado
  entradasConPuntos = signal(0); // cuántas butacas comunes se pagan con puntos
  candyConPuntos = signal<Record<number, number>>({}); // producto_id → unidades pagadas con puntos

  // SPRINT: el usuario tiene que confirmar de forma explícita que sabe que compra butacas VIP
  confirmoVip = signal(false);

  procesando = signal(false);
  errorCompra = signal<string | null>(null);

  formatearFecha = formatearFecha;

  cuponesAutomaticos = computed(() => this.cuponesService.cuponesAutomaticosDisponibles());

  creditoDisponible = computed(() => this.authService.perfil()?.credito_disponible ?? 0);

  // Precio de las butacas comunes/accesibles que rige HOY (preventa o normal). Las VIP no cambian.
  precioBaseActual = computed(() => {
    const func = this.funcion();
    return func ? precioBaseVigente(func.precio_base, this.preventa()) : 0;
  });

  enPreventa = computed(() => this.preventa()?.fase === 'preventa');

  totalButacas = computed(() => {
    const func = this.funcion();
    if (!func) return 0;
    return this.butacasSeleccionadas().reduce(
      (suma, b) => suma + (b.tipo === 'vip' ? func.precio_vip : this.precioBaseActual()),
      0
    );
  });

  totalCandy = computed(() =>
    this.carritoCandy().reduce((suma, i) => suma + i.precio * i.cantidad, 0)
  );

  // La entrada gratis y los combos cubren butacas comunes/accesibles, no VIP
  butacasComunesSeleccionadas = computed(
    () => this.butacasSeleccionadas().filter(b => b.tipo !== 'vip').length
  );

  // ---- SPRINT: butacas VIP ----

  butacasVipSeleccionadas = computed(() => this.butacasSeleccionadas().filter(b => b.tipo === 'vip'));

  // "R5, R6": las butacas VIP nombradas una por una
  etiquetasVip = computed(() => this.butacasVipSeleccionadas().map(b => `${b.fila}${b.numero}`).join(', '));

  totalVip = computed(() => this.butacasVipSeleccionadas().length * (this.funcion()?.precio_vip ?? 0));

  // Si hay VIP en la selección, el botón de confirmar exige la tilde de confirmación
  requiereConfirmarVip = computed(() => this.butacasVipSeleccionadas().length > 0);

  // ---- Combos ----

  // Butacas comunes cubiertas por los combos elegidos
  entradasEnCombos = computed(() =>
    this.combosDisponibles().reduce(
      (suma, c) => suma + (this.combosElegidos()[c.id] ?? 0) * c.cantidad_entradas,
      0
    )
  );

  totalCombos = computed(() =>
    this.combosDisponibles().reduce(
      (suma, c) => suma + (this.combosElegidos()[c.id] ?? 0) * c.precio_fijo,
      0
    )
  );

  // Lo que costarían esas butacas a precio normal: se descuenta, porque el combo ya las incluye en su precio
  valorEntradasEnCombos = computed(() => this.entradasEnCombos() * this.precioBaseActual());

  // SPRINT: lo que se paga por las butacas comunes (sin las que cubre un combo); el VIP va aparte
  totalComunes = computed(() => this.totalButacas() - this.totalVip() - this.valorEntradasEnCombos());

  // Los combos elegidos, listos para cobrar y registrar
  combosArmados = computed<ComboComprado[]>(() =>
    this.combosDisponibles()
      .filter(c => (this.combosElegidos()[c.id] ?? 0) > 0)
      .map(c => ({
        combo_id: c.id,
        nombre: c.nombre,
        cantidad: this.combosElegidos()[c.id],
        precio_fijo: c.precio_fijo,
        cantidad_entradas: c.cantidad_entradas,
        items: c.items
      }))
  );

  // ---- Canje de puntos ----

  puntosDisponibles = computed(() => this.authService.perfil()?.puntos_acumulados ?? 0);

  puntosGastados = computed(() => {
    const enEntradas = (this.costoEntradaPuntos() ?? 0) * this.entradasConPuntos();
    const enCandy = this.carritoCandy().reduce(
      (suma, i) => suma + (this.candyConPuntos()[i.producto_id] ?? 0) * (i.puntos_canje ?? 0),
      0
    );
    return enEntradas + enCandy;
  });

  puntosRestantes = computed(() => this.puntosDisponibles() - this.puntosGastados());

  // $ que quedan cubiertos por puntos (no se cobran)
  valorCanjeado = computed(() => {
    const enEntradas = this.entradasConPuntos() * this.precioBaseActual();
    const enCandy = this.carritoCandy().reduce(
      (suma, i) => suma + (this.candyConPuntos()[i.producto_id] ?? 0) * i.precio,
      0
    );
    return enEntradas + enCandy;
  });

  totalFinal = computed(() => {
    // Las butacas de los combos se cobran al precio del combo; el cupón y el crédito
    // aplican solo sobre lo que se paga en plata (no sobre lo canjeado con puntos)
    const subtotal = Math.max(
      0,
      this.totalButacas() - this.valorEntradasEnCombos() + this.totalCombos() + this.totalCandy() - this.valorCanjeado()
    );
    const porcentaje = this.cuponAplicado()?.porcentaje ?? 0;
    const conDescuento = subtotal * (1 - porcentaje / 100);
    const credito = this.usarCredito() ? this.creditoDisponible() : 0;
    return Math.max(0, conDescuento - credito);
  });

  // Edad del usuario logueado, null si no hay sesión (compra anónima)
  edadUsuario = computed(() => {
    const perfil = this.authService.perfil();
    if (!perfil) return null;
    return this.calcularEdad(perfil.fecha_nacimiento);
  });

  // true si la función tiene restricción y el usuario logueado no la cumple.
  // Para compra anónima (edadUsuario === null) NO bloqueamos acá: no hay forma
  // de saber la edad de un anónimo, así que el control real queda para el
  // empleado en la puerta (pide documento al validar el QR).
  bloqueadoPorEdad = computed(() => {
    const restriccion = this.restriccionEdad();
    const edad = this.edadUsuario();
    return restriccion !== null && edad !== null && edad < restriccion;
  });

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private funcionesService: FuncionesService,
    private candyService: CandyService,
    private cuponesService: CuponesService,
    private canjesService: CanjesService,
    private entradasService: EntradasService,
    public authService: AuthService
  ) {}

  async ngOnInit() {
    const funcionId = Number(this.route.snapshot.paramMap.get('funcionId'));
    if (!funcionId) return;

    // Trae los porcentajes vigentes de los cupones automáticos
    await this.cuponesService.cargarCuponesAutomaticos();

    // Cuántos puntos cuesta una entrada gratis (configurado por el admin)
    this.costoEntradaPuntos.set(await this.canjesService.obtenerCostoEntradaGratis());

    const [resultado, productos, combos] = await Promise.all([
      this.funcionesService.obtenerPorId(funcionId),
      this.candyService.obtenerProductos(),
      this.candyService.obtenerCombos()
    ]);

    this.productosCandy.set(productos);
    this.combosDisponibles.set(combos);

    if (!resultado) {
      this.errorCompra.set('No se encontró la función seleccionada.');
      return;
    }

    // Una función cancelada por el cine no se puede comprar (por si entran con un link viejo)
    if (resultado.funcion.cancelada) {
      this.errorCompra.set('Esta función fue cancelada por el cine.');
      return;
    }

    // La película todavía no abrió su venta (falta para la preventa)
    if (resultado.preventa.fase === 'cerrada') {
      this.errorCompra.set(
        `La venta de entradas para esta película se abre el ${formatearFecha(resultado.preventa.fechaApertura!)}.`
      );
      return;
    }

    this.funcion.set(resultado.funcion);
    this.peliculaTitulo.set(resultado.peliculaTitulo);
    this.restriccionEdad.set(resultado.restriccionEdad);
    this.salaId.set(resultado.salaId);
    this.salaNombre.set(resultado.salaNombre);
    this.preventa.set(resultado.preventa);
  }

  private calcularEdad(fechaNacimiento: string): number {
    const hoy = new Date();
    const nacimiento = new Date(fechaNacimiento);
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mesActual = hoy.getMonth() - nacimiento.getMonth();
    if (mesActual < 0 || (mesActual === 0 && hoy.getDate() < nacimiento.getDate())) {
      edad--;
    }
    return edad;
  }

  // Identifica qué butacas VIP hay en una selección (ids ordenados), para detectar si cambiaron
  private claveVip(butacas: ButacaConEstado[]): string {
    return butacas.filter(b => b.tipo === 'vip').map(b => b.id).sort((a, b) => a - b).join(',');
  }

  onSeleccionButacasCambio(butacas: ButacaConEstado[]) {
    // SPRINT: si cambió qué butacas VIP hay elegidas, hay que volver a confirmar
    if (this.claveVip(this.butacasSeleccionadas()) !== this.claveVip(butacas)) {
      this.confirmoVip.set(false);
    }

    this.butacasSeleccionadas.set(butacas);
    this.ajustarCanjes(); // si sacó butacas, no puede quedar con más cubiertas de las que tiene
  }

  agregarCandy(producto: CandyProducto) {
    this.carritoCandy.update(carrito => {
      const existente = carrito.find(i => i.producto_id === producto.id);
      if (existente) {
        return carrito.map(i =>
          i.producto_id === producto.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [
        ...carrito,
        { producto_id: producto.id, nombre: producto.nombre, precio: producto.precio, cantidad: 1, puntos_canje: producto.puntos_canje }
      ];
    });
  }

  quitarCandy(productoId: number) {
    this.carritoCandy.update(carrito =>
      carrito
        .map(i => i.producto_id === productoId ? { ...i, cantidad: i.cantidad - 1 } : i)
        .filter(i => i.cantidad > 0)
    );
    this.ajustarCanjes();
  }

  // ---- Combos ----

  // Precio normal de un combo: sus entradas a precio de hoy + sus productos sueltos
  valorNormalCombo(combo: Combo): number {
    const productos = combo.items.reduce((suma, item) => {
      const precio = this.productosCandy().find(p => p.id === item.producto_id)?.precio ?? 0;
      return suma + precio * item.cantidad;
    }, 0);
    return combo.cantidad_entradas * this.precioBaseActual() + productos;
  }

  // Solo se muestra el ahorro si realmente ahorra
  ahorroCombo(combo: Combo): number {
    return Math.max(0, this.valorNormalCombo(combo) - combo.precio_fijo);
  }

  // Suma o resta un combo. Cada combo necesita butacas comunes libres (no usadas por otro combo ni por puntos).
  cambiarCombo(combo: Combo, delta: number) {
    this.errorCombo.set(null);

    const actual = this.combosElegidos()[combo.id] ?? 0;
    const nuevo = actual + delta;
    if (nuevo < 0) return;

    if (delta > 0) {
      const libres = this.butacasComunesSeleccionadas() - this.entradasEnCombos() - this.entradasConPuntos();
      if (libres < combo.cantidad_entradas) {
        this.errorCombo.set(
          `Para sumar "${combo.nombre}" elegí ${combo.cantidad_entradas === 1 ? 'una butaca común' : `${combo.cantidad_entradas} butacas comunes`} más en el mapa.`
        );
        return;
      }
    }

    this.combosElegidos.update(mapa => {
      const copia = { ...mapa };
      if (nuevo === 0) delete copia[combo.id];
      else copia[combo.id] = nuevo;
      return copia;
    });
  }

  // ---- Canje de puntos ----

  // Suma o resta entradas gratis, sin pasarse de las butacas comunes libres ni de los puntos disponibles
  cambiarEntradasConPuntos(delta: number) {
    const costo = this.costoEntradaPuntos();
    if (costo === null) return;

    const nuevo = this.entradasConPuntos() + delta;
    if (nuevo < 0) return;
    // Las butacas de los combos ya no están libres para canjearlas con puntos
    if (delta > 0 && (nuevo + this.entradasEnCombos() > this.butacasComunesSeleccionadas() || this.puntosRestantes() < costo)) return;

    this.entradasConPuntos.set(nuevo);
  }

  // Suma o resta unidades de un producto pagadas con puntos
  cambiarCandyConPuntos(item: ItemCandyCarrito, delta: number) {
    if (!item.puntos_canje) return;

    const nuevo = (this.candyConPuntos()[item.producto_id] ?? 0) + delta;
    if (nuevo < 0) return;
    if (delta > 0 && (nuevo > item.cantidad || this.puntosRestantes() < item.puntos_canje)) return;

    this.candyConPuntos.update(mapa => ({ ...mapa, [item.producto_id]: nuevo }));
  }

  // Recorta combos y canjes cuando el usuario saca butacas o productos.
  // Si faltan butacas, primero se quitan las entradas pagadas con puntos y después los combos.
  private ajustarCanjes() {
    const comunes = this.butacasComunesSeleccionadas();

    // 1) Entradas pagadas con puntos: no pueden superar las butacas que no cubren los combos
    const maxPuntos = Math.max(0, comunes - this.entradasEnCombos());
    if (this.entradasConPuntos() > maxPuntos) {
      this.entradasConPuntos.set(maxPuntos);
    }

    // 2) Si los combos todavía no entran en las butacas elegidas, se van quitando unidades
    let cubiertas = this.entradasEnCombos();
    if (cubiertas > comunes) {
      const mapa = { ...this.combosElegidos() };
      for (const combo of this.combosDisponibles()) {
        while ((mapa[combo.id] ?? 0) > 0 && cubiertas > comunes) {
          mapa[combo.id]--;
          cubiertas -= combo.cantidad_entradas;
        }
        if (mapa[combo.id] === 0) delete mapa[combo.id];
      }
      this.combosElegidos.set(mapa);
    }

    // 3) Productos pagados con puntos: no pueden superar lo que hay en el carrito
    const carrito = this.carritoCandy();
    this.candyConPuntos.update(mapa => {
      const nuevo: Record<number, number> = {};
      for (const item of carrito) {
        const unidades = Math.min(mapa[item.producto_id] ?? 0, item.cantidad);
        if (unidades > 0) nuevo[item.producto_id] = unidades;
      }
      return nuevo;
    });
  }

  async aplicarCuponAutomatico(tipo: string) {
    const cupon = await this.cuponesService.obtenerCuponPorTipo(tipo);

    // Si no hay cupón activo de ese tipo, se avisa en vez de no hacer nada
    if (!cupon) {
      this.errorCupon.set('Este cupón no está disponible en este momento.');
      return;
    }

    this.cuponAplicado.set({ id: cupon.id, tipo: cupon.tipo, porcentaje: cupon.porcentaje_descuento });
    this.errorCupon.set(null);
  }

  async aplicarCuponManual() {
    const { cupon, error } = await this.cuponesService.buscarPorCodigo(this.codigoCuponManual());
    if (error || !cupon) {
      this.errorCupon.set(error);
      return;
    }
    this.cuponAplicado.set({ id: cupon.id, tipo: cupon.tipo, porcentaje: cupon.porcentaje_descuento });
    this.errorCupon.set(null);
  }

  async confirmarCompra() {
    const func = this.funcion();
    if (!func || this.butacasSeleccionadas().length === 0) {
      this.errorCompra.set('Seleccioná al menos una butaca para continuar.');
      return;
    }

    // Bloqueo de compra si el usuario logueado no cumple la edad mínima
    if (this.bloqueadoPorEdad()) {
      this.errorCompra.set(`Esta función es apta para mayores de ${this.restriccionEdad()} años.`);
      return;
    }

    // Por si la página quedó abierta y la venta todavía no abría
    if (this.preventa()?.fase === 'cerrada') {
      this.errorCompra.set('La venta de entradas todavía no está abierta.');
      return;
    }

    // SPRINT: nadie paga una butaca VIP sin haber confirmado que lo sabe
    if (this.requiereConfirmarVip() && !this.confirmoVip()) {
      this.errorCompra.set('Confirmá que sabés que tu selección incluye butacas VIP.');
      return;
    }

    this.procesando.set(true);
    this.errorCompra.set(null);

    const datos: DatosCompra = {
      funcionId: func.id,
      peliculaTitulo: this.peliculaTitulo(),
      salaNombre: this.salaNombre(),
      fecha: func.fecha,
      horaInicio: func.hora_inicio,
      butacas: this.butacasSeleccionadas(),
      precioBase: this.precioBaseActual(),
      precioVip: func.precio_vip,
      restriccionEdad: this.restriccionEdad(), // SPRINT: para el aviso de adulto en el PDF
      candyCarrito: this.carritoCandy(),
      cuponId: this.cuponAplicado()?.id ?? null,
      cuponTipo: this.cuponAplicado()?.tipo ?? null,
      porcentajeDescuento: this.cuponAplicado()?.porcentaje ?? 0,
      creditoAUsar: this.usarCredito() ? this.creditoDisponible() : 0,
      valorCanjeado: this.valorCanjeado(),
      entradasConPuntos: this.entradasConPuntos(),
      productosConPuntos: Object.entries(this.candyConPuntos())
        .map(([id, cantidad]) => ({ producto_id: Number(id), cantidad }))
        .filter(p => p.cantidad > 0),
      combos: this.combosArmados(),
      entradasEnCombos: this.entradasEnCombos(),
      valorEntradasEnCombos: this.valorEntradasEnCombos()
    };

    const { pdfBlob, error } = await this.entradasService.confirmarCompra(datos);

    this.procesando.set(false);

    if (error || !pdfBlob) {
      this.errorCompra.set(error ?? 'Ocurrió un error al confirmar la compra.');
      return;
    }

    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `entrada-${func.id}.pdf`;
    link.click();
    URL.revokeObjectURL(url);

    this.router.navigate(['/']);
  }
}