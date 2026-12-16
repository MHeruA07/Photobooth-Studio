/**
 * Panel Admin (penyedia/operator).
 * Setiap tab adalah modul terpisah dengan kontrak: { mount(ctx), show?(), hide?() }.
 */
import { $, $$ } from '../../core/utils.js';
import { settingsService } from '../../services/settings.service.js';
import { templateService } from '../../services/template.service.js';
import { brandingService } from '../../services/branding.service.js';
import { pinDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';

import dashboardTab from './tabs/dashboard.tab.js';
import cameraTab from './tabs/camera.tab.js';
import brandingTab from './tabs/branding.tab.js';
import templatesTab from './tabs/templates.tab.js';
import sessionTab from './tabs/session.tab.js';
import printTab from './tabs/print.tab.js';
import galleryTab from './tabs/gallery.tab.js';
import systemTab from './tabs/system.tab.js';

const TABS = {
  dashboard: dashboardTab,
  camera: cameraTab,
  branding: brandingTab,
  templates: templatesTab,
  session: sessionTab,
  print: printTab,
  gallery: galleryTab,
  system: systemTab,
};

class AdminApp {
  current = null;

  async init() {
    const settings = await settingsService.load();
    if (!(await this.#authorize(settings))) {
      location.href = 'index.html';
      return;
    }
    await brandingService.load();
    await templateService.init();

    const ctx = { settings: settingsService, toast, goTo: (t) => this.open(t) };
    for (const tab of Object.values(TABS)) await tab.mount(ctx);

    $$('#nav .nav__item').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.tab)));
    this.#watchNetwork();
    this.open(location.hash.slice(1) || 'dashboard');
  }

  async #authorize(settings) {
    if (sessionStorage.getItem('pb-admin') === '1') return true;
    for (let i = 0; i < 3; i++) {
      const pin = await pinDialog({ title: 'PIN Admin' });
      if (pin === null) return false;
      if (pin === String(settings.adminPin)) {
        sessionStorage.setItem('pb-admin', '1');
        return true;
      }
      toast('PIN salah', 'error');
    }
    return false;
  }

  open(name) {
    if (!TABS[name]) name = 'dashboard';
    if (this.current && this.current !== name) TABS[this.current].hide?.();
    this.current = name;
    $$('#nav .nav__item').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === name));
    $$('.tab').forEach((s) => s.classList.toggle('is-active', s.id === `tab-${name}`));
    history.replaceState(null, '', `#${name}`);
    TABS[name].show?.();
  }

  #watchNetwork() {
    const el = $('#net-status');
    const update = () => {
      el.textContent = navigator.onLine ? '● Online' : '● Offline — tetap berfungsi';
      el.dataset.state = navigator.onLine ? 'on' : 'off';
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
  }
}

new AdminApp().init().catch((e) => {
  console.error(e);
  toast(`Gagal memuat panel admin: ${e.message}`, 'error', 8000);
});
