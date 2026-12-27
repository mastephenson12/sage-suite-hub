import React from 'react';

export default function WhatsAppTripInvite({ destination, planLink }: { destination: string; planLink: string }) {
  const [groupLink, setGroupLink] = React.useState('');
  const [date, setDate] = React.useState('');
  const [meeting, setMeeting] = React.useState('');
  const [status, setStatus] = React.useState('');
  const id = React.useId();
  React.useEffect(() => { setGroupLink(''); setDate(''); setMeeting(''); setStatus(''); }, [planLink]);
  const cleanLink = groupLink.trim();
  const valid = !cleanLink || /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{20,32}$/.test(cleanLink);
  const invitation = [`Let’s explore ${destination} together!`, date && `When: ${date}`, meeting && `Meet at: ${meeting}`, `Our itinerary and packing list: ${planLink}`, cleanLink && `Join our trip’s WhatsApp group: ${cleanLink}`, 'Please share only with our travel group.'].filter(Boolean).join('\n\n');
  return <section className="mt-5 rounded-xl border border-green-200 p-4" aria-label="Plan together on WhatsApp">
    <h4 className="text-lg font-bold">Plan together on WhatsApp</h4>
    <p className="mt-2 text-sm">Send your plan to an existing chat, or create a group for this trip.</p>
    <details className="mt-3 text-sm"><summary className="cursor-pointer font-bold">How to create your trip group</summary><ol className="list-decimal pl-5 mt-2"><li>Open WhatsApp and choose New group. Select your travel companions and name the group.</li><li>Open the group information and choose Invite via link, then Copy link.</li><li>Paste the invite link below, review the message, and choose who receives it.</li></ol><p className="mt-2">Anyone with an invite link can forward it. Group members may see your phone number. You can reset your group’s invite link in WhatsApp.</p></details>
    <label htmlFor={`${id}-group`} className="block mt-3 text-sm font-bold">WhatsApp group invite link (optional)</label>
    <input id={`${id}-group`} type="url" value={groupLink} onChange={e => setGroupLink(e.target.value)} placeholder="https://chat.whatsapp.com/…" aria-invalid={!valid} aria-describedby={!valid ? `${id}-error` : undefined} className="mt-1 w-full rounded border p-3" />
    {!valid && <p id={`${id}-error`} role="alert" className="text-sm text-red-700">Paste a WhatsApp group invite link beginning https://chat.whatsapp.com/ or leave this blank.</p>}
    <p className="mt-2 text-sm">This invite link is used only in the message below. It is not saved or added to your Sage plan link. Share it only with people you trust.</p>
    <label htmlFor={`${id}-date`} className="block mt-3 text-sm font-bold">Trip date or time (optional)</label>
    <input id={`${id}-date`} value={date} maxLength={120} onChange={e => setDate(e.target.value)} className="mt-1 w-full rounded border p-3" />
    <label htmlFor={`${id}-meeting`} className="block mt-3 text-sm font-bold">Meeting spot (optional)</label>
    <input id={`${id}-meeting`} value={meeting} maxLength={200} onChange={e => setMeeting(e.target.value)} className="mt-1 w-full rounded border p-3" />
    <label htmlFor={`${id}-preview`} className="block mt-3 text-sm font-bold">Review your invitation</label>
    <textarea id={`${id}-preview`} readOnly value={invitation} rows={8} className="mt-1 w-full rounded border p-3 text-sm" onFocus={e => e.currentTarget.select()} />
    <div className="flex flex-wrap gap-3 mt-3">
      {valid && <a className="journey-primary" href={`https://wa.me/?text=${encodeURIComponent(invitation)}`} target="_blank" rel="noopener noreferrer">Choose a WhatsApp chat</a>}
      <button type="button" disabled={!valid} className="journey-primary disabled:opacity-50" onClick={async () => { try { await navigator.clipboard.writeText(invitation); setStatus('Invitation copied. Paste it into your travel group.'); } catch { setStatus('Select and copy the invitation above.'); } }}>Copy invitation</button>
    </div>
    <p className="mt-2 text-sm">You choose the recipients and send the message in WhatsApp. If WhatsApp does not open, copy the invitation instead.</p>
    {status && <p role="status" className="mt-2 text-sm">{status}</p>}
  </section>;
}
