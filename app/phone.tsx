/* eslint-disable @next/next/no-img-element */
import { toSVG } from 'bwip-js/generic';
import { Wifi, Signal, BatteryFull, Ellipsis, ScanLine, Check } from 'lucide-react';
import { sample, type Draft } from '@/lib/model';
function Barcode({
  card: c
}: {
  card: Draft['card'];
}) {
  if (!c.barcodeData) return <span>Your barcode</span>;
  try {
    const svg = toSVG({
      bcid: c.barcodeType === 'QR' ? 'qrcode' : c.barcodeType.toLowerCase(),
      text: c.barcodeData,
      scale: 3,
      ...(c.barcodeType === 'Code128' ? {
        height: 9
      } : {})
    });
    return <><img src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)} alt={c.barcodeType + ' barcode'} /><small>{c.barcodeData}</small></>;
  } catch {
    return <span>Check barcode data</span>;
  }
}
export function Phone({
  draft = sample,
  hero = false
}: {
  draft?: Draft;
  hero?: boolean;
}) {
  const {
    card: c,
    design: d
  } = draft;
  return <div className={'device ' + (hero ? 'showcase' : '')}><div className="phone">
 <div className="screen"><div className="status"><strong>9:41</strong><i /><div><Signal /><Wifi /><BatteryFull /></div></div>
 <div className="tools"><span>Done</span><Ellipsis /></div>
 <div className={'pass ' + d.style} style={{
          backgroundColor: d.background,
          color: d.text
        }}>
 <svg className="waves" viewBox="0 0 300 340" aria-hidden="true">{Array.from({
              length: 42
            }, (_, i) => <path key={i} d={`M-20 ${147 + i * 3} C 92 ${332 - i * 4} 180 ${-10 + i * 8} 330 ${93 + i * 2}`} stroke="currentColor" strokeWidth=".65" fill="none" />)}</svg>
 <div className="org">{d.logo ? <img alt="" src={d.logo} /> : hero ? <svg width="39" height="32" viewBox="0 0 42 32" fill="currentColor"><path d="M0 29 17 1l5 8-12 20zm15 0L27 9l14 20H30l-3-6-4 6z" /></svg> : null}<strong>{c.orgName || 'Your organization'}</strong></div>
 <div className="member"><label>{d.labels.memberName}</label><b>{c.memberName || '—'}</b></div>
 <div className="info">{(['memberId', 'expiry'] as const).map(k => <div key={k}><label>{d.labels[k]}</label>{c[k] || '—'}</div>)}</div>
 <div className={'code ' + c.barcodeType}><Barcode card={c} /></div>
 </div><div className="homebar" /></div></div>
 {hero && <><div className="float scan"><ScanLine /></div><div className="float tick"><Check /></div></>}</div>;
}
export function WalletIcon() {
  return <span aria-hidden="true" className="wallet"><i /><i /><i /><i /></span>;
}
