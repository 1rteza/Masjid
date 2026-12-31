import { useEffect, useState } from 'react';
import './welcome.css';

function wasSeen() {
  try { return localStorage.getItem('seenNote') === '1'; } catch { return false; }
}

export default function Welcome() {
  const [step, setStep] = useState('salam');

  useEffect(() => {
    const id = setTimeout(() => setStep(wasSeen() ? 'done' : 'note'), 1500);
    return () => clearTimeout(id);
  }, []);

  function close() {
    try { localStorage.setItem('seenNote', '1'); } catch { /* storage blocked */ }
    setStep('done');
  }

  if (step === 'done') return null;

  if (step === 'salam') {
    return (
      <div className="welcome splash">
        <div>
          <p className="arabic" dir="rtl" lang="ar">السَّلَامُ عَلَيْكُمْ</p>
          <p>আসসালামু আলাইকুম</p>
        </div>
      </div>
    );
  }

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
