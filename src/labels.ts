/** @module workpdf/labels — prefer an explicit host language, then Chromium's locale. */
import rows from './labels.json';
const tag=(document.documentElement.lang||navigator.language).toLowerCase().replace('_','-');
const locale=tag.startsWith('zh')?(/hant|tw|hk|mo/.test(tag)?'zh-Hant':'zh-Hans'):tag.split('-')[0];
const keys=['open','prev','next','page','out','in','loading','error','failed','read','intro','pages','outline','notes','highlight','add','copy','select','remove','empty','discard','saveError','review','cancel','save','dirty','saving','readOnly','fill','text','date','draw','image','undo','redo','use','place','invalid','verify','close'] as const;
const row=Object.hasOwn(rows,locale)?rows[locale as keyof typeof rows]:rows.en;
export const t=Object.fromEntries(keys.map((key,i)=>[key,row[i]])) as Record<typeof keys[number],string>;
