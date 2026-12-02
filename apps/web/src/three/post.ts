/** Finishing: contact shadows (ambient occlusion), soft glow, film response and smooth edges. */
import * as THREE from 'three';
import { BloomEffect, BrightnessContrastEffect, EffectComposer, EffectPass, HueSaturationEffect, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing';
// @ts-expect-error the package ships no types
import { N8AOPostPass } from 'n8ao';
import type { Quality } from './quality';
/** At the edges of thin things the half-size shading has almost no valid neighbours; dividing by that tiny weight made stray black and white dots. */
function steady(ao: { standardCompositerMaterial: THREE.ShaderMaterial; configureEffectCompositer(...a: unknown[]): void }) { const fix = () => { const m = ao.standardCompositerMaterial; m.fragmentShader = m.fragmentShader.replace('if (totalWeight == 0.0) {', 'if (!(totalWeight > 0.001)) {').replace('float finalAo = pow(texel.r, intensity);', 'float finalAo = pow(clamp(texel.r, 0.0, 1.0), intensity);'); m.needsUpdate = true; }; const make = ao.configureEffectCompositer.bind(ao); ao.configureEffectCompositer = (...a) => { make(...a); fix(); }; fix(); }
export class Post {
  composer: EffectComposer; private ao: { configuration: Record<string, unknown>; setQualityMode(m: string): void; setSize(w: number, h: number): void; enabled: boolean } | null = null; bloom: BloomEffect | null = null; tone: ToneMappingEffect;
  constructor(public renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, q: Quality) {
    const c = (this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: q.msaa, stencilBuffer: false })); c.addPass(new RenderPass(scene, camera));
    if (q.ao) { const ao = (this.ao = new N8AOPostPass(scene, camera, 100, 100)); Object.assign(ao.configuration, { aoRadius: 0.85, distanceFalloff: 0.6, intensity: 2.6, color: new THREE.Color('#120d0a'), halfRes: q.ao < 2, depthAwareUpsampling: true, gammaCorrection: false, screenSpaceRadius: false, transparencyAware: false }); steady(ao); ao.setQualityMode(q.ao > 1 ? 'Medium' : 'Low'); Object.assign(ao.configuration, { denoiseSamples: 8, denoiseRadius: 10 }); c.addPass(ao as never); }
    const fx: never[] = []; if (q.bloom) { this.bloom = new BloomEffect({ intensity: 0.42, luminanceThreshold: 1.05, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.62, levels: 6 }); fx.push(this.bloom as never); } this.tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX }); fx.push(this.tone as never, new HueSaturationEffect({ saturation: 0.13 }) as never, new BrightnessContrastEffect({ brightness: 0.012, contrast: 0.19 }) as never, new VignetteEffect({ offset: 0.32, darkness: 0.36 }) as never); if (!q.msaa) fx.push(new SMAAEffect({ preset: q.tier === 'low' ? SMAAPreset.LOW : SMAAPreset.MEDIUM }) as never); c.addPass(new EffectPass(camera, ...fx));
  }
  size(w: number, h: number) { this.composer.setSize(w, h, false); }
  /** Wider contact shadows when looking at a whole building, tight ones in a room. */
  radius(r: number, strength: number) { if (this.ao) { this.ao.configuration.aoRadius = r; this.ao.configuration.intensity = strength; } }
  render(dt: number) { this.composer.render(dt); }
  dispose() { this.composer.dispose(); }
}
