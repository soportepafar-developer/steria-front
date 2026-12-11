import { Component, inject, ViewChild, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GisService } from '../../services/gis/gisService';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CapasEstado, TipoElemento } from '../../models/gis';
import { NgSelectModule } from '@ng-select/ng-select';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth/authService';
import { ConfigService } from '../../services/config/configService';
import { RouterModule } from '@angular/router';
import { AddElementComponent } from '../add-element/add-element';
import { SearchModal } from '../search-modal/search-modal';
import { TransporteModal } from '../transporte-modal/transporte-modal';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    NgSelectModule,
    RouterModule,
    AddElementComponent,
    SearchModal,
    TransporteModal,
  ],
  templateUrl: './sidebar.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './sidebar.css',
})
export class Sidebar {
  public gis = inject(GisService);
  public auth = inject(AuthService);
  public config = inject(ConfigService);
  @ViewChild('selectTech') selectTech: any;

  mostrarForm = signal(false);
  mostrarSearchModal = signal(false);
  mostrarTransporteModal = signal(false);
  tipoEdicion: TipoElemento = 'ninguno';
  itemAEditar: any = null;

  seccionesAbiertas = signal({
    mapa: true,
    referencia: true,
    territorial: true,
  });

  toggleSeccion(seccion: 'mapa' | 'referencia' | 'territorial') {
    this.seccionesAbiertas.update((s) => ({ ...s, [seccion]: !s[seccion] }));
  }

  get esAdmin(): boolean {
    const rol = this.auth.getUserRol();
    return rol === 'admin' || rol === 'super_admin';
  }

  constructor(public router: Router) {}

  abrirModal(tipo: TipoElemento, item?: any) {
    this.tipoEdicion = tipo;
    this.itemAEditar = item || null;
    this.mostrarForm.set(true);
  }

  onElementSaved() {
    this.gis.cargarDatos();
  }

  abrirBuscador() {
    this.mostrarSearchModal.set(true);
  }

  togglePoligonos() {
    if (this.router.url !== '/mapa') {
      if (!this.gis.moduloPoligonosActivo()) {
        this.gis.toggleModuloPoligonos();
      }
      this.router.navigate(['/mapa']);
      return;
    }
    this.gis.toggleModuloPoligonos();
  }

  onEditFromSearch(item: any) {
    this.abrirModal(item.tipoReal, item);
  }

  salir() {
    this.auth.logout();
  }

  toggle(capa: keyof CapasEstado) {
    this.gis.toggleCapa(capa);

    if (capa === 'operaciones' && !this.gis.capasVisibles().operaciones) {
      this.gis.setDetalleOperaciones('ninguno');
    }

    // Auto-scroll para mostrar las subcapas o botones ocultos
    if (this.gis.capasVisibles()[capa]) {
      setTimeout(() => {
        const sidebarEl = document.querySelector('.sidebar');
        if (sidebarEl) {
          sidebarEl.scrollTo({
            top: sidebarEl.scrollHeight,
            behavior: 'smooth',
          });
        }
      }, 150);
    }
  }

  isActive(tipo: TipoElemento): boolean {
    return this.gis.capasVisibles().detalleOperaciones.includes(tipo);
  }

  setDetalle(tipo: TipoElemento) {
    this.gis.setDetalleOperaciones(tipo);
  }

  setDetalleRegiones(tipo: TipoElemento) {
    this.gis.setDetalleRegiones(tipo);
  }
}
