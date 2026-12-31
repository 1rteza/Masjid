import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const app = initializeApp({
  apiKey: 'AIzaSyBair0eKNfpb_5cpqDVbqmBBOWWM4RLsvI',
  authDomain: 'masjid-2a0df.firebaseapp.com',
  projectId: 'masjid-2a0df',
  appId: '1:160737400493:web:5f8ca05a029fda9be29824',
});

export const auth = getAuth(app);
export const google = new GoogleAuthProvider();
