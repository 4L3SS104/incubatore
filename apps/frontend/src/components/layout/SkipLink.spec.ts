import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import SkipLink from './SkipLink.vue';

describe('SkipLink', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('"Salta al contenuto" porta il focus sul contenuto principale, saltando la barra in alto', async () => {
    const main = document.createElement('main');
    main.id = 'contenuto';
    main.tabIndex = -1;
    document.body.appendChild(main);
    const wrapper = mount(SkipLink, { global: { plugins: [i18n] }, attachTo: document.body });

    const link = wrapper.get('a');
    expect(link.text()).toBe('Salta al contenuto');
    expect(link.attributes('href')).toBe('#contenuto');

    await link.trigger('click');
    expect(document.activeElement).toBe(main);
    wrapper.unmount();
  });
});
