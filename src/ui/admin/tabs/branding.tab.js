import { $ } from '../../../core/utils.js';
import { brandingService } from '../../../services/branding.service.js';
import { templateService } from '../../../services/template.service.js';
import { confirmDialog } from '../../components/modal.js';

let ctx;

function renderPreview() {
  const s = ctx.settings.get();
  const url = brandingService.logoURL;

  // Area unggah
  $('#logo-current').hidden = !url;
  if (url) $('#logo-current').src = url;
  $('#logo-drop-text').textContent = url ? 'Ganti logo' : 'Pilih / seret file logo';
  $('#logo-remove').hidden = !url;

  // Pratinjau halaman utama (mengikuti pilihan di form, sebelum disimpan)
  const size = $('#set-logo-size').value;
  const showEvent = $('#set-show-event').checked;
  const logo = $('#bp-logo');
  logo.hidden = !url;
  if (url) {
    logo.src = url;
    logo.dataset.size = size;
  }
  $('#bp-date').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('#bp-title').textContent = s.eventName;
  $('#bp-title').hidden = !!url && !showEvent;
  $('#bp-sub').textContent = s.welcomeText;
}

async function handleFile(file) {
  if (!file) return;
  try {
    await brandingService.setLogo(file);
    await templateService.init(); // template bawaan digambar ulang dengan logo
    ctx.toast('Logo disimpan', 'success');
    renderPreview();
  } catch (e) {
    ctx.toast(e.message, 'error');
  }
}

export default {
  async mount(c) {
    ctx = c;
    const s = ctx.settings.get();
    $('#set-logo-size').value = s.logoSize;
    $('#set-show-event').checked = s.showEventName;
    $('#set-logo-screens').checked = s.showLogoOnScreens;
    $('#set-logo-templates').checked = s.logoOnBuiltinTemplates;

    $('#logo-file').addEventListener('change', (e) => { handleFile(e.target.files[0]); e.target.value = ''; });
    const drop = $('#logo-drop');
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));

    $('#logo-remove').addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Hapus logo?', okText: 'Hapus', danger: true }))) return;
      await brandingService.removeLogo();
      await templateService.init();
      renderPreview();
      ctx.toast('Logo dihapus', 'success');
    });

    ['#set-logo-size', '#set-show-event'].forEach((sel) => $(sel).addEventListener('change', renderPreview));

    $('#branding-save').addEventListener('click', async () => {
      await ctx.settings.update({
        logoSize: $('#set-logo-size').value,
        showEventName: $('#set-show-event').checked,
        showLogoOnScreens: $('#set-logo-screens').checked,
        logoOnBuiltinTemplates: $('#set-logo-templates').checked,
      });
      await templateService.init();
      ctx.toast('Pengaturan branding disimpan', 'success');
    });
  },
  show: renderPreview,
};
