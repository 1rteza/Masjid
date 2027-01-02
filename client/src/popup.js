import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';
import './popup.css';

// small message at the top that closes by itself
export const toast = (title, icon = 'success') => Swal.fire({
  toast: true, position: 'top', titleText: title, icon,
  showConfirmButton: false, timer: icon === 'error' ? 4500 : 2500, timerProgressBar: true,
});

// yes / no question
export async function ask(title, lang) {
  const res = await Swal.fire({
    titleText: title, icon: 'question', showCancelButton: true, reverseButtons: true, heightAuto: false,
    confirmButtonText: lang === 'bn' ? 'হ্যাঁ' : 'Yes',
    cancelButtonText: lang === 'bn' ? 'না' : 'No',
  });
  return res.isConfirmed;
}

export async function askName(title, lang) {
  const res = await Swal.fire({
    titleText: title, input: 'text', showCancelButton: true, reverseButtons: true, heightAuto: false,
    confirmButtonText: lang === 'bn' ? 'যোগ করুন' : 'Add',
    cancelButtonText: lang === 'bn' ? 'বাতিল' : 'Cancel',
    inputValidator: (v) => (v.trim() ? undefined : lang === 'bn' ? 'নাম লিখুন' : 'Write the name'),
  });
  return res.isConfirmed ? res.value.trim() : '';
}
