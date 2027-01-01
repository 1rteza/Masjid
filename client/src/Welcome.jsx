import { useEffect, useState } from 'react';
import './welcome.css';

function wasSeen() {
  try { return localStorage.getItem('seenNote') === '1'; } catch { return false; }
}

export default function Welcome() {
  const [step, setStep] = useState('wait');

  // the salam lives in index.html; fade it once the app is ready
  useEffect(() => {
    const splash = document.getElementById('splash');
    let remove;
    const fade = setTimeout(() => {
      if (splash) splash.style.opacity = '0';
      remove = setTimeout(() => {
        splash?.remove();
        setStep(wasSeen() ? 'done' : 'note');
      }, 400);
    }, Math.max(0, 1100 - performance.now()));
    return () => { clearTimeout(fade); clearTimeout(remove); };
  }, []);

  function close() {
    try { localStorage.setItem('seenNote', '1'); } catch { /* storage blocked */ }
    setStep('done');
  }

  if (step !== 'note') return null;

  return (
    <div className="welcome backdrop">
      <div className="note" role="dialog" aria-label="Welcome">
        <p>🕌 কাছের মসজিদের জামাতের সময় দেখুন, ভুল থাকলে ঠিক করে দিন, আর প্রয়োজনে পরামর্শ বা অভিযোগ জানান।</p>
        <p lang="en"><small>See Jamaat times of nearby mosques, keep them up to date, and share a suggestion or concern.</small></p>
        <button onClick={close}>ঠিক আছে · OK</button>
      </div>
    </div>
  );
}
