/** @module workpdf/retina */
import type {Viewport} from './selection.js';
export function retina(canvas:HTMLCanvasElement,{width,height}:Viewport){
  const ratio=Math.min(devicePixelRatio||1,8000/Math.max(width,height),Math.sqrt(12e6/(width*height)));
  canvas.width=Math.ceil(width*ratio);canvas.height=Math.ceil(height*ratio);
  canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;
  return [ratio,0,0,ratio,0,0];
}
