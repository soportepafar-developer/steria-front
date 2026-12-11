import {
  Component,
  Input,
  Output,
  EventEmitter,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TransporteRegional } from '../../models/gis';
import { TransporteService } from '../../services/transporte/transporteService';
import { ToastService } from '../../services/toast/toastService';

@Component({
  selector: 'app-transporte-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './transporte-modal.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './transporte-modal.css',
})
export class TransporteModal {
  private transporteService = inject(TransporteService);
  private toastService = inject(ToastService);

  private _visible = false;
  @Input() set visible(val: boolean) {
    this._visible = val;
    if (val) {
      this.draft = this.clone(this.transporteService.transporteSignal());
    }
  }
  get visible(): boolean {
    return this._visible;
  }

  @Output() onClose = new EventEmitter<void>();

  draft: TransporteRegional[] = [];

  private clone(data: TransporteRegional[]): TransporteRegional[] {
    return JSON.parse(JSON.stringify(data));
  }

  getTotalFila(r: TransporteRegional): number {
    return (Number(r.operativos) || 0) + (Number(r.enTaller) || 0);
  }

  getPctFila(r: TransporteRegional): number {
    const tot = this.getTotalFila(r);
    return tot > 0 ? Math.round(((Number(r.operativos) || 0) / tot) * 1000) / 10 : 0;
  }

  get totalOperativos(): number {
    return this.draft.reduce((acc, r) => acc + (Number(r.operativos) || 0), 0);
  }

  get totalEnTaller(): number {
    return this.draft.reduce((acc, r) => acc + (Number(r.enTaller) || 0), 0);
  }

  get totalGeneral(): number {
    return this.totalOperativos + this.totalEnTaller;
  }

  get pctGeneral(): number {
    const tot = this.totalGeneral;
    return tot > 0 ? Math.round((this.totalOperativos / tot) * 1000) / 10 : 0;
  }

  cerrar() {
    this.onClose.emit();
  }

  restablecer() {
    this.draft = this.clone(this.transporteService.restaurarPredeterminados());
    this.toastService.showInfo('Parque automotor restablecido a los valores iniciales.');
  }

  guardar() {
    this.transporteService.guardarDatos(this.draft);
    this.toastService.showSuccess('Parque automotor actualizado en el mapa.');
    this.onClose.emit();
  }
}
