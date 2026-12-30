'use client';

import { FormEvent, useState } from 'react';
import { Phone, WalletIcon } from '../phone';
export default function Business() {
  const [status, set] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = new FormData(e.currentTarget).get('email');
    set('Saving…');
    try {
      const r = await fetch('/api/business', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email
        })
      });
      set(r.ok ? 'You’re on the list.' : (await r.json()).error);
    } catch {
      set('Please try again.');
    }
  }
  return <main className="sky"><div className="wrap hero"><div className="intro"><div className="badge"><WalletIcon /> CardToWallet for business</div><h1>Issue Apple Wallet passes to <em>all your members</em></h1><p>Give every member a branded digital card. Join our business launch list.</p><form className="grid gap-3" onSubmit={submit}><input name="email" type="email" aria-label="Email address" placeholder="you@company.com" required /><button disabled={status === 'Saving…'} className="btn">Get notified when we launch</button><span role="status">{status}</span></form></div><div className="scene"><div className="rings" /><Phone hero /></div></div></main>;
}
