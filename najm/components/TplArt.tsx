'use client';
import type { CSSProperties } from 'react';
import type { Template } from '@/lib/templates';
import { IconByName } from './IconByName';

/** A small drawn preview of a template: its colours, its layout and its icon. Pure markup, no images to load. */
export function TplArt({ x, label, ac }: { x: Template; label: string; ac?: string }) {
  const style = { '--bg': x.bg, '--fg': x.fg, '--ac': ac || x.ac } as CSSProperties;
  const L = x.layout;
  return (
    <div className={'ta ta-' + L} style={style} aria-hidden="true">
      <div className="ta-nav">
        <span className="ta-logo"><IconByName name={x.icon} size={10} strokeWidth={2.2} /></span>
        <b>{label}</b>
        <span className="ta-links"><i /><i /><i /></span>
        <span className="ta-cta" />
      </div>
      {L === 'hero' && (<div className="ta-body ta-c"><i className="ta-h w70" /><i className="ta-h w50" /><i className="ta-t w60" /><span className="ta-btns"><i className="ta-btn" /><i className="ta-btn ghost" /></span><span className="ta-feat"><i /><i /><i /></span></div>)}
      {L === 'split' && (<div className="ta-body ta-row"><div className="ta-col"><i className="ta-h w90" /><i className="ta-h w70" /><i className="ta-t w80" /><i className="ta-t w60" /><i className="ta-btn" /></div><div className="ta-img"><IconByName name={x.icon} size={34} strokeWidth={1.4} /></div></div>)}
      {L === 'grid' && (<div className="ta-body"><i className="ta-h w40" /><div className="ta-tiles">{[0, 1, 2, 3, 4, 5].map((k) => <span key={k}><em /><i /></span>)}</div></div>)}
      {L === 'menu' && (<div className="ta-body"><span className="ta-tabs"><i className="on" /><i /><i /><i /></span><div className="ta-list">{[0, 1, 2, 3].map((k) => <span key={k}><em /><i /><b /></span>)}</div></div>)}
      {L === 'cards' && (<div className="ta-body"><i className="ta-h w50" /><i className="ta-t w40" /><div className="ta-cards">{[0, 1, 2].map((k) => <span key={k}><em><IconByName name={x.icon} size={11} strokeWidth={2} /></em><i /><i className="s" /></span>)}</div></div>)}
      {L === 'land' && (<div className="ta-body ta-c"><i className="ta-pill" /><i className="ta-h w80" /><i className="ta-t w50" /><span className="ta-count"><i /><i /><i /><i /></span><i className="ta-btn wide" /></div>)}
      {L === 'port' && (<div className="ta-body"><div className="ta-mason"><span className="a" /><span className="b" /><span className="c" /><span className="d" /><span className="e" /></div></div>)}
      {L === 'dash' && (<div className="ta-body ta-row ta-dash"><div className="ta-side"><i className="on" /><i /><i /><i /></div><div className="ta-main"><span className="ta-stats"><i /><i /><i /></span><span className="ta-chart">{[40, 70, 55, 90, 65, 80, 50].map((h, k) => <i key={k} style={{ height: h + '%' }} />)}</span></div></div>)}
      {L === 'book' && (<div className="ta-body ta-row ta-dash"><div className="ta-cal">{Array.from({ length: 21 }, (_, k) => <i key={k} className={k === 9 || k === 10 ? 'on' : k === 15 ? 'mid' : ''} />)}</div><div className="ta-slots"><i /><i className="on" /><i /><i /></div></div>)}
    </div>
  );
}
