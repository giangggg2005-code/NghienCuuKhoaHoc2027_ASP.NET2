export type SolarView = "orbit" | "horizon" | "top" | "sun" | "earth" | "saturn" | "planet";
export interface SolarControls {
  view: SolarView; planet: string; paused: boolean; duration: number; replay: number;
  optics: boolean; flare: number; plasma: number; nebula: number;
}
export interface SolarSceneOptions {
  controls: { current: SolarControls };
  onReady: () => void;
  onAssembled: () => void;
  onError: (message: string) => void;
}
export interface SolarScene { wake: () => void; dispose: () => void; }
export function mountSolarOrbit(container: HTMLElement, options: SolarSceneOptions): SolarScene | undefined;
export const solarPlanets: { id: string; label: string; order: number; color: string; radius: number; description?: string }[];
