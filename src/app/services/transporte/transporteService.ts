import { Injectable, computed, inject, signal } from '@angular/core';
import { TransporteRegional } from '../../models/gis';
import { CoordService } from '../coord/coordService';
import { ConfigService } from '../config/configService';

interface TransporteMetricas {
  operativos: number;
  enTaller: number;
}

const STORAGE_KEY = 'steria_transporte_metricas_v1';

const DEFAULT_METRICAS_POR_NOMBRE: Record<string, TransporteMetricas> = {
  capital: { operativos: 94, enTaller: 22 },
  centro: { operativos: 19, enTaller: 6 },
  central: { operativos: 19, enTaller: 6 },
  'centro-occidente': { operativos: 17, enTaller: 6 },
  'centro occidente': { operativos: 17, enTaller: 6 },
  'centro occidental': { operativos: 17, enTaller: 6 },
  andes: { operativos: 20, enTaller: 10 },
  'los andes': { operativos: 20, enTaller: 10 },
  occidente: { operativos: 15, enTaller: 1 },
  zuliana: { operativos: 15, enTaller: 1 },
  oriente: { operativos: 16, enTaller: 3 },
  nororiental: { operativos: 16, enTaller: 3 },
  guayana: { operativos: 8, enTaller: 4 },
};

function normalizarClave(nombre: string): string {
  return (nombre || '').trim().toLowerCase();
}

@Injectable({ providedIn: 'root' })
export class TransporteService {
  private coord = inject(CoordService);
  private configService = inject(ConfigService);

  private metricasSignal = signal<Record<string, TransporteMetricas>>(this.loadMetricas());

  transporteSignal = computed<TransporteRegional[]>(() => {
    const esquema = this.configService.esquemaActivo();
    const metricas = this.metricasSignal();

    return (esquema?.regiones || []).map((reg) => {
      const claveNombre = normalizarClave(reg.nombre);
      const m =
        metricas[reg.id] ??
        metricas[claveNombre] ??
        DEFAULT_METRICAS_POR_NOMBRE[claveNombre] ?? { operativos: 0, enTaller: 0 };

      return {
        id: reg.id,
        region: reg.nombre,
        color: reg.color,
        estados: reg.estados,
        operativos: m.operativos,
        enTaller: m.enTaller,
      };
    });
  });

  totalOperativos = computed(() =>
    this.transporteSignal().reduce((acc, r) => acc + (Number(r.operativos) || 0), 0),
  );

  totalEnTaller = computed(() =>
    this.transporteSignal().reduce((acc, r) => acc + (Number(r.enTaller) || 0), 0),
  );

  totalGeneral = computed(() => this.totalOperativos() + this.totalEnTaller());

  porcentajeOperatividad = computed(() => {
    const total = this.totalGeneral();
    return total > 0 ? Math.round((this.totalOperativos() / total) * 1000) / 10 : 0;
  });

  private loadMetricas(): Record<string, TransporteMetricas> {
    if (typeof localStorage === 'undefined') return {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  private persistMetricas(map: Record<string, TransporteMetricas>): void {
    this.metricasSignal.set(map);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
  }

  getRegionPorEstado(nombreEstado: string): TransporteRegional | undefined {
    return this.transporteSignal().find((r) => r.estados.includes(nombreEstado));
  }

  getCentroRegion(reg: TransporteRegional): { lat: number; lng: number } | null {
    const coords = reg.estados
      .map((est) => this.coord.getCoordEstado(est))
      .filter((c): c is { lat: number; lng: number } => !!c);
    if (coords.length === 0) return null;
    const lat = coords.reduce((a, c) => a + c.lat, 0) / coords.length;
    const lng = coords.reduce((a, c) => a + c.lng, 0) / coords.length;
    return { lat, lng };
  }

  guardarDatos(lista: TransporteRegional[]): void {
    const actual = { ...this.metricasSignal() };
    for (const r of lista) {
      actual[r.id] = {
        operativos: Math.max(0, Math.round(Number(r.operativos) || 0)),
        enTaller: Math.max(0, Math.round(Number(r.enTaller) || 0)),
      };
    }
    this.persistMetricas(actual);
  }

  restaurarPredeterminados(): TransporteRegional[] {
    const actual = { ...this.metricasSignal() };
    for (const r of this.transporteSignal()) {
      delete actual[r.id];
      delete actual[normalizarClave(r.region)];
    }
    this.persistMetricas(actual);
    return this.transporteSignal();
  }
}
