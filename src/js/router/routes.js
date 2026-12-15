import { initMomentsPage } from '../moments/moments.js';
import { initHomePage } from '../components/home.js';
import { initLightbox } from '../components/gallery.js';
import { initPlansPage } from '../components/plans.js';
import { initJournal } from '../components/journal.js';
import { initCustomAudioPlayers } from '../components/audio.js';
import { initIntegrations } from '../components/integrations.js';
import { initLoginPage } from '../components/login.js';

const integrationsRoute = {
    template: './src/pages/integrations.html',
    title: 'Integrações',
    shortTitle: 'Integrações',
    icon: 'integrations',
    init: initIntegrations
};

const routes = {
    '#/': { template: './src/pages/home.html', title: 'Início', shortTitle: 'Início', icon: 'home', init: initHomePage },
    '#/login': { template: './src/pages/login.html', title: 'Entrar', shortTitle: 'Entrar', icon: 'brand-mark', init: initLoginPage },
    '#/momentos': { template: './src/pages/momentos.html', title: 'Momentos', shortTitle: 'Momentos', icon: 'moments', init: initMomentsPage },
    '#/galeria': { template: './src/pages/galeria.html', title: 'Galeria', shortTitle: 'Galeria', icon: 'gallery', init: initLightbox },
    '#/planos': { template: './src/pages/plans.html', title: 'Planos e Metas', shortTitle: 'Planos', icon: 'plans', init: initPlansPage },
    '#/journal': { template: './src/pages/journal.html', title: 'Diário', shortTitle: 'Diário', icon: 'journal', init: initJournal },
    '#/audios': { template: './src/pages/audios.html', title: 'Áudios', shortTitle: 'Áudios', icon: 'audios', init: initCustomAudioPlayers },
    '#/integrations': integrationsRoute,
    '#/integracoes': integrationsRoute,
    '404': { template: './src/pages/404.html', title: 'Página não encontrada', shortTitle: 'Não encontrada', icon: 'info', init: null }
};

export { routes };
