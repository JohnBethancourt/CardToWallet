'use client';

import { useEffect, useState, type ChangeEvent } from 'react';
import { Camera, Upload, ArrowRight, ArrowLeft, Download } from 'lucide-react';
import { blank, formats, plans, planSchema, schema, type Draft, type Plan } from '@/lib/model';
import { Phone } from '../phone';
const steps = ['Scan', 'Review', 'Design', 'Checkout', 'Download'];
const fields = {
  orgName: 'Organization',
  memberName: 'Member name',
  memberId: 'Member ID',
  expiry: 'Valid thru'
};
const storageKey = 'ctw-checkout';
type Account = {
  credits: number;
  mock: boolean;
  vision: boolean;
};
async function post(path: string, data?: unknown) {
  const file = data instanceof FormData;
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: file ? {} : {
      'Content-Type': 'application/json'
    },
    body: file ? data : JSON.stringify(data)
  });
  if (!res.ok) throw Error((await res.json()).error || 'Please try again.');
  return res;
}
async function resize(file: File, logo: boolean) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, (logo ? 300 : 1600) / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * ratio));
  canvas.height = Math.max(1, Math.round(image.height * ratio));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas;
}
export default function Editor() {
  const [draft, setDraft] = useState(blank);
  const [step, go] = useState(0);
  const [plan, choose] = useState<Plan>('single');
  const [account, setAccount] = useState<Account>();
  const [busy, setBusy] = useState(false);
  const [message, tell] = useState('');
  const [requestId, setId] = useState('');
  const [reference, setReference] = useState('');
  const [download, setDownload] = useState('');
  const {
    card,
    design
  } = draft;
  const valid = schema.safeParse(draft).success;
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams(location.search);
    choose(planSchema.safeParse(query.get('plan')).data || 'single');
    setId(crypto.randomUUID());
    post('session').then(r => r.json()).then((info: Account) => {
      if (!active) return;
      setAccount(info);
      const saved = sessionStorage.getItem(storageKey);
      if (!saved) {
        if (query.has('paid') && info.credits) tell('Your credits are available. Enter your card details to continue.');
        return;
      }
      const data = JSON.parse(saved);
      setDraft(schema.parse(data));
      choose(planSchema.parse(data.plan));
      setId(query.has('cancel') ? crypto.randomUUID() : data.requestId);
      go(data.generating || info.credits ? 4 : 3);
      history.replaceState(null, '', '/app');
    }).catch(e => {
      if (active) tell(e.message + ' Reload to retry.');
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => () => {
    if (download) URL.revokeObjectURL(download);
  }, [download]);
  function move(index: number) {
    go(index);
    tell('');
    window.scrollTo(0, 0);
  }
  function edit(next: Draft) {
    sessionStorage.removeItem(storageKey);
    setDraft(next);
    setId(crypto.randomUUID());
    setDownload('');
    tell('');
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    tell('');
    try {
      await action();
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  function upload(e: ChangeEvent<HTMLInputElement>, logo = false) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      if (!logo) {
        setReference('');
        move(1);
      }
      const canvas = await resize(file, logo);
      if (logo) {
        edit({
          card,
          design: {
            ...design,
            logo: canvas.toDataURL('image/png')
          }
        });
        return;
      }
      setReference(canvas.toDataURL('image/jpeg', .8));
      if (!account?.vision) {
        tell('Photo ready. Enter the printed details below.');
        return;
      }
      const form = new FormData();
      const photo = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
      if (!photo) throw Error('Could not read photo. Enter manually.');
      form.append('image', photo, 'card.jpg');
      const result = await (await post('extract', form)).json();
      edit({
        card: result,
        design
      });
    });
  }
  const payload = {
    ...draft,
    plan,
    requestId
  };
  function checkout() {
    run(async () => {
      sessionStorage.setItem(storageKey, JSON.stringify(payload));
      const {
        url
      } = await (await post('create-checkout', payload)).json();
      location.assign(url);
    });
  }
  function generate() {
    run(async () => {
      sessionStorage.setItem(storageKey, JSON.stringify({
        ...payload,
        generating: true
      }));
      const res = await post('generate', payload);
      const blob = await res.blob();
      const mock = blob.type.includes('json');
      setDownload(URL.createObjectURL(blob));
      setAccount(prev => prev && {
        ...prev,
        mock
      });
      const info = await (await post('session')).json();
      setAccount({
        ...info,
        mock
      });
    });
  }
  function reset() {
    sessionStorage.removeItem(storageKey);
    setReference('');
    edit(blank);
    move(0);
    post('session').then(r => r.json()).then(setAccount).catch(() => tell('Refresh to check credits.'));
  }
  return <main className="sky"><div className="wrap wizard">
 <div className="panel">
 <ol>{steps.map((name, i) => <li key={name} aria-current={step === i ? 'step' : undefined} className={i <= step ? 'active' : ''}>{name}</li>)}</ol>
 <h1>{['Scan your card', 'Check your details', 'Style your pass', 'Review & pay', 'Save your pass'][step]}</h1>
 <fieldset disabled={busy || !account} className="grid gap-4 min-w-0">
 {step === 0 && <>
 <p>Use a clear photo showing the static barcode and printed number. Scanning sends the image to OpenAI. Never upload a payment card or government ID.</p>
 {account?.vision === false && <p>Automatic scanning is offline. Use your photo as a local reference.</p>}
 {[true, false].map(camera => <label className="btn relative overflow-hidden " key={String(camera)}>{camera ? <Camera /> : <Upload />}{camera ? 'Take a photo' : 'Upload an image'}<input aria-label={camera ? 'Take a photo' : 'Upload an image'} className="absolute inset-0 opacity-0 cursor-pointer" type="file" accept="image/*" capture={camera ? 'environment' : undefined} onChange={e => upload(e)} /></label>)}
 <button onClick={() => move(1)}>Enter details manually →</button>
 </>}
 {step === 1 && <>
 {reference && <div role="img" aria-label="Your card photo" className="h-44 rounded-xl bg-contain bg-no-repeat bg-center bg-slate-100" style={{
              backgroundImage: 'url(' + reference + ')'
            }} />}
 <p>Verify every digit and the format against your original. Scans can misread barcodes.</p>
 {Object.entries(fields).map(([k, title]) => <label key={k}>{title}<input maxLength={64} value={card[k as keyof typeof fields]} onChange={e => edit({
                design,
                card: {
                  ...card,
                  [k]: e.target.value
                }
              })} /></label>)}
 <label>Barcode format<select value={card.barcodeType} onChange={e => edit({
                design,
                card: {
                  ...card,
                  barcodeType: e.target.value as Draft['card']['barcodeType']
                }
              })}>{formats.map(f => <option key={f}>{f}</option>)}</select></label>
 <label>Barcode data<input autoCapitalize="off" spellCheck={false} value={card.barcodeData} maxLength={256} onChange={e => edit({
                design,
                card: {
                  ...card,
                  barcodeData: e.target.value
                }
              })} /></label>
 {!valid && <p>Enter an organization and printable ASCII barcode data (up to {card.barcodeType === 'Code128' ? 32 : 256} characters).</p>}
 </>}
 {step === 2 && <>
 <div className="grid grid-cols-2 gap-3">{(['generic', 'storeCard'] as const).map(style => <button key={style} className="option" aria-pressed={design.style === style} onClick={() => edit({
                card,
                design: {
                  ...design,
                  style
                }
              })}>{style === 'generic' ? 'Generic' : 'Store Card'}</button>)}</div>
 <div className="grid grid-cols-2 gap-3">{(['background', 'text'] as const).map(k => <label key={k} className="capitalize">{k}<input type="color" value={design[k]} onChange={e => edit({
                  card,
                  design: {
                    ...design,
                    [k]: e.target.value
                  }
                })} /></label>)}</div>
 <label>Logo (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => upload(e, true)} /></label>
 {design.logo && <button onClick={() => edit({
              card,
              design: {
                ...design,
                logo: ''
              }
            })}>Remove logo</button>}
 {(['memberName', 'memberId', 'expiry'] as const).map(k => <label key={k}>{fields[k]} label<input maxLength={22} value={design.labels[k]} onChange={e => edit({
                card,
                design: {
                  ...design,
                  labels: {
                    ...design.labels,
                    [k]: e.target.value
                  }
                }
              })} /></label>)}
 {!valid && <p>Fill in all three labels.</p>}
 <p>Wallet controls the final layout. Empty fields are omitted.</p>
 </>}
 {(step === 1 || step === 2) && <button className="btn" disabled={!valid} onClick={() => move(step + 1)}>Continue <ArrowRight /></button>}
 {step === 3 && account && (account.mock || account.credits > 0 ? <><p>{account.mock ? 'Demo mode · Free unsigned JSON only. No credits used.' : account.credits === 999999 ? 'Unlimited passes' : account.credits + ' credits available. This pass uses one.'}</p><button className="btn" onClick={() => move(4)}>Continue <ArrowRight /></button></> : <>
 <p>One-time purchase. Credits are tied to this browser cookie for up to one year. Clearing cookies loses access. Use the same tab for checkout.</p>
 {planSchema.options.map(k => <button key={k} className="option flex justify-between" aria-pressed={k === plan} onClick={() => {
              choose(k);
              setId(crypto.randomUUID());
            }}>{plans[k].title}<strong>${(plans[k].price / 100).toFixed(2)}</strong></button>)}
 <button className="btn" onClick={checkout}>Pay with Stripe →</button></>)}
 {step === 4 && <>
 <p>{account?.mock ? 'Free preview · This JSON file cannot be added to Wallet.' : 'On iPhone, open the pass in Safari and tap Add. Keep your physical card until you test the scanner.'}</p>
 {download ? <a className="btn" href={download} download={account?.mock ? 'preview.json' : 'membership.pkpass'}><Download />{account?.mock ? 'Download JSON' : 'Download pass'}</a> : <button className="btn" onClick={generate}>{account?.mock ? 'Prepare free JSON' : 'Create pass'}</button>}
 <button onClick={reset}>{download ? 'Create another pass →' : 'Discard draft'}</button>
 </>}
 {step > 0 && !download && <button className="flex items-center gap-2" onClick={() => move(step - 1)}><ArrowLeft size={16} /> Back</button>}
 </fieldset>
 {step === 3 && <button className="mt-4" disabled={busy} onClick={reset}>Discard draft</button>}
 <p role="status">{busy ? 'Working…' : !message && !account ? 'Connecting…' : message}</p>
 </div>
 <aside><Phone draft={step === 0 ? undefined : draft} /></aside>
 </div></main>;
}
